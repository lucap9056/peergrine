import { createContext, useContext } from "react";
import { useClient } from "./client-context";
import type CryptoClient from "./crypto";

const CryptoClientContext = createContext<CryptoClient | null>(null);

export const useCryptoClient = (): CryptoClient => {
  const context = useContext(CryptoClientContext);
  if (!context) {
    throw new Error("useChat 必須在 ChatProvider 內使用");
  }
  return context;
};

export const CryptoProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const client = useClient();
  return (
    <CryptoClientContext.Provider value={client.crypto}>
      {children}
    </CryptoClientContext.Provider>
  );
};
