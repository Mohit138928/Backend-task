import { createReadStream } from "fs";
import { parse } from "fast-csv";
import { read as xlsxRead, utils as xlsxUtils } from "xlsx";
import { logger } from "./logger.js";
import { v4 as uuidv4 } from "uuid";

export class CSVParser {
  constructor() {
    this.batchSize = 10000;
    this.validColumns = [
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
  }

  /**
   * Parse CSV file and return products in batches
   */
  async parseCSV(filePath, onBatch, onProgress) {
    return new Promise((resolve, reject) => {
      const products = [];
      let totalProcessed = 0;
      let totalErrors = 0;

      const stream = createReadStream(filePath).pipe(
        parse({
          headers: true,
          ignoreEmpty: true,
          trim: true,
          skipEmptyLines: true,
        })
      );

      stream.on("data", async (row) => {
        try {
          const product = this.validateAndTransformProduct(row);

          if (product) {
            products.push(product);
            totalProcessed++;

            // Process batch when it reaches batch size
            if (products.length >= this.batchSize) {
              stream.pause();

              try {
                await onBatch([...products]);
                products.length = 0; // Clear array

                if (onProgress) {
                  onProgress({
                    processed: totalProcessed,
                    errors: totalErrors,
                  });
                }
              } catch (batchError) {
                logger.error("Batch processing error:", batchError);
                totalErrors += products.length;
                products.length = 0;
              }

              stream.resume();
            }
          } else {
            totalErrors++;
          }
        } catch (error) {
          logger.error("Row processing error:", error);
          totalErrors++;
        }
      });

      stream.on("end", async () => {
        // Process remaining products
        if (products.length > 0) {
          try {
            await onBatch(products);
          } catch (batchError) {
            logger.error("Final batch processing error:", batchError);
            totalErrors += products.length;
          }
        }

        resolve({
          totalProcessed,
          totalErrors,
          success: totalErrors === 0,
        });
      });

      stream.on("error", (error) => {
        logger.error("CSV parsing error:", error);
        reject(error);
      });
    });
  }

  /**
   * Parse Excel file and return products in batches
   */
  async parseExcel(filePath, onBatch, onProgress) {
    try {
      logger.info("Reading Excel file...");
      const workbook = xlsxRead(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      // Convert sheet to JSON
      const jsonData = xlsxUtils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
      });

      if (jsonData.length === 0) {
        throw new Error("Excel file is empty");
      }

      // Get headers from first row
      const headers = jsonData[0];
      const dataRows = jsonData.slice(1);

      logger.info(`Excel file contains ${dataRows.length} data rows`);

      let totalProcessed = 0;
      let totalErrors = 0;
      const products = [];

      for (let i = 0; i < dataRows.length; i++) {
        const row = dataRows[i];

        try {
          // Convert array row to object using headers
          const rowObject = {};
          headers.forEach((header, index) => {
            rowObject[header] = row[index] || "";
          });

          const product = this.validateAndTransformProduct(rowObject);

          if (product) {
            products.push(product);
            totalProcessed++;

            // Process batch when it reaches batch size
            if (products.length >= this.batchSize) {
              try {
                await onBatch([...products]);
                products.length = 0; // Clear array

                if (onProgress) {
                  onProgress({
                    processed: totalProcessed,
                    errors: totalErrors,
                    total: dataRows.length,
                  });
                }
              } catch (batchError) {
                logger.error("Batch processing error:", batchError);
                totalErrors += products.length;
                products.length = 0;
              }
            }
          } else {
            totalErrors++;
          }
        } catch (error) {
          logger.error("Row processing error:", error);
          totalErrors++;
        }
      }

      // Process remaining products
      if (products.length > 0) {
        try {
          await onBatch(products);
        } catch (batchError) {
          logger.error("Final batch processing error:", batchError);
          totalErrors += products.length;
        }
      }

      return {
        totalProcessed,
        totalErrors,
        success: totalErrors === 0,
      };
    } catch (error) {
      logger.error("Excel parsing error:", error);
      throw new Error(`Excel parsing failed: ${error.message}`);
    }
  }

