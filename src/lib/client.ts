import * as m from "#/paraglide/messages";
import {
  type ChatMessage,
  createReceivedMessage,
  createUserInfoMessage,
  type UserInfo,
} from "#/types/messages/app";
import EventDispatcher from "#/utils/event-dispatcher";
import type Authorization from "./authorization";
import ClientProfile from "./client-profile";
import type CryptoClient from "./crypto";
import FileTransfer from "./file-transfer";
import PeerManager, {
  Channel,
  type PeerManagerEvent,
  User,
} from "./peer-manager";

export { User, Channel };

type EventDefinitions = {
  ChannelAppended: { client: Client; detail: { channel: Channel } };
  ChannelRemoved: { client: Client; detail: { channel: Channel } };
  ChannelStatusChanged: { client: Client; detail: { channel: Channel } };
  FocusChannelChanged: { client: Client; detail: { channel: Channel } };
  MessageAppended: {
    client: Client;
    detail: { channel: Channel; message: ChatMessage };
  };
};

export type ClientEvent<T extends keyof EventDefinitions> = EventDefinitions[T];

export default class Client extends EventDispatcher<EventDefinitions> {
  private clientProfile: ClientProfile;
  private peerManager: PeerManager;
  private currentFocusedChannel?: Channel;
  private channelsMap: Map<string, Channel>;
  public readonly fileTransfer: FileTransfer;
  public readonly crypto: CryptoClient;

  constructor(authorization: Authorization) {
    super();

    const channelsMap = new Map<string, Channel>();
    const clientProfile = new ClientProfile(authorization);
    const peerManager = new PeerManager(clientProfile, authorization);
    const fileTransfer = new FileTransfer(
      peerManager,
      authorization.crypto.newFileCryptor(),
    );

    const userInfoCache = new Map<string, UserInfo>();

    peerManager.on("UserAdded", async (e: PeerManagerEvent<"UserAdded">) => {
      var secretKey = !e.detail.publicKey
        ? ""
        : await authorization.crypto.exportEncrypedSecretKey(
            e.detail.publicKey,
          );
      const publicKey = authorization.crypto.PublicKey;

      const target = e.detail.user;

      const channelId = Channel.generateId(clientProfile.clientId, target.id);
      if (channelsMap.has(channelId)) return;

      const infoCache = userInfoCache.get(target.id);
      if (infoCache) {
        authorization.crypto.importSecretKey(target.id, infoCache.secretKey);
        target.setName(infoCache.name);
        userInfoCache.delete(target.id);
        secretKey = await authorization.crypto.exportEncrypedSecretKey(
          infoCache.publicKey,
        );
      }

      const channel: Channel = new Channel(clientProfile, target);
      channelsMap.set(channel.id, channel);

      const info = createUserInfoMessage(
        clientProfile.clientId,
        clientProfile.clientName,
        secretKey,
        publicKey,
      );
      peerManager.sendMessage(channel, info);

      this.emit("ChannelAppended", { client: this, detail: { channel } });
      if (!this.currentFocusedChannel) {
        this.setFocusChannel(channel.id);
      }
    });

    peerManager.on("UserConnected", (e: PeerManagerEvent<"UserConnected">) => {
      const { channelId } = e.detail;
      const channel = channelsMap.get(channelId);

      if (channel) {
        channel.target.setMessageConnection(e.detail.connection);
        channel.target.setState(User.ConnectionState.ONLINE);
        this.emit("ChannelStatusChanged", {
          client: this,
          detail: { channel },
        });
      }
    });

    peerManager.on(
      "UserFileConnected",
      (e: PeerManagerEvent<"UserFileConnected">) => {
        const { channelId, connection } = e.detail;
        const channel = channelsMap.get(channelId);

        if (channel) {
          fileTransfer.handleRequest(channel, connection);
        }
      },
    );

    peerManager.on(
      "MessageReceived",
      async (e: PeerManagerEvent<"MessageReceived">) => {
        const { message } = e.detail;
        const channel = channelsMap.get(message.channel_id);

        if (!channel) {
          if (message.content.type === "USER_INFO") {
            const userInfo = message.content;
            userInfoCache.set(message.sender_id, userInfo.content);
            return;
          }
          throw new Error(m.client_message_error_channel_not_found());
        }

        this.emit("MessageAppended", {
          client: this,
          detail: { channel, message },
        });

        switch (message.content.type) {
          case "TEXT":
          case "FILE": {
            channelsMap.delete(channel.id);
            channelsMap.set(channel.id, channel);
            const received = createReceivedMessage(message.id);
            peerManager.sendMessage(channel, received);
            break;
          }
          case "USER_INFO": {
            const info = message.content;

            if (info.content.secretKey) {
              const user = info.content;
              authorization.crypto.importSecretKey(user.id, user.secretKey);
            }

            channel.target.setName(info.content.name);
            this.emit("ChannelStatusChanged", {
              client: this,
              detail: { channel },
            });
            break;
          }
        }
      },
    );

    peerManager.on(
      "UserDisconnected",
      (e: PeerManagerEvent<"UserDisconnected">) => {
        const channel = channelsMap.get(e.detail.channelId);
        if (channel) {
          channel.target.setState(User.ConnectionState.OFFLINE);
          this.emit("ChannelStatusChanged", {
            client: this,
            detail: { channel },
          });
        }
      },
    );

    clientProfile.on("ClientNameChanged", (e) => {
      const id = clientProfile.clientId;
      const { name } = e.detail;
      const message = createUserInfoMessage(id, name);
      channelsMap.forEach((channel) => {
        peerManager.sendMessage(channel, message);
      });
    });

    this.channelsMap = channelsMap;
    this.clientProfile = clientProfile;
    this.peerManager = peerManager;
    this.fileTransfer = fileTransfer;
    this.crypto = authorization.crypto;
  }

  public get profile(): ClientProfile {
    return this.clientProfile;
  }

  public get peer(): PeerManager {
    return this.peerManager;
  }

  public get focusedChannel(): Channel | undefined {
    return this.currentFocusedChannel;
  }

  public setFocusChannel(channelID: string): void {
    const channel = this.channelsMap.get(channelID);

    if (channel) {
      this.currentFocusedChannel = channel;
      this.emit("FocusChannelChanged", { client: this, detail: { channel } });
    }
  }

  public get channels(): Channel[] {
    return Array.from(this.channelsMap.values());
  }
}
