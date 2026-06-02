import type { TokenPayload } from "#/services/authorization";

type Payload = TokenPayload & {
  exp: number;
  iat: number;
};

class JWT {
  public readonly token: string;
  public readonly payload: Payload;

  constructor(token: string) {
    this.token = token;

    const parts = token.split(".");

    if (parts.length !== 3) {
      throw new Error("jwt_error_invalid_format");
    }

    try {
      this.payload = JSON.parse(atob(parts[1]));
    } catch (_error) {
      throw new Error("jwt_error_invalid_content");
    }
  }
}

export default JWT;

export type { Payload };
