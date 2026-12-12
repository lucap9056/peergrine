import { createPool, type Pool } from "generic-pool";
import Redis from "ioredis";
import VirtualRedis from "#/services/redis/virtual-redis";

const redisPath = process.env.REDIS_URL || "";

declare global {
  var _redisPool: Pool<Redis>;
}

const createVirtualRedis = (): Redis => new VirtualRedis() as unknown as Redis;

const redisPool =
  global._redisPool ||
  (() => {
    const pool = createPool(
      {
        create: async () => {
          if (!redisPath) return createVirtualRedis();
          try {
            const client = new Redis(redisPath);
            client.on("error", (err) =>
              console.error("Redis connection error:", err),
            );
            return client;
          } catch (_) {
            return createVirtualRedis();
          }
        },
        destroy: async (client) => {
          if (client instanceof Redis) {
            await client.quit();
          }
        },
      },
      {
        min: redisPath ? 2 : 0,
        max: 10,
        idleTimeoutMillis: 30000,
      },
    );

    global._redisPool = pool;
    return pool;
  })();

export async function getRedisClient() {
  return redisPool.acquire();
}

export async function releaseRedisClient(client: Redis) {
  return redisPool.release(client);
}

export async function withRedis<T>(
  callback: (client: Redis) => Promise<T> | T,
): Promise<T> {
  const client = await getRedisClient();

  try {
    return await callback(client);
  } finally {
    try {
      await releaseRedisClient(client);
    } catch (err) {
      console.error(err);
    }
  }
}
