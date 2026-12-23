const Product = require("../models/Product");
const { toObjectId, toNullableObjectId } = require("../models/BaseModel");
const { AppError } = require("../middleware/errorMiddleware");
const { parseIds, parsePagination } = require("../utils/controllerHelpers");

// Lists products with optional store, category, active, search, ids, and pagination filters.
async function listProducts(query = {}) {
  const { store_id, category_id, is_active, search, ids } = query;
  if (ids) {
    const products = await Product.findManyByIds(parseIds(ids));
    return { count: products.length, products };
  }

  const filter = {};
  if (store_id) filter.store_id = toObjectId(store_id, "store_id");
  if (category_id) filter.category_id = toObjectId(category_id, "category_id");
  if (is_active !== undefined) filter.is_active = is_active === "true";
  if (search) {
    const pattern = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: pattern }, { sku: pattern }];
  }

  const { limit, skip } = parsePagination(query);
  const [products, total] = await Promise.all([
    Product.findAll(filter, { limit, skip, sort: { created_at: -1 } }),
    Product.count(filter),
  ]);

  return { total, count: products.length, products };
}

// Selects multiple products by IDs.
async function selectManyProducts(rawIds) {
  const products = await Product.findManyByIds(parseIds(rawIds));
  return { count: products.length, products };
}

// Lists products belonging to a specific store.
async function getProductsByStore(storeId) {
  const products = await Product.findByStore(storeId);
  return { count: products.length, products };
}

// Retrieves a single product by storeId and SKU.
async function getProductByStoreAndSku(storeId, sku) {
  const product = await Product.findByStoreAndSku(storeId, sku);
  if (!product) {
    throw new AppError(404, "Product not found");
  }
  return product;
}

// Retrieves a single product by ID.
async function getProductById(id) {
  const product = await Product.findById(id);
  if (!product) {
    throw new AppError(404, "Product not found");
  }
  return product;
}

// Creates a new product.
async function createProduct(data) {
  return Product.create(data);
}

// Bulk upserts products by SKU within a store.
async function bulkUpsertBySku(storeId, rawBody) {
  const items = Array.isArray(rawBody) ? rawBody : rawBody?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, "items must be a non-empty array");
  }

  const result = await Product.bulkUpsertBySku(storeId, items);
  return {
    upsertedCount: result.upsertedCount || 0,
    modifiedCount: result.modifiedCount || 0,
    matchedCount: result.matchedCount || 0,
  };
}

// Updates a single product by ID.
async function updateProduct(id, body = {}) {
  const updates = {};

  if (body.category_id !== undefined) {
    updates.category_id = toNullableObjectId(body.category_id, "category_id");
  }
  if (body.sku !== undefined) updates.sku = String(body.sku).trim();
  if (body.name !== undefined) updates.name = String(body.name).trim();
  if (body.description !== undefined) updates.description = body.description;
  if (body.price !== undefined) {
    const price = Number(body.price);
    if (Number.isNaN(price) || price < 0) {
      throw new AppError(400, "price must be a number >= 0");
    }
    updates.price = price;
  }
  if (body.image_url !== undefined) updates.image_url = body.image_url;
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);
  if (body.branch_inventory !== undefined) {
    if (!Array.isArray(body.branch_inventory)) {
      throw new AppError(400, "branch_inventory must be an array");
    }
    updates.branch_inventory = body.branch_inventory.map(Product.buildBranchInventoryEntry);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, "No valid fields provided for update");
  }

  const updated = await Product.updateById(id, updates);
  if (!updated) {
    throw new AppError(404, "Product not found");
  }
  return updated;
}

// Bulk updates multiple products by IDs.
async function updateManyProducts(rawIds, rawUpdates = {}) {
  const ids = parseIds(rawIds);
  const updates = {};

  if (rawUpdates.is_active !== undefined) updates.is_active = Boolean(rawUpdates.is_active);
  if (rawUpdates.category_id !== undefined) {
    updates.category_id = toNullableObjectId(rawUpdates.category_id, "category_id");
  }
  if (rawUpdates.price !== undefined) {
    const price = Number(rawUpdates.price);
    if (Number.isNaN(price) || price < 0) {
      throw new AppError(400, "price must be a number >= 0");
    }
    updates.price = price;
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, "No valid fields provided in updates");
  }

  const result = await Product.updateManyByIds(ids, updates);
  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  };
}

// Adjusts branch stock atomically by an integer delta.
async function adjustBranchStock(productId, branchId, delta) {
  if (delta === undefined) {
    throw new AppError(400, "delta is required");
  }

  const updated = await Product.adjustBranchStock(productId, branchId, delta);
  if (!updated) {
    throw new AppError(409, "Product/branch not found or insufficient stock for decrement");
  }
  return updated;
}

// Deletes a single product by ID.
async function deleteProduct(id) {
  const result = await Product.deleteById(id);
  if (result.deletedCount === 0) {
    throw new AppError(404, "Product not found");
  }
}

// Bulk deletes multiple products by IDs.
async function deleteManyProducts(rawIds) {
  const result = await Product.deleteManyByIds(parseIds(rawIds));
  return { deletedCount: result.deletedCount };
}

module.exports = {
  listProducts,
  selectManyProducts,
  getProductsByStore,
  getProductByStoreAndSku,
  getProductById,
  createProduct,
  bulkUpsertBySku,
  updateProduct,
  updateManyProducts,
  adjustBranchStock,
  deleteProduct,
  deleteManyProducts,
};
