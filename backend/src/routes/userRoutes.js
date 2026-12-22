const express = require("express");
const userController = require("../controllers/userController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Require authentication for all user management routes
router.use(authenticate);

router.get("/", authorize("super_admin"), userController.getAllUsers);
router.get("/:id", userController.getUserById);
router.post("/", authorize("super_admin"), userController.createUser);
router.patch("/:id", userController.updateUser);
router.post("/:id/addresses", userController.addAddress);
router.delete("/:id", authorize("super_admin"), userController.deleteUser);

module.exports = router;
