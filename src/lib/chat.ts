import {
  type ChatMessage,
  createFileMessage,
  createTextMessage,
} from "#/types/messages/app";
import EventDispatcher from "#/utils/event-dispatcher";
import type Client from "./client";
import type { Channel, ClientEvent } from "./client";
import type CryptoClient from "./crypto";
import type FileManager from "./file-transfer/manager";
import IndexedChatStorage from "./storage/indexed-db";
import MemoryChatStorage from "./storage/memory";

interface ChatStorage {
  NAME: string;
  appendMessage: (message: ChatMessage) => Promise<void>;
  getMessagesForChannel: (connId: string) => Promise<ChatMessage[]>;
}

type ChatStoragesName = ChatStorage["NAME"];

type EventDefinitions = {
  ChatStorageChanged: { detail: { storageName: string } };
  ChatStorageAppended: { detail: { storageName: string } };
  ChatStorageRemoved: { detail: { storageName: string } };
  ChannelChanged: { detail: { channel: Channel } };
  MessagesUpdated: { detail: { messages: ChatMessage[] } };
  MessageAppended: { detail: { message: ChatMessage } };
  ErrorOccurred: { detail: { message: string; error: Error } };
};

export type ChatEvent<T extends keyof EventDefinitions> = EventDefinitions[T];

export default class Chat extends EventDispatcher<EventDefinitions> {
  public readonly client: Client;
  public readonly fileManager: FileManager;
  private cryptoClient: CryptoClient;
  private storages: Map<ChatStorage["NAME"], ChatStorage> = new Map();
  private storage: ChatStorage;
  private focusedChannel?: Channel;

  constructor(client: Client, cryptoClient: CryptoClient) {
    super();

    this.client = client;
    const fileManager = client.fileTransfer.fileManager;
    this.cryptoClient = cryptoClient;

    const simpleStorage = new MemoryChatStorage();
    this.storages.set(MemoryChatStorage.NAME, simpleStorage);
    this.storage = simpleStorage;
    fileManager.appendFileStorage(simpleStorage);

    this.fileManager = fileManager;

    client.on("FocusChannelChanged", (e) => this.handleFocusChannelChanged(e));
    client.on("ChannelStatusChanged", (e) =>
      this.handleChannelStatusChanged(e),
    );
    client.on("MessageAppended", (e) => this.handleMessageAppended(e));

    IndexedChatStorage.New(client.profile.clientId)
      .then((indexedChatStorage) => {
        const storageName = IndexedChatStorage.NAME;
        this.storages.set(storageName, indexedChatStorage);
        this.emit("ChatStorageAppended", { detail: { storageName } });
        fileManager.appendFileStorage(indexedChatStorage);
      })
      .catch((err) => {
        this.handleError("", err);
      });
  }

  private handleFocusChannelChanged(e: ClientEvent<"FocusChannelChanged">) {
    const { channel } = e.detail;
    this.focusedChannel = channel;
    this.emit("ChannelChanged", { detail: { channel } });

    this.storage.getMessagesForChannel(channel.id).then((messages) => {
      this.emit("MessagesUpdated", { detail: { messages } });
    });
  }

  private handleChannelStatusChanged(e: ClientEvent<"ChannelStatusChanged">) {
    const { channel } = e.detail;
    if (this.focusedChannel && this.focusedChannel.id === channel.id) {
      this.emit("ChannelChanged", { detail: { channel } });
    }
  }

  private handleMessageAppended(e: ClientEvent<"MessageAppended">) {
    const { storage, focusedChannel, fileManager } = this;
    const { channel, message } = e.detail;

    switch (message.content.type) {
      case "TEXT":
      case "FILE": {
        storage.appendMessage(message);

        if (focusedChannel && focusedChannel.id === channel.id) {
          this.emit("MessageAppended", { detail: { message } });
        }

        if (message.content.type === "FILE") {
          const file = message.content;
          fileManager.appendFileInfo(channel, file.content);
        }
        break;
      }
    }
  }

  public async sendTextMessage(content: string): Promise<void> {
    const { client, focusedChannel, storage, cryptoClient } = this;

    if (focusedChannel) {
      const [toSelf, toTarget] = await Promise.all([
        cryptoClient.encryptText(client.profile.clientId, content),
        cryptoClient.encryptText(focusedChannel.target.id, content),
      ]);

      const textMessage = createTextMessage(toTarget);
      const message = client.peer.sendMessage(focusedChannel, textMessage);
      message.content.content.text = toSelf;
      storage.appendMessage(message);
      this.emit("MessageAppended", { detail: { message } });
    }
  }

  public async sendFileMessage(file: File): Promise<void> {
    const { client, focusedChannel, storage, fileManager, cryptoClient } = this;

    if (focusedChannel) {
      if (!focusedChannel.target.messageConnection) {
        throw new Error("chat_connection_error_p2p_missing");
      }

      const [toSelf, toTarget] = await Promise.all([
        cryptoClient.encryptText(client.profile.clientId, file.name),
        cryptoClient.encryptText(focusedChannel.target.id, file.name),
      ]);

      const fileInfo = fileManager.appendFile(focusedChannel, file);
      fileInfo.name = toTarget;
      const fileMessage = createFileMessage(fileInfo);
      const message = client.peer.sendMessage(focusedChannel, fileMessage);
      message.content.content.name = toSelf;
      storage.appendMessage(message);
      this.emit("MessageAppended", { detail: { message } });
    }
  }

  public getChatStorage(name: ChatStoragesName): ChatStorage | undefined {
    return this.storages.get(name);
  }

  public get chatStorageNames(): string[] {
    return Array.from(this.storages.keys());
  }

  public get chatStorageName(): string {
    return this.storage.NAME;
  }

  public setChatStorage(name: ChatStoragesName): void {
    const storage = this.storages.get(name);
    if (!storage) {
      throw new Error("chat_storage_error_not_exist");
    }
    this.storage = storage;
    this.emit("ChatStorageChanged", { detail: { storageName: storage.NAME } });
  }

  public removeChatStorage(name: ChatStoragesName): void {
    if (!this.storages.has(name)) {
      throw new Error("chat_storage_error_not_exist");
    }

    if (name === MemoryChatStorage.NAME) {
      throw new Error("chat_storage_error_memory_remove");
    }

    this.storages.delete(name);

    if (this.storage.NAME === name) {
      const storages = Array.from(this.storages.values());
      if (storages.length > 0) {
        const storage = storages[0];
        this.storage = storage;
        this.emit("ChatStorageChanged", {
          detail: { storageName: storage.NAME },
        });
      }
    }

    this.emit("ChatStorageRemoved", { detail: { storageName: name } });
  }

  public get channel(): Channel | undefined {
    return this.focusedChannel;
  }

  private handleError(message: string, rawError: unknown): void {
    let error: Error;

    if (rawError instanceof Error) {
      error = rawError;
    } else if (typeof rawError === "string") {
      error = new Error(rawError);
    } else if (typeof rawError === "object") {
      error = new Error(JSON.stringify(rawError));
    } else {
      error = new Error(String(rawError));
    }

    this.emit("ErrorOccurred", { detail: { message, error } });
  }
}
