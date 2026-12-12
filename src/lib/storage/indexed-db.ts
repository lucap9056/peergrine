import type { ChatMessage } from "#/types/messages/app";
import type { FileChunk, FileInfo } from "#/types/messages/file";
import type { FileCryptor } from "../crypto";

type State = "INITIAL" | "READY" | "CLEARED";

interface StorageMessage extends ChatMessage {
  clientId: string;
}

interface StorageFileChunk extends FileChunk {
  clientId: string;
}

class DBChatStorage {
  public static forceUpdateOnNext = () => {
    cookieStore.set({
      name: "indexedDBRebuild",
      value: "true",
      path: "/",
      sameSite: "strict",
    });
  };

  public static readonly NAME = "IndexedDB";
  public readonly NAME = DBChatStorage.NAME;

  public static DB_NAME = "Peergrine";
  public static STORE_NAMES = {
    MESSAGE: "PeergrineChatStore",
    FILE_CHUNK: "PeergrineFileChunkStore",
  } as const;

  public static STATUS = {
    INITIAL: "INITIAL",
    READY: "READY",
    CLEARED: "CLEARED",
  } as const;

  public static INDEXES = {
    MESSAGE_TIMESTAMP: "MessageTimestampIndex",
    MESSAGE_CHANNEL: "MessageChannelIndex",
    FILE_CLIENT: "FileClientIndex",
    FILE_INDEX: "FileIndex",
  } as const;

  public static STORE_LOSE_ERROR = new Error("storeLose");
  private storeState: State = DBChatStorage.STATUS.INITIAL;

  private db?: IDBDatabase;
  private clientId: string;

  public static New = (clientId: string): Promise<DBChatStorage> =>
    new Promise((resolve, reject) => {
      const storage = new DBChatStorage(clientId);

      const forceUpdate = document.cookie.includes("indexedDBRebuild=true");
      cookieStore.delete({
        name: "indexedDBRebuild",
        path: "/",
      });

      storage
        .initDatabase(forceUpdate)
        .then(() => {
          resolve(storage);
        })
        .catch(reject);
    });

  constructor(clientId: string) {
    this.clientId = clientId;
  }

  private initDatabase(forceUpdate: boolean = false): Promise<void> {
    return new Promise((resolve, reject) => {
      if (forceUpdate) {
        console.log("Force update database");
      }
      const version = forceUpdate ? Date.now() : undefined;
      const request = indexedDB.open(DBChatStorage.DB_NAME, version);

      request.onupgradeneeded = (e) => {
        const req = e.target as IDBRequest;
        try {
          this.rebuildDatabase(req.result);
        } catch (err) {
          if (req.transaction) {
            req.transaction.abort();
          }
          reject(err);
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        const stores = [
          DBChatStorage.STORE_NAMES.MESSAGE,
          DBChatStorage.STORE_NAMES.FILE_CHUNK,
        ];

        for (const storeName of stores) {
          if (!db.objectStoreNames.contains(storeName)) {
            reject(DBChatStorage.STORE_LOSE_ERROR);
            return;
          }
        }

        this.db = db;
        this.storeState = DBChatStorage.STATUS.READY;
        resolve();
      };

      request.onerror = () => reject(request.error);
    });
  }

  public rebuildDatabase(db: IDBDatabase): void {
    console.log("Rebuilding database");
    const stores = [
      DBChatStorage.STORE_NAMES.MESSAGE,
      DBChatStorage.STORE_NAMES.FILE_CHUNK,
    ];

    stores.forEach((storeName) => {
      if (db.objectStoreNames.contains(storeName)) {
        db.deleteObjectStore(storeName);
      }
    });

    const chatStore = db.createObjectStore(DBChatStorage.STORE_NAMES.MESSAGE, {
      keyPath: "id",
    });
    chatStore.createIndex(
      DBChatStorage.INDEXES.MESSAGE_TIMESTAMP,
      "timestamp",
      { unique: false },
    );
    chatStore.createIndex(
      DBChatStorage.INDEXES.MESSAGE_CHANNEL,
      ["clientId", "channel_id"],
      {
        unique: false,
      },
    );

    const fileStore = db.createObjectStore(
      DBChatStorage.STORE_NAMES.FILE_CHUNK,
      { keyPath: "id" },
    );
    fileStore.createIndex(DBChatStorage.INDEXES.FILE_CLIENT, ["clientId"], {
      unique: false,
    });
    fileStore.createIndex(
      DBChatStorage.INDEXES.FILE_INDEX,
      ["file_id", "index"],
      { unique: false },
    );
  }

  public async appendMessage(chatMessage: ChatMessage): Promise<void> {
    const db = this.db;
    const clientId = this.clientId;

    return new Promise((resolve, reject) => {
      if (!db) {
        reject(new Error("storage_indexeddb_error_not_initialized"));
        return;
      }

      const transaction = db.transaction(
        [DBChatStorage.STORE_NAMES.MESSAGE],
        "readwrite",
      );

      switch (chatMessage.content.type) {
        case "TEXT":
        case "FILE": {
          const message: StorageMessage = { ...chatMessage, clientId };
          const store = transaction.objectStore(
            DBChatStorage.STORE_NAMES.MESSAGE,
          );
          const req = store.put(message);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
          break;
        }
      }
    });
  }

  public getMessagesForChannel(channelId: string): Promise<ChatMessage[]> {
    const { clientId, db } = this;

    return new Promise((resolve, reject) => {
      if (!db) {
        reject(new Error("storage_indexeddb_error_not_initialized"));
        return;
      }

      const transaction = db.transaction(
        [DBChatStorage.STORE_NAMES.MESSAGE],
        "readonly",
      );
      const store = transaction.objectStore(DBChatStorage.STORE_NAMES.MESSAGE);
      const index = store.index(DBChatStorage.INDEXES.MESSAGE_CHANNEL);
      const range = IDBKeyRange.only([clientId, channelId]);

      const messages: ChatMessage[] = [];

      const cursorRequest = index.openCursor(range);
      cursorRequest.onsuccess = (e) => {
        const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          messages.push(cursor.value);
          cursor.continue();
        } else {
          messages.sort((a, b) => a.content.timestamp - b.content.timestamp);
          resolve(messages);
        }
      };
    });
  }

