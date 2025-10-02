# E-commerce Backend API

## 🚀 High-Performance E-commerce Backend

A scalable, high-performance backend for e-commerce applications built with **Fastify**, **MongoDB**, **Elasticsearch**, and **Redis**. Designed to handle millions of products with fast bulk imports, low-latency search/filter/pagination, and optimized caching.

### ⚙️ Tech Stack
- **Fastify** - High-performance Node.js web framework
- **MongoDB** - Primary database for storing product data
- **Elasticsearch** - Search layer for full-text search and filtering
- **Redis** - Caching layer for frequently accessed queries
- **Node.js (ESM)** - Backend runtime

---

## 📋 Prerequisites

Before running the application, ensure you have the following installed:

- **Node.js** (v18 or higher)
- **MongoDB** (v5.0 or higher)
- **Elasticsearch** (v8.0 or higher)
- **Redis** (v6.0 or higher)

---

## 🛠️ Installation & Setup

### 1. Clone the Repository
```bash
git clone <repository-url>
cd ecommerce-backend
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Configuration
Copy the `.env` file and configure your database connections:

```bash
# Environment Configuration
NODE_ENV=development
PORT=3000

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/ecommerce

# Elasticsearch Configuration
ELASTICSEARCH_NODE=http://localhost:9200
ELASTICSEARCH_USERNAME=
ELASTICSEARCH_PASSWORD=

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Application Configuration
LOG_LEVEL=info
CACHE_TTL=60
BATCH_SIZE=25000
MAX_FILE_SIZE=100MB
```

### 4. Start the Services

#### MongoDB
```bash
mongod --dbpath /path/to/your/data
```

#### Elasticsearch
```bash
./bin/elasticsearch
```

#### Redis
```bash
redis-server
```

### 5. Run the Application
```bash
# Development mode
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:3000`

---

## 📚 API Documentation

### 🔄 Core Endpoints

#### 1. Generate Dummy Dataset
**POST** `/generate-dummy-product-dataset`

Generate a dummy dataset with millions of product records.

**Request Body:**
```json
{
  "count": 1000000,
  "format": "csv",
  "download": false
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "filePath": "/path/to/products_1000000_2024-01-15.csv",
    "fileName": "products_1000000_2024-01-15.csv",
    "count": 1000000,
    "size": 125000000,
    "format": "csv",
    "generationTime": 45000,
    "downloadUrl": "/download/products_1000000_2024-01-15.csv"
  },
  "message": "Successfully generated 1000000 products in csv format"
}
```

#### 2. Bulk Product Import
**POST** `/bulk-product-import`

Import products from CSV/Excel files with streaming support.

**Request:** Multipart form data with file upload

**Response:**
```json
{
  "success": true,
  "data": {
    "totalProcessed": 1000000,
    "totalInserted": 995000,
    "totalErrors": 5000,
    "processingTime": 120000,
    "fileName": "products.csv",
    "fileSize": 125000000
  },
  "message": "Successfully imported 995000 products from products.csv"
}
```

#### 3. Product Search & List
**GET** `/get-product-list`

Search, filter, and paginate products with Redis caching.

**Query Parameters:**
- `search` - Full-text search term
- `category` - Filter by category
- `brand` - Filter by brand
- `minPrice` - Minimum price filter
- `maxPrice` - Maximum price filter
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20, max: 100)
- `sort` - Sort field and direction (e.g., 'price:asc', 'rating:desc')

**Example:**
```
GET /get-product-list?search=smartphone&category=Electronics&minPrice=100&maxPrice=1000&page=1&limit=20&sort=price:asc
```

**Response:**
```json
{
  "success": true,
  "data": {
    "products": [...],
    "pagination": {
      "total": 15000,
      "page": 1,
      "limit": 20,
      "totalPages": 750,
      "hasNextPage": true,
      "hasPrevPage": false
    },
    "filters": {
      "search": "smartphone",
      "category": "Electronics",
      "minPrice": 100,
      "maxPrice": 1000,
      "sort": "price:asc"
    },
    "performance": {
      "queryTime": 25,
      "responseTime": 30,
      "cached": false
    }
  },
  "message": "Found 15000 products"
}
```

### 🔍 Additional Endpoints

- **GET** `/products/:productId` - Get single product by ID
- **GET** `/products/stats` - Get product statistics
- **GET** `/products/categories` - Get list of all categories
- **GET** `/products/brands` - Get list of all brands
- **GET** `/generated-files` - List generated files
- **GET** `/download/:fileName` - Download files
- **GET** `/bulk-import/template` - Download import template
- **GET** `/health` - Health check

---

## 🎯 Performance Features

### 🚀 High-Performance Bulk Import
- **Stream-based parsing** for large CSV/Excel files
- **Batch insertion** (10K-50K records per batch)
- **Parallel processing** with MongoDB `insertMany()`
- **Automatic Elasticsearch synchronization**

### ⚡ Ultra-Fast Search (≤50ms)
- **Elasticsearch** for full-text search and filtering
- **Redis caching** with 60-second TTL
- **Optimized MongoDB indexes**
- **Smart query optimization**

### 📊 Scalability Features
- **Connection pooling** for all databases
- **Graceful error handling** and recovery
- **Request timeout** and rate limiting
- **Comprehensive logging** with structured output

---

## 🏗️ Project Structure

```
src/
├─ index.js              # Fastify server entrypoint
├─ routes/
│  ├─ generateDummy.js   # Dummy data generation API
│  ├─ bulkImport.js      # Bulk import API
│  └─ getProductList.js  # Product search/list API
├─ db/
│  ├─ mongoClient.js     # MongoDB connection & indexes
│  ├─ elasticClient.js   # Elasticsearch connection & mapping
│  └─ redisClient.js     # Redis connection & caching utils
├─ services/
│  └─ productService.js  # Business logic layer
├─ utils/
│  ├─ csvGenerator.js    # CSV/Excel generation
│  ├─ csvParser.js       # CSV/Excel parsing
│  └─ logger.js          # Structured logging
└─ data/                 # Generated files storage
```

---

## 🔧 Configuration

### MongoDB Indexes
The application automatically creates these indexes for optimal performance:

```javascript
// Text search index
db.products.createIndex({ name: "text", description: "text" })

