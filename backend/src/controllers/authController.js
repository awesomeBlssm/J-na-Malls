const userService = require("../services/userService");
const { handleControllerError } = require("../utils/controllerHelpers");

// Registers a new buyer or seller account and returns a signed JWT.
async function register(req, res, next) {
  try {
    const result = await userService.registerUser(req.body || {});
    return res.status(201).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Authenticates any user (buyer, seller, cashier, admin, super_admin) and issues a JWT.
async function login(req, res, next) {
  try {
    const result = await userService.loginUser(req.body || {});
    return res.status(200).json(result);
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
    const user = await userService.getProfile(userId);
    return res.status(200).json({ user });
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
