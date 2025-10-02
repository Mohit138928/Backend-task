import { faker } from "@faker-js/faker";
import { createWriteStream } from "fs";
import { stringify } from "csv-stringify";
import { writeFile, utils as xlsxUtils, write as xlsxWrite } from "xlsx";
import { v4 as uuidv4 } from "uuid";
import { logger } from "./logger.js";
import path from "path";

export class CSVGenerator {
  constructor() {
    this.categories = [
      "Electronics",
      "Clothing",
      "Home & Garden",
      "Sports & Outdoors",
      "Books",
      "Toys & Games",
      "Health & Beauty",
      "Automotive",
      "Food & Beverages",
      "Office Supplies",
      "Pet Supplies",
      "Jewelry",
    ];

    this.brands = [
      "Samsung",
      "Apple",
      "Nike",
      "Adidas",
      "Sony",
      "LG",
      "HP",
      "Dell",
      "Canon",
      "Nikon",
      "Asus",
      "Acer",
      "Lenovo",
      "Microsoft",
      "Google",
      "Amazon",
      "Logitech",
      "Corsair",
      "Razer",
      "EVGA",
    ];
  }

  /**
   * Generate a single product record
   */
  generateProduct() {
    const category = faker.helpers.arrayElement(this.categories);
    const brand = faker.helpers.arrayElement(this.brands);

    return {
      productId: uuidv4(),
      name: this.generateProductName(category, brand),
      description: faker.commerce.productDescription(),
      price: parseFloat(faker.commerce.price({ min: 10, max: 2000, dec: 2 })),
      category,
      brand,
      rating: parseFloat(
        faker.number.float({ min: 1, max: 5, fractionDigits: 1 })
      ),
      stock: faker.number.int({ min: 0, max: 1000 }),
      createdAt: faker.date
        .between({
          from: "2020-01-01T00:00:00.000Z",
          to: new Date(),
        })
        .toISOString(),
    };
  }

  /**
   * Generate product name based on category and brand
   */
  generateProductName(category, brand) {
    const productTypes = {
      Electronics: [
        "Smartphone",
        "Laptop",
        "Tablet",
        "Headphones",
        "Speaker",
        "Camera",
        "TV",
        "Monitor",
      ],
      Clothing: [
        "T-Shirt",
        "Jeans",
        "Jacket",
        "Sneakers",
        "Dress",
        "Hoodie",
        "Shorts",
        "Boots",
      ],
      "Home & Garden": [
        "Chair",
        "Table",
        "Lamp",
        "Sofa",
        "Bed",
        "Desk",
        "Plant",
        "Vase",
      ],
      "Sports & Outdoors": [
        "Running Shoes",
        "Backpack",
        "Tent",
        "Bike",
        "Ball",
        "Racket",
        "Helmet",
        "Jersey",
      ],
      Books: [
        "Novel",
        "Textbook",
        "Manual",
        "Guide",
        "Biography",
        "Fiction",
        "Non-Fiction",
        "Encyclopedia",
      ],
      "Toys & Games": [
        "Action Figure",
        "Board Game",
        "Puzzle",
        "Doll",
        "Car",
        "Robot",
        "Building Set",
        "Video Game",
      ],
      "Health & Beauty": [
        "Shampoo",
        "Cream",
        "Soap",
        "Perfume",
        "Makeup",
        "Skincare",
        "Vitamin",
        "Supplement",
      ],
      Automotive: [
        "Tire",
        "Battery",
        "Oil",
        "Filter",
        "Light",
        "Brake Pad",
        "Tool Set",
        "Car Cover",
      ],
      "Food & Beverages": [
        "Coffee",
        "Tea",
        "Snack",
        "Juice",
        "Water",
        "Energy Drink",
        "Protein Bar",
        "Supplement",
      ],
      "Office Supplies": [
        "Pen",
        "Notebook",
        "Stapler",
        "Paper",
        "Folder",
        "Calculator",
        "Printer",
        "Desk Organizer",
      ],
      "Pet Supplies": [
        "Dog Food",
        "Cat Food",
        "Toy",
        "Leash",
        "Bed",
        "Collar",
        "Treats",
        "Carrier",
      ],
      Jewelry: [
        "Ring",
        "Necklace",
        "Bracelet",
        "Earrings",
        "Watch",
        "Pendant",
        "Chain",
        "Cufflinks",
      ],
    };

    const types = productTypes[category] || ["Product"];
    const type = faker.helpers.arrayElement(types);
    const model = faker.string.alphanumeric({
      length: { min: 3, max: 8 },
      casing: "upper",
    });

    return `${brand} ${type} ${model}`;
  }

