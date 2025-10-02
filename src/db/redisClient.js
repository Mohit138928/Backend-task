import { createClient } from "redis";
import { logger } from "../utils/logger.js";

let client;

export async function connectRedis() {
  try {
    const config = {
      socket: {
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT),
        connectTimeout: 5000,
        lazyConnect: true,
      },
      retry_strategy: (options) => {
        if (options.error && options.error.code === "ECONNREFUSED") {
          return new Error("The server refused the connection");
        }
        if (options.total_retry_time > 1000 * 60 * 60) {
          return new Error("Retry time exhausted");
        }
        if (options.attempt > 10) {
          return undefined;
        }
        return Math.min(options.attempt * 100, 3000);
      },
    };

    if (process.env.REDIS_PASSWORD) {
      config.password = process.env.REDIS_PASSWORD;
    }

    client = createClient(config);

    client.on("error", (err) => {
      logger.error("Redis Client Error:", err);
    });

    client.on("connect", () => {
      logger.info("Redis client connected");
    });

    client.on("ready", () => {
      logger.info("Redis client ready");
    });

    await client.connect();

    // Test connection
    await client.ping();

    logger.info("Redis connected successfully");
    return client;
  } catch (error) {
    logger.error("Redis connection failed:", error);
    throw error;
  }
}

export function getRedisClient() {
  if (!client) {
    throw new Error("Redis not connected");
  }
  return client;
}

export async function closeRedis() {
  if (client) {
    await client.quit();
    logger.info("Redis connection closed");
  }
}

// Utility functions for caching
export async function setCache(key, value, ttlSeconds = 60) {
  try {
    const client = getRedisClient();
    await client.setEx(key, ttlSeconds, JSON.stringify(value));
  } catch (error) {
    logger.error("Redis set error:", error);
  }
}

export async function getCache(key) {
  try {
    const client = getRedisClient();
    const value = await client.get(key);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    logger.error("Redis get error:", error);
    return null;
  }
}

export async function deleteCache(key) {
  try {
    const client = getRedisClient();
    await client.del(key);
  } catch (error) {
    logger.error("Redis delete error:", error);
  }
}

export async function clearCachePattern(pattern) {
  try {
    const client = getRedisClient();
    const keys = await client.keys(pattern);
    if (keys.length > 0) {
      await client.del(keys);
    }
  } catch (error) {
    logger.error("Redis clear pattern error:", error);
  }
}

export default {
  connect: connectRedis,
  getClient: getRedisClient,
  close: closeRedis,
  setCache,
  getCache,
  deleteCache,
  clearCachePattern,
};
