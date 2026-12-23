const User = require("../models/User");
const { verifyToken } = require("../utils/token");

// Verifies the Bearer JWT and attaches the active user record to req.user.
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const [scheme, token] = authHeader.split(" ");
    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({ message: "Authorization Bearer token is required" });
    }

    const payload = verifyToken(token);
    const user = await User.findById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: "User associated with token no longer exists" });
    }
    if (!user.is_active) {
      return res.status(403).json({ message: "Account is deactivated" });
    }

    req.user = {
      _id: user._id.toString(),
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      assigned_branch_id: user.assigned_branch_id ? user.assigned_branch_id.toString() : null,
    };
    return next();
  } catch (err) {
    return res.status(401).json({ message: err.message || "Invalid or expired token" });
  }
}

// Restricts access to requests whose authenticated user has one of the allowed roles.
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Forbidden: requires one of [${allowedRoles.join(", ")}]`,
      });
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
};
