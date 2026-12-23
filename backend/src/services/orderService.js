const Order = require("../models/Order");
const { toObjectId, assertEnum } = require("../models/BaseModel");
const { AppError } = require("../middleware/errorMiddleware");
const { isAdminRole, parseIds, parsePagination } = require("../utils/controllerHelpers");

// Lists orders with optional channel, status, buyer_id, pos_branch_id, ids, and pagination filters.
async function listOrders(query = {}) {
  const { channel, status, buyer_id, pos_branch_id, ids } = query;
  if (ids) {
    const orders = await Order.findManyByIds(parseIds(ids));
    return { count: orders.length, orders };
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

  const { limit, skip } = parsePagination(query);
  const [orders, total] = await Promise.all([
    Order.findAll(filter, { limit, skip, sort: { created_at: -1 } }),
    Order.count(filter),
  ]);

  return { total, count: orders.length, orders };
}

// Selects multiple orders by IDs.
async function selectManyOrders(rawIds) {
  const orders = await Order.findManyByIds(parseIds(rawIds));
  return { count: orders.length, orders };
}

// Retrieves an order by order_number with buyer ownership enforcement.
async function getOrderByNumber(orderNumber, actor) {
  const order = await Order.findByOrderNumber(orderNumber);
  if (!order) {
    throw new AppError(404, "Order not found");
  }

  const isBuyerOwner = order.buyer_id && String(order.buyer_id) === actor.id;
  if (actor.role === "buyer" && !isBuyerOwner) {
    throw new AppError(403, "Forbidden");
  }
  return order;
}

// Lists orders belonging to a buyer (self, admin, or super_admin).
async function getOrdersByBuyer(buyerId, actor) {
  if (!isAdminRole(actor.role) && actor.id !== buyerId) {
    throw new AppError(403, "Forbidden");
  }
  const orders = await Order.findByBuyer(buyerId);
  return { count: orders.length, orders };
}

// Lists in-store POS orders for a branch.
async function getOrdersByPosBranch(branchId) {
  const orders = await Order.findByPosBranch(branchId);
  return { count: orders.length, orders };
}

// Retrieves a single order by ID with buyer ownership enforcement.
async function getOrderById(id, actor) {
  const order = await Order.findById(id);
  if (!order) {
    throw new AppError(404, "Order not found");
  }

  const isBuyerOwner = order.buyer_id && String(order.buyer_id) === actor.id;
  if (actor.role === "buyer" && !isBuyerOwner) {
    throw new AppError(403, "Forbidden");
  }
  return order;
}

// Creates a new online or POS order, auto-filling buyer_id or cashier_id from actor when omitted.
async function createOrder(data = {}, actor = {}) {
  const payload = { ...data };
  if (actor.role === "buyer" && !payload.buyer_id && actor.id) {
    payload.buyer_id = actor.id;
  }
  if (actor.role === "cashier" && !payload.cashier_id && actor.id) {
    payload.cashier_id = actor.id;
  }
  return Order.create(payload);
}

// Updates a single order's status.
async function updateOrderStatus(id, status) {
  if (!status) {
    throw new AppError(400, "status is required");
  }
  const updated = await Order.updateStatus(id, status);
  if (!updated) {
    throw new AppError(404, "Order not found");
  }
  return updated;
}

// Bulk updates status across multiple order IDs.
async function updateManyOrderStatus(rawIds, status) {
  if (!status) {
    throw new AppError(400, "status is required");
  }
  const result = await Order.updateManyStatusByIds(parseIds(rawIds), status);
  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  };
}

// Deletes a single order by ID.
async function deleteOrder(id) {
  const result = await Order.deleteById(id);
  if (result.deletedCount === 0) {
    throw new AppError(404, "Order not found");
  }
}

// Bulk deletes multiple orders by IDs.
async function deleteManyOrders(rawIds) {
  const result = await Order.deleteManyByIds(parseIds(rawIds));
  return { deletedCount: result.deletedCount };
}

module.exports = {
  listOrders,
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
