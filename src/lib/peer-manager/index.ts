import Peer, { type DataConnection, type PeerOptions } from "peerjs";
import {
  createConnectionCode,
  fetchUserUsingCode,
  removeConnectionCode,
} from "#/functions/connection";
import type Authorization from "#/lib/authorization";
import type ClientProfile from "#/lib/client-profile";
import type { ConnectionCodeDetail } from "#/types/connection";
import type { PeerResponse } from "#/types/messages";
import type { ChatMessage, Message } from "#/types/messages/app";
import { createChatMessage, isChatMessage } from "#/types/messages/app";
import EventDispatcher from "#/utils/event-dispatcher";
import Channel from "./channel";
import ConnectionCode, { type ConnectionCodeEvent } from "./connection-code";
import User, {
  type FileConnectionMetadata,
  type FileDataConnection,
} from "./user";

enum CONNECTION_LABEL {
  MESSAGE = "message",
  FILE = "file",
}

export {
  ConnectionCode,
  type ConnectionCodeEvent,
  User,
  Channel,
  type FileDataConnection,
  type FileConnectionMetadata,
};

type EventDefinitions = {
  Readied: { detail: { peer: Peer } };
  MessageReceived: { detail: { message: ChatMessage } };
  UserConnected: { detail: { channelId: string; connection: DataConnection } };
  UserDisconnected: { detail: { channelId: string } };
  UserFileConnected: {
    detail: { channelId: string; connection: FileDataConnection };
  };
  UserFileDisconnected: { detail: { channelId: string; fileId: string } };
  UserAdded: { detail: { user: User, publicKey?: string } };
  ErrorOccurred: { detail: { message: string; error: Error } };
  ConnectionCodeCreated: { detail: { code: ConnectionCode } };
  Disconnected: undefined;
  ReconnectFailed: undefined;
};
export type PeerManagerEvent<T extends keyof EventDefinitions> =
  EventDefinitions[T];

export default class PeerManager extends EventDispatcher<EventDefinitions> {
  private peer: Peer;
  private profile: ClientProfile;
  private auth: Authorization;
  private connCode?: ConnectionCode;
  private connections: Map<string, DataConnection> = new Map();

  constructor(profile: ClientProfile, authorization: Authorization) {
    super();

    const port =
      location.protocol === "http:"
        ? parseInt(location.port, 10) || 80
        : parseInt(location.port, 10) || 443;

    const basePath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");

    const options: PeerOptions = {
      host: location.hostname,
      path: `${basePath}/api`,
      port,
      token: authorization.sessionKey,
      config: {
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
          { urls: "stun:stun2.l.google.com:19302" },
        ],
      },
    };

    const peer = new Peer(authorization.userID, options);

    peer.on("error", (err) => {
      console.error("PeerJS Error:", err.type, err);
      this.emit("ErrorOccurred", {
        detail: { message: `peer_error_${err.type}`, error: err },
      });
    });

    peer.on("connection", (connection) => {
      switch (connection.label) {
        case CONNECTION_LABEL.MESSAGE: {
          this.messageConnectionHandler(connection);
          break;
        }
        case CONNECTION_LABEL.FILE: {
          this.fileConnectionHandler(connection);
          break;
        }
      }
    });

    peer.on("open", () => {
      this.emit("Readied", { detail: { peer } });
    });

    peer.socket.on("message", (message: PeerResponse) => {
      switch (message.type) {
        case "OFFER": {
          const user = new User(message.src);
          this.emit("UserAdded", { detail: { user } });
          return;
        }
        case "ANSWER": {
          const user = new User(message.src);
          this.emit("UserAdded", { detail: { user } });
          return;
        }
        case "EXPIRE":
          return;
        case "FAILED":
          return;
        case "CHAT_MESSAGE": {
          this.emit("MessageReceived", { detail: { message } });
          return;
        }
      }

      switch (message.type) {
        case "OPEN":
        case "HEARTBEAT":
        case "CANDIDATE":
          return;
        default:
          console.log(message);
      }
    });

