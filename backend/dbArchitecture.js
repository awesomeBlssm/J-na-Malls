const { connectToDatabase, client } = require("./dbConnect");

const COLLECTIONS = [
  // 1. USERS COLLECTION (Includes embedded Buyer Addresses & Cashier Branch link)
  {
    name: "users",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["full_name", "email", "password_hash", "role", "is_active"],
        properties: {
          full_name: { bsonType: "string" },
          email: { bsonType: "string" },
          phone_number: { bsonType: ["string", "null"] },
          password_hash: { bsonType: "string" },
          role: { enum: ["buyer", "seller", "super_admin", "cashier"] },
          // Populated only for 'cashier' role; null for others
          assigned_branch_id: { bsonType: ["objectId", "null"] },
          // Embedded Shopee-style saved shipping addresses for 'buyer' role
          addresses: {
            bsonType: "array",
            items: {
              bsonType: "object",
              required: [
                "label",
                "recipient_name",
                "recipient_phone",
                "street_address",
                "city",
                "province",
              ],
              properties: {
                address_id: { bsonType: "objectId" },
                label: { bsonType: "string" },
                recipient_name: { bsonType: "string" },
                recipient_phone: { bsonType: "string" },
                street_address: { bsonType: "string" },
                barangay: { bsonType: ["string", "null"] },
                city: { bsonType: "string" },
                province: { bsonType: "string" },
                postal_code: { bsonType: ["string", "null"] },
                is_default: { bsonType: "bool" },
              },
            },
          },
          is_active: { bsonType: "bool" },
          created_at: { bsonType: "date" },
        },
      },
    },
    indexes: [{ key: { email: 1 }, options: { unique: true } }],
  },

  // 2. STORES COLLECTION (Brand + Embedded Physical Branches)
  {
    name: "stores",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: [
          "owner_id",
          "store_name",
          "slug",
          "is_anchor_mall",
          "commission_rate",
          "is_approved",
        ],
        properties: {
          owner_id: { bsonType: "objectId" },
          store_name: { bsonType: "string" },
          slug: { bsonType: "string" },
          description: { bsonType: ["string", "null"] },
          logo_url: { bsonType: ["string", "null"] },
          is_anchor_mall: { bsonType: "bool" }, // true = J-na Main Store
          commission_rate: { bsonType: ["double", "decimal", "int"] },
          is_approved: { bsonType: "bool" },
          // Physical branches embedded inside each brand/store
          branches: {
            bsonType: "array",
            items: {
              bsonType: "object",
              required: [
                "branch_id",
                "branch_name",
                "branch_code",
                "street_address",
                "city",
                "province",
                "monthly_rent",
              ],
              properties: {
                branch_id: { bsonType: "objectId" },
                branch_name: { bsonType: "string" },
                branch_code: { bsonType: "string" }, // e.g., "JNA-LP01"
                mall_floor_unit: { bsonType: ["string", "null"] },
                street_address: { bsonType: "string" },
                city: { bsonType: "string" },
                province: { bsonType: "string" },
                contact_number: { bsonType: ["string", "null"] },
                monthly_rent: { bsonType: ["double", "decimal", "int"] },
                is_active: { bsonType: "bool" },
              },
            },
          },
          created_at: { bsonType: "date" },
        },
      },
    },
    indexes: [
      { key: { slug: 1 }, options: { unique: true } },
      { key: { "branches.branch_code": 1 }, options: {} },
    ],
  },

  // 3. CATEGORIES COLLECTION
  {
    name: "categories",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["name", "slug"],
        properties: {
          name: { bsonType: "string" },
          slug: { bsonType: "string" },
          parent_id: { bsonType: ["objectId", "null"] },
        },
      },
    },
    indexes: [{ key: { slug: 1 }, options: { unique: true } }],
  },

  // 4. PRODUCTS COLLECTION (Master Catalog + Branch-by-Branch Stock)
  {
    name: "products",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["store_id", "sku", "name", "price", "is_active"],
        properties: {
          store_id: { bsonType: "objectId" },
          category_id: { bsonType: ["objectId", "null"] },
          sku: { bsonType: "string" },
          name: { bsonType: "string" },
          description: { bsonType: ["string", "null"] },
          price: { bsonType: ["double", "decimal", "int"], minimum: 0 },
          image_url: { bsonType: ["string", "null"] },
          is_active: { bsonType: "bool" },
          // Tracks stock per branch_code (e.g., [{ branch_id, branch_code: "JNA-LP01", stock_qty: 45 }])
          branch_inventory: {
            bsonType: "array",
            items: {
              bsonType: "object",
              required: ["branch_id", "branch_code", "stock_qty"],
              properties: {
                branch_id: { bsonType: "objectId" },
                branch_code: { bsonType: "string" },
                stock_qty: { bsonType: "int", minimum: 0 },
              },
            },
          },
          created_at: { bsonType: "date" },
          updated_at: { bsonType: "date" },
        },
      },
    },
    // Unique SKU per store for clean JSON bulk upserts
    indexes: [{ key: { store_id: 1, sku: 1 }, options: { unique: true } }],
  },

  // 5. JSON UPLOAD LOGS COLLECTION
  {
    name: "json_upload_logs",
    validator: null,
    indexes: [{ key: { store_id: 1, uploaded_at: -1 }, options: {} }],
  },

  // 6. ORDERS COLLECTION (Online Shopee Checkout + Branch POS + Embedded Items)
  {
    name: "orders",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: [
          "order_number",
          "channel",
          "items",
          "total_amount",
          "payment_method",
          "status",
        ],
        properties: {
          order_number: { bsonType: "string" },
          channel: { enum: ["ONLINE_SHOPEE", "POS_INSTORE"] },
          buyer_id: { bsonType: ["objectId", "null"] },
          shipping_address_snapshot: { bsonType: ["object", "null"] },
          cashier_id: { bsonType: ["objectId", "null"] },
          pos_branch_id: { bsonType: ["objectId", "null"] },
          items: {
            bsonType: "array",
            minItems: 1,
            items: {
              bsonType: "object",
              required: [
                "product_id",
                "store_id",
                "fulfilled_by_branch_id",
                "quantity",
                "unit_price",
                "subtotal",
                "mall_commission_amount",
                "seller_net_payout",
              ],
              properties: {
                product_id: { bsonType: "objectId" },
                store_id: { bsonType: "objectId" },
                fulfilled_by_branch_id: { bsonType: "objectId" },
                quantity: { bsonType: "int", minimum: 1 },
                unit_price: { bsonType: ["double", "decimal", "int"] },
                subtotal: { bsonType: ["double", "decimal", "int"] },
                mall_commission_amount: {
                  bsonType: ["double", "decimal", "int"],
                },
                seller_net_payout: { bsonType: ["double", "decimal", "int"] },
              },
            },
          },
          total_amount: { bsonType: ["double", "decimal", "int"] },
          payment_method: { bsonType: "string" },
          status: {
            enum: ["PENDING", "PAID", "SHIPPED", "COMPLETED", "CANCELLED"],
          },
          created_at: { bsonType: "date" },
        },
      },
    },
    indexes: [
      { key: { order_number: 1 }, options: { unique: true } },
      { key: { buyer_id: 1 }, options: {} },
      { key: { pos_branch_id: 1 }, options: {} },
    ],
  },
];