  /**
   * Generate CSV file with dummy products - Optimized for large datasets
   */
  async generateCSV(count, filePath) {
    return new Promise((resolve, reject) => {
      const writeStream = createWriteStream(filePath);
      const csvStream = stringify({
        header: true,
        columns: [
          "productId",
          "name",
          "description",
          "price",
          "category",
          "brand",
          "rating",
          "stock",
          "createdAt",
        ],
      });

      csvStream.pipe(writeStream);

      let generated = 0;
      const batchSize = 1000; // Smaller batches for better memory management
      let progressInterval;

      const generateBatch = () => {
        const batchCount = Math.min(batchSize, count - generated);

        for (let i = 0; i < batchCount; i++) {
          const product = this.generateProduct();
          csvStream.write(product);
        }

        generated += batchCount;

        // Log progress for large datasets
        if (count >= 100000 && generated % 100000 === 0) {
          logger.info(
            `Generated ${generated}/${count} products (${Math.round(
              (generated / count) * 100
            )}%)`
          );
        }

        if (generated >= count) {
          csvStream.end();
          if (progressInterval) clearInterval(progressInterval);
        } else {
          // Use setImmediate to avoid blocking the event loop and allow garbage collection
          setImmediate(generateBatch);
        }
      };

      // Set up progress logging for very large datasets
      if (count >= 1000000) {
        progressInterval = setInterval(() => {
          logger.info(
            `Progress: ${generated}/${count} products (${Math.round(
              (generated / count) * 100
            )}%)`
          );
        }, 30000); // Log every 30 seconds
      }

      csvStream.on("error", (error) => {
        logger.error("CSV generation error:", error);
        if (progressInterval) clearInterval(progressInterval);
        reject(error);
      });

      writeStream.on("error", (error) => {
        logger.error("File write error:", error);
        if (progressInterval) clearInterval(progressInterval);
        reject(error);
      });

      writeStream.on("finish", () => {
        logger.info(`CSV file generated: ${filePath} with ${count} products`);
        if (progressInterval) clearInterval(progressInterval);
        resolve({
          filePath,
          count,
          size: writeStream.bytesWritten,
        });
      });

      // Start generation
      generateBatch();
    });
  }

  /**
   * Generate Excel file with dummy products - Memory optimized
   */
  async generateExcel(count, filePath) {
    // For very large Excel files, we need to limit the size due to Excel and memory constraints
    if (count > 1000000) {
      throw new Error(
        "Excel format is limited to 1 million records. Please use CSV format for larger datasets."
      );
    }

    try {
      logger.info(`Generating ${count} products for Excel file...`);

      // Generate data in smaller chunks and write incrementally
      const workbook = xlsxUtils.book_new();
      const chunkSize = 50000; // Process 50k records at a time
      let allData = [];

      for (let i = 0; i < count; i += chunkSize) {
        const batchCount = Math.min(chunkSize, count - i);
        const chunk = [];

        for (let j = 0; j < batchCount; j++) {
          chunk.push(this.generateProduct());
        }

        allData.push(...chunk);

        // Log progress
        if (i > 0 && i % 100000 === 0) {
          logger.info(
            `Generated ${i}/${count} products for Excel (${Math.round(
              (i / count) * 100
            )}%)`
          );
        }

        // Force garbage collection opportunity
        if (global.gc && i % (chunkSize * 2) === 0) {
          global.gc();
        }
      }

      // Create worksheet from data
      logger.info("Creating Excel worksheet...");
      const worksheet = xlsxUtils.json_to_sheet(allData);

      // Add worksheet to workbook
      xlsxUtils.book_append_sheet(workbook, worksheet, "Products");

      // Write file
      logger.info("Writing Excel file...");
      writeFile(workbook, filePath);

      // Clear memory
      allData = null;
      if (global.gc) global.gc();

      const stats = await import("fs/promises").then((fs) => fs.stat(filePath));

      logger.info(`Excel file generated: ${filePath} with ${count} products`);

      return {
        filePath,
        count,
        size: stats.size,
      };
    } catch (error) {
      logger.error("Excel generation error:", error);
      throw error;
    }
  }

  /**
   * Generate dummy dataset (CSV or Excel) - Memory optimized
   */
  async generateDummyDataset(count, format = "csv") {
    try {
      // Validate input
      if (count <= 0) {
        throw new Error("Count must be greater than 0");
      }

      if (count > 50000000) {
        throw new Error(
          "Maximum count is 50 million records for performance reasons"
        );
      }

      // For Excel, limit to 1 million due to memory constraints
      if (
        (format.toLowerCase() === "excel" || format.toLowerCase() === "xlsx") &&
        count > 1000000
      ) {
        throw new Error(
          "Excel format is limited to 1 million records. Please use CSV for larger datasets."
        );
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const fileName = `products_${count}_${timestamp}.${format}`;
      const filePath = path.join(process.cwd(), "data", fileName);

      const startTime = Date.now();

      logger.info(
        `Starting generation of ${count} records in ${format} format...`
      );

      let result;
      if (format.toLowerCase() === "excel" || format.toLowerCase() === "xlsx") {
        result = await this.generateExcel(count, filePath);
      } else {
        result = await this.generateCSV(count, filePath);
      }

      const duration = Date.now() - startTime;
      logger.info(
        `Dataset generation completed in ${duration}ms (${Math.round(
          duration / 1000
        )}s)`
      );

      return {
        ...result,
        format,
        generationTime: duration,
      };
    } catch (error) {
      logger.error("Dataset generation failed:", error);
      throw new Error(`Dataset generation failed: ${error.message}`);
    }
  }
}

export default new CSVGenerator();
