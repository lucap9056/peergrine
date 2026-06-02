import DOMPurify from "dompurify";
import { FileText } from "lucide-react";
import { marked } from "marked";
import type React from "react";
import type { Channel } from "#/lib/client";
import type FileManager from "#/lib/file-transfer/manager";
import { formatFileSize } from "#/lib/file-transfer/manager";
import type { ChatMessage, Message } from "#/types/messages/app";

import styles from "./style.module.scss";

import "github-markdown-css/github-markdown.css";

interface Props {
  clientId: string;
  channel: Channel;
  message: ChatMessage;
  fileManager: FileManager;
}

interface MessageContentProps {
  channel: Channel;
  message: Message;
  fileManager: FileManager;
}

const MessageComponent: React.FC<Props> = ({
  clientId,
  channel,
  message,
  fileManager,
}) => {
  const own = message.sender_id === clientId;
  const target_received = true;

  return (
    <div
      className={styles.message}
      data-type={message.content.type}
      data-own={own}
      data-target_received={target_received}
    >
      <MessageContent
        channel={channel}
        message={message.content}
        fileManager={fileManager}
      />
    </div>
  );
};

const MessageContent: React.FC<MessageContentProps> = ({
  message,
  fileManager,
}) => {
  switch (message.type) {
    case "TEXT": {
      const content = marked.parse(message.content.text, {
        async: false,
        gfm: true,
      }) as string;
      const html = DOMPurify.sanitize(content);
      return (
        <span
          className={`${styles.text} markdown-body`}
          dangerouslySetInnerHTML={{ __html: html }}
        ></span>
      );
    }
    case "FILE": {
      const HandleClickFile = () => {
        fileManager.DisplayFile(message.content.id);
      };

      return (
        <div className={styles.file} onClick={HandleClickFile}>
          <div className={styles.file_icon}>
            <FileText size={48} />
          </div>

          <div className={styles.file_info}>
            <div className={styles.file_name}>{message.content.name}</div>

            <div className={styles.file_size}>
              {formatFileSize(message.content.size)}
            </div>
          </div>
        </div>
      );
    }
  }

  return null;
};

export default MessageComponent;
