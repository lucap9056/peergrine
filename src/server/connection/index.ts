"use server";

import { verify } from "#/services/authorization";
import { withRedis } from "#/services/redis";
import type { ConnectionCodeDetail } from "#/types/connection";

export async function createConnectionCode(
  token: string,
  publicKey: string,
): Promise<ConnectionCodeDetail> {
  const ttl = 5 * 60;
  const { user_id: userId } = await verify(token);

  try {
    return await withRedis(async (redis) => {
      for (let i = 0; i < 10; i++) {
        const code = generateSecureRandomString();
        const result = await redis.set(
          code,
          `${userId}:${publicKey}`,
          "EX",
          ttl,
          "NX",
        );
        if (result === "OK") {
          return { code, exp: Math.floor(Date.now() / 1000) + ttl };
        }
      }
      throw new Error("Exhausted connection code attempts");
    });
  } catch (err) {
    console.error(err);
    throw new Error("server_connection_code_generation_failed");
  }
}

export async function fetchUserUsingCode(
  token: string,
  code: string,
): Promise<{ userId: string; publicKey: string }> {
  await verify(token);

  const user = await withRedis((redis) => redis.get(code)).catch((err) => {
    console.error(err);
    return null;
  });
  const separatorIndex = user?.indexOf(":") ?? -1;

  if (!user || separatorIndex <= 0) {
    throw new Error("server_connection_code_not_found");
  }

  return {
    userId: user.substring(0, separatorIndex),
    publicKey: user.substring(separatorIndex + 1),
  };
}

export async function removeConnectionCode(
  token: string,
  code: string,
): Promise<void> {
  const { user_id: userId } = await verify(token);

  try {
    await withRedis(async (redis) => {
      const user = await redis.get(code);
      if (!user?.startsWith(`${userId}:`)) {
        throw new Error("Connection code is missing or owned by another user");
      }
      await redis.del(code);
    });
  } catch (err) {
    console.error(err);
    throw new Error("server_connection_code_remove_unauthorized");
  }
}

function generateSecureRandomString(): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const array = new Uint8Array(8);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => chars[byte % chars.length]).join("");
}
