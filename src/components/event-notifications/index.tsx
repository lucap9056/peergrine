import { FileText, MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { type Loading, useLoader } from "#/components/global/loader";
import { useNotifications } from "#/components/global/notifications";
import type Client from "#/lib/client";
import type { ClientEvent } from "#/lib/client";
import { useClient } from "#/lib/client-context";
import type { FileTransferEvent } from "#/lib/file-transfer";
import { formatFileSize } from "#/lib/file-transfer/manager";
import type { Channel, PeerManagerEvent } from "#/lib/peer-manager";
import * as m from "#/paraglide/messages.js";
import type { FileMessage, TextMessage } from "#/types/messages/app";
import { Message, MessageButton } from "#/utils/message";
import styles from "./style.module.scss";

const createNewMessageNotification = (
  client: Client,
  channel: Channel,
  message: TextMessage | FileMessage,
): Message => {
  const handleClickMessage = (notification: Message) => {
    client.setFocusChannel(channel.id);
    notification.remove();
  };

  const sender = channel.target;

  const text =
    message.type === "TEXT"
      ? message.content.text
      : `${message.content.name}(${formatFileSize(message.content.size)})`;

  const notification = new Message({
    type: Message.Type.ALERT,
    content: (
      <div
        className={styles.notification_new_message}
        onClick={() => handleClickMessage(notification)}
      >
        <MessageSquare
          className={styles.notification_new_message_icon}
          size={20}
        />
        <div className={styles.notification_new_message_content}>
          <div className={styles.notification_new_message_sender}>
            {sender.name}
          </div>
          <div className={styles.notification_new_message_text}>{text}</div>
        </div>
      </div>
    ),
  });

  return notification;
};

const EventNotifications = () => {
  const notifications = useNotifications();
  const client = useClient();
  const loader = useLoader();
  const { fileTransfer } = client;

  useEffect(() => {
    const channelAppendedHandler = (e: ClientEvent<"ChannelAppended">) => {
      const { name } = e.detail.channel.target;

      const content = m.notification_new_channel({ name });

      notifications.append(new Message({ type: Message.Type.NORMAL, content }));
    };

    const messageAppendedHandler = (e: ClientEvent<"MessageAppended">) => {
      const focusedChannel = e.client.focusedChannel;
      const message = e.detail.message.content;
      const channel = e.detail.channel;

      if (focusedChannel && channel.id === focusedChannel.id) return;

      switch (message.type) {
        case "TEXT":
        case "FILE": {
          const notification = createNewMessageNotification(
            e.client,
            channel,
            message,
          );
          notifications.append(notification);
          return;
        }
      }
    };

    const userConnectedHandler = (e: PeerManagerEvent<"UserConnected">) => {
      const channel = client.channels.find((c) => c.id === e.detail.channelId);
      if (channel) {
        const { name } = channel.target;
        const content = m.notification_user_connected({ name });
        notifications.append(
          new Message({ type: Message.Type.NORMAL, content }),
        );
      }
    };

    const userDisconnectedHandler = (
      e: PeerManagerEvent<"UserDisconnected">,
    ) => {
      const channel = client.channels.find((c) => c.id === e.detail.channelId);
      if (channel) {
        const { name } = channel.target;
        const content = m.notification_user_disconnected({ name });
        notifications.append(
          new Message({ type: Message.Type.NORMAL, content }),
        );
      }
    };

    const fileTransferRequestReceivedHandler = ({
      fileTransfer,
      detail,
    }: FileTransferEvent<"TransferRequestReceived">) => {
      const { fileManager } = fileTransfer;
      const { channel, fileInfo } = detail.request;

      const deny = new MessageButton(m.notification_file_transfer_deny());
      deny.on("Clicked", () => {
        fileTransfer.denyRequest(fileInfo.id);
      });

      const allow = new MessageButton(m.notification_file_transfer_allow());
      allow.on("Clicked", () => {
        fileTransfer.allowRequest(fileInfo.id);
        fileManager.DisplayFile(fileInfo.id);
      });

      notifications.append(
        new Message({
          type: Message.Type.ALERT,
          content: (
            <div className={styles.notification_file_request}>
              <FileText
                className={styles.notification_file_request_icon}
                size={24}
              />

              <div className={styles.notification_file_request_content}>
                <div className={styles.notification_file_request_sender}>
                  {channel.target.name}
                </div>
                <div className={styles.notification_file_request_name}>
                  {fileInfo.name}
                </div>
                <div className={styles.notification_file_request_size}>
                  {formatFileSize(fileInfo.size)}
                </div>
              </div>
            </div>
          ),
          buttons: [deny, allow],
        }),
      );
    };

    client.on("ChannelAppended", channelAppendedHandler);
    client.on("MessageAppended", messageAppendedHandler);
    client.peer.on("UserConnected", userConnectedHandler);
    client.peer.on("UserDisconnected", userDisconnectedHandler);

    fileTransfer.on(
      "TransferRequestReceived",
      fileTransferRequestReceivedHandler,
    );

    return () => {
      client.off("ChannelAppended", channelAppendedHandler);
      client.off("MessageAppended", messageAppendedHandler);
      client.peer.off("UserConnected", userConnectedHandler);
      client.peer.off("UserDisconnected", userDisconnectedHandler);

      fileTransfer.off(
        "TransferRequestReceived",
        fileTransferRequestReceivedHandler,
      );
    };
  }, [client, fileTransfer, notifications]);

  // Connection management
  const [connLoading, setConnLoading] = useState<Loading>();
  const [retryInterval, setRetryInterval] = useState(3000);

  useEffect(() => {
    const ConnectedHandler = () => {
      setRetryInterval(3000);
      if (connLoading) {
        connLoading.remove();
        setConnLoading(undefined);
      }
    };

    const DisconnectedHandler = () => {
      if (!connLoading) {
        setConnLoading(loader.append());
      }

      setTimeout(() => {
        client.peer.reconnect();
        setRetryInterval((prevInterval) => Math.min(prevInterval * 2, 60000));
      }, retryInterval);
    };

    client.peer.on("Readied", ConnectedHandler);
    client.peer.on("Disconnected", DisconnectedHandler);
    client.peer.on("ReconnectFailed", DisconnectedHandler);

    return () => {
      client.peer.off("Readied", ConnectedHandler);
      client.peer.off("Disconnected", DisconnectedHandler);
      client.peer.off("ReconnectFailed", DisconnectedHandler);
    };
  }, [client, loader, connLoading, retryInterval]);

  // File transfer loading management
  const [fileLoading, setFileLoading] = useState<Loading>();

  useEffect(() => {
    if (fileLoading) {
      const removeLoading = () => {
        fileLoading.remove();
        setFileLoading(undefined);
      };

      fileTransfer.on("TransferRequestSended", removeLoading);
      fileTransfer.on("TransferStarted", removeLoading);
      fileTransfer.on("TransferDenied", removeLoading);
      fileTransfer.on("TransferCancelled", removeLoading);
      return () => {
        fileTransfer.off("TransferRequestSended", removeLoading);
        fileTransfer.off("TransferStarted", removeLoading);
        fileTransfer.off("TransferDenied", removeLoading);
        fileTransfer.off("TransferCancelled", removeLoading);
      };
    }

    const appendLoading = () => {
      setFileLoading(loader.append());
    };

    fileTransfer.on("TransferRequestSended", appendLoading);
    return () => {
      fileTransfer.off("TransferRequestSended", appendLoading);
    };
  }, [fileTransfer, loader, fileLoading]);

  return null;
};

export default EventNotifications;
