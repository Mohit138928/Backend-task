import { MongoClient } from "mongodb";
import { logger } from "../utils/logger.js";

let client;
let db;

export async function connectMongoDB() {
  try {
    client = new MongoClient(process.env.MONGODB_URI, {
      maxPoolSize: 50,
      minPoolSize: 5,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    await client.connect();
    db = client.db();

    // Create indexes for optimal performance
    await createIndexes();

    logger.info("MongoDB connected successfully");
    return db;
  } catch (error) {
    logger.error("MongoDB connection failed:", error);
    throw error;
  }
}

async function createIndexes() {
  const products = db.collection("products");

  // Text index for full-text search
  await products.createIndex(
    {
      name: "text",
      description: "text",
    },
    {
      name: "text_search_index",
    }
  );

  // Compound index for filtering and sorting
  await products.createIndex(
    {
      category: 1,
      price: 1,
      brand: 1,
    },
    {
      name: "filter_index",
    }
  );

  // Single field indexes
  await products.createIndex({ productId: 1 }, { unique: true });
  await products.createIndex({ createdAt: -1 });
  await products.createIndex({ rating: -1 });
  await products.createIndex({ stock: 1 });

  logger.info("MongoDB indexes created successfully");
}

export function getDB() {
  if (!db) {
    throw new Error("Database not connected");
  }
  return db;
}

export async function closeMongoDB() {
  if (client) {
    await client.close();
    logger.info("MongoDB connection closed");
  }
}

export default {
  connect: connectMongoDB,
  getDB,
  close: closeMongoDB,
};