    peer.on("disconnected", () => {
      this.emit("Disconnected", undefined);
    });

    this.peer = peer;
    this.profile = profile;
    this.auth = authorization;
  }

  private messageConnectionHandler(connection: DataConnection) {
    const { profile } = this;

    connection.addListener("error", (err) => {
      console.log(err);
    });

    connection.addListener("open", () => {
      const targetId = connection.peer;
      this.connections.set(targetId, connection);

      const clientId = profile.clientId;
      const channelId = Channel.generateId(clientId, targetId);

      this.emit("UserConnected", { detail: { channelId, connection } });
    });

    connection.addListener("data", (message) => {
      if (isChatMessage(message)) {
        this.emit("MessageReceived", { detail: { message } });
      }
    });

    connection.addListener("close", () => {
      const targetId = connection.peer;
      const channelId = Channel.generateId(profile.clientId, targetId);
      this.emit("UserDisconnected", { detail: { channelId } });
    });
  }

  private fileConnectionHandler(connection: DataConnection) {
    const fileId: string | undefined = connection.metadata.fileId;
    if (!fileId) return;

    const { profile } = this;

    connection.addListener("open", () => {
      const targetId = connection.peer;
      const channelId = Channel.generateId(profile.clientId, targetId);

      this.emit("UserFileConnected", { detail: { channelId, connection } });
    });
  }

  public sendMessage<K extends Message>(
    channel: Channel,
    content: K,
  ): ChatMessage<K> {
    const channelId = channel.id;
    const senderId = this.profile.clientId;
    const targetId = channel.target.id;
    const message = createChatMessage(channelId, senderId, targetId, content);
    const connection = this.connections.get(targetId);
    if (connection?.open) {
      connection.send(message);
    } else {
      switch (message.content.type) {
        case "FILE": {
          break;
        }
        default: {
          this.peer.socket.send(message);
        }
      }
    }

    return message;
  }

  public get connectionCode(): ConnectionCode | undefined {
    return this.connCode;
  }

  public async createConnectionCode(): Promise<void> {
    const token = this.auth.accessToken;
    const publicKey = this.auth.crypto.PublicKey;

    const result = await createConnectionCode({ data: { token, publicKey } });
    this.connectionCodeHandler(result);
  }

  public async removeConnectionCode(): Promise<void> {
    const { connCode } = this;
    const { accessToken } = this.auth;

    if (connCode) {
      connCode.remove();
      delete this.connCode;

      await removeConnectionCode({
        data: { token: accessToken, code: connCode.code },
      });
    }
  }

  public connectionCodeHandler(detail: ConnectionCodeDetail): void {
    const code = new ConnectionCode(detail);
    this.connCode = code;
    this.emit("ConnectionCodeCreated", { detail: { code } });
  }

  public async connectUsingCode(code: string): Promise<void> {
    if (this.connCode && this.connCode.code === code) {
      throw new Error("connection_code_invalid");
    }

    const { accessToken } = this.auth;

    const res = await fetchUserUsingCode({
      data: { token: accessToken, code },
    });

    if (res.userId === this.peer.id) {
      throw new Error("connection_code_invalid");
    }

    const user = new User(res.userId);
    const publicKey = res.publicKey;
    this.emit("UserAdded", { detail: { user, publicKey } });

    const connection = this.peer.connect(res.userId, {
      label: CONNECTION_LABEL.MESSAGE,
      reliable: true,
    });

    this.messageConnectionHandler(connection);
  }

  public createFileConnection(
    target: User,
    metadata: FileConnectionMetadata,
  ): FileDataConnection {
    return this.peer.connect(target.id, {
      label: "file",
      metadata,
      reliable: true,
    });
  }

  public async reconnect(): Promise<void> {
    const { peer, auth } = this;
    try {
      const sessionKey = await auth.newSessionKey;
      peer.options.token = sessionKey;
      peer.reconnect();
    } catch {
      this.emit("ReconnectFailed", undefined);
    }
  }

  public disconnect(): void {
    this.peer.disconnect();
  }
}
