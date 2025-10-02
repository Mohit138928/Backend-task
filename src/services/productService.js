import { getDB } from "../db/mongoClient.js";
import { getElasticsearchClient } from "../db/elasticClient.js";
import { setCache, getCache, clearCachePattern } from "../db/redisClient.js";
import { logger } from "../utils/logger.js";

export class ProductService {
  constructor() {
    this.batchSize = parseInt(process.env.BATCH_SIZE) || 25000;
    this.cacheTTL = parseInt(process.env.CACHE_TTL) || 60;
  }

  /**
   * Bulk insert products into MongoDB and sync with Elasticsearch
   */
  async bulkInsertProducts(products) {
    const db = getDB();
    const collection = db.collection("products");
    const esClient = getElasticsearchClient();

    let totalInserted = 0;
    const totalProducts = products.length;

    try {
      // Process in batches
      for (let i = 0; i < totalProducts; i += this.batchSize) {
        const batch = products.slice(i, i + this.batchSize);
        const startTime = Date.now();

        try {
          // Insert batch into MongoDB
          const result = await collection.insertMany(batch, {
            ordered: false,
            writeConcern: { w: 1, j: false },
          });

          totalInserted += result.insertedCount;

          // Sync batch with Elasticsearch
          await this.syncBatchToElasticsearch(batch);

          const duration = Date.now() - startTime;
          logger.info(
            `Inserted batch ${Math.floor(i / this.batchSize) + 1}: ${
              result.insertedCount
            } products in ${duration}ms`
          );
        } catch (error) {
          logger.error(
            `Error inserting batch ${Math.floor(i / this.batchSize) + 1}:`,
            error
          );

          // Continue with next batch even if current batch fails
          if (error.writeErrors) {
            totalInserted += batch.length - error.writeErrors.length;
          }
        }
      }

      // Clear cache after bulk insert
      await clearCachePattern("products:*");

      return {
        totalInserted,
        totalAttempted: totalProducts,
        success: true,
      };
    } catch (error) {
      logger.error("Bulk insert failed:", error);
      throw new Error(`Bulk insert failed: ${error.message}`);
    }
  }

  /**
   * Sync a batch of products to Elasticsearch
   */
  async syncBatchToElasticsearch(products) {
    const esClient = getElasticsearchClient();

    // Skip if Elasticsearch is not available
    if (!esClient) {
      logger.warn("Elasticsearch not available - skipping sync");
      return;
    }

    try {
      const body = [];

      products.forEach((product) => {
        body.push({
          index: {
            _index: "products",
            _id: product.productId,
          },
        });
        body.push({
          productId: product.productId,
          name: product.name,
          description: product.description,
          price: product.price,
          category: product.category,
          brand: product.brand,
          rating: product.rating,
          stock: product.stock,
          createdAt: product.createdAt,
        });
      });

      if (body.length > 0) {
        const result = await esClient.bulk({
          body,
          refresh: false,
          timeout: "30s",
        });

        if (result.errors) {
          const errorCount = result.items.filter(
            (item) => item.index && item.index.error
          ).length;
          logger.warn(`Elasticsearch sync completed with ${errorCount} errors`);
        }
      }
    } catch (error) {
      logger.error("Elasticsearch sync failed:", error);
      // Don't throw error to avoid stopping the main bulk insert process
    }
  }

  /**
   * Search and filter products with caching
   */
  async searchProducts(params) {
    const {
      search = "",
      category = "",
      brand = "",
      minPrice = 0,
      maxPrice = Infinity,
      page = 1,
      limit = 20,
      sort = "createdAt:desc",
    } = params;

    // Generate cache key
    const cacheKey = `products:${JSON.stringify(params)}`;

    try {
      // Check cache first
      const cachedResult = await getCache(cacheKey);
      if (cachedResult) {
        logger.info("Returning cached result");
        return cachedResult;
      }

      // Search using Elasticsearch for better performance
      const result = await this.searchWithElasticsearch(params);

      // Cache the result
      await setCache(cacheKey, result, this.cacheTTL);

      return result;
    } catch (error) {
      logger.error("Product search failed:", error);

      // Fallback to MongoDB if Elasticsearch fails
      logger.info("Falling back to MongoDB search");
      return await this.searchWithMongoDB(params);
    }
  }

