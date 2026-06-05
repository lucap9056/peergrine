import { createServerFn } from "@tanstack/react-start";

import {
  createConnectionCode as _createConnectionCode,
  fetchUserUsingCode as _fetchUserUsingCode,
  removeConnectionCode as _removeConnectionCode,
} from "#/server/connection";

export const createConnectionCode = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string; publicKey: string }) => data)
  .handler(async ({ data: { token, publicKey } }) => {
    return _createConnectionCode(token, publicKey);
  });

export const fetchUserUsingCode = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string; code: string }) => data)
  .handler(async ({ data: { token, code } }) => {
    return _fetchUserUsingCode(token, code);
  });

export const removeConnectionCode = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string; code: string }) => data)
  .handler(async ({ data: { token, code } }) => {
    return _removeConnectionCode(token, code);
  });
