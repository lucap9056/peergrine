import { X } from "lucide-react";
import type React from "react";
import { createContext, useContext, useEffect, useState } from "react";
import MessageManager, {
  type Message,
  type MessageManagerEvent,
} from "#/utils/message";
import styles from "./style.module.scss";

const NotificationsContext = createContext<MessageManager | null>(null);

export const useNotifications = (): MessageManager => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotifications 必須在 NotificationsProvider 內使用");
  }
  return context;
};

const Provider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [manager] = useState(() => new MessageManager());
  return (
    <NotificationsContext.Provider value={manager}>
      {children}
    </NotificationsContext.Provider>
  );
};

const Component = () => {
  const notifications = useNotifications();
  const [messages, setMessages] = useState<Message[]>([
    ...notifications.messages,
  ]);

  useEffect(() => {
    const messagesChangedHandler = (
      e: MessageManagerEvent<"MessagesChanged">,
    ) => {
      setMessages(e.detail);
    };

    notifications.on("MessagesChanged", messagesChangedHandler);
    return () => {
      notifications.off("MessagesChanged", messagesChangedHandler);
    };
  }, [notifications]);

  const handleRemoveAlert = (message: Message) => {
    message.remove();
  };

  return (
    <div className={styles.notifications}>
      {messages.map((message) => (
        <div
          className={styles.notification}
          key={message.id}
          data-type={message.type}
        >
          <div className={styles.content}>
            {message.content}

            {message.buttons && (
              <div className={styles.buttons}>
                {message.buttons.map((button, i) => (
                  <div
                    className={styles.button}
                    onClick={button.click}
                    key={message.id + i.toString()}
                  >
                    {button.text}
                  </div>
                ))}
              </div>
            )}
          </div>

          {!message.buttons && (
            <div
              className={styles.remove}
              onClick={() => handleRemoveAlert(message)}
              key={`${message.id}0`}
            >
              <X size={20} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default {
  Provider,
  Component,
};
