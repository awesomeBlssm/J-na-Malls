const crypto = require("crypto");

// Hashes a plain-text password using Node's built-in scrypt with a random 16-byte salt.
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}

// Verifies a plain-text password against a stored `scrypt$<salt>$<hash>` string.
function verifyPassword(password, storedHash) {
  const [algorithm, salt, keyHex] = String(storedHash).split("$");
  if (algorithm !== "scrypt" || !salt || !keyHex) {
    return false;
  }
  const keyBuffer = Buffer.from(keyHex, "hex");
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

module.exports = {
  hashPassword,
  verifyPassword,
};
