// Strips sensitive fields such as password_hash before returning user records.
function sanitizeUser(user) {
  if (!user) {
    return null;
  }
  const { password_hash, ...safeUser } = user;
  return safeUser;
}

// Checks whether a role has admin-level privileges.
function isAdminRole(role) {
  return role === "admin" || role === "super_admin";
}

// Parses a non-empty array of IDs from request body or comma-separated query string.
function parseIds(rawIds) {
  const list = Array.isArray(rawIds)
    ? rawIds
    : typeof rawIds === "string"
      ? rawIds.split(",").map((v) => v.trim()).filter(Boolean)
      : [];

  if (list.length === 0) {
    throw new TypeError("ids must be a non-empty array of IDs");
  }
  return list;
}

// Parses limit and skip query params for list endpoints.
function parsePagination(query = {}) {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 50, 1), 200);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  return { limit, skip: (page - 1) * limit };
}

// Maps known validation/AppError/MongoDB errors to HTTP status codes or delegates to next(err).
function handleControllerError(err, res, next) {
  if (err && Number.isInteger(err.statusCode)) {
    const body = { message: err.message };
    if (err.details) {
      body.details = err.details;
    }
    return res.status(err.statusCode).json(body);
  }
  if (err && err.code === 11000) {
    return res.status(409).json({
      message: "Duplicate record violates a unique index",
      keyValue: err.keyValue || null,
    });
  }
  if (err && err.code === 121) {
    return res.status(400).json({
      message: "Document failed database schema validation",
      details: err.errInfo || err.message,
    });
  }
  if (err instanceof TypeError || err instanceof RangeError) {
    return res.status(400).json({ message: err.message });
  }
  return next(err);
}

module.exports = {
  sanitizeUser,
  isAdminRole,
  parseIds,
  parsePagination,
  handleControllerError,
};
