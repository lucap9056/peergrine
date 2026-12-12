import type { FileCryptor } from "#/lib/crypto";
import type PeerManager from "#/lib/peer-manager";
import type { Channel, FileDataConnection } from "#/lib/peer-manager";
import {
  createFileChunk,
  type FileInfo,
  isFileChunk,
} from "#/types/messages/file";
import EventDispatcher from "#/utils/event-dispatcher";
import FileManager from "./manager";

export interface FileRequest {
  channel: Channel;
  connection: FileDataConnection;
  fileInfo: FileInfo;
}

export interface TransferProgress {
  fileId: string;
  current: number;
  maximum: number;
}

function createTransferProgress(
  fileId: string,
  current: number,
  maximum: number,
): TransferProgress {
  return { fileId, current, maximum };
}

function isTransferProgress(obj: unknown): obj is TransferProgress {
  if (typeof obj !== "object" || obj === null) {
    return false;
  }
  const asTransferProgress = obj as Partial<TransferProgress>;
  return (
    typeof asTransferProgress.fileId === "string" &&
    typeof asTransferProgress.current === "number" &&
    typeof asTransferProgress.maximum === "number"
  );
}

type EventDefinitions = {
  TransferRequestSended: {
    fileTransfer: FileTransfer;
    detail: { request: FileRequest };
  };
  TransferRequestReceived: {
    fileTransfer: FileTransfer;
    detail: { request: FileRequest };
  };
  TransferProgressed: {
    fileTransfer: FileTransfer;
    detail: { progress: TransferProgress; owner: boolean };
  };
  TransferStarted: { fileTransfer: FileTransfer; detail: { fileId: string } };
  TransferCompleted: { fileTransfer: FileTransfer; detail: { fileId: string } };
  TransferDenied: { fileTransfer: FileTransfer; detail: { fileId: string } };
  TransferCancelled: {
    fileTransfer: FileTransfer;
    detail: { fileId: string; index: number };
  };
};

export type FileTransferEvent<T extends keyof EventDefinitions> =
  EventDefinitions[T];

export default class FileTransfer extends EventDispatcher<EventDefinitions> {
  private readonly peer: PeerManager;
  private readonly fileCryptor: FileCryptor;
  private readonly sendedRequests: Map<string, Channel> = new Map();
  private readonly receivedRequests: Map<string, FileRequest> = new Map();
  private readonly transferringRequests: Map<string, FileRequest> = new Map();
  public readonly fileManager: FileManager;

  constructor(peer: PeerManager, fileCryptor: FileCryptor) {
    super();
    this.peer = peer;
    this.fileCryptor = fileCryptor;
    this.fileManager = new FileManager();
  }

  public sendRequest(channel: Channel, fileId: string, index?: number): void {
    const { peer, sendedRequests, fileManager } = this;

    if (sendedRequests.has(fileId)) {
      return;
    }

    const fileDetail = fileManager.getFileById(fileId);

    if (!fileDetail || fileDetail.file) {
      return;
    }

    const fileInfo = fileDetail.info;

    const connection = peer.createFileConnection(channel.target, {
      fileId,
      index,
    });
    const owner = false;
    let current = 0;
    let maximum = -1;

    sendedRequests.set(fileId, channel);

    connection.addListener("open", () => {
      this.emit("TransferRequestSended", {
        fileTransfer: this,
        detail: { request: { channel, connection, fileInfo } },
      });
    });

    connection.addListener("data", (chunk) => {
      if (!isFileChunk(chunk) || chunk.file_id !== fileId) return;

      if (chunk.index === -1) {
        this.emit("TransferStarted", {
          fileTransfer: this,
          detail: { fileId },
        });
        return;
      }

      current = chunk.index;
      maximum = chunk.total;

      const progress = createTransferProgress(fileId, current, maximum);

      this.emit("TransferProgressed", {
        fileTransfer: this,
        detail: { progress, owner },
      });

      connection.send(progress);

      this.fileManager.addFileChunk(chunk);
    });

    connection.addListener("close", () => {
      if (current + 1 === maximum) {
        this.emit("TransferCompleted", {
          fileTransfer: this,
          detail: { fileId },
        });
      } else {
        this.emit("TransferCancelled", {
          fileTransfer: this,
          detail: { fileId, index: current },
        });
      }
      sendedRequests.delete(fileId);
    });

    connection.addListener("error", () => {});
  }

