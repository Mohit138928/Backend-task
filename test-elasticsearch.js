// Test Elasticsearch connection
import "dotenv/config";
import { Client } from "@elastic/elasticsearch";

async function testElasticsearchConnection() {
  try {
    console.log("🔍 Testing Elasticsearch connection...");
    console.log("Node:", process.env.ELASTICSEARCH_NODE);
    console.log("Username:", process.env.ELASTICSEARCH_USERNAME || "None");
    console.log(
      "Password:",
      process.env.ELASTICSEARCH_PASSWORD ? "***" : "None"
    );

    const config = {
      node: process.env.ELASTICSEARCH_NODE,
      requestTimeout: 10000,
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

    const client = new Client(config);

    // Test connection
    const response = await client.ping();
    console.log("✅ Elasticsearch connection successful!");

    // Get cluster info
    const info = await client.info();
    console.log("📊 Cluster Info:");
    console.log("- Name:", info.name);
    console.log("- Version:", info.version.number);
    console.log("- Cluster Name:", info.cluster_name);

    // Test creating an index
    try {
      const indexExists = await client.indices.exists({
        index: "test-connection",
      });
      if (!indexExists) {
        await client.indices.create({ index: "test-connection" });
        console.log("✅ Test index created successfully");
      } else {
        console.log("✅ Test index already exists");
      }

      // Clean up test index
      await client.indices.delete({ index: "test-connection" });
      console.log("🧹 Test index cleaned up");
    } catch (indexError) {
      console.log(
        "⚠️  Index operations failed (but connection works):",
        indexError.message
      );
    }
  } catch (error) {
    console.error("❌ Elasticsearch connection failed:");
    console.error("Error:", error.message);

    if (error.message.includes("ECONNREFUSED")) {
      console.log("\n💡 Troubleshooting tips:");
      console.log("1. Make sure Elasticsearch is running");
      console.log("2. Check if the URL is correct");
      console.log("3. For local setup, try: http://localhost:9200");
      console.log("4. Run: docker-compose up -d elasticsearch");
    } else if (error.message.includes("Unauthorized")) {
      console.log("\n💡 Authentication issues:");
      console.log("1. Check your username and password");
      console.log("2. For local development, try without authentication");
      console.log(
        "3. For Elastic Cloud, get credentials from cloud.elastic.co"
      );
    }
  }
}

testElasticsearchConnection();