  /**
   * Search products using Elasticsearch
   */
  async searchWithElasticsearch(params) {
    const esClient = getElasticsearchClient();

    // If Elasticsearch is not available, fall back to MongoDB
    if (!esClient) {
      logger.info("Elasticsearch not available, using MongoDB fallback");
      return await this.searchWithMongoDB(params);
    }

    const {
      search = "",
      category = "",
      brand = "",
      minPrice = 0,
      maxPrice = Infinity,
      page = 1,
      limit = 20,
      sort = "createdAt:desc",
    } = params;

    const offset = (page - 1) * limit;
    const [sortField, sortOrder] = sort.split(":");

    // Build Elasticsearch query
    const query = {
      bool: {
        must: [],
        filter: [],
      },
    };

    // Full-text search
    if (search) {
      query.bool.must.push({
        multi_match: {
          query: search,
          fields: ["name^2", "description"],
          type: "best_fields",
          fuzziness: "AUTO",
        },
      });
    }

    // Filters
    if (category) {
      query.bool.filter.push({ term: { category } });
    }

    if (brand) {
      query.bool.filter.push({ term: { brand } });
    }

    if (minPrice > 0 || maxPrice < Infinity) {
      const priceRange = {};
      if (minPrice > 0) priceRange.gte = minPrice;
      if (maxPrice < Infinity) priceRange.lte = maxPrice;

      query.bool.filter.push({
        range: { price: priceRange },
      });
    }

    // If no search criteria, match all
    if (query.bool.must.length === 0 && query.bool.filter.length === 0) {
      query.bool.must.push({ match_all: {} });
    }

    const searchBody = {
      query,
      from: offset,
      size: limit,
      sort: [
        {
          [sortField]: { order: sortOrder },
        },
      ],
      _source: true,
    };

    const startTime = Date.now();
    const response = await esClient.search({
      index: "products",
      body: searchBody,
    });

    const duration = Date.now() - startTime;
    logger.info(`Elasticsearch query completed in ${duration}ms`);

    return {
      products: response.hits.hits.map((hit) => hit._source),
      total: response.hits.total.value,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(response.hits.total.value / limit),
      hasNextPage: page * limit < response.hits.total.value,
      hasPrevPage: page > 1,
      queryTime: duration,
    };
  }

  /**
   * Search products using MongoDB (fallback)
   */
  async searchWithMongoDB(params) {
    const db = getDB();
    const collection = db.collection("products");
    const {
      search = "",
      category = "",
      brand = "",
      minPrice = 0,
      maxPrice = Infinity,
      page = 1,
      limit = 20,
      sort = "createdAt:desc",
    } = params;

    const offset = (page - 1) * limit;
    const [sortField, sortOrder] = sort.split(":");

    // Build MongoDB query
    const filter = {};

    if (search) {
      filter.$text = { $search: search };
    }

    if (category) {
      filter.category = category;
    }

    if (brand) {
      filter.brand = brand;
    }

    if (minPrice > 0 || maxPrice < Infinity) {
      filter.price = {};
      if (minPrice > 0) filter.price.$gte = minPrice;
      if (maxPrice < Infinity) filter.price.$lte = maxPrice;
    }

    const sortOption = { [sortField]: sortOrder === "desc" ? -1 : 1 };

    const startTime = Date.now();

    const [products, total] = await Promise.all([
      collection
        .find(filter)
        .sort(sortOption)
        .skip(offset)
        .limit(parseInt(limit))
        .toArray(),
      collection.countDocuments(filter),
    ]);

    const duration = Date.now() - startTime;
    logger.info(`MongoDB query completed in ${duration}ms`);

    return {
      products,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
      queryTime: duration,
    };
  }

  /**
   * Get product by ID
   */
  async getProductById(productId) {
    const cacheKey = `product:${productId}`;

    try {
      // Check cache first
      const cachedProduct = await getCache(cacheKey);
      if (cachedProduct) {
        return cachedProduct;
      }

      const db = getDB();
      const collection = db.collection("products");
      const product = await collection.findOne({ productId });

      if (product) {
        await setCache(cacheKey, product, this.cacheTTL * 5); // Cache individual products longer
      }

      return product;
    } catch (error) {
      logger.error("Get product by ID failed:", error);
      throw new Error(`Failed to get product: ${error.message}`);
    }
  }

  /**
   * Get product statistics
   */
  async getProductStats() {
    const cacheKey = "products:stats";

    try {
      const cachedStats = await getCache(cacheKey);
      if (cachedStats) {
        return cachedStats;
      }

      const db = getDB();
      const collection = db.collection("products");

      const stats = await collection
        .aggregate([
          {
            $group: {
              _id: null,
              totalProducts: { $sum: 1 },
              avgPrice: { $avg: "$price" },
              avgRating: { $avg: "$rating" },
              totalStock: { $sum: "$stock" },
              minPrice: { $min: "$price" },
              maxPrice: { $max: "$price" },
            },
          },
          {
            $project: {
              _id: 0,
              totalProducts: 1,
              avgPrice: { $round: ["$avgPrice", 2] },
              avgRating: { $round: ["$avgRating", 2] },
              totalStock: 1,
              minPrice: 1,
              maxPrice: 1,
            },
          },
        ])
        .toArray();

      const result = stats[0] || {
        totalProducts: 0,
        avgPrice: 0,
        avgRating: 0,
        totalStock: 0,
        minPrice: 0,
        maxPrice: 0,
      };

      await setCache(cacheKey, result, this.cacheTTL * 10); // Cache stats longer

      return result;
    } catch (error) {
      logger.error("Get product stats failed:", error);
      throw new Error(`Failed to get stats: ${error.message}`);
    }
  }
}

export default new ProductService();
