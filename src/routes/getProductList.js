import productService from "../services/productService.js";
import { logger } from "../utils/logger.js";

export default async function getProductListRoutes(fastify, options) {
  // GET /get-product-list - Main product search and listing endpoint
  fastify.get(
    "/get-product-list",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            search: {
              type: "string",
              description: "Search term for product name and description",
            },
            category: {
              type: "string",
              description: "Filter by product category",
            },
            brand: {
              type: "string",
              description: "Filter by product brand",
            },
            minPrice: {
              type: "number",
              minimum: 0,
              description: "Minimum price filter",
            },
            maxPrice: {
              type: "number",
              minimum: 0,
              description: "Maximum price filter",
            },
            page: {
              type: "integer",
              minimum: 1,
              default: 1,
              description: "Page number for pagination",
            },
            limit: {
              type: "integer",
              minimum: 1,
              maximum: 100,
              default: 20,
              description: "Number of items per page",
            },
            sort: {
              type: "string",
              enum: [
                "createdAt:desc",
                "createdAt:asc",
                "price:desc",
                "price:asc",
                "rating:desc",
                "rating:asc",
                "name:asc",
                "name:desc",
                "stock:desc",
                "stock:asc",
              ],
              default: "createdAt:desc",
              description: "Sort field and direction",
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
                  products: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        productId: { type: "string" },
                        name: { type: "string" },
                        description: { type: "string" },
                        price: { type: "number" },
                        category: { type: "string" },
                        brand: { type: "string" },
                        rating: { type: "number" },
                        stock: { type: "integer" },
                        createdAt: { type: "string" },
                      },
                    },
                  },
                  pagination: {
                    type: "object",
                    properties: {
                      total: { type: "integer" },
                      page: { type: "integer" },
                      limit: { type: "integer" },
                      totalPages: { type: "integer" },
                      hasNextPage: { type: "boolean" },
                      hasPrevPage: { type: "boolean" },
                    },
                  },
                  filters: {
                    type: "object",
                    properties: {
                      search: { type: "string" },
                      category: { type: "string" },
                      brand: { type: "string" },
                      minPrice: { type: "number" },
                      maxPrice: { type: "number" },
                      sort: { type: "string" },
                    },
                  },
                  performance: {
                    type: "object",
                    properties: {
                      queryTime: { type: "integer" },
                      cached: { type: "boolean" },
                    },
                  },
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

      try {
        const {
          search,
          category,
          brand,
          minPrice,
          maxPrice,
          page = 1,
          limit = 20,
          sort = "createdAt:desc",
        } = request.query;

        // Validate pagination parameters
        if (page < 1) {
          return reply.status(400).send({
            success: false,
            error: "Invalid page number",
            message: "Page number must be greater than 0",
          });
        }

        if (limit < 1 || limit > 100) {
          return reply.status(400).send({
            success: false,
            error: "Invalid limit",
            message: "Limit must be between 1 and 100",
          });
        }

        // Validate price range
        if (
          minPrice !== undefined &&
          maxPrice !== undefined &&
          minPrice > maxPrice
        ) {
          return reply.status(400).send({
            success: false,
            error: "Invalid price range",
            message: "Minimum price cannot be greater than maximum price",
          });
        }

        // Build search parameters
        const searchParams = {
          search: search?.trim(),
          category: category?.trim(),
          brand: brand?.trim(),
          minPrice: minPrice || 0,
          maxPrice: maxPrice || Infinity,
          page: parseInt(page),
          limit: parseInt(limit),
          sort,
        };

        // Remove empty parameters
        Object.keys(searchParams).forEach((key) => {
          if (
            searchParams[key] === undefined ||
            searchParams[key] === "" ||
            (typeof searchParams[key] === "number" &&
              !isFinite(searchParams[key]))
          ) {
            delete searchParams[key];
          }
        });

        logger.info("Product search request:", searchParams);

        // Search products
        const result = await productService.searchProducts(searchParams);

        const responseTime = Date.now() - startTime;

        return reply.send({
          success: true,
          data: {
            products: result.products,
            pagination: {
              total: result.total,
              page: result.page,
              limit: result.limit,
              totalPages: result.totalPages,
              hasNextPage: result.hasNextPage,
              hasPrevPage: result.hasPrevPage,
            },
            filters: {
              search: search || null,
              category: category || null,
              brand: brand || null,
              minPrice: minPrice || null,
              maxPrice: maxPrice || null,
              sort,
            },
            performance: {
              queryTime: result.queryTime,
              responseTime,
              cached: result.queryTime < 10, // Assume cached if very fast
            },
          },
          message: `Found ${result.total} products`,
        });
      } catch (error) {
        logger.error("Product list error:", error);

        return reply.status(400).send({
          success: false,
          error: error.message,
          message: "Failed to retrieve product list",
        });
      }
    }
  );

  // GET /products/:productId - Get single product by ID
  fastify.get(
    "/products/:productId",
    {
      schema: {
        params: {
          type: "object",
          properties: {
            productId: { type: "string" },
          },
          required: ["productId"],
        },
        response: {
          200: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              data: {
                type: "object",
                properties: {
                  productId: { type: "string" },
                  name: { type: "string" },
                  description: { type: "string" },
                  price: { type: "number" },
                  category: { type: "string" },
                  brand: { type: "string" },
                  rating: { type: "number" },
                  stock: { type: "integer" },
                  createdAt: { type: "string" },
                },
              },
              message: { type: "string" },
            },
          },
          404: {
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
      try {
        const { productId } = request.params;

        const product = await productService.getProductById(productId);

        if (!product) {
          return reply.status(404).send({
            success: false,
            error: "Product not found",
            message: `Product with ID ${productId} does not exist`,
          });
        }

        return reply.send({
          success: true,
          data: product,
          message: "Product retrieved successfully",
        });
      } catch (error) {
        logger.error("Get product error:", error);

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to retrieve product",
        });
      }
    }
  );

  // GET /products/stats - Get product statistics
  fastify.get(
    "/products/stats",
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
                  totalProducts: { type: "integer" },
                  avgPrice: { type: "number" },
                  avgRating: { type: "number" },
                  totalStock: { type: "integer" },
                  minPrice: { type: "number" },
                  maxPrice: { type: "number" },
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
        const stats = await productService.getProductStats();

        return reply.send({
          success: true,
          data: stats,
          message: "Product statistics retrieved successfully",
        });
      } catch (error) {
        logger.error("Get product stats error:", error);

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to retrieve product statistics",
        });
      }
    }
  );

  // GET /products/categories - Get list of all categories
  fastify.get(
    "/products/categories",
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
                  categories: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        category: { type: "string" },
                        count: { type: "integer" },
                      },
                    },
                  },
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
        // This could be cached for better performance
        const cacheKey = "products:categories";

        // Try to get from cache first
        const { getCache, setCache } = await import("../db/redisClient.js");
        let categories = await getCache(cacheKey);

        if (!categories) {
          const { getDB } = await import("../db/mongoClient.js");
          const db = getDB();
          const collection = db.collection("products");

          categories = await collection
            .aggregate([
              {
                $group: {
                  _id: "$category",
                  count: { $sum: 1 },
                },
              },
              {
                $project: {
                  _id: 0,
                  category: "$_id",
                  count: 1,
                },
              },
              {
                $sort: { count: -1 },
              },
            ])
            .toArray();

          // Cache for 5 minutes
          await setCache(cacheKey, categories, 300);
        }

        return reply.send({
          success: true,
          data: { categories },
          message: "Categories retrieved successfully",
        });
      } catch (error) {
        logger.error("Get categories error:", error);

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to retrieve categories",
        });
      }
    }
  );

  // GET /products/brands - Get list of all brands
  fastify.get(
    "/products/brands",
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
                  brands: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        brand: { type: "string" },
                        count: { type: "integer" },
                      },
                    },
                  },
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
        // This could be cached for better performance
        const cacheKey = "products:brands";

        // Try to get from cache first
        const { getCache, setCache } = await import("../db/redisClient.js");
        let brands = await getCache(cacheKey);

        if (!brands) {
          const { getDB } = await import("../db/mongoClient.js");
          const db = getDB();
          const collection = db.collection("products");

          brands = await collection
            .aggregate([
              {
                $group: {
                  _id: "$brand",
                  count: { $sum: 1 },
                },
              },
              {
                $project: {
                  _id: 0,
                  brand: "$_id",
                  count: 1,
                },
              },
              {
                $sort: { count: -1 },
              },
            ])
            .toArray();

          // Cache for 5 minutes
          await setCache(cacheKey, brands, 300);
        }

        return reply.send({
          success: true,
          data: { brands },
          message: "Brands retrieved successfully",
        });
      } catch (error) {
        logger.error("Get brands error:", error);

        return reply.status(500).send({
          success: false,
          error: error.message,
          message: "Failed to retrieve brands",
        });
      }
    }
  );
}
