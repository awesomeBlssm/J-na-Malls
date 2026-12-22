const express = require("express");
const orderController = require("../controllers/orderController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Require authentication for all order routes
router.use(authenticate);

// Specific lookup routes declared before /:id
router.get("/", authorize("super_admin"), orderController.getAllOrders);
router.get("/number/:orderNumber", orderController.getOrderByNumber);
router.get("/buyer/:buyerId", orderController.getOrdersByBuyer);
router.get(
  "/branch/:branchId",
  authorize("cashier", "seller", "super_admin"),
  orderController.getOrdersByPosBranch
);
router.get("/:id", orderController.getOrderById);

router.post("/", authorize("buyer", "cashier", "super_admin"), orderController.createOrder);
router.patch(
  "/:id/status",
  authorize("seller", "cashier", "super_admin"),
  orderController.updateOrderStatus
);
router.delete("/:id", authorize("super_admin"), orderController.deleteOrder);

module.exports = router;
