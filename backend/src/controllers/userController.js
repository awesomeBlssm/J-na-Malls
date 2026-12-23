const userService = require("../services/userService");
const { handleControllerError } = require("../utils/controllerHelpers");

function getActor(req) {
  return {
    id: String(req.user?._id || req.user?.sub || ""),
    role: req.user?.role,
  };
}

// Lists users with optional role, is_active, or ids filters.
async function getAllUsers(req, res, next) {
  try {
    const result = await userService.listUsers(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Selects multiple users by an array of IDs.
async function selectManyUsers(req, res, next) {
  try {
    const result = await userService.selectManyUsers(req.body?.ids ?? req.query?.ids);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Retrieves a single user by ID (self or admin/super_admin).
async function getUserById(req, res, next) {
  try {
    const user = await userService.getUserById(req.params.id, getActor(req));
    return res.status(200).json({ user });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Creates a new user (admins cannot create admin or super_admin accounts).
async function createUser(req, res, next) {
  try {
    const user = await userService.createUser(req.body, getActor(req));
    return res.status(201).json({ user });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Updates a user by ID with role and self-edit checks.
async function updateUser(req, res, next) {
  try {
    const user = await userService.updateUser(req.params.id, req.body, getActor(req));
    return res.status(200).json({ user });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk updates multiple users by IDs (e.g. activate/deactivate or role change).
async function updateManyUsers(req, res, next) {
  try {
    const result = await userService.updateManyUsers(
      req.body?.ids,
      req.body?.updates,
      getActor(req)
    );
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Appends a shipping address to a user's embedded addresses array.
async function addAddress(req, res, next) {
  try {
    const user = await userService.addUserAddress(req.params.id, req.body, getActor(req));
    return res.status(201).json({ user });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Deletes a single user by ID (super_admin required for deleting admin/super_admin).
async function deleteUser(req, res, next) {
  try {
    await userService.deleteUser(req.params.id, getActor(req));
    return res.status(200).json({ message: "User deleted" });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk deletes multiple users by IDs (super_admin only).
async function deleteManyUsers(req, res, next) {
  try {
    const result = await userService.deleteManyUsers(req.body?.ids, getActor(req));
    return res.status(200).json(result);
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
