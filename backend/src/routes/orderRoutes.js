const express = require("express");
const orderController = require("../controllers/orderController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Require authentication for all order routes
router.use(authenticate);

// Specific and bulk routes declared before /:id
router.get("/", authorize("admin", "super_admin"), orderController.getAllOrders);
router.post("/select-many", authorize("admin", "super_admin"), orderController.selectManyOrders);
router.patch(
  "/update-many-status",
  authorize("seller", "cashier", "admin", "super_admin"),
  orderController.updateManyOrderStatus
);
router.delete("/delete-many", authorize("admin", "super_admin"), orderController.deleteManyOrders);

router.get("/number/:orderNumber", orderController.getOrderByNumber);
router.get("/buyer/:buyerId", orderController.getOrdersByBuyer);
router.get(
  "/branch/:branchId",
  authorize("cashier", "seller", "admin", "super_admin"),
  orderController.getOrdersByPosBranch
);
router.get("/:id", orderController.getOrderById);

router.post("/", authorize("buyer", "cashier", "admin", "super_admin"), orderController.createOrder);
router.patch(
  "/:id/status",
  authorize("seller", "cashier", "admin", "super_admin"),
  orderController.updateOrderStatus
);
router.delete("/:id", authorize("admin", "super_admin"), orderController.deleteOrder);

module.exports = router;
