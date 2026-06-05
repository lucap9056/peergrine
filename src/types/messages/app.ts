import type { FileInfo } from "#/types/messages/file";


interface base {
    id: string
    type: string
    timestamp: number
}

export interface TextMessage extends base {
    type: "TEXT"
    content: {
        text: string
    }
}

export const createTextMessage = (text: string): TextMessage => ({
    id: self.crypto.randomUUID(),
    type: "TEXT",
    content: { text },
    timestamp: Date.now()
});

export interface FileMessage extends base {
    type: "FILE"
    content: FileInfo
}

export const createFileMessage = (fileInfo: FileInfo): FileMessage => ({
    id: self.crypto.randomUUID(),
    type: "FILE",
    content: fileInfo,
    timestamp: Date.now()
});

export interface ReceivedMessage extends base {
    type: "RECEIVED"
    content: {
        message_id: string;
    }
}

export const createReceivedMessage = (message_id: string): ReceivedMessage => ({
    id: self.crypto.randomUUID(),
    type: "RECEIVED",
    content: { message_id },
    timestamp: Date.now()
});

export interface UserInfo {
    id: string
    name: string
    secretKey: string,
    publicKey: string,
}

export interface UserInfoMessage extends base {
    type: "USER_INFO",
    content: UserInfo,
}

export const createUserInfoMessage = (id: string, name: string, secretKey: string = "", publicKey: string = ""): UserInfoMessage => ({
    id: self.crypto.randomUUID(),
    type: "USER_INFO",
    content: {
        id,
        name,
        secretKey,
        publicKey
    },
    timestamp: Date.now()
});

export type Message = TextMessage | FileMessage | ReceivedMessage | UserInfoMessage;

export interface ChatMessage<M = Message> {
    id: string
    channel_id: string
    sender_id: string
    target_id: string
    type: "CHAT_MESSAGE"
    content: M
}

export const createChatMessage = <K extends Message = Message>(channel_id: string, sender_id: string, target_id: string, content: K): ChatMessage<K> => ({
    id: content.id,
    type: "CHAT_MESSAGE",
    channel_id,
    sender_id,
    target_id,
    content,
});

export const isChatMessage = (obj: unknown): obj is ChatMessage => (
    typeof obj === "object" &&
    obj !== null &&
    "id" in obj &&
    "channel_id" in obj &&
    "sender_id" in obj &&
    "target_id" in obj &&
    "type" in obj &&
    obj.type === "CHAT_MESSAGE" &&
    "content" in obj
);