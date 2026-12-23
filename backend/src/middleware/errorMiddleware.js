// Custom application error carrying an HTTP status code.
class AppError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

// Handles unmatched API routes by forwarding a 404 AppError.
function notFoundHandler(req, res, next) {
  return next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Global Express error handler mapping known domain and MongoDB errors to HTTP responses.
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError || (err && Number.isInteger(err.statusCode))) {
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

  if (err instanceof TypeError || err instanceof RangeError || (err && err.type === "entity.parse.failed")) {
    return res.status(400).json({ message: err.message || "Invalid request payload" });
  }

  return res.status(500).json({
    message: err && err.message ? err.message : "Internal server error",
  });
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
