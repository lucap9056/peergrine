import { FileText, Globe, Repeat } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { useSidePages } from "#/components/side-pages";
import type { ChatEvent } from "#/lib/chat";
import { useChat } from "#/lib/chat-context";
import type { Channel } from "#/lib/client";
import type CryptoClient from "#/lib/crypto";
import { useCryptoClient } from "#/lib/crypto-contxt";
import * as m from "#/paraglide/messages.js";
import type { ChatMessage } from "#/types/messages/app";
import MessageComponent from "./message";
import styles from "./style.module.scss";

const decryptChatMessage = async (
  cryptoClient: CryptoClient,
  message: ChatMessage,
): Promise<ChatMessage> => {
  switch (message.content.type) {
    case "TEXT": {
      const context = message.content.content;
      context.text = await cryptoClient.decryptText(context.text);
      break;
    }
    case "FILE": {
      const context = message.content.content;
      context.name = await cryptoClient.decryptText(context.name);
      break;
    }
  }
  return message;
};

export default () => {
  const chat = useChat();
  const sidePages = useSidePages();
  const cryptoClient = useCryptoClient();
  const clientId = chat.client.profile.clientId;
  const fileManager = chat.fileManager;
  const [channel, setChannel] = useState<Channel | undefined>(chat.channel);
  const [targetName, setTargetName] = useState<string>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peerConnected, setPeerConnected] = useState(false);

  useEffect(() => {
    const channelChangedHandler = (e: ChatEvent<"ChannelChanged">) => {
      const { target } = e.detail.channel;
      setChannel(e.detail.channel);
      setTargetName(target.name || target.id);
      setPeerConnected(target.messageConnection !== undefined);

      if (window.matchMedia("(max-width: 48rem)").matches) {
        sidePages.set();
      }
    };

    const messagesUpdatedHandler = async (e: ChatEvent<"MessagesUpdated">) => {
      await Promise.all(
        e.detail.messages.map((m) => decryptChatMessage(cryptoClient, m)),
      );
      setMessages(e.detail.messages);
    };

    const messageAppendedHandler = async (e: ChatEvent<"MessageAppended">) => {
      const message = await decryptChatMessage(cryptoClient, e.detail.message);
      setMessages((messages) => [...messages, message]);
    };

    chat.on("ChannelChanged", channelChangedHandler);
    chat.on("MessagesUpdated", messagesUpdatedHandler);
    chat.on("MessageAppended", messageAppendedHandler);

    return () => {
      chat.off("ChannelChanged", channelChangedHandler);
      chat.off("MessagesUpdated", messagesUpdatedHandler);
      chat.off("MessageAppended", messageAppendedHandler);
    };
  }, [chat, sidePages, cryptoClient]);

  const stripHtmlRecursive = (parent: HTMLElement) => {
    const childNodes = Array.from(parent.childNodes);

    for (const childNode of childNodes) {
      const node = childNode as HTMLElement;

      switch (node.nodeName.toLowerCase()) {
        case "#text":
          break;

        case "p":
          node.removeAttribute("style");
          stripHtmlRecursive(node);
          break;

        case "div": {
          const p = document.createElement("p");
          p.innerHTML = node.innerHTML;
          stripHtmlRecursive(p);
          parent.replaceChild(p, node);
          break;
        }

        default:
          if (node.childNodes.length > 0) {
            stripHtmlRecursive(node);
          }
          node.replaceWith(node.innerText);
          break;
      }
    }

    const newChildNodes = Array.from(parent.childNodes);

    let prevTextNode: ChildNode | null = null;

    for (const childNode of newChildNodes) {
      if (childNode.nodeType === Node.TEXT_NODE) {
        if (prevTextNode) {
          const prevText = prevTextNode.nodeValue || "";
          prevTextNode.nodeValue = prevText + (childNode.nodeValue || "");
          parent.removeChild(childNode);
        } else {
          prevTextNode = childNode;
        }
      } else {
        prevTextNode = null;
      }
    }
  };

  const handleSendMessage = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!(e.key === "Enter" && !e.shiftKey)) {
      return;
    }
    e.preventDefault();
    const element = e.target as HTMLDivElement;
    const value = element.innerText;

    if (value !== "") {
      chat.sendTextMessage(value);
      element.innerText = "";
    }
  };

  const handlePasteContent = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const clipboardData = e.clipboardData;

    if (!clipboardData) {
      return;
    }

    const pastedData = clipboardData.getData("Text");
    if (pastedData === "") {
      e.preventDefault();
    }
  };

  const handleSelectFile = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = false;
    input.onchange = () => {
      if (!input.files || input.files.length === 0) return;

      const file = input.files[0];

      chat.sendFileMessage(file);
    };

    input.click();
  };

  const handleInputContent = (e: React.InputEvent<HTMLDivElement>) => {
    stripHtmlRecursive(e.currentTarget);
  };

  return (
    <div className={styles.chat}>
      {channel && (
        <>
          <div className={styles.header}>
            {peerConnected ? (
              <div
                className={styles.connection_state}
                data-label={m.chat_connection_p2p()}
              >
                <Repeat size={20} />
              </div>
            ) : (
              <div
                className={styles.connection_state}
                data-label={m.chat_connection_server_relay()}
              >
                <Globe size={20} />
              </div>
            )}

            <div className={styles.target}>{targetName}</div>
          </div>

          <div className={styles.main}>
            <div className={styles.messages}>
              {messages.map((message) => (
                <MessageComponent
                  key={message.content.id}
                  clientId={clientId}
                  channel={channel}
                  message={message}
                  fileManager={fileManager}
                />
              ))}
            </div>

            <div className={styles.input}>
              <div
                className={styles.input_text}
                role={"textbox"}
                tabIndex={0}
                aria-multiline="true"
                onKeyDown={handleSendMessage}
                onInput={handleInputContent}
                onPaste={handlePasteContent}
                spellCheck="false"
                contentEditable
              />

              {peerConnected && (
                <div className={styles.input_file} onClick={handleSelectFile}>
                  <FileText size={24} />
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