  /**
   * Parse file (CSV or Excel) based on extension
   */
  async parseFile(filePath, onBatch, onProgress) {
    const extension = filePath.toLowerCase().split(".").pop();

    if (extension === "csv") {
      return await this.parseCSV(filePath, onBatch, onProgress);
    } else if (extension === "xlsx" || extension === "xls") {
      return await this.parseExcel(filePath, onBatch, onProgress);
    } else {
      throw new Error(`Unsupported file format: ${extension}`);
    }
  }

  /**
   * Validate and transform a product row
   */
  validateAndTransformProduct(row) {
    try {
      // Required fields
      if (!row.name || !row.price) {
        logger.warn("Missing required fields (name, price):", row);
        return null;
      }

      // Generate productId if not provided
      const productId = row.productId || uuidv4();

      // Parse and validate price
      const price = parseFloat(row.price);
      if (isNaN(price) || price < 0) {
        logger.warn("Invalid price:", row.price);
        return null;
      }

      // Parse and validate rating
      let rating = parseFloat(row.rating);
      if (isNaN(rating)) {
        rating = 0;
      } else {
        rating = Math.max(0, Math.min(5, rating)); // Clamp between 0 and 5
      }

      // Parse and validate stock
      let stock = parseInt(row.stock);
      if (isNaN(stock) || stock < 0) {
        stock = 0;
      }

      // Parse date
      let createdAt;
      if (row.createdAt) {
        createdAt = new Date(row.createdAt);
        if (isNaN(createdAt.getTime())) {
          createdAt = new Date();
        }
      } else {
        createdAt = new Date();
      }

      return {
        productId,
        name: String(row.name).trim(),
        description: String(row.description || "").trim(),
        price: Math.round(price * 100) / 100, // Round to 2 decimal places
        category: String(row.category || "Uncategorized").trim(),
        brand: String(row.brand || "Unknown").trim(),
        rating: Math.round(rating * 10) / 10, // Round to 1 decimal place
        stock,
        createdAt: createdAt.toISOString(),
      };
    } catch (error) {
      logger.error("Product validation error:", error);
      return null;
    }
  }

  /**
   * Validate file headers
   */
  validateHeaders(headers) {
    const requiredHeaders = ["name", "price"];
    const missingHeaders = requiredHeaders.filter(
      (header) => !headers.includes(header)
    );

    if (missingHeaders.length > 0) {
      throw new Error(`Missing required headers: ${missingHeaders.join(", ")}`);
    }

    return true;
  }

  /**
   * Get file preview (first few rows)
   */
  async getFilePreview(filePath, maxRows = 5) {
    try {
      const extension = filePath.toLowerCase().split(".").pop();

      if (extension === "csv") {
        return await this.getCSVPreview(filePath, maxRows);
      } else if (extension === "xlsx" || extension === "xls") {
        return await this.getExcelPreview(filePath, maxRows);
      } else {
        throw new Error(`Unsupported file format: ${extension}`);
      }
    } catch (error) {
      logger.error("File preview error:", error);
      throw new Error(`Failed to preview file: ${error.message}`);
    }
  }

  /**
   * Get CSV file preview
   */
  async getCSVPreview(filePath, maxRows) {
    return new Promise((resolve, reject) => {
      const rows = [];
      let headers = null;

      const stream = createReadStream(filePath).pipe(
        parse({
          headers: true,
          maxRows: maxRows + 1, // +1 for header
        })
      );

      stream.on("headers", (headerList) => {
        headers = headerList;
      });

      stream.on("data", (row) => {
        rows.push(row);
      });

      stream.on("end", () => {
        resolve({
          headers,
          rows,
          totalRows: rows.length,
        });
      });

      stream.on("error", reject);
    });
  }

  /**
   * Get Excel file preview
   */
  async getExcelPreview(filePath, maxRows) {
    const workbook = xlsxRead(filePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    const jsonData = xlsxUtils.sheet_to_json(worksheet, {
      header: 1,
      range: `A1:Z${maxRows + 1}`, // Get first maxRows + 1 rows
    });

    if (jsonData.length === 0) {
      throw new Error("Excel file is empty");
    }

    const headers = jsonData[0];
    const rows = jsonData.slice(1).map((row) => {
      const rowObject = {};
      headers.forEach((header, index) => {
        rowObject[header] = row[index] || "";
      });
      return rowObject;
    });

    return {
      headers,
      rows,
      totalRows: rows.length,
    };
  }
}

export default new CSVParser();
