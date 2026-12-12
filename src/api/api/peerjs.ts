import type { Peer } from "crossws";
import { defineWebSocketHandler } from "nitro";
import { withRedis } from "#/services/redis";
import { isPeerRequest, type PeerRequest } from "#/types/messages";

const OPEN_MESSAGE = JSON.stringify({ type: "OPEN" });

export default defineWebSocketHandler({
  async upgrade(req) {
    const userID = await consumeSessionKey(req.url);
    if (!userID) return new Response("Unauthorized", { status: 401 });

    return { context: { userID } };
  },
  async open(peer) {
    const userID = getUserID(peer);

    if (userID) {
      peer.subscribe(userID);
      peer.send(OPEN_MESSAGE);
    } else {
      peer.close(1008, "Unauthorized");
    }
  },
  message(peer, message) {
    const request = decodeRequest(message.text(), getUserID(peer));
    if (!request) return;

    const payload = JSON.stringify(request);
    switch (request.type) {
      case "HEARTBEAT":
        break;
      case "CHAT_MESSAGE":
        peer.publish(request.target_id, payload);
        break;
      case "OFFER":
      case "CANDIDATE":
      case "ANSWER":
        peer.publish(request.dst, payload);
        break;
      case "EXPIRE":
        peer.unsubscribe(request.src);
        break;
      default:
        break;
    }
  },
  close(peer) {
    const userID = getUserID(peer);
    if (userID) peer.unsubscribe(userID);
  },
});

async function consumeSessionKey(
  requestURL: string,
): Promise<string | undefined> {
  const url = new URL(requestURL || "", "http://localhost");
  const token = url.searchParams.get("token");
  if (!token) return;

  try {
    return await withRedis(async (redis) => {
      const userID = await redis.get(token);
      if (!userID) return;

      await redis.del(token);
      return userID;
    });
  } catch (err) {
    console.error("Identity verification error:", err);
  }
}

function decodeRequest(
  text: string,
  userID: string | undefined,
): PeerRequest | undefined {
  try {
    const request = JSON.parse(text);

    // Inject src ID if missing (PeerJS protocol compatibility)
    if (["OFFER", "ANSWER", "CANDIDATE"].includes(request.type)) {
      request.src ||= userID ?? "";
    }

    if (isPeerRequest(request)) return request;
    console.error("api_error_invalid_format", request);
  } catch (err) {
    console.error(err);
  }
}

function getUserID(peer: Peer): string | undefined {
  const userID = peer.context?.userID;
  return typeof userID === "string" && userID ? userID : undefined;
}
