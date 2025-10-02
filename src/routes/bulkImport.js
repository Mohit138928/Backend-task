import csvParser from "../utils/csvParser.js";
import productService from "../services/productService.js";
import { logger } from "../utils/logger.js";
import path from "path";
import { pipeline } from "stream/promises";
import { createReadStream, createWriteStream } from "fs";
import { unlink } from "fs/promises";

export default async function bulkImportRoutes(fastify, options) {
  // POST /bulk-product-import
  fastify.post("/bulk-product-import", async (request, reply) => {
  const startTime = Date.now();
  let tempFilePath = null;

  try {
    const fileData = await request.file();

    if (!fileData) {
      return reply.status(400).send({
        success: false,
        error: "No file uploaded",
        message: "Please upload a CSV or Excel file",
      });
    }

    const { filename, mimetype, file } = fileData;
    const { validateOnly = false, skipErrors = true } = request.body || {};

    // Validate file type
    const allowedExtensions = [".csv", ".xls", ".xlsx"];
    const fileExtension = path.extname(filename).toLowerCase();

    if (!allowedExtensions.includes(fileExtension)) {
      return reply.status(400).send({
        success: false,
        error: "Invalid file type",
        message: "Please upload a CSV or Excel file (.csv, .xls, .xlsx)",
      });
    }

    // Save uploaded file temporarily
    const timestamp = Date.now();
    tempFilePath = path.join(process.cwd(), "data", `temp_${timestamp}_${filename}`);
    await pipeline(file, createWriteStream(tempFilePath));

    const fileStats = await import("fs/promises").then((fs) => fs.stat(tempFilePath));
    logger.info(`Processing uploaded file: ${filename} (${fileStats.size} bytes)`);

    // ✅ Preview CSV
    const preview = await csvParser.getFilePreview(tempFilePath, 3);
    csvParser.validateHeaders(preview.headers);

    if (validateOnly) {
      await unlink(tempFilePath);
      return reply.send({
        success: true,
        data: {
          fileName: filename,
          fileSize: fileStats.size,
          preview,
          validation: { isValid: true, message: "File is valid and ready for import" },
        },
      });
    }

    
    const parseResult = await csvParser.parseFile(tempFilePath, async (batch) => {
      await productService.bulkInsertProducts(batch);
    });

    await unlink(tempFilePath);
    const processingTime = Date.now() - startTime;

    return reply.send({
      success: true,
      data: {
        totalProcessed: parseResult.totalProcessed,
        totalInserted: parseResult.totalInserted,
        totalErrors: parseResult.totalErrors,
        processingTime,
        fileName: filename,
        fileSize: fileStats.size,
        preview,
      },
      message: `Successfully imported ${parseResult.totalInserted} products.`,
    });
  } catch (error) {
    logger.error("Bulk import error:", error);
    if (tempFilePath) await unlink(tempFilePath).catch(() => {});
    return reply.status(400).send({
      success: false,
      error: error.message,
      message: "Bulk import failed",
    });
  }
});


  // POST /bulk-product-import/validate - Validate file without importing
  fastify.post(
    "/bulk-product-import/validate",
    {
      schema: {
        consumes: ["multipart/form-data"],
        body: {
          type: "object",
          properties: {
            file: {
              type: "object",
              description: "CSV or Excel file to validate",
            },
          },
          required: ["file"],
        },
      },
    },
    async (request, reply) => {
      let tempFilePath = null;

      try {
        const data = await request.file();

        if (!data) {
          return reply.status(400).send({
            success: false,
            error: "No file uploaded",
            message: "Please upload a CSV or Excel file",
          });
        }

        // Validate file type
        const allowedExtensions = [".csv", ".xls", ".xlsx"];
        const fileExtension = path.extname(data.filename).toLowerCase();

        if (!allowedExtensions.includes(fileExtension)) {
          return reply.status(400).send({
            success: false,
            error: "Invalid file type",
            message: "Please upload a CSV or Excel file (.csv, .xls, .xlsx)",
          });
        }

        // Save file temporarily for validation
        const timestamp = Date.now();
        tempFilePath = path.join(
          process.cwd(),
          "data",
          `validate_${timestamp}_${data.filename}`
        );

        await pipeline(data.file, createWriteStream(tempFilePath));

        const fileStats = await import("fs/promises").then((fs) =>
          fs.stat(tempFilePath)
        );

        // Get file preview and validate
        const preview = await csvParser.getFilePreview(tempFilePath, 5);

        // Validate headers
        csvParser.validateHeaders(preview.headers);

        // Validate a few sample rows
        const validationResults = {
          validRows: 0,
          invalidRows: 0,
          errors: [],
        };

        for (const row of preview.rows) {
          const product = csvParser.validateAndTransformProduct(row);
          if (product) {
            validationResults.validRows++;
          } else {
            validationResults.invalidRows++;
            validationResults.errors.push(
              `Invalid row: ${JSON.stringify(row)}`
            );
          }
        }

        // Clean up temp file
        await unlink(tempFilePath);

        return reply.send({
          success: true,
          data: {
            fileName: data.filename,
            fileSize: fileStats.size,
            validation: {
              isValid: validationResults.invalidRows === 0,
              validRows: validationResults.validRows,
              invalidRows: validationResults.invalidRows,
              errors: validationResults.errors.slice(0, 10), // Show max 10 errors
              totalErrors: validationResults.errors.length,
            },
            preview: {
              headers: preview.headers,
              sampleRows: preview.rows,
              totalRows: preview.totalRows,
            },
          },
          message:
            validationResults.invalidRows === 0
              ? "File is valid and ready for import"
              : `File has ${validationResults.invalidRows} invalid rows out of ${preview.rows.length} sample rows`,
        });
      } catch (error) {
        logger.error("File validation error:", error);

        // Clean up temp file if it exists
        if (tempFilePath) {
          try {
            await unlink(tempFilePath);
          } catch (cleanupError) {
            logger.error("Validation temp file cleanup error:", cleanupError);
          }
        }

        return reply.status(400).send({
          success: false,
          error: error.message,
          message: "File validation failed",
        });
      }
    }
  );

  // GET /bulk-import/template - Download template file
  fastify.get(
    "/bulk-import/template",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            format: {
              type: "string",
              enum: ["csv", "excel"],
              default: "csv",
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { format = "csv" } = request.query;

      try {
        const headers = [
          "productId",
          "name",
          "description",
          "price",
          "category",
          "brand",
          "rating",
          "stock",
          "createdAt",
        ];

        const sampleData = [
          {
            productId: "PROD-001",
            name: "Sample Product 1",
            description: "This is a sample product description",
            price: 99.99,
            category: "Electronics",
            brand: "SampleBrand",
            rating: 4.5,
            stock: 100,
            createdAt: new Date().toISOString(),
          },
          {
            productId: "PROD-002",
            name: "Sample Product 2",
            description: "Another sample product description",
            price: 149.99,
            category: "Clothing",
            brand: "AnotherBrand",
            rating: 4.2,
            stock: 50,
            createdAt: new Date().toISOString(),
          },
        ];

        if (format === "excel") {
          const { utils, write } = await import("xlsx");
          const ws = utils.json_to_sheet(sampleData);
          const wb = utils.book_new();
          utils.book_append_sheet(wb, ws, "Products");

          const buffer = write(wb, { type: "buffer", bookType: "xlsx" });

          reply.header(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          );
          reply.header(
            "Content-Disposition",
            'attachment; filename="bulk_import_template.xlsx"'
          );

          return reply.send(buffer);
        } else {
          const { stringify } = await import("csv-stringify/sync");
          const csv = stringify(sampleData, {
            header: true,
            columns: headers,
          });

          reply.header("Content-Type", "text/csv");
          reply.header(
            "Content-Disposition",
            'attachment; filename="bulk_import_template.csv"'
          );

          return reply.send(csv);
        }
      } catch (error) {
        logger.error("Template download error:", error);

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to generate template file",
        });
      }
    }
  );
}