  public handleRequest(channel: Channel, connection: FileDataConnection): void {
    const { fileId } = connection.metadata;

    if (this.receivedRequests.has(fileId)) return;

    const fileDetail = this.fileManager.getFileById(fileId);

    if (fileDetail) {
      const fileInfo = fileDetail.info;
      const request: FileRequest = { channel, connection, fileInfo };

      this.receivedRequests.set(fileId, request);
      this.emit("TransferRequestReceived", {
        fileTransfer: this,
        detail: { request },
      });
    }
  }

  public allowRequest(fileId: string): void {
    const { receivedRequests, transferringRequests } = this;

    const request = receivedRequests.get(fileId);

    if (request) {
      receivedRequests.delete(fileId);
      if (request.connection.open) {
        transferringRequests.set(fileId, request);
        this.sendFile(request.connection);
      }
    }
  }

  public denyRequest(fileId: string): void {
    const { receivedRequests } = this;
    const request = receivedRequests.get(fileId);

    if (request) {
      receivedRequests.delete(fileId);
      if (request.connection.open) {
        request.connection.close();
      }
    }
  }

  public cancelTransferringRequest(fileId: string): void {
    const request = this.transferringRequests.get(fileId);

    if (request?.connection.open) {
      request.connection.close();
    }
  }

  private async sendFile(connection: FileDataConnection): Promise<void> {
    const fileId = connection.metadata.fileId;

    const fileDetail = this.fileManager.getFileById(fileId);

    if (!fileDetail || !fileDetail.file || !connection.open) return;

    connection.addListener("data", (progress) => {
      if (!isTransferProgress(progress)) return;

      if (progress.current + 1 === progress.maximum) {
        connection.close();
        return;
      }

      this.emit("TransferProgressed", {
        fileTransfer: this,
        detail: { progress, owner: true },
      });
    });

    const file = fileDetail.file;

    const total = Math.ceil(file.size / FileManager.CHUNK_SIZE);
    let index = connection.metadata.index || 0;

    connection.addListener("close", () => {
      if (index === total) {
        this.emit("TransferCompleted", {
          fileTransfer: this,
          detail: { fileId },
        });
      } else {
        this.emit("TransferCancelled", {
          fileTransfer: this,
          detail: { fileId, index },
        });
      }
      this.transferringRequests.delete(fileId);
    });

    const chunk = createFileChunk(fileId, -1, total, "");
    connection.send(chunk);

    while (connection.open && index < total) {
      await waitForBufferedAmountLow(connection);

      const offset = index * FileManager.CHUNK_SIZE;
      const end = offset + FileManager.CHUNK_SIZE;
      const slice = file.slice(offset, end);

      const binaryStr = await this.fileCryptor.encryptBlob(slice);

      const chunk = createFileChunk(fileId, index, total, binaryStr);
      connection.send(chunk);
      index++;
    }
  }
}

function waitForBufferedAmountLow({
  dataChannel,
}: FileDataConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    if (dataChannel.bufferedAmount <= dataChannel.bufferedAmountLowThreshold) {
      resolve();
      return;
    }

    const bufferedAmountLowHandler = () => {
      dataChannel.removeEventListener(
        "bufferedamountlow",
        bufferedAmountLowHandler,
      );
      dataChannel.removeEventListener("close", closeHandler);
      dataChannel.removeEventListener("error", errorHandler);
      resolve();
    };

    const closeHandler = () => {
      dataChannel.removeEventListener(
        "bufferedamountlow",
        bufferedAmountLowHandler,
      );
      dataChannel.removeEventListener("close", closeHandler);
      dataChannel.removeEventListener("error", errorHandler);
      reject(new Error("DataChannel closed during bufferedAmountLow wait."));
    };

    const errorHandler = (event: Event) => {
      dataChannel.removeEventListener(
        "bufferedamountlow",
        bufferedAmountLowHandler,
      );
      dataChannel.removeEventListener("close", closeHandler);
      dataChannel.removeEventListener("error", errorHandler);
      reject(
        new Error(
          `DataChannel error during bufferedAmountLow wait: ${event.type}`,
        ),
      );
    };

    dataChannel.addEventListener("bufferedamountlow", bufferedAmountLowHandler);
    dataChannel.addEventListener("close", closeHandler);
    dataChannel.addEventListener("error", errorHandler);
  });
}
