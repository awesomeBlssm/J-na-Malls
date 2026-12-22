const express = require("express");
const productController = require("../controllers/productController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Public product catalog queries (specific routes before /:id)
router.get("/", productController.getAllProducts);
router.post("/select-many", productController.selectManyProducts);
router.get("/store/:storeId", productController.getProductsByStore);
router.get("/store/:storeId/sku/:sku", productController.getProductByStoreAndSku);
router.get("/:id", productController.getProductById);

// Protected catalog, bulk, and branch inventory mutations
router.post("/", authenticate, authorize("seller", "admin", "super_admin"), productController.createProduct);
router.post(
  "/store/:storeId/bulk-upsert",
  authenticate,
  authorize("seller", "admin", "super_admin"),
  productController.bulkUpsertBySku
);
router.patch(
  "/update-many",
  authenticate,
  authorize("seller", "admin", "super_admin"),
  productController.updateManyProducts
);
router.delete(
  "/delete-many",
  authenticate,
  authorize("seller", "admin", "super_admin"),
  productController.deleteManyProducts
);
router.patch("/:id", authenticate, authorize("seller", "admin", "super_admin"), productController.updateProduct);
router.patch(
  "/:id/branches/:branchId/stock",
  authenticate,
  authorize("seller", "cashier", "admin", "super_admin"),
  productController.adjustBranchStock
);
router.delete("/:id", authenticate, authorize("seller", "admin", "super_admin"), productController.deleteProduct);

module.exports = router;
