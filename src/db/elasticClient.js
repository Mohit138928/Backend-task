import { Client } from "@elastic/elasticsearch";
import { logger } from "../utils/logger.js";

let client;

export async function connectElasticsearch() {
  try {
    const config = {
      node: process.env.ELASTICSEARCH_NODE,
      requestTimeout: 60000,
      pingTimeout: 3000,
      sniffOnStart: false,
    };

    // Add authentication if provided
    if (
      process.env.ELASTICSEARCH_USERNAME &&
      process.env.ELASTICSEARCH_PASSWORD
    ) {
      config.auth = {
        username: process.env.ELASTICSEARCH_USERNAME,
        password: process.env.ELASTICSEARCH_PASSWORD,
      };
    }

    client = new Client(config);

    // Test connection with timeout
    const pingPromise = client.ping();
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Connection timeout")), 5000)
    );

    await Promise.race([pingPromise, timeoutPromise]);

    // Create products index if it doesn't exist
    await createProductsIndex();

    logger.info("Elasticsearch connected successfully");
    return client;
  } catch (error) {
    logger.error("Elasticsearch connection failed:", error.message);

    // In development, log warning but don't throw error
    if (process.env.NODE_ENV === "development") {
      logger.warn(
        "⚠️  Elasticsearch unavailable - running without search functionality"
      );
      client = null; // Set client to null to indicate unavailable
      return null;
    }

    throw error;
  }
}

async function createProductsIndex() {
  const indexName = "products";

  try {
    const exists = await client.indices.exists({ index: indexName });

    if (!exists) {
      await client.indices.create({
        index: indexName,
        body: {
          settings: {
            number_of_shards: 3,
            number_of_replicas: 1,
            analysis: {
              analyzer: {
                product_analyzer: {
                  type: "custom",
                  tokenizer: "standard",
                  filter: ["lowercase", "stop", "snowball"],
                },
              },
            },
          },
          mappings: {
            properties: {
              productId: { type: "keyword" },
              name: {
                type: "text",
                analyzer: "product_analyzer",
                fields: {
                  keyword: { type: "keyword" },
                },
              },
              description: {
                type: "text",
                analyzer: "product_analyzer",
              },
              price: { type: "float" },
              category: { type: "keyword" },
              brand: { type: "keyword" },
              rating: { type: "float" },
              stock: { type: "integer" },
              createdAt: { type: "date" },
            },
          },
        },
      });
      logger.info("Elasticsearch products index created");
    } else {
      logger.info("Elasticsearch products index already exists");
    }
  } catch (error) {
    if (
      error.name === "ResponseError" &&
      error.message.includes("security_exception")
    ) {
      logger.error(
        "Elasticsearch permission error: User does not have index creation permissions"
      );
      logger.info("💡 Solutions:");
      logger.info(
        '1. Contact your Elasticsearch admin to create the "products" index'
      );
      logger.info('2. Grant your user "create_index" or "manage" permissions');
      logger.info('3. Use a user with "superuser" role');

      // Don't throw error, continue without index creation
      return;
    }

    logger.error("Error creating Elasticsearch index:", error);
    throw error;
  }
}

export function getElasticsearchClient() {
  if (!client) {
    logger.warn(
      "Elasticsearch client not available - some features may be limited"
    );
    return null;
  }
  return client;
}

export async function closeElasticsearch() {
  if (client) {
    await client.close();
    logger.info("Elasticsearch connection closed");
  }
}

export default {
  connect: connectElasticsearch,
  getClient: getElasticsearchClient,
  close: closeElasticsearch,
};
