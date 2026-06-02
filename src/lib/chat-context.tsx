import { createContext, useContext } from "react";
import Chat from "./chat";
import { useClient } from "./client-context";

const ChatContext = createContext<Chat | null>(null);

export const useChat = (): Chat => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error("useChat 必須在 ChatProvider 內使用");
  }
  return context;
};

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const client = useClient();
  const chat = new Chat(client, client.crypto);
  return <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>;
};
