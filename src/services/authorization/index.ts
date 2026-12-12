import type { JWTPayload } from "jose";
import { jwtVerify, SignJWT } from "jose";

export type TokenPayload = JWTPayload & {
  user_id: string;
  rt: number;
};

const SECRET_KEY = new TextEncoder().encode(process.env.JWT_SECRET || "secret");

export function sign(
  payload: TokenPayload,
  expirationTime: number | string | Date,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expirationTime)
    .sign(SECRET_KEY);
}

export async function verify(token: string): Promise<TokenPayload> {
  try {
    const { payload } = await jwtVerify<TokenPayload>(token, SECRET_KEY);
    return payload;
  } catch {
    throw new Error("server_authorization_verify_failed");
  }
}
