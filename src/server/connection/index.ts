"use server";

import { verify } from "#/services/authorization";
import { withRedis } from "#/services/redis";
import type { ConnectionCodeDetail } from "#/types/connection";

export async function createConnectionCode(
  token: string,
  publicKey: string,
): Promise<ConnectionCodeDetail> {
  const ttl = 5 * 60;

  return verify(token)
    .then((result) =>
      result
        .map((p) => p.user_id)
        .mapErr((_) => new Error("server_authorization_verify_failed"))
        .unwrap(),
    )
    .then((userId) =>
      withRedis(async (redis) => {
        for (let i = 0; i < 10; i++) {
          const connection_code = generateSecureRandomString();
          const result = await redis.set(
            connection_code,
            `${userId}:${publicKey}`,
            "EX",
            ttl,
            "NX",
          );
          if (result === "OK") return connection_code;
        }
        throw new Error("server_connection_code_generation_failed");
      }),
    )
    .then((result) =>
      result
        .map((code) => ({
          code,
          exp: Math.floor(Date.now() / 1000) + ttl,
        }))
        .mapErr((_) => new Error("server_connection_code_generation_failed"))
        .unwrap(),
    );
}

export async function fetchUserUsingCode(
  token: string,
  code: string,
): Promise<{ userId: string, publicKey: string }> {
  return verify(token)
    .then((result) =>
      result
        .mapErr((_) => new Error("server_authorization_verify_failed"))
        .unwrap(),
    )
    .then(() =>
      withRedis(async (redis) => {
        const user = await redis.get(code);

        if (user) {
          const n = user.indexOf(":");
          if (n > 0) {
            const userId = user.substring(0, n);
            const publicKey = user.substring(n + 1);
            return { userId, publicKey };
          }
        }
        throw new Error("server_connection_code_not_found");
      }),
    )
    .then((result) =>
      result
        .mapErr((_) => new Error("server_connection_code_not_found"))
        .unwrap(),
    );
}

export async function removeConnectionCode(
  token: string,
  code: string,
): Promise<void> {
  return verify(token)
    .then((result) =>
      result
        .map((p) => p.user_id)
        .mapErr((_) => new Error("server_authorization_verify_failed"))
        .unwrap(),
    )
    .then((userId) =>
      withRedis(async (redis) => {
        const result = await redis.get(code);
        if (result) {
          try {
            const data = JSON.parse(result);
            if (data.userId === userId) {
              await redis.del(code);
              return;
            }
          } catch {
            if (result === userId) {
              await redis.del(code);
              return;
            }
          }
        }
        throw new Error("server_connection_code_remove_unauthorized");
      }),
    )
    .then((result) =>
      result
        .mapErr((_) => new Error("server_connection_code_remove_unauthorized"))
        .unwrap(),
    );
}


function generateSecureRandomString(): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const array = new Uint8Array(8);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => chars[byte % chars.length]).join("");
}
