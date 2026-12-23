const orderService = require("../services/orderService");
const { handleControllerError } = require("../utils/controllerHelpers");

function getActor(req) {
  return {
    id: String(req.user?._id || req.user?.sub || ""),
    role: req.user?.role,
  };
}

// Lists orders with optional channel, status, buyer_id, pos_branch_id, or ids filters.
async function getAllOrders(req, res, next) {
  try {
    const result = await orderService.listOrders(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Selects multiple orders by an array of IDs.
async function selectManyOrders(req, res, next) {
  try {
    const result = await orderService.selectManyOrders(req.body?.ids ?? req.query?.ids);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Finds an order by its unique order_number.
async function getOrderByNumber(req, res, next) {
  try {
    const order = await orderService.getOrderByNumber(req.params.orderNumber, getActor(req));
    return res.status(200).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Lists orders belonging to a buyer (self, admin, or super_admin).
async function getOrdersByBuyer(req, res, next) {
  try {
    const result = await orderService.getOrdersByBuyer(req.params.buyerId, getActor(req));
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Lists in-store POS orders for a branch.
async function getOrdersByPosBranch(req, res, next) {
  try {
    const result = await orderService.getOrdersByPosBranch(req.params.branchId);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Retrieves a single order by ID.
async function getOrderById(req, res, next) {
  try {
    const order = await orderService.getOrderById(req.params.id, getActor(req));
    return res.status(200).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Creates a new online or POS order.
async function createOrder(req, res, next) {
  try {
    const order = await orderService.createOrder(req.body, getActor(req));
    return res.status(201).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Updates a single order's status.
async function updateOrderStatus(req, res, next) {
  try {
    const order = await orderService.updateOrderStatus(req.params.id, req.body?.status);
    return res.status(200).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk updates status across multiple order IDs.
async function updateManyOrderStatus(req, res, next) {
  try {
    const result = await orderService.updateManyOrderStatus(req.body?.ids, req.body?.status);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Deletes a single order by ID.
async function deleteOrder(req, res, next) {
  try {
    await orderService.deleteOrder(req.params.id);
    return res.status(200).json({ message: "Order deleted" });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk deletes multiple orders by IDs.
async function deleteManyOrders(req, res, next) {
  try {
    const result = await orderService.deleteManyOrders(req.body?.ids);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

module.exports = {
  getAllOrders,
  selectManyOrders,
  getOrderByNumber,
  getOrdersByBuyer,
  getOrdersByPosBranch,
  getOrderById,
  createOrder,
  updateOrderStatus,
  updateManyOrderStatus,
  deleteOrder,
  deleteManyOrders,
};
