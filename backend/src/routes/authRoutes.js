const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middleware/authMiddleware");

const router = express.Router();

// Public authentication endpoints
router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/logout", authController.logout);

// Authenticated current-user profile
router.get("/me", authenticate, authController.getProfile);

module.exports = router;
