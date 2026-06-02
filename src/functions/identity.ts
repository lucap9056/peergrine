import { createServerFn } from "@tanstack/react-start";
import {
  createIdentity as _createIdentity,
  createSessionKey as _createSessionKey,
  renewIdentity as _renewIdentity,
} from "#/server/identity";

export const createIdentity = createServerFn({ method: "POST" }).handler(
  async () => {
    return _createIdentity();
  },
);

export const createSessionKey = createServerFn({ method: "POST" })
  .inputValidator((token: string) => token)
  .handler(async ({ data: token }) => {
    return _createSessionKey(token);
  });

export const renewIdentity = createServerFn({ method: "POST" })
  .inputValidator((token: string) => token)
  .handler(async ({ data: token }) => {
    return _renewIdentity(token);
  });
