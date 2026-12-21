const crypto = require("crypto");
const { ObjectId } = require("mongodb");
const { faker } = require("@faker-js/faker");
const { connectToDatabase, client } = require("./config/dbConnect");
const { setupDatabase, COLLECTIONS } = require("./config/dbArchitecture");

const DEFAULT_USER_PASSWORD = "123Jna";

const DEFAULT_COUNTS = {
  stores: 3,
  branchesPerStore: 2,
  buyers: 5,
  categories: 5,
  products: 12,
  jsonUploadLogs: 4,
  orders: 8,
};

/**
 * Hashes a plain-text password using Node's built-in scrypt with a random 16-byte salt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}

/**
 * Verifies a plain-text password against a stored `scrypt$<salt>$<hash>` string.
 */
function verifyPassword(password, storedHash) {
  const [algorithm, salt, keyHex] = String(storedHash).split("$");
  if (algorithm !== "scrypt" || !salt || !keyHex) {
    return false;
  }
  const keyBuffer = Buffer.from(keyHex, "hex");
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function makeUniqueEmail(firstName, lastName, index) {
  const base = faker.internet.email({ firstName, lastName }).toLowerCase();
  const [local, domain] = base.split("@");
  return `${local}+${index}@${domain}`;
}

function makeAddress(recipientName, recipientPhone, isDefault) {
  return {
    address_id: new ObjectId(),
    label: isDefault ? "Home" : faker.helpers.arrayElement(["Office", "Parents", "Other"]),
    recipient_name: recipientName,
    recipient_phone: recipientPhone,
    street_address: faker.location.streetAddress(),
    barangay: `Brgy. ${faker.location.street()}`,
    city: faker.location.city(),
    province: faker.location.state(),
    postal_code: faker.location.zipCode("####"),
    is_default: isDefault,
  };
}

function makeUser({ role, index, assignedBranchId = null, withAddresses = false }) {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  const fullName = `${firstName} ${lastName}`;
  const phone = faker.phone.number({ style: "international" });

  return {
    _id: new ObjectId(),
    full_name: fullName,
    email: makeUniqueEmail(firstName, lastName, index),
    phone_number: phone,
    password_hash: hashPassword(DEFAULT_USER_PASSWORD),
    role,
    assigned_branch_id: assignedBranchId,
    addresses: withAddresses
      ? [makeAddress(fullName, phone, true), makeAddress(fullName, phone, false)]
      : [],
    is_active: true,
    created_at: faker.date.recent({ days: 30 }),
  };
}

/**
 * Generates N linked fake documents per collection matching dbArchitecture.js validators.
 */
function buildSeedData(counts = DEFAULT_COUNTS) {
  let userSeq = 1;

  // 1. Sellers + Super Admin
  const superAdmin = makeUser({ role: "super_admin", index: userSeq++ });
  const sellers = Array.from({ length: counts.stores }, () =>
    makeUser({ role: "seller", index: userSeq++ })
  );

  // 2. Stores & embedded branches (1st store acts as anchor mall)
  const stores = sellers.map((seller, storeIdx) => {
    const isAnchor = storeIdx === 0;
    const storeName = isAnchor ? "J-na Main Store" : faker.company.name();
    const storeCode = isAnchor ? "JNA" : `ST${storeIdx + 1}`;

    const branches = Array.from({ length: counts.branchesPerStore }, (_, branchIdx) => ({
      branch_id: new ObjectId(),
      branch_name: `${storeName} - ${faker.location.city()}`,
      branch_code: `${storeCode}-BR0${branchIdx + 1}`,
      mall_floor_unit: `${faker.number.int({ min: 1, max: 4 })}F-${faker.number.int({ min: 100, max: 499 })}`,
      street_address: faker.location.streetAddress(),
      city: faker.location.city(),
      province: faker.location.state(),
      contact_number: faker.phone.number({ style: "international" }),
      monthly_rent: isAnchor ? 0 : faker.number.int({ min: 20000, max: 80000 }),
      is_active: true,
    }));

    return {
      _id: new ObjectId(),
      owner_id: seller._id,
      store_name: storeName,
      slug: `${faker.helpers.slugify(storeName).toLowerCase()}-${storeIdx + 1}`,
      description: faker.company.catchPhrase(),
      logo_url: faker.image.url(),
      is_anchor_mall: isAnchor,
      commission_rate: isAnchor
        ? 0
        : faker.number.float({ min: 0.05, max: 0.15, fractionDigits: 2 }),
      is_approved: true,
      branches,
      created_at: faker.date.recent({ days: 30 }),
    };
  });

  // Cashiers (one per store's first branch) & Buyers
  const cashiers = stores.map((store) =>
    makeUser({
      role: "cashier",
      index: userSeq++,
      assignedBranchId: store.branches[0].branch_id,
    })
  );
  const buyers = Array.from({ length: counts.buyers }, () =>
    makeUser({ role: "buyer", index: userSeq++, withAddresses: true })
  );
  const users = [superAdmin, ...sellers, ...cashiers, ...buyers];

  // 3. Categories (first 2 are root categories; rest are subcategories)
  const categories = [];
  for (let i = 0; i < counts.categories; i++) {
    const name = faker.commerce.department();
    const parent = i >= 2 ? categories[i % 2]._id : null;
    categories.push({
      _id: new ObjectId(),
      name,
      slug: `${faker.helpers.slugify(name).toLowerCase()}-${i + 1}`,
      parent_id: parent,
    });
  }

  // 4. Products linked to stores, categories, and store branches
  const products = Array.from({ length: counts.products }, (_, i) => {
    const storeIdx = i % stores.length;
    const store = stores[storeIdx];
    const category = faker.helpers.arrayElement(categories);

    return {
      _id: new ObjectId(),
      store_id: store._id,
      category_id: category._id,
      sku: `SKU-${storeIdx + 1}-${String(i + 1).padStart(4, "0")}`,
      name: faker.commerce.productName(),
      description: faker.commerce.productDescription(),
      price: Number(faker.commerce.price({ min: 99, max: 4999 })),
      image_url: faker.image.url(),
      is_active: true,
      branch_inventory: store.branches.map((branch) => ({
        branch_id: branch.branch_id,
        branch_code: branch.branch_code,
        stock_qty: faker.number.int({ min: 5, max: 100 }),
      })),
      created_at: faker.date.recent({ days: 20 }),
      updated_at: new Date(),
    };
  });

  // 5. JSON Upload Logs
  const json_upload_logs = Array.from({ length: counts.jsonUploadLogs }, (_, i) => {
    const store = stores[i % stores.length];
    const totalRows = faker.number.int({ min: 5, max: 50 });
    return {
      _id: new ObjectId(),
      store_id: store._id,
      uploaded_by: store.owner_id,
      file_name: `${store.slug}-upload-${i + 1}.json`,
      total_rows: totalRows,
      inserted_count: totalRows,
      updated_count: 0,
      failed_count: 0,
      status: "SUCCESS",
      uploaded_at: faker.date.recent({ days: 14 }),
    };
  });

  // 6. Orders (mix of ONLINE_SHOPEE and POS_INSTORE)
  const storeById = new Map(stores.map((s) => [s._id.toString(), s]));

  const orders = Array.from({ length: counts.orders }, (_, i) => {
    const isOnline = i % 2 === 0;
    const buyer = isOnline ? faker.helpers.arrayElement(buyers) : null;
    const cashier = isOnline ? null : faker.helpers.arrayElement(cashiers);
    const chosenProducts = faker.helpers.arrayElements(products, { min: 1, max: 3 });

    const items = chosenProducts.map((product) => {
      const store = storeById.get(product.store_id.toString());
      const branch = faker.helpers.arrayElement(store.branches);
      const quantity = faker.number.int({ min: 1, max: 4 });
      const subtotal = Number((product.price * quantity).toFixed(2));
      const commission = Number((subtotal * store.commission_rate).toFixed(2));
      const netPayout = Number((subtotal - commission).toFixed(2));

      return {
        product_id: product._id,
        store_id: store._id,
        fulfilled_by_branch_id: branch.branch_id,
        quantity,
        unit_price: product.price,
        subtotal,
        mall_commission_amount: commission,
        seller_net_payout: netPayout,
      };
    });

    const totalAmount = Number(
      items.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
    );

    return {
      _id: new ObjectId(),
      order_number: `ORD-${new Date().getFullYear()}-${String(i + 1).padStart(5, "0")}`,
      channel: isOnline ? "ONLINE_SHOPEE" : "POS_INSTORE",
      buyer_id: buyer ? buyer._id : null,
      shipping_address_snapshot: buyer ? buyer.addresses[0] : null,
      cashier_id: cashier ? cashier._id : null,
      pos_branch_id: cashier ? cashier.assigned_branch_id : null,
      items,
      total_amount: totalAmount,
      payment_method: isOnline
        ? faker.helpers.arrayElement(["GCASH", "MAYA", "CARD", "COD"])
        : faker.helpers.arrayElement(["CASH", "CARD", "GCASH"]),
      status: isOnline
        ? faker.helpers.arrayElement(["PENDING", "PAID", "SHIPPED", "COMPLETED"])
        : "COMPLETED",
      created_at: faker.date.recent({ days: 14 }),
    };
  });

  return {
    users,
    stores,
    categories,
    products,
    json_upload_logs,
    orders,
  };
}

/**
 * Ensures seeding cannot run again if any target collection already contains data.
 */
async function assertDatabaseNotSeeded(db) {
  const nonEmptyCollections = [];

  for (const { name } of COLLECTIONS) {
    const existingCount = await db.collection(name).countDocuments({}, { limit: 1 });
    if (existingCount > 0) {
      nonEmptyCollections.push(name);
    }
  }

  if (nonEmptyCollections.length > 0) {
    throw new Error(
      `Database is already seeded (non-empty collections: ${nonEmptyCollections.join(", ")}). Seeding aborted.`
    );
  }
}

/**
 * Ensures schema/indexes exist, checks that the database is empty, and seeds all collections.
 */
async function seedDatabase(counts = DEFAULT_COUNTS) {
  await setupDatabase();
  const db = await connectToDatabase();
  await assertDatabaseNotSeeded(db);

  const seedData = buildSeedData(counts);

  for (const { name } of COLLECTIONS) {
    const docs = seedData[name];
    if (docs && docs.length > 0) {
      const result = await db.collection(name).insertMany(docs);
      console.log(`Seeded ${result.insertedCount} document(s) into ${name}`);
    }
  }

  console.log("Database seeding complete. All seeded users use password: 123Jna");
}

if (require.main === module) {
  seedDatabase()
    .catch((err) => {
      console.error("Failed to seed database:", err.message);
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

module.exports = {
  seedDatabase,
  buildSeedData,
  hashPassword,
  verifyPassword,
  DEFAULT_USER_PASSWORD,
  DEFAULT_COUNTS,
};
