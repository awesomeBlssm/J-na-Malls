const Product = require("../models/Product");
const { toObjectId, toNullableObjectId } = require("../models/BaseModel");
const {
  parseIds,
  parsePagination,
  handleControllerError,
} = require("../utils/controllerHelpers");

// Lists products with optional store, category, status, search, or ids filters.
async function getAllProducts(req, res, next) {
  try {
    const { store_id, category_id, is_active, search, ids } = req.query || {};
    if (ids) {
      const products = await Product.findManyByIds(parseIds(ids));
      return res.status(200).json({ count: products.length, products });
    }

    const filter = {};
    if (store_id) filter.store_id = toObjectId(store_id, "store_id");
    if (category_id) filter.category_id = toObjectId(category_id, "category_id");
    if (is_active !== undefined) filter.is_active = is_active === "true";
    if (search) {
      const pattern = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: pattern }, { sku: pattern }];
    }

    const { limit, skip } = parsePagination(req.query);
    const [products, total] = await Promise.all([
      Product.findAll(filter, { limit, skip, sort: { created_at: -1 } }),
      Product.count(filter),
    ]);

    return res.status(200).json({ total, count: products.length, products });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Selects multiple products by an array of IDs.
async function selectManyProducts(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids ?? req.query?.ids);
    const products = await Product.findManyByIds(ids);
    return res.status(200).json({ count: products.length, products });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Lists products belonging to a specific store.
async function getProductsByStore(req, res, next) {
  try {
    const products = await Product.findByStore(req.params.storeId);
    return res.status(200).json({ count: products.length, products });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Finds a single product by storeId and SKU.
async function getProductByStoreAndSku(req, res, next) {
  try {
    const product = await Product.findByStoreAndSku(req.params.storeId, req.params.sku);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    return res.status(200).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Retrieves a single product by ID.
async function getProductById(req, res, next) {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    return res.status(200).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Creates a new product.
async function createProduct(req, res, next) {
  try {
    const product = await Product.create(req.body);
    return res.status(201).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk upserts products by SKU within a store.
async function bulkUpsertBySku(req, res, next) {
  try {
    const items = Array.isArray(req.body) ? req.body : req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "items must be a non-empty array" });
    }

    const result = await Product.bulkUpsertBySku(req.params.storeId, items);
    return res.status(200).json({
      upsertedCount: result.upsertedCount || 0,
      modifiedCount: result.modifiedCount || 0,
      matchedCount: result.matchedCount || 0,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Updates a single product by ID.
async function updateProduct(req, res, next) {
  try {
    const body = req.body || {};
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
        return res.status(400).json({ message: "price must be a number >= 0" });
      }
      updates.price = price;
    }
    if (body.image_url !== undefined) updates.image_url = body.image_url;
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);
    if (body.branch_inventory !== undefined) {
      if (!Array.isArray(body.branch_inventory)) {
        return res.status(400).json({ message: "branch_inventory must be an array" });
      }
      updates.branch_inventory = body.branch_inventory.map(Product.buildBranchInventoryEntry);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid fields provided for update" });
    }

    const updated = await Product.updateById(req.params.id, updates);
    if (!updated) {
      return res.status(404).json({ message: "Product not found" });
    }
    return res.status(200).json({ product: updated });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk updates multiple products by IDs (price, category_id, or is_active).
async function updateManyProducts(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids);
    const rawUpdates = req.body?.updates || {};
    const updates = {};

    if (rawUpdates.is_active !== undefined) updates.is_active = Boolean(rawUpdates.is_active);
    if (rawUpdates.category_id !== undefined) {
      updates.category_id = toNullableObjectId(rawUpdates.category_id, "category_id");
    }
    if (rawUpdates.price !== undefined) {
      const price = Number(rawUpdates.price);
      if (Number.isNaN(price) || price < 0) {
        return res.status(400).json({ message: "price must be a number >= 0" });
      }
      updates.price = price;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid fields provided in updates" });
    }

    const result = await Product.updateManyByIds(ids, updates);
    return res.status(200).json({
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Adjusts branch stock atomically by an integer delta.
async function adjustBranchStock(req, res, next) {
  try {
    const { delta } = req.body || {};
    if (delta === undefined) {
      return res.status(400).json({ message: "delta is required" });
    }

    const updated = await Product.adjustBranchStock(req.params.id, req.params.branchId, delta);
    if (!updated) {
      return res.status(409).json({
        message: "Product/branch not found or insufficient stock for decrement",
      });
    }
    return res.status(200).json({ product: updated });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Deletes a single product by ID.
async function deleteProduct(req, res, next) {
  try {
    const result = await Product.deleteById(req.params.id);
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Product not found" });
    }
    return res.status(200).json({ message: "Product deleted" });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk deletes multiple products by IDs.
async function deleteManyProducts(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids);
    const result = await Product.deleteManyByIds(ids);
    return res.status(200).json({ deletedCount: result.deletedCount });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

module.exports = {
  getAllProducts,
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
