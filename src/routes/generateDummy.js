import csvGenerator from "../utils/csvGenerator.js";
import { logger } from "../utils/logger.js";
import { createReadStream, statSync } from "fs";
import path from "path";

// Both Route Methods Available:
// GET - For browser access with query parameters
// Example : http://localhost:3000/generate-dummy-product-dataset?count=1000&format=excel&download=true
// POST - For programmatic access with JSON body
// Example : {
//     "count" : 10000000,
//     "format" : "excel",
//     "download" : "true"
// }

export default async function generateDummyRoutes(fastify, options) {
  // GET /generate-dummy-product-dataset - Generate with query parameters
  fastify.get(
    "/generate-dummy-product-dataset",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            count: {
              type: "integer",
              minimum: 1,
              maximum: 50000000,
              default: 1000,
              description: "Number of products to generate (max 50M)",
            },
            format: {
              type: "string",
              enum: ["csv", "excel", "xlsx"],
              default: "csv",
              description: "Output format",
            },
            download: {
              type: "boolean",
              default: false,
              description: "Whether to download the file immediately",
            },
          },
        },
        response: {
          200: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              data: {
                type: "object",
                properties: {
                  filePath: { type: "string" },
                  fileName: { type: "string" },
                  count: { type: "integer" },
                  size: { type: "integer" },
                  format: { type: "string" },
                  generationTime: { type: "integer" },
                  downloadUrl: { type: "string" },
                },
              },
              message: { type: "string" },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const { count = 1000, format = "csv", download = false } = request.query;

      try {
        logger.info(
          `Generating dummy dataset: ${count} products in ${format} format`
        );

        // Generate the dataset
        const result = await csvGenerator.generateDummyDataset(count, format);

        const fileName = path.basename(result.filePath);
        const downloadUrl = download ? `/download/${fileName}` : null;

        const response = {
          success: true,
          data: {
            filePath: result.filePath,
            fileName,
            count: result.count,
            size: result.size,
            format: result.format,
            generationTime: result.generationTime,
            downloadUrl,
          },
          message: `Successfully generated ${count} products in ${format} format`,
        };

        // If download is requested, set appropriate headers and stream the file
        if (download) {
          try {
            const fileStats = statSync(result.filePath);
            const fileStream = createReadStream(result.filePath);

            const contentType =
              format === "csv"
                ? "text/csv"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

            reply.header("Content-Type", contentType);
            reply.header("Content-Length", fileStats.size);
            reply.header(
              "Content-Disposition",
              `attachment; filename="${fileName}"`
            );
            reply.header("Cache-Control", "no-cache");

            return reply.send(fileStream);
          } catch (downloadError) {
            logger.error("File download error:", downloadError);

            // Return JSON response with download URL if direct download fails
            return reply.send(response);
          }
        }

        const duration = Date.now() - startTime;
        logger.info(`Dataset generation API completed in ${duration}ms`);

        return reply.send(response);
      } catch (error) {
        logger.error("Generate dummy dataset error:", error);

        return reply.status(400).send({
          success: false,
          error: error.message,
          message: "Failed to generate dummy dataset",
        });
      }
    }
  );

  // POST /generate-dummy-product-dataset
  fastify.post(
    "/generate-dummy-product-dataset",
    {
      schema: {
        body: {
          type: "object",
          required: ["count"],
          properties: {
            count: {
              type: "integer",
              minimum: 1,
              maximum: 50000000,
              description: "Number of products to generate (max 50M)",
            },
            format: {
              type: "string",
              enum: ["csv", "excel", "xlsx"],
              default: "csv",
              description: "Output format (Excel limited to 1M records)",
            },
            download: {
              type: "boolean",
              default: false,
              description: "Whether to download the file immediately",
            },
          },
        },
        response: {
          200: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              data: {
                type: "object",
                properties: {
                  filePath: { type: "string" },
                  fileName: { type: "string" },
                  count: { type: "integer" },
                  size: { type: "integer" },
                  format: { type: "string" },
                  generationTime: { type: "integer" },
                  downloadUrl: { type: "string" },
                },
              },
              message: { type: "string" },
            },
          },
          400: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              error: { type: "string" },
              message: { type: "string" },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const { count, format = "csv", download = false } = request.body;

      try {
        logger.info(
          `Generating dummy dataset: ${count} products in ${format} format`
        );

        // Generate the dataset
        const result = await csvGenerator.generateDummyDataset(count, format);

        const fileName = path.basename(result.filePath);
        const downloadUrl = download ? `/download/${fileName}` : null;

        const response = {
          success: true,
          data: {
            filePath: result.filePath,
            fileName,
            count: result.count,
            size: result.size,
            format: result.format,
            generationTime: result.generationTime,
            downloadUrl,
          },
          message: `Successfully generated ${count} products in ${format} format`,
        };

        // If download is requested, set appropriate headers and stream the file
        if (download) {
          try {
            const fileStats = statSync(result.filePath);
            const fileStream = createReadStream(result.filePath);

            const contentType =
              format === "csv"
                ? "text/csv"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

            reply.header("Content-Type", contentType);
            reply.header("Content-Length", fileStats.size);
            reply.header(
              "Content-Disposition",
              `attachment; filename="${fileName}"`
            );
            reply.header("Cache-Control", "no-cache");

            return reply.send(fileStream);
          } catch (downloadError) {
            logger.error("File download error:", downloadError);

            // Return JSON response with download URL if direct download fails
            return reply.send(response);
          }
        }

        const duration = Date.now() - startTime;
        logger.info(`Dataset generation API completed in ${duration}ms`);

        return reply.send(response);
      } catch (error) {
        logger.error("Generate dummy dataset error:", error);

        return reply.status(400).send({
          success: false,
          error: error.message,
          message: "Failed to generate dummy dataset",
        });
      }
    }
  );

  // GET /download/:fileName - Download generated files
  fastify.get(
    "/download/:fileName",
    {
      schema: {
        params: {
          type: "object",
          properties: {
            fileName: { type: "string" },
          },
          required: ["fileName"],
        },
      },
    },
    async (request, reply) => {
      const { fileName } = request.params;

      try {
        const filePath = path.join(process.cwd(), "data", fileName);

        // Check if file exists
        const fileStats = statSync(filePath);

        // Determine content type based on file extension
        const extension = path.extname(fileName).toLowerCase();
        const contentType =
          extension === ".csv"
            ? "text/csv"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

        const fileStream = createReadStream(filePath);

        reply.header("Content-Type", contentType);
        reply.header("Content-Length", fileStats.size);
        reply.header(
          "Content-Disposition",
          `attachment; filename="${fileName}"`
        );
        reply.header("Cache-Control", "public, max-age=3600"); // Cache for 1 hour

        return reply.send(fileStream);
      } catch (error) {
        logger.error("File download error:", error);

        if (error.code === "ENOENT") {
          return reply.status(404).send({
            success: false,
            error: "File not found",
            message: `File ${fileName} does not exist`,
          });
        }

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to download file",
        });
      }
    }
  );

  // GET /generated-files - List all generated files
  fastify.get(
    "/generated-files",
    {
      schema: {
        response: {
          200: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              data: {
                type: "object",
                properties: {
                  files: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        fileName: { type: "string" },
                        size: { type: "integer" },
                        createdAt: { type: "string" },
                        downloadUrl: { type: "string" },
                      },
                    },
                  },
                  totalFiles: { type: "integer" },
                  totalSize: { type: "integer" },
                },
              },
              message: { type: "string" },
            },
          },
        },
      },
    },
    async (request, reply) => {
      try {
        const { readdir, stat } = await import("fs/promises");
        const dataDir = path.join(process.cwd(), "data");

        const files = await readdir(dataDir);
        const fileInfos = [];
        let totalSize = 0;

        for (const fileName of files) {
          if (fileName.startsWith("products_")) {
            const filePath = path.join(dataDir, fileName);
            const stats = await stat(filePath);

            fileInfos.push({
              fileName,
              size: stats.size,
              createdAt: stats.birthtime.toISOString(),
              downloadUrl: `/download/${fileName}`,
            });

            totalSize += stats.size;
          }
        }

        // Sort by creation date (newest first)
        fileInfos.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        return reply.send({
          success: true,
          data: {
            files: fileInfos,
            totalFiles: fileInfos.length,
            totalSize,
          },
          message: `Found ${fileInfos.length} generated files`,
        });
      } catch (error) {
        logger.error("List generated files error:", error);

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to list generated files",
        });
      }
    }
  );

  // DELETE /generated-files/:fileName - Delete a generated file
  fastify.delete(
    "/generated-files/:fileName",
    {
      schema: {
        params: {
          type: "object",
          properties: {
            fileName: { type: "string" },
          },
          required: ["fileName"],
        },
      },
    },
    async (request, reply) => {
      const { fileName } = request.params;

      try {
        const { unlink } = await import("fs/promises");
        const filePath = path.join(process.cwd(), "data", fileName);

        await unlink(filePath);

        logger.info(`Deleted file: ${fileName}`);

        return reply.send({
          success: true,
          message: `File ${fileName} deleted successfully`,
        });
      } catch (error) {
        logger.error("Delete file error:", error);

        if (error.code === "ENOENT") {
          return reply.status(404).send({
            success: false,
            error: "File not found",
            message: `File ${fileName} does not exist`,
          });
        }

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to delete file",
        });
      }
    }
  );
}