/**
 * Ensures a collection exists with its JSON schema validator and required indexes.
 */
async function ensureCollection(db, existingNames, spec) {
  if (existingNames.has(spec.name)) {
    if (spec.validator) {
      await db.command({ collMod: spec.name, validator: spec.validator });
      console.log(`Updated validator on existing collection: ${spec.name}`);
    } else {
      console.log(`Collection already exists: ${spec.name}`);
    }
  } else {
    const options = spec.validator ? { validator: spec.validator } : {};
    await db.createCollection(spec.name, options);
    console.log(`Created collection: ${spec.name}`);
  }

  const collection = db.collection(spec.name);
  for (const { key, options } of spec.indexes) {
    const indexName = await collection.createIndex(key, options);
    console.log(`  Ensured index ${indexName} on ${spec.name}`);
  }
}

/**
 * Creates or updates all J-na Malls collections, validators, and indexes in MongoDB Atlas.
 */
async function setupDatabase() {
  const db = await connectToDatabase();
  const existingCollections = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existingCollections.map((col) => col.name));

  for (const spec of COLLECTIONS) {
    await ensureCollection(db, existingNames, spec);
  }

  console.log("Database architecture setup complete.");
}

if (require.main === module) {
  setupDatabase()
    .catch((err) => {
      console.error("Failed to set up database architecture:", err.message);
      if (err.code === 8000) {
        console.error(
          "MongoDB Atlas authentication failed. Verify the database username and password in backend/.env under Atlas > Database Access."
        );
      }
      process.exitCode = 1;
    })
    .finally(async () => {
      await client.close();
    });
}

module.exports = { setupDatabase, COLLECTIONS };
