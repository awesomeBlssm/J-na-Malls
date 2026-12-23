const productService = require("../services/productService");
const { handleControllerError } = require("../utils/controllerHelpers");

// Lists products with optional store, category, status, search, or ids filters.
async function getAllProducts(req, res, next) {
  try {
    const result = await productService.listProducts(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Selects multiple products by an array of IDs.
async function selectManyProducts(req, res, next) {
  try {
    const result = await productService.selectManyProducts(req.body?.ids ?? req.query?.ids);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Lists products belonging to a specific store.
async function getProductsByStore(req, res, next) {
  try {
    const result = await productService.getProductsByStore(req.params.storeId);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Finds a single product by storeId and SKU.
async function getProductByStoreAndSku(req, res, next) {
  try {
    const product = await productService.getProductByStoreAndSku(
      req.params.storeId,
      req.params.sku
    );
    return res.status(200).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Retrieves a single product by ID.
async function getProductById(req, res, next) {
  try {
    const product = await productService.getProductById(req.params.id);
    return res.status(200).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Creates a new product.
async function createProduct(req, res, next) {
  try {
    const product = await productService.createProduct(req.body);
    return res.status(201).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk upserts products by SKU within a store.
async function bulkUpsertBySku(req, res, next) {
  try {
    const result = await productService.bulkUpsertBySku(req.params.storeId, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Updates a single product by ID.
async function updateProduct(req, res, next) {
  try {
    const product = await productService.updateProduct(req.params.id, req.body);
    return res.status(200).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk updates multiple products by IDs (price, category_id, or is_active).
async function updateManyProducts(req, res, next) {
  try {
    const result = await productService.updateManyProducts(req.body?.ids, req.body?.updates);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Adjusts branch stock atomically by an integer delta.
async function adjustBranchStock(req, res, next) {
  try {
    const product = await productService.adjustBranchStock(
      req.params.id,
      req.params.branchId,
      req.body?.delta
    );
    return res.status(200).json({ product });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Deletes a single product by ID.
async function deleteProduct(req, res, next) {
  try {
    await productService.deleteProduct(req.params.id);
    return res.status(200).json({ message: "Product deleted" });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk deletes multiple products by IDs.
async function deleteManyProducts(req, res, next) {
  try {
    const result = await productService.deleteManyProducts(req.body?.ids);
    return res.status(200).json(result);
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
