const User = require("../models/User");
const { toObjectId, toNullableObjectId, assertEnum } = require("../models/BaseModel");
const { hashPassword } = require("../utils/password");
const {
  sanitizeUser,
  isAdminRole,
  parseIds,
  parsePagination,
  handleControllerError,
} = require("../utils/controllerHelpers");

const PRIVILEGED_ROLES = ["admin", "super_admin"];

function getActor(req) {
  return {
    id: String(req.user?._id || req.user?.sub || ""),
    role: req.user?.role,
  };
}

function canManageTargetRole(actorRole, targetRole) {
  if (actorRole === "super_admin") {
    return true;
  }
  if (actorRole === "admin") {
    return !PRIVILEGED_ROLES.includes(targetRole);
  }
  return false;
}

// Lists users with optional role, is_active, or ids filters.
async function getAllUsers(req, res, next) {
  try {
    const { role, is_active, ids } = req.query || {};
    if (ids) {
      const users = await User.findManyByIds(parseIds(ids));
      return res.status(200).json({
        count: users.length,
        users: users.map(sanitizeUser),
      });
    }

    const filter = {};
    if (role) {
      assertEnum(role, User.USER_ROLES, "role");
      filter.role = role;
    }
    if (is_active !== undefined) {
      filter.is_active = is_active === "true";
    }

    const { limit, skip } = parsePagination(req.query);
    const [users, total] = await Promise.all([
      User.findAll(filter, { limit, skip, sort: { created_at: -1 } }),
      User.count(filter),
    ]);

    return res.status(200).json({
      total,
      count: users.length,
      users: users.map(sanitizeUser),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Selects multiple users by an array of IDs.
async function selectManyUsers(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids ?? req.query?.ids);
    const users = await User.findManyByIds(ids);
    return res.status(200).json({
      count: users.length,
      users: users.map(sanitizeUser),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Retrieves a single user by ID (self or admin/super_admin).
async function getUserById(req, res, next) {
  try {
    const actor = getActor(req);
    if (!isAdminRole(actor.role) && actor.id !== req.params.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({ user: sanitizeUser(user) });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Creates a new user (admins cannot create admin or super_admin accounts).
async function createUser(req, res, next) {
  try {
    const actor = getActor(req);
    const { password, password_hash, role = "buyer", ...rest } = req.body || {};

    if (!canManageTargetRole(actor.role, role)) {
      return res.status(403).json({
        message: "Only super_admin can create admin or super_admin accounts",
      });
    }
    if (!password && !password_hash) {
      return res.status(400).json({ message: "password is required" });
    }

    const created = await User.create({
      ...rest,
      role,
      password_hash: password ? hashPassword(String(password)) : password_hash,
    });

    return res.status(201).json({ user: sanitizeUser(created) });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Updates a user by ID with role and self-edit checks.
async function updateUser(req, res, next) {
  try {
    const actor = getActor(req);
    const isSelf = actor.id === req.params.id;
    if (!isAdminRole(actor.role) && !isSelf) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const existing = await User.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!isSelf && !canManageTargetRole(actor.role, existing.role)) {
      return res.status(403).json({
        message: "Only super_admin can modify admin or super_admin accounts",
      });
    }

    const body = req.body || {};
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
          return res.status(403).json({
            message: "Only super_admin can assign admin or super_admin roles",
          });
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
      return res.status(400).json({ message: "No valid fields provided for update" });
    }

    const updated = await User.updateById(req.params.id, updates);
    return res.status(200).json({ user: sanitizeUser(updated) });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk updates multiple users by IDs (e.g. activate/deactivate or role change).
async function updateManyUsers(req, res, next) {
  try {
    const actor = getActor(req);
    const ids = parseIds(req.body?.ids);
    const rawUpdates = req.body?.updates || {};
    const updates = {};

    if (rawUpdates.is_active !== undefined) updates.is_active = Boolean(rawUpdates.is_active);
    if (rawUpdates.role !== undefined) {
      assertEnum(rawUpdates.role, User.USER_ROLES, "role");
      if (!canManageTargetRole(actor.role, rawUpdates.role)) {
        return res.status(403).json({
          message: "Only super_admin can assign admin or super_admin roles",
        });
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
      return res.status(400).json({ message: "No valid fields provided in updates" });
    }

    if (actor.role !== "super_admin") {
      const targets = await User.findManyByIds(ids);
      if (targets.some((u) => PRIVILEGED_ROLES.includes(u.role))) {
        return res.status(403).json({
          message: "Only super_admin can bulk-update admin or super_admin accounts",
        });
      }
    }

    const result = await User.updateManyByIds(ids, updates);
    return res.status(200).json({
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Appends a shipping address to a user's embedded addresses array.
async function addAddress(req, res, next) {
  try {
    const actor = getActor(req);
    if (!isAdminRole(actor.role) && actor.id !== req.params.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const updated = await User.addAddress(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(201).json({ user: sanitizeUser(updated) });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Deletes a single user by ID (super_admin required for deleting admin/super_admin).
async function deleteUser(req, res, next) {
  try {
    const actor = getActor(req);
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }
    if (!canManageTargetRole(actor.role, target.role)) {
      return res.status(403).json({
        message: "Only super_admin can delete admin or super_admin accounts",
      });
    }
    if (actor.id === req.params.id) {
      return res.status(400).json({ message: "Cannot delete your own account" });
    }

    await User.deleteById(req.params.id);
    return res.status(200).json({ message: "User deleted" });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk deletes multiple users by IDs (super_admin only).
async function deleteManyUsers(req, res, next) {
  try {
    const actor = getActor(req);
    if (actor.role !== "super_admin") {
      return res.status(403).json({ message: "Only super_admin can bulk-delete users" });
    }

    const ids = parseIds(req.body?.ids);
    if (actor.id && ids.some((id) => String(toObjectId(id, "ids[]")) === actor.id)) {
      return res.status(400).json({ message: "Cannot include your own account in bulk delete" });
    }

    const result = await User.deleteManyByIds(ids);
    return res.status(200).json({ deletedCount: result.deletedCount });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

module.exports = {
  getAllUsers,
  selectManyUsers,
  getUserById,
  createUser,
  updateUser,
  updateManyUsers,
  addAddress,
  deleteUser,
  deleteManyUsers,
};
