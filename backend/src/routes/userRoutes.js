const express = require("express");
const userController = require("../controllers/userController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Require authentication for all user management routes
router.use(authenticate);

// List, bulk select, bulk update, and bulk delete routes before /:id
router.get("/", authorize("admin", "super_admin"), userController.getAllUsers);
router.post("/select-many", authorize("admin", "super_admin"), userController.selectManyUsers);
router.patch("/update-many", authorize("admin", "super_admin"), userController.updateManyUsers);
router.delete("/delete-many", authorize("super_admin"), userController.deleteManyUsers);

router.get("/:id", userController.getUserById);
router.post("/", authorize("admin", "super_admin"), userController.createUser);
router.patch("/:id", userController.updateUser);
router.post("/:id/addresses", userController.addAddress);
router.delete("/:id", authorize("admin", "super_admin"), userController.deleteUser);

module.exports = router;
