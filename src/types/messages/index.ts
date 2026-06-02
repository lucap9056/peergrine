import type { ChatMessage } from "#/types/messages/app";

interface HeartBeatMessage {
  type: "HEARTBEAT";
}

interface OpenMessage {
  type: "OPEN";
}

interface OriginalMessage {
  type: "OFFER" | "CANDIDATE" | "ANSWER" | "EXPIRE";
  src: string;
  dst: string;
}

interface ConnectFailedMessage {
  type: "FAILED";
  message: string;
}

export type PeerRequest = HeartBeatMessage | OriginalMessage | ChatMessage;
export type PeerResponse =
  | HeartBeatMessage
  | OpenMessage
  | OriginalMessage
  | ConnectFailedMessage
  | ChatMessage;

export function isPeerRequest(msg: unknown): msg is PeerRequest {
  if (typeof msg !== "object" || msg === null) {
    return false;
  }

  const candidate = msg as Record<string, unknown>;

  if (typeof candidate.type !== "string") {
    return false;
  }

  switch (candidate.type) {
    case "HEARTBEAT":
      return true;
    case "OFFER":
    case "ANSWER":
    case "CANDIDATE":
    case "EXPIRE":
      return (
        typeof candidate.src === "string" && typeof candidate.dst === "string"
      );

    case "CHAT_MESSAGE":
      return typeof candidate.target_id === "string";

    default:
      return false;
  }
}
