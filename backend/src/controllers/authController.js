const User = require("../models/User");
const { hashPassword, verifyPassword } = require("../utils/password");
const { signToken } = require("../utils/token");
const { sanitizeUser, handleControllerError } = require("../utils/controllerHelpers");

const PUBLIC_REGISTER_ROLES = ["buyer", "seller"];

// Registers a new buyer or seller account and returns a signed JWT.
async function register(req, res, next) {
  try {
    const { full_name, email, password, phone_number, role = "buyer", addresses } = req.body || {};

    if (!password || String(password).length < 6) {
      return res.status(400).json({ message: "password must be at least 6 characters" });
    }
    if (!PUBLIC_REGISTER_ROLES.includes(role)) {
      return res.status(403).json({
        message: "Public registration only allows buyer or seller roles",
      });
    }

    const user = await User.create({
      full_name,
      email,
      phone_number: phone_number ?? null,
      password_hash: hashPassword(String(password)),
      role,
      addresses,
    });

    const token = signToken({
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    });

    return res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Authenticates any user (buyer, seller, cashier, admin, super_admin) and issues a JWT.
async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: "email and password are required" });
    }

    const user = await User.findByEmail(email);
    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (!user.is_active) {
      return res.status(403).json({ message: "Account is deactivated" });
    }

    const token = signToken({
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      assigned_branch_id: user.assigned_branch_id ? user.assigned_branch_id.toString() : null,
    });

    return res.status(200).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Handles stateless JWT logout acknowledgement.
function logout(req, res) {
  return res.status(200).json({ message: "Logged out successfully" });
}

// Returns the currently authenticated user's profile.
async function getProfile(req, res, next) {
  try {
    const userId = req.user?._id || req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({ user: sanitizeUser(user) });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

module.exports = {
  register,
  login,
  logout,
  getProfile,
};