// Compound filtering index
db.products.createIndex({ category: 1, price: 1, brand: 1 })

// Individual field indexes
db.products.createIndex({ productId: 1 }, { unique: true })
db.products.createIndex({ createdAt: -1 })
db.products.createIndex({ rating: -1 })
```

### Elasticsearch Mapping
Optimized mapping for fast search and filtering:

```json
{
  "properties": {
    "productId": { "type": "keyword" },
    "name": { 
      "type": "text", 
      "analyzer": "product_analyzer",
      "fields": { "keyword": { "type": "keyword" } }
    },
    "description": { "type": "text", "analyzer": "product_analyzer" },
    "price": { "type": "float" },
    "category": { "type": "keyword" },
    "brand": { "type": "keyword" },
    "rating": { "type": "float" },
    "stock": { "type": "integer" },
    "createdAt": { "type": "date" }
  }
}
```

---

## 📈 Performance Benchmarks

### Target Performance
- **Bulk Import**: 1M+ records in 2-3 minutes
- **Search Response**: ≤50ms with proper caching
- **Concurrent Users**: 1000+ simultaneous requests
- **Data Scale**: 10M+ product records

### Optimization Techniques
- **Batch processing** with configurable batch sizes
- **Connection pooling** for all database connections
- **Smart caching** with Redis TTL
- **Elasticsearch query optimization**
- **MongoDB compound indexes**

---

## 🛡️ Error Handling & Monitoring

### Comprehensive Error Handling
- **Validation errors** with detailed messages
- **File upload errors** with size limits
- **Database connection failures** with retry logic
- **Graceful degradation** (MongoDB fallback for Elasticsearch)

### Logging & Monitoring
- **Structured logging** with Pino
- **Performance metrics** tracking
- **Health check endpoints**
- **Request/response timing**

---

## 🔄 Development Workflow

### Running in Development
```bash
npm run dev
```

### Testing File Upload
```bash
# Generate test data
curl -X POST http://localhost:3000/generate-dummy-product-dataset \
  -H "Content-Type: application/json" \
  -d '{"count": 10000, "format": "csv", "download": true}'

# Import the generated file
curl -X POST http://localhost:3000/bulk-product-import \
  -F "file=@./data/products_10000_*.csv"
```

### Performance Testing
```bash
# Test search performance
curl "http://localhost:3000/get-product-list?search=smartphone&limit=50" \
  -w "\nTime: %{time_total}s\n"
```

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

---

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

## 🆘 Support

For issues and questions:
- Create an issue on GitHub
- Check the logs in `./logs/` directory
- Use the `/health` endpoint for system status

---

**Built with ❤️ for high-performance e-commerce applications**