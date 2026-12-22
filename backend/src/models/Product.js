const { BaseModel, toObjectId, toNullableObjectId } = require("./BaseModel");

// Normalizes a branch_inventory item to match the products $jsonSchema.
function buildBranchInventoryEntry(entry) {
  if (!entry?.branch_id || !entry?.branch_code || entry.stock_qty === undefined) {
    throw new TypeError("branch_id, branch_code, and stock_qty are required");
  }
  const stockQty = Number(entry.stock_qty);
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    throw new RangeError("stock_qty must be a non-negative integer");
  }

  return {
    branch_id: toObjectId(entry.branch_id, "branch_id"),
    branch_code: String(entry.branch_code),
    stock_qty: stockQty,
  };
}

// Builds a validated product document matching the products collection schema in dbArchitecture.js.
function buildProductDoc(input) {
  if (!input?.store_id || !input?.sku || !input?.name || input.price === undefined) {
    throw new TypeError("store_id, sku, name, and price are required");
  }
  const price = Number(input.price);
  if (Number.isNaN(price) || price < 0) {
    throw new RangeError("price must be a number >= 0");
  }

  const now = new Date();
  return {
    store_id: toObjectId(input.store_id, "store_id"),
    category_id: toNullableObjectId(input.category_id, "category_id"),
    sku: String(input.sku).trim(),
    name: String(input.name).trim(),
    description: input.description ?? null,
    price,
    image_url: input.image_url ?? null,
    is_active: input.is_active !== undefined ? Boolean(input.is_active) : true,
    branch_inventory: Array.isArray(input.branch_inventory)
      ? input.branch_inventory.map(buildBranchInventoryEntry)
      : [],
    created_at: input.created_at instanceof Date ? input.created_at : now,
    updated_at: input.updated_at instanceof Date ? input.updated_at : now,
  };
}

class ProductModel extends BaseModel {
  constructor() {
    super("products");
  }

  async create(productData) {
    const doc = buildProductDoc(productData);
    const col = await this.collection();
    const result = await col.insertOne(doc);
    return { _id: result.insertedId, ...doc };
  }

  async findByStore(storeId, extraFilter = {}) {
    return this.findAll({
      store_id: toObjectId(storeId, "store_id"),
      ...extraFilter,
    });
  }

  async findByStoreAndSku(storeId, sku) {
    const col = await this.collection();
    return col.findOne({
      store_id: toObjectId(storeId, "store_id"),
      sku: String(sku).trim(),
    });
  }

  async updateById(id, updateFields) {
    return super.updateById(id, { ...updateFields, updated_at: new Date() });
  }

  async updateManyByIds(ids, updateFields) {
    return super.updateManyByIds(ids, { ...updateFields, updated_at: new Date() });
  }

  async adjustBranchStock(productId, branchId, delta) {
    const qtyDelta = Number(delta);
    if (!Number.isInteger(qtyDelta)) {
      throw new TypeError("Stock adjustment delta must be an integer");
    }

    const filter = {
      _id: toObjectId(productId, "productId"),
      "branch_inventory.branch_id": toObjectId(branchId, "branchId"),
    };
    if (qtyDelta < 0) {
      filter["branch_inventory.stock_qty"] = { $gte: Math.abs(qtyDelta) };
    }

    const col = await this.collection();
    return col.findOneAndUpdate(
      filter,
      {
        $inc: { "branch_inventory.$.stock_qty": qtyDelta },
        $set: { updated_at: new Date() },
      },
      { returnDocument: "after" }
    );
  }

  // Bulk-upserts products by unique (store_id, sku) for JSON catalog imports.
  async bulkUpsertBySku(storeId, items) {
    const storeObjectId = toObjectId(storeId, "store_id");
    const col = await this.collection();
    const now = new Date();

    const ops = items.map((item) => {
      const doc = buildProductDoc({ ...item, store_id: storeObjectId, updated_at: now });
      const { created_at, ...mutableFields } = doc;
      return {
        updateOne: {
          filter: { store_id: storeObjectId, sku: doc.sku },
          update: {
            $set: mutableFields,
            $setOnInsert: { created_at },
          },
          upsert: true,
        },
      };
    });

    return ops.length ? col.bulkWrite(ops) : { upsertedCount: 0, modifiedCount: 0 };
  }
}

module.exports = Object.assign(new ProductModel(), {
  ProductModel,
  buildProductDoc,
  buildBranchInventoryEntry,
});
