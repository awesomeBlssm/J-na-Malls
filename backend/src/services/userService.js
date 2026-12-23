const User = require("../models/User");
const { toObjectId, toNullableObjectId, assertEnum } = require("../models/BaseModel");
const { AppError } = require("../middleware/errorMiddleware");
const { hashPassword, verifyPassword } = require("../utils/password");
const { signToken } = require("../utils/token");
const {
  sanitizeUser,
  isAdminRole,
  parseIds,
  parsePagination,
} = require("../utils/controllerHelpers");

const PUBLIC_REGISTER_ROLES = ["buyer", "seller"];
const PRIVILEGED_ROLES = ["admin", "super_admin"];

function canManageTargetRole(actorRole, targetRole) {
  if (actorRole === "super_admin") {
    return true;
  }
  if (actorRole === "admin") {
    return !PRIVILEGED_ROLES.includes(targetRole);
  }
  return false;
}

// Registers a public buyer or seller account and returns an auth token and sanitized user.
async function registerUser({ full_name, email, password, phone_number, role = "buyer", addresses }) {
  if (!password || String(password).length < 6) {
    throw new AppError(400, "password must be at least 6 characters");
  }
  if (!PUBLIC_REGISTER_ROLES.includes(role)) {
    throw new AppError(403, "Public registration only allows buyer or seller roles");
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

  return { token, user: sanitizeUser(user) };
}

// Authenticates any user and issues a signed JWT.
async function loginUser({ email, password }) {
  if (!email || !password) {
    throw new AppError(400, "email and password are required");
  }

  const user = await User.findByEmail(email);
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    throw new AppError(401, "Invalid email or password");
  }
  if (!user.is_active) {
    throw new AppError(403, "Account is deactivated");
  }

  const token = signToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
    assigned_branch_id: user.assigned_branch_id ? user.assigned_branch_id.toString() : null,
  });

  return { token, user: sanitizeUser(user) };
}

// Fetches the authenticated user's sanitized profile.
async function getProfile(userId) {
  if (!userId) {
    throw new AppError(401, "Authentication required");
  }
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, "User not found");
  }
  return sanitizeUser(user);
}

// Lists users with optional role, is_active, ids, and pagination filters.
async function listUsers(query = {}) {
  const { role, is_active, ids } = query;
  if (ids) {
    const users = await User.findManyByIds(parseIds(ids));
    return { count: users.length, users: users.map(sanitizeUser) };
  }

  const filter = {};
  if (role) {
    assertEnum(role, User.USER_ROLES, "role");
    filter.role = role;
  }
  if (is_active !== undefined) {
    filter.is_active = is_active === "true";
  }

  const { limit, skip } = parsePagination(query);
  const [users, total] = await Promise.all([
    User.findAll(filter, { limit, skip, sort: { created_at: -1 } }),
    User.count(filter),
  ]);

  return {
    total,
    count: users.length,
    users: users.map(sanitizeUser),
  };
}

// Selects multiple users by IDs.
async function selectManyUsers(rawIds) {
  const users = await User.findManyByIds(parseIds(rawIds));
  return { count: users.length, users: users.map(sanitizeUser) };
}

// Fetches a single user by ID if requester is self, admin, or super_admin.
async function getUserById(targetId, actor) {
  if (!isAdminRole(actor.role) && actor.id !== targetId) {
    throw new AppError(403, "Forbidden");
  }

  const user = await User.findById(targetId);
  if (!user) {
    throw new AppError(404, "User not found");
  }
  return sanitizeUser(user);
}

// Creates a user while blocking non-super_admin actors from creating admin/super_admin accounts.
async function createUser(data, actor) {
  const { password, password_hash, role = "buyer", ...rest } = data || {};
  if (!canManageTargetRole(actor.role, role)) {
    throw new AppError(403, "Only super_admin can create admin or super_admin accounts");
  }
  if (!password && !password_hash) {
    throw new AppError(400, "password is required");
  }

  const created = await User.create({
    ...rest,
    role,
    password_hash: password ? hashPassword(String(password)) : password_hash,
  });
  return sanitizeUser(created);
}

