import type { FileCryptor } from "#/lib/crypto";
import type { ChatMessage } from "#/types/messages/app";
import type { FileChunk, FileInfo } from "#/types/messages/file";

class StorageFile {
  public info: FileInfo;
  public chunks: string[] = [];

  constructor(info: FileInfo) {
    this.info = info;
  }

  public get count(): number {
    return this.chunks.length;
  }

  public pushChunk({ chunk_data }: FileChunk): void {
    this.chunks.push(chunk_data);
  }
}

class MemoryChatStorage {
  public static readonly NAME = "Memory";
  public readonly NAME = MemoryChatStorage.NAME;

  private messages: { [messageId: string]: ChatMessage } = {};
  private channelMessages: { [channelId: string]: string[] } = {};
  private files: { [fileId: string]: StorageFile } = {};

  public async appendMessage(chatMessage: ChatMessage) {
    const channelMessages = this.channelMessages;
    const messages = this.messages;
    const files = this.files;
    const chatMessages = channelMessages[chatMessage.channel_id];
    const message = chatMessage.content;
    const messageId = message.id;

    switch (message.type) {
      case "FILE": {
        const { content } = message;
        files[content.id] = new StorageFile(content);

        messages[messageId] = chatMessage;

        if (chatMessages) {
          chatMessages.push(messageId);
        } else {
          channelMessages[chatMessage.channel_id] = [messageId];
        }
        break;
      }
      case "TEXT": {
        messages[messageId] = chatMessage;

        if (chatMessages) {
          chatMessages.push(messageId);
        } else {
          channelMessages[chatMessage.channel_id] = [messageId];
        }
        break;
      }
    }
  }

  public async getMessagesForChannel(connId: string): Promise<ChatMessage[]> {
    const { channelMessages, messages } = this;
    return (channelMessages[connId] || []).map((id) => messages[id]);
  }

  public async appendFileChunk(chunk: FileChunk): Promise<void> {
    const { files } = this;
    const { file_id } = chunk;
    if (files[file_id]) {
      files[file_id].pushChunk(chunk);
    }
  }

  public async getFileChunkCount(id: string): Promise<number> {
    const file = this.files[id];
    if (file?.chunks) {
      return file.chunks.length;
    }
    return 0;
  }

  public downloadFileFromStorage(
    fileCryptor: FileCryptor,
    info: FileInfo,
  ): Promise<void> {
    const { id, name } = info;
    const file = this.files[id];

    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("file.error.not_found"));
        return;
      }

      const { chunks } = file;

      const stream = new ReadableStream({
        start(controller) {
          for (const chunk of chunks) {
            controller.enqueue(chunk);
          }
          controller.close();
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

  public async clearFile(fileId: string): Promise<void> {
    const { files } = this;

    const file = files[fileId];
    if (file) {
      file.chunks = [];
    }
  }
}

export default MemoryChatStorage;
