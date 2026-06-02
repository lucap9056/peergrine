import type { Peer } from "crossws";
import { defineWebSocketHandler } from "nitro";
import type { Option, Result } from "resultant.js/rustify";
import { buildResult, Err, match, None, Some } from "resultant.js/rustify";
import { withRedis } from "#/services/redis";
import { isPeerRequest, type PeerRequest } from "#/types/messages";

const OPEN_MESSAGE = JSON.stringify({ type: "OPEN" });

export default defineWebSocketHandler({
  async upgrade(req) {
    const result = await tokenAnalyze(req.url);
    return result
      .map((userID) => ({ context: { userID } }))
      .mapErr((_) => {
        return new Response("Unauthorized", { status: 401 });
      })
      .unwrap();
  },
  async open(peer) {
    match(getUserID(peer), {
      Some: (userID) => {
        peer.subscribe(userID);
        peer.send(OPEN_MESSAGE);
      },
      None: () => {
        peer.close(1008, "Unauthorized");
      },
    });
  },
  message(peer, message) {
    const text = message.text();
    const parsed = JSON.parse(text);
    
    // Inject src ID if missing (PeerJS protocol compatibility)
    if (parsed.type && ["OFFER", "ANSWER", "CANDIDATE"].includes(parsed.type)) {
        if (!parsed.src) {
            parsed.src = getUserID(peer).unwrapOr("");
        }
    }

    match(requestDecode(JSON.stringify(parsed)), {
      Ok: (request) => {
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
      Err: (err) => {
        console.error(err);
      },
    });
  },
  close(peer) {
    getUserID(peer).map((userID) => {
      return peer.unsubscribe(userID);
    });
  },
});

async function tokenAnalyze(
  requestURL: string,
): Promise<Result<string, Error>> {
  const url = new URL(requestURL || "", "http://localhost");
  const token = url.searchParams.get("token");

  if (!token) {
    return Err<string, Error>(new Error("api_error_token_missing"));
  }

  return withRedis(async (redis) => {
    try {
      const user_id = await redis.get(token);
      if (user_id) {
        redis.del(token);
        return user_id;
      }
      throw new Error("server_authorization_verify_failed");
    } catch (err) {
      console.error(
        `Identity verification error: ${(err as Error).message || "Unknown error"}`,
      );
      throw new Error("api_error_internal");
    }
  });
}

function requestDecode(text: string): Result<PeerRequest, Error> {
  return buildResult(() => {
    const req = JSON.parse(text);
    if (isPeerRequest(req)) {
      return req;
    }
    console.log(req);
    throw new Error("api_error_invalid_format");
  });
}

function getUserID(peer: Peer): Option<string> {
  if (!peer.context || !peer.context.userID) {
    return None();
  }
  if (typeof peer.context.userID !== "string") {
    return None();
  }
  return Some(peer.context.userID);
}