  public appendFileChunk(chunk: FileChunk): Promise<void> {
    const { db, clientId } = this;

    const data: StorageFileChunk = { ...chunk, clientId };

    return new Promise((resolve, reject) => {
      if (!db) {
        reject(new Error("storage_indexeddb_error_not_initialized"));
        return;
      }

      const transaction = db.transaction(
        [DBChatStorage.STORE_NAMES.FILE_CHUNK],
        "readwrite",
      );

      const store = transaction.objectStore(
        DBChatStorage.STORE_NAMES.FILE_CHUNK,
      );
      const req = store.add(data);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public getFileChunkCount(fileId: string): Promise<number> {
    const { db } = this;
    return new Promise((resolve, reject) => {
      if (!db) {
        reject(new Error("storage_indexeddb_error_not_initialized"));
        return;
      }

      const transaction = db.transaction(
        DBChatStorage.STORE_NAMES.FILE_CHUNK,
        "readonly",
      );
      const store = transaction.objectStore(
        DBChatStorage.STORE_NAMES.FILE_CHUNK,
      );
      const index = store.index(DBChatStorage.INDEXES.FILE_INDEX);
      const range = IDBKeyRange.bound(
        [fileId, 0],
        [fileId, Number.MAX_SAFE_INTEGER],
      );

      const req = index.count(range);
      req.onsuccess = () => {
        resolve(req.result);
      };

      req.onerror = () => {
        reject(req.error);
      };
    });
  }

  public downloadFileFromStorage(
    fileCryptor: FileCryptor,
    fileInfo: FileInfo,
  ): Promise<void> {
    const { db } = this;
    const { id, name } = fileInfo;

    return new Promise((resolve, reject) => {
      if (!db) {
        reject(new Error("storage_indexeddb_error_not_initialized"));
        return;
      }

      const stream = new ReadableStream({
        start(controller) {
          const transaction = db.transaction(
            DBChatStorage.STORE_NAMES.FILE_CHUNK,
            "readonly",
          );
          const store = transaction.objectStore(
            DBChatStorage.STORE_NAMES.FILE_CHUNK,
          );
          const index = store.index(DBChatStorage.INDEXES.FILE_INDEX);
          const range = IDBKeyRange.bound(
            [id, 0],
            [id, Number.MAX_SAFE_INTEGER],
          );
          const cursorRequest = index.openCursor(range);

          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;

            if (cursor) {
              const { chunk_data } = cursor.value as FileChunk;
              controller.enqueue(chunk_data);
              cursor.continue();
            } else {
              controller.close();
            }
          };

          cursorRequest.onerror = (e) => {
            controller.error(e);
          };
        },
      });

      const decryptTransform = new TransformStream({
        async transform(chunk: string, controller) {
          try {
            const bytes = await fileCryptor.decryptBlob(chunk);
            controller.enqueue(new Uint8Array(bytes));
          } catch (e) {
            controller.error(e);
          }
        },
      });

      const decryptedStream = stream.pipeThrough(decryptTransform);

      new Response(decryptedStream)
        .blob()
        .then((fileBlob) => {
          const url = URL.createObjectURL(fileBlob);

          const a = document.createElement("a");
          a.href = url;
          a.download = name;
          a.style.display = "none";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          URL.revokeObjectURL(url);
          resolve();
        })
        .catch(reject);
    });
  }

  public clearFile(fileId: string): Promise<void> {
    const { db } = this;
    return new Promise((resolve, reject) => {
      if (!db) {
        reject(new Error("storage_indexeddb_error_not_initialized"));
        return;
      }

      const transaction = db.transaction(
        DBChatStorage.STORE_NAMES.FILE_CHUNK,
        "readwrite",
      );
      const store = transaction.objectStore(
        DBChatStorage.STORE_NAMES.FILE_CHUNK,
      );
      const index = store.index(DBChatStorage.INDEXES.FILE_INDEX);
      const range = IDBKeyRange.bound(
        [fileId, 0],
        [fileId, Number.MAX_SAFE_INTEGER],
      );
      const cursorRequest = index.openCursor(range);
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        } else {
          resolve();
        }
      };

      cursorRequest.onerror = () => reject(cursorRequest.error);
    });
  }

