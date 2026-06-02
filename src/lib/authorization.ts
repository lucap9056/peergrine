import {
  createIdentity,
  createSessionKey,
  renewIdentity,
} from "#/functions/identity";
import CryptoClient from "./crypto";
import JWT from "./jwt";

export default class Authorization {
  public static readonly New = async (): Promise<Authorization> => {
    const token = await createIdentity();
    const sessionKey = await createSessionKey({ data: token });
    const jwt = new JWT(token);
    const cryptoClient = await CryptoClient.New(jwt.payload.user_id);
    const authorization = new Authorization(jwt, sessionKey, cryptoClient);

    return authorization;
  };

  private jwt: JWT;
  private session: string;
  private refreshTimeout?: NodeJS.Timeout;
  public readonly crypto: CryptoClient;

  constructor(jwt: JWT, sessionKey: string, cryptoClient: CryptoClient) {
    this.jwt = jwt;
    this.session = sessionKey;
    this.crypto = cryptoClient;
    this.scheduleTokenRefresh();
  }

  private scheduleTokenRefresh() {
    if (this.refreshTimeout) {
      clearTimeout(this.refreshTimeout);
      this.refreshTimeout = undefined;
    }

    const rtTimestamp = this.jwt.payload.rt * 1000;
    const now = Date.now();
    const timeToRefresh = rtTimestamp - now;

    if (timeToRefresh > 0) {
      this.refreshTimeout = setTimeout(() => {
        this.refreshToken();
      }, timeToRefresh);
    } else {
      this.refreshToken();
    }
  }

  private async refreshToken() {
    const newToken = await renewIdentity({ data: this.jwt.token });
    const newJwt = new JWT(newToken);
    this.jwt = newJwt;

    this.scheduleTokenRefresh();
  }

  public get userID(): string {
    return this.jwt.payload.user_id;
  }

  public get sessionKey(): string {
    return this.session;
  }

  public get newSessionKey(): Promise<string> {
    return createSessionKey({ data: this.jwt.token });
  }

  public get accessToken(): string {
    return this.jwt.token || "";
  }
}
