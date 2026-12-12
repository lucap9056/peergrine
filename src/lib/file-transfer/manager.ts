import type { FileCryptor } from "#/lib/crypto";
import type { Channel } from "#/lib/peer-manager";
import { type FileChunk, FileInfo } from "#/types/messages/file";
import EventDispatcher from "#/utils/event-dispatcher";

export interface FileDetail {
  channel: Channel;
  file?: File;
  info: FileInfo;
}

export interface FileStorage {
  NAME: string;
  appendFileChunk: (chunk: FileChunk) => Promise<void>;
  getFileChunkCount: (fileId: string) => Promise<number>;
  downloadFileFromStorage: (
    fileCryptor: FileCryptor,
    info: FileInfo,
  ) => Promise<void>;
  clearFile: (fileId: string) => Promise<void>;
}

type FileStorageNames = FileStorage["NAME"];

export type FileExistenceState = "NotFound" | "PartiallyExists" | "Exists";

type EventDefinitions = {
  FileViewed: { detail: FileDetail };
  FileStorageChanged: { detail: { fileStorageName: FileStorage["NAME"] } };
  FileStorageAppended: { detail: { fileStorageName: FileStorage["NAME"] } };
  FileStorageRemoved: { detail: { fileStorageName: FileStorage["NAME"] } };
};

export type FileManagerEvent<T extends keyof EventDefinitions> =
  EventDefinitions[T];

export default class FileManager extends EventDispatcher<EventDefinitions> {
  public static FileExistenceState = {
    NotFound: "NotFound",
    PartiallyExists: "PartiallyExists",
    Exists: "Exists",
  } as const;

  public static CHUNK_SIZE: number = 64 * 1024;

  private files: Map<string, FileDetail> = new Map();
  public storages: Map<FileStorageNames, FileStorage> = new Map();
  private storage?: FileStorage;

  public appendFile(channel: Channel, file: File): FileInfo {
    const info = new FileInfo(file);

    this.files.set(info.id, { channel, file, info });

    return info;
  }

  public appendFileInfo(channel: Channel, info: FileInfo): void {
    this.files.set(info.id, { channel, info });
  }

  public async addFileChunk(chunk: FileChunk): Promise<void> {
    if (this.storage) {
      await this.storage.appendFileChunk(chunk);
    }
  }

  public getFileById(id: string): FileDetail | undefined {
    return this.files.get(id);
  }

  public async getFileChunkCountInStorage(id: string): Promise<number> {
    const { storage, files } = this;

    const file = files.get(id);

    if (file && storage) {
      return await storage.getFileChunkCount(id);
    }

    return 0;
  }

  public async checkFileExistenceInStorage(
    id: string,
  ): Promise<FileExistenceState> {
    const { storage, files } = this;

    const file = files.get(id);

    if (file && storage) {
      const count = await storage.getFileChunkCount(id);

      switch (count) {
        case 0:
          return FileManager.FileExistenceState.NotFound;
        case Math.ceil(file.info.size / FileManager.CHUNK_SIZE):
          return FileManager.FileExistenceState.Exists;
        default:
          return FileManager.FileExistenceState.PartiallyExists;
      }
    }

    return FileManager.FileExistenceState.NotFound;
  }

  public async downloadFile(
    fileCryptor: FileCryptor,
    fileId: string,
  ): Promise<void> {
    const { storage, files } = this;

    const file = files.get(fileId);
    if (storage && file) {
      return await storage.downloadFileFromStorage(fileCryptor, file.info);
    }
  }

  public async ClearFileFromStorage(id: string): Promise<void> {
    const { storage } = this;

    if (storage) {
      storage.clearFile(id);
    }
  }

  public DisplayFile(id: string): void {
    const detail = this.files.get(id);

    if (detail) {
      this.emit("FileViewed", { detail });
    }
  }

  public getFileStorage(name: FileStorageNames): FileStorage | undefined {
    return this.storages.get(name);
  }

  public get fileStorageNames(): string[] {
    return Array.from(this.storages.keys());
  }

  public get fileStorageName(): string {
    return this.storage?.NAME || "";
  }

  public setFileStorage(fileStorageName: FileStorageNames): void {
    const storage = this.storages.get(fileStorageName);

    if (!storage) {
      throw new Error("file_storage_not_exist");
    }

    this.storage = storage;
    this.emit("FileStorageChanged", { detail: { fileStorageName } });
  }

  public appendFileStorage(storage: FileStorage): void {
    const fileStorageName = storage.NAME;
    this.storages.set(fileStorageName, storage);

    if (!this.storage) {
      this.setFileStorage(fileStorageName);
    }
    this.emit("FileStorageAppended", { detail: { fileStorageName } });
  }

  public removeFileStorage(name: FileStorageNames): void {
    if (!this.storages.has(name)) {
      throw new Error("file_storage_not_exist");
    }

    this.storages.delete(name);

    if (this.storage && this.storage.NAME === name) {
      const storages = Array.from(this.storages.values());

      if (storages.length > 0) {
        this.storage = storages[0];
        this.emit("FileStorageChanged", {
          detail: { fileStorageName: storages[0].NAME },
        });
      } else {
        this.storage = undefined;
        this.emit("FileStorageChanged", { detail: { fileStorageName: "" } });
      }
    }

    this.emit("FileStorageRemoved", { detail: { fileStorageName: name } });
  }

  public get IsFileStorageEnabled(): boolean {
    return this.storage !== undefined;
  }
}

export function formatFileSize(bytes: number): string {
  const units = ["Bytes", "KB", "MB", "GB", "TB"];
  let unitIndex = 0;

  while (bytes >= 1024 && unitIndex < units.length - 1) {
    bytes /= 1024;
    unitIndex++;
  }

  return `${bytes.toFixed(2)} ${units[unitIndex]}`;
}