// Updates a user by ID with self/admin/super_admin authorization checks.
async function updateUser(targetId, body = {}, actor) {
  const isSelf = actor.id === targetId;
  if (!isAdminRole(actor.role) && !isSelf) {
    throw new AppError(403, "Forbidden");
  }

  const existing = await User.findById(targetId);
  if (!existing) {
    throw new AppError(404, "User not found");
  }
  if (!isSelf && !canManageTargetRole(actor.role, existing.role)) {
    throw new AppError(403, "Only super_admin can modify admin or super_admin accounts");
  }

  const updates = {};
  if (body.full_name !== undefined) updates.full_name = String(body.full_name).trim();
  if (body.email !== undefined) updates.email = String(body.email).trim().toLowerCase();
  if (body.phone_number !== undefined) updates.phone_number = body.phone_number;
  if (body.password !== undefined) updates.password_hash = hashPassword(String(body.password));

  if (isAdminRole(actor.role)) {
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);
    if (body.role !== undefined) {
      assertEnum(body.role, User.USER_ROLES, "role");
      if (!canManageTargetRole(actor.role, body.role)) {
        throw new AppError(403, "Only super_admin can assign admin or super_admin roles");
      }
      updates.role = body.role;
    }
    if (body.assigned_branch_id !== undefined) {
      const nextRole = updates.role || existing.role;
      updates.assigned_branch_id =
        nextRole === "cashier"
          ? toNullableObjectId(body.assigned_branch_id, "assigned_branch_id")
          : null;
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, "No valid fields provided for update");
  }

  const updated = await User.updateById(targetId, updates);
  return sanitizeUser(updated);
}

// Bulk updates users by IDs while enforcing admin vs super_admin role boundaries.
async function updateManyUsers(rawIds, rawUpdates = {}, actor) {
  const ids = parseIds(rawIds);
  const updates = {};

  if (rawUpdates.is_active !== undefined) updates.is_active = Boolean(rawUpdates.is_active);
  if (rawUpdates.role !== undefined) {
    assertEnum(rawUpdates.role, User.USER_ROLES, "role");
    if (!canManageTargetRole(actor.role, rawUpdates.role)) {
      throw new AppError(403, "Only super_admin can assign admin or super_admin roles");
    }
    updates.role = rawUpdates.role;
  }
  if (rawUpdates.assigned_branch_id !== undefined) {
    updates.assigned_branch_id = toNullableObjectId(
      rawUpdates.assigned_branch_id,
      "assigned_branch_id"
    );
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, "No valid fields provided in updates");
  }

  if (actor.role !== "super_admin") {
    const targets = await User.findManyByIds(ids);
    if (targets.some((u) => PRIVILEGED_ROLES.includes(u.role))) {
      throw new AppError(403, "Only super_admin can bulk-update admin or super_admin accounts");
    }
  }

  const result = await User.updateManyByIds(ids, updates);
  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  };
}

// Appends a shipping address to a user's embedded addresses array.
async function addUserAddress(targetId, addressData, actor) {
  if (!isAdminRole(actor.role) && actor.id !== targetId) {
    throw new AppError(403, "Forbidden");
  }

  const updated = await User.addAddress(targetId, addressData);
  if (!updated) {
    throw new AppError(404, "User not found");
  }
  return sanitizeUser(updated);
}

// Deletes a single user by ID while protecting self and privileged accounts.
async function deleteUser(targetId, actor) {
  const target = await User.findById(targetId);
  if (!target) {
    throw new AppError(404, "User not found");
  }
  if (!canManageTargetRole(actor.role, target.role)) {
    throw new AppError(403, "Only super_admin can delete admin or super_admin accounts");
  }
  if (actor.id === targetId) {
    throw new AppError(400, "Cannot delete your own account");
  }

  await User.deleteById(targetId);
}

// Bulk deletes users by IDs (super_admin only).
async function deleteManyUsers(rawIds, actor) {
  if (actor.role !== "super_admin") {
    throw new AppError(403, "Only super_admin can bulk-delete users");
  }

  const ids = parseIds(rawIds);
  if (actor.id && ids.some((id) => String(toObjectId(id, "ids[]")) === actor.id)) {
    throw new AppError(400, "Cannot include your own account in bulk delete");
  }

  const result = await User.deleteManyByIds(ids);
  return { deletedCount: result.deletedCount };
}

module.exports = {
  registerUser,
  loginUser,
  getProfile,
  listUsers,
  selectManyUsers,
  getUserById,
  createUser,
  updateUser,
  updateManyUsers,
  addUserAddress,
  deleteUser,
  deleteManyUsers,
};
