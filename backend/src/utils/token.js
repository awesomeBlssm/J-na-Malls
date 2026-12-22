const crypto = require("crypto");

const DEFAULT_EXPIRES_SECONDS = 60 * 60 * 24;

function getJwtSecret() {
  return process.env.JWT_SECRET || "jna-malls-dev-secret-change-in-env";
}

function toBase64Url(input) {
  return Buffer.from(input).toString("base64url");
}

// Signs a compact HS256 JWT token with an expiration timestamp.
function signToken(payload, expiresInSeconds = DEFAULT_EXPIRES_SECONDS) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = toBase64Url(
    JSON.stringify({ ...payload, iat: nowSeconds, exp: nowSeconds + expiresInSeconds })
  );
  const signature = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${body}`)
    .digest("base64url");

  return `${header}.${body}.${signature}`;
}

// Verifies an HS256 JWT token and returns its decoded payload, or throws on invalid/expired tokens.
function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid token format");
  }
  const [header, body, signature] = parts;
  const expected = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${body}`)
    .digest("base64url");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new Error("Invalid token signature");
  }

  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
    throw new Error("Token expired");
  }
  return payload;
}

module.exports = {
  signToken,
  verifyToken,
};
