const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
const { MongoClient, ServerApiVersion } = require("mongodb");

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error("Missing MONGODB_URI in backend/.env");
}

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    deprecationErrors: true,
  },
});

/**
 * Connects to MongoDB Atlas and verifies the connection before returning the database handle.
 */
async function connectToDatabase(dbName = "jnaMalls") {
  await client.connect();
  const db = client.db(dbName);
  await db.command({ ping: 1 });
  console.log(`Connected to MongoDB Atlas (database: ${dbName})`);
  return db;
}

module.exports = { connectToDatabase, client };
