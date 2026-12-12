import type React from "react";
import { createContext, useContext } from "react";
import type Client from "./client";

const ClientContext = createContext<Client | null>(null);

export const useClient = (): Client => {
  const context = useContext(ClientContext);
  if (!context) {
    throw new Error("useClient 必須在 ClientProvider 內使用");
  }
  return context;
};

export const ClientProvider: React.FC<{
  client: Client;
  children: React.ReactNode;
}> = ({ client, children }) => {
  return (
    <ClientContext.Provider value={client}>{children}</ClientContext.Provider>
  );
};
