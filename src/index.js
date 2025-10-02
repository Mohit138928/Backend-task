import Fastify from "fastify";
import "dotenv/config";
import { logger } from "./utils/logger.js";

// Database connections
import mongoClient from "./db/mongoClient.js";
import elasticClient from "./db/elasticClient.js";
import redisClient from "./db/redisClient.js";

// Route handlers
import generateDummyRoutes from "./routes/generateDummy.js";
import bulkImportRoutes from "./routes/bulkImport.js";
import getProductListRoutes from "./routes/getProductList.js";

// Environment variables
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "0.0.0.0";

// Create Fastify instance
const fastify = Fastify({
  logger: logger,
  maxParamLength: 200,
  bodyLimit: 100 * 1024 * 1024, // 100MB for file uploads
  requestTimeout: 300000, // 5 minutes for large file processing
});

// Global error handler
fastify.setErrorHandler(async (error, request, reply) => {
  logger.error("Unhandled error:", error);

  // Handle Fastify validation errors
  if (error.validation) {
    return reply.status(400).send({
      success: false,
      error: "Validation Error",
      message: error.message,
      details: error.validation,
    });
  }

  // Handle file upload errors
  if (error.code === "FST_REQ_FILE_TOO_LARGE") {
    return reply.status(413).send({
      success: false,
      error: "File Too Large",
      message: "The uploaded file exceeds the maximum size limit",
    });
  }

  // Handle timeout errors
  if (error.code === "FST_REQUEST_TIMEOUT") {
    return reply.status(408).send({
      success: false,
      error: "Request Timeout",
      message: "The request took too long to process",
    });
  }

  // Generic error response
  const statusCode = error.statusCode || 500;
  return reply.status(statusCode).send({
    success: false,
    error: error.name || "Internal Server Error",
    message: error.message || "An unexpected error occurred",
  });
});

// Request/Response hooks for logging and performance monitoring
fastify.addHook("onRequest", async (request, reply) => {
  request.startTime = Date.now();
  logger.info(`${request.method} ${request.url} - Request started`);
});

fastify.addHook("onResponse", async (request, reply) => {
  const duration = Date.now() - request.startTime;
  logger.info(
    `${request.method} ${request.url} - ${reply.statusCode} in ${duration}ms`
  );
});

// Register plugins
async function registerPlugins() {
  // CORS support
  await fastify.register(import("@fastify/cors"), {
    origin:
      process.env.NODE_ENV === "production"
        ? ["https://yourdomain.com"] // Configure for production
        : true, // Allow all origins in development
    credentials: true,
  });

  // Rate limiting
  await fastify.register(import("@fastify/rate-limit"), {
    max: 1000, // Maximum requests per window
    timeWindow: "1 minute",
    errorResponseBuilder: function (request, context) {
      return {
        success: false,
        error: "Rate Limit Exceeded",
        message: `Too many requests. Try again in ${Math.round(
          context.ttl / 1000
        )} seconds.`,
        retryAfter: Math.round(context.ttl / 1000),
      };
    },
  });

  // Multipart support for file uploads
  await fastify.register(import("@fastify/multipart"), {
    limits: {
      fieldNameSize: 100,
      fieldSize: 100,
      fields: 10,
      fileSize: 100 * 1024 * 1024, // 100MB
      files: 1,
      headerPairs: 2000,
    },
  });
}

// Initialize database connections
async function initializeDatabases() {
  try {
    logger.info("Initializing database connections...");

    // Connect to MongoDB (required)
    await mongoClient.connect();
    fastify.decorate("mongo", mongoClient);

    // Connect to Elasticsearch (optional in development)
    try {
      await elasticClient.connect();
      fastify.decorate("elastic", elasticClient);
    } catch (esError) {
      logger.warn(
        "Elasticsearch connection failed, continuing without search functionality"
      );
      if (process.env.NODE_ENV === "production") {
        throw esError; // In production, Elasticsearch is required
      }
    }

    // Connect to Redis (optional)
    try {
      await redisClient.connect();
      fastify.decorate("redis", redisClient);
    } catch (redisError) {
      logger.warn("Redis connection failed, continuing without caching");
      if (process.env.NODE_ENV === "production") {
        throw redisError; // In production, Redis is recommended
      }
    }

    logger.info("Database connections initialized");
  } catch (error) {
    logger.error("Critical database initialization failed:", error);
    throw error;
  }
}

