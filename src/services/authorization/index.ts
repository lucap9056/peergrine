import type { JWTPayload } from "jose";
import { jwtVerify, SignJWT } from "jose";
import { Err, Ok, type Result } from "resultant.js/rustify";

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

export async function verify(
  token: string,
): Promise<Result<TokenPayload, Error>> {
  try {
    const { payload } = await jwtVerify<TokenPayload>(token, SECRET_KEY);
    return Ok(payload);
  } catch (err) {
    return Err(err as Error);
  }
}
