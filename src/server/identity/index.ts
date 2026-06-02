"use server";
import { sign, type TokenPayload, verify } from "#/services/authorization";
import { withRedis } from "#/services/redis";

const TOKEN_DURATION_TIME = 60 * 60;
const TOKEN_REFRESH_TIME = 15 * 60;

export async function createIdentity(
  userId: string = crypto.randomUUID(),
): Promise<string> {
  const sessionKey = crypto.randomUUID();

  const exp = Math.floor(Date.now() / 1000) + TOKEN_DURATION_TIME;
  const refreshTime = exp - TOKEN_REFRESH_TIME;

  const payload: TokenPayload = {
    user_id: userId,
    session_key: sessionKey,
    rt: refreshTime,
  };

  try {
    const token = await sign(payload, `${TOKEN_DURATION_TIME}s`);

    return token;
  } catch (err) {
    console.error(`Identity creation failure: ${(err as Error).message}`);
  }
  throw new Error("server_identity_create_failed");
}

export async function createSessionKey(token: string): Promise<string> {
  return verify(token)
    .then((result) =>
      result
        .map((p) => p.user_id)
        .mapErr((_) => new Error("server_authorization_verify_failed"))
        .unwrap(),
    )
    .then((userId) =>
      withRedis(async (redis) => {
        const sessionKey = crypto.randomUUID();
        await redis.set(sessionKey, userId, "EX", 300);
        return sessionKey;
      }).then((sessionKey) =>
        sessionKey
          .mapErr((_) => new Error("server_authorization_verify_failed"))
          .unwrap(),
      ),
    );
}

export async function renewIdentity(token: string): Promise<string> {
  return verify(token).then((result) =>
    result
      .map((payload) => createIdentity(payload.user_id))
      .mapErr((_) => new Error("server_authorization_verify_failed"))
      .unwrap(),
  );
}
