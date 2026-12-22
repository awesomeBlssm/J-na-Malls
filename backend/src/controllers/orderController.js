const Order = require("../models/Order");
const { toObjectId, assertEnum } = require("../models/BaseModel");
const {
  isAdminRole,
  parseIds,
  parsePagination,
  handleControllerError,
} = require("../utils/controllerHelpers");

function getActor(req) {
  return {
    id: String(req.user?._id || req.user?.sub || ""),
    role: req.user?.role,
  };
}

// Lists orders with optional channel, status, buyer_id, pos_branch_id, or ids filters.
async function getAllOrders(req, res, next) {
  try {
    const { channel, status, buyer_id, pos_branch_id, ids } = req.query || {};
    if (ids) {
      const orders = await Order.findManyByIds(parseIds(ids));
      return res.status(200).json({ count: orders.length, orders });
    }

    const filter = {};
    if (channel) {
      assertEnum(channel, Order.ORDER_CHANNELS, "channel");
      filter.channel = channel;
    }
    if (status) {
      assertEnum(status, Order.ORDER_STATUSES, "status");
      filter.status = status;
    }
    if (buyer_id) filter.buyer_id = toObjectId(buyer_id, "buyer_id");
    if (pos_branch_id) filter.pos_branch_id = toObjectId(pos_branch_id, "pos_branch_id");

    const { limit, skip } = parsePagination(req.query);
    const [orders, total] = await Promise.all([
      Order.findAll(filter, { limit, skip, sort: { created_at: -1 } }),
      Order.count(filter),
    ]);

    return res.status(200).json({ total, count: orders.length, orders });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Selects multiple orders by an array of IDs.
async function selectManyOrders(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids ?? req.query?.ids);
    const orders = await Order.findManyByIds(ids);
    return res.status(200).json({ count: orders.length, orders });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Finds an order by its unique order_number.
async function getOrderByNumber(req, res, next) {
  try {
    const order = await Order.findByOrderNumber(req.params.orderNumber);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const actor = getActor(req);
    const isBuyerOwner = order.buyer_id && String(order.buyer_id) === actor.id;
    if (actor.role === "buyer" && !isBuyerOwner) {
      return res.status(403).json({ message: "Forbidden" });
    }

    return res.status(200).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Lists orders belonging to a buyer (self, admin, or super_admin).
async function getOrdersByBuyer(req, res, next) {
  try {
    const actor = getActor(req);
    if (!isAdminRole(actor.role) && actor.id !== req.params.buyerId) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const orders = await Order.findByBuyer(req.params.buyerId);
    return res.status(200).json({ count: orders.length, orders });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Lists in-store POS orders for a branch.
async function getOrdersByPosBranch(req, res, next) {
  try {
    const orders = await Order.findByPosBranch(req.params.branchId);
    return res.status(200).json({ count: orders.length, orders });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Retrieves a single order by ID.
async function getOrderById(req, res, next) {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const actor = getActor(req);
    const isBuyerOwner = order.buyer_id && String(order.buyer_id) === actor.id;
    if (actor.role === "buyer" && !isBuyerOwner) {
      return res.status(403).json({ message: "Forbidden" });
    }

    return res.status(200).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Creates a new online or POS order.
async function createOrder(req, res, next) {
  try {
    const actor = getActor(req);
    const payload = { ...(req.body || {}) };

    if (actor.role === "buyer" && !payload.buyer_id && actor.id) {
      payload.buyer_id = actor.id;
    }
    if (actor.role === "cashier" && !payload.cashier_id && actor.id) {
      payload.cashier_id = actor.id;
    }

    const order = await Order.create(payload);
    return res.status(201).json({ order });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Updates a single order's status.
async function updateOrderStatus(req, res, next) {
  try {
    const { status } = req.body || {};
    if (!status) {
      return res.status(400).json({ message: "status is required" });
    }

    const updated = await Order.updateStatus(req.params.id, status);
    if (!updated) {
      return res.status(404).json({ message: "Order not found" });
    }

    return res.status(200).json({ order: updated });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk updates status across multiple order IDs.
async function updateManyOrderStatus(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids);
    const { status } = req.body || {};
    if (!status) {
      return res.status(400).json({ message: "status is required" });
    }

    const result = await Order.updateManyStatusByIds(ids, status);
    return res.status(200).json({
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Deletes a single order by ID.
async function deleteOrder(req, res, next) {
  try {
    const result = await Order.deleteById(req.params.id);
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Order not found" });
    }
    return res.status(200).json({ message: "Order deleted" });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// Bulk deletes multiple orders by IDs.
async function deleteManyOrders(req, res, next) {
  try {
    const ids = parseIds(req.body?.ids);
    const result = await Order.deleteManyByIds(ids);
    return res.status(200).json({ deletedCount: result.deletedCount });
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
