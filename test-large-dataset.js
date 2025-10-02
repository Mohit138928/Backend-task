// Test large dataset generation without server
import "dotenv/config";
import csvGenerator from "./src/utils/csvGenerator.js";
import { logger } from "./src/utils/logger.js";

async function testLargeDataset() {
  try {
    console.log("🧪 Testing large dataset generation...");

    // Test with 100K first
    console.log("\n📊 Testing 100,000 records...");
    const result1 = await csvGenerator.generateDummyDataset(100000, "csv");
    console.log("✅ 100K records completed:", result1);

    // Test with 1M
    console.log("\n📊 Testing 1,000,000 records...");
    const result2 = await csvGenerator.generateDummyDataset(1000000, "csv");
    console.log("✅ 1M records completed:", result2);

    // Test with 5M
    console.log("\n📊 Testing 5,000,000 records...");
    const result3 = await csvGenerator.generateDummyDataset(5000000, "csv");
    console.log("✅ 5M records completed:", result3);

    // Test with 10M
    console.log("\n📊 Testing 10,000,000 records...");
    const result4 = await csvGenerator.generateDummyDataset(10000000, "csv");
    console.log("✅ 10M records completed:", result4);

    console.log("\n🎉 All tests completed successfully!");
  } catch (error) {
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  }
}

testLargeDataset();