// Register API routes
async function registerRoutes() {
  // Health check endpoint
  fastify.get("/health", async (request, reply) => {
    try {
      // Check database connections
      const mongoHealth = fastify.mongo ? "connected" : "disconnected";
      const elasticHealth = fastify.elastic ? "connected" : "disconnected";
      const redisHealth = fastify.redis ? "connected" : "disconnected";

      return {
        success: true,
        status: "healthy",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        databases: {
          mongodb: mongoHealth,
          elasticsearch: elasticHealth,
          redis: redisHealth,
        },
        environment: process.env.NODE_ENV,
        version: "1.0.0",
      };
    } catch (error) {
      return reply.status(503).send({
        success: false,
        status: "unhealthy",
        error: error.message,
      });
    }
  });

  // API documentation endpoint
  fastify.get("/", async (request, reply) => {
    return {
      success: true,
      name: "E-commerce Backend API",
      version: "1.0.0",
      description:
        "High-performance e-commerce backend with Fastify, MongoDB, Elasticsearch, and Redis",
      endpoints: {
        "POST /generate-dummy-product-dataset":
          "Generate dummy product dataset (CSV/Excel)",
        "POST /bulk-product-import": "Bulk import products from CSV/Excel file",
        "POST /bulk-product-import/validate":
          "Validate CSV/Excel file before import",
        "GET /bulk-import/template": "Download import template file",
        "GET /get-product-list": "Search, filter, and paginate products",
        "GET /products/:productId": "Get single product by ID",
        "GET /products/stats": "Get product statistics",
        "GET /products/categories": "Get list of all categories",
        "GET /products/brands": "Get list of all brands",
        "GET /generated-files": "List all generated files",
        "GET /download/:fileName": "Download generated files",
        "DELETE /generated-files/:fileName": "Delete generated files",
        "GET /health": "Health check endpoint",
      },
      documentation: "Visit /docs for Swagger documentation (if enabled)",
      github: "https://github.com/your-repo/ecommerce-backend",
    };
  });

  // Register feature routes
  await fastify.register(generateDummyRoutes);
  await fastify.register(bulkImportRoutes);
  await fastify.register(getProductListRoutes);

  logger.info("All routes registered successfully");
}

// Graceful shutdown handler
async function gracefulShutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  try {
    // Close database connections
    await Promise.all([
      mongoClient.close(),
      elasticClient.close(),
      redisClient.close(),
    ]);

    // Close Fastify server
    await fastify.close();

    logger.info("Server shutdown completed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown:", error);
    process.exit(1);
  }
}

// Register shutdown handlers
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

// Unhandled rejection handler
process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);
  // Don't exit the process in production, just log the error
  if (process.env.NODE_ENV !== "production") {
    process.exit(1);
  }
});

// Uncaught exception handler
process.on("uncaughtException", (error) => {
  logger.error("Uncaught Exception:", error);
  // Exit the process as the application state is unknown
  process.exit(1);
});

// Start server
async function start() {
  try {
    // Register plugins
    await registerPlugins();

    // Initialize databases
    await initializeDatabases();

    // Register routes
    await registerRoutes();

    // Start listening
    await fastify.listen({
      port: PORT,
      host: HOST,
    });

    logger.info(`🚀 Server is running on http://${HOST}:${PORT}`);
    logger.info(`📊 Environment: ${process.env.NODE_ENV || "development"}`);
    logger.info(`💾 MongoDB: ${process.env.MONGODB_URI}`);
    logger.info(`🔍 Elasticsearch: ${process.env.ELASTICSEARCH_NODE}`);
    logger.info(
      `⚡ Redis: ${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`
    );
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

// Start the application
start();
