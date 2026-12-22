const express = require("express");
const productController = require("../controllers/productController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Public product catalog queries (specific routes before /:id)
router.get("/", productController.getAllProducts);
router.get("/store/:storeId", productController.getProductsByStore);
router.get("/store/:storeId/sku/:sku", productController.getProductByStoreAndSku);
router.get("/:id", productController.getProductById);

// Protected catalog and branch inventory mutations
router.post("/", authenticate, authorize("seller", "super_admin"), productController.createProduct);
router.post(
  "/store/:storeId/bulk-upsert",
  authenticate,
  authorize("seller", "super_admin"),
  productController.bulkUpsertBySku
);
router.patch("/:id", authenticate, authorize("seller", "super_admin"), productController.updateProduct);
router.patch(
  "/:id/branches/:branchId/stock",
  authenticate,
  authorize("seller", "cashier", "super_admin"),
  productController.adjustBranchStock
);
router.delete("/:id", authenticate, authorize("seller", "super_admin"), productController.deleteProduct);

module.exports = router;