  public async clearClientData(): Promise<void> {
    const { db, clientId } = this;

    if (!db) {
      throw new Error("storage_indexeddb_error_not_initialized");
    }

    const transaction = db.transaction(
      [DBChatStorage.STORE_NAMES.MESSAGE, DBChatStorage.STORE_NAMES.FILE_CHUNK],
      "readwrite",
    );

    const clearMessage: Promise<void> = new Promise((resolve, reject) => {
      const messageStore = transaction.objectStore(
        DBChatStorage.STORE_NAMES.MESSAGE,
      );
      const messageIndex = messageStore.index(
        DBChatStorage.INDEXES.MESSAGE_CHANNEL,
      );
      const messageRange = IDBKeyRange.only([clientId]);
      const messageCursorRequest = messageIndex.openCursor(messageRange);

      messageCursorRequest.onsuccess = () => {
        const cursor = messageCursorRequest.result;

        if (cursor) {
          messageStore.delete(cursor.primaryKey);
        } else {
          resolve();
        }
      };

      messageCursorRequest.onerror = () => reject(messageCursorRequest.error);
    });

    const clearFile: Promise<void> = new Promise((resolve, reject) => {
      const fileStore = transaction.objectStore(
        DBChatStorage.STORE_NAMES.FILE_CHUNK,
      );
      const fileIndex = fileStore.index(DBChatStorage.INDEXES.FILE_CLIENT);
      const fileRange = IDBKeyRange.only([clientId]);
      const fileCursorRequest = fileIndex.openCursor(fileRange);

      fileCursorRequest.onsuccess = () => {
        const cursor = fileCursorRequest.result;

        if (cursor) {
          fileStore.delete(cursor.primaryKey);
        } else {
          resolve();
        }
      };

      fileCursorRequest.onerror = () => reject(fileCursorRequest.error);
    });

    await Promise.all([clearMessage, clearFile]);
  }

  public clearAllData(): Promise<void> {
    const { db } = this;

    if (!db) {
      throw new Error("storage_indexeddb_error_not_initialized");
    }

    db.close();

    return new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DBChatStorage.DB_NAME);
      req.onsuccess = () => {
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  }

  public get state(): State {
    return this.storeState;
  }
}

export type { FileInfo, FileChunk };

export default DBChatStorage;
