const { BaseModel, toObjectId, toNullableObjectId, assertEnum } = require("./BaseModel");

const ORDER_CHANNELS = ["ONLINE_SHOPEE", "POS_INSTORE"];
const ORDER_STATUSES = ["PENDING", "PAID", "SHIPPED", "COMPLETED", "CANCELLED"];

// Normalizes an embedded order line item to match the orders $jsonSchema.
function buildOrderItemDoc(item) {
  const required = [
    "product_id",
    "store_id",
    "fulfilled_by_branch_id",
    "quantity",
    "unit_price",
    "subtotal",
    "mall_commission_amount",
    "seller_net_payout",
  ];
  for (const field of required) {
    if (item?.[field] === undefined || item?.[field] === null) {
      throw new TypeError(`Order item field "${field}" is required`);
    }
  }

  const quantity = Number(item.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new RangeError("Order item quantity must be an integer >= 1");
  }

  return {
    product_id: toObjectId(item.product_id, "product_id"),
    store_id: toObjectId(item.store_id, "store_id"),
    fulfilled_by_branch_id: toObjectId(item.fulfilled_by_branch_id, "fulfilled_by_branch_id"),
    quantity,
    unit_price: Number(item.unit_price),
    subtotal: Number(item.subtotal),
    mall_commission_amount: Number(item.mall_commission_amount),
    seller_net_payout: Number(item.seller_net_payout),
  };
}

// Builds a validated order document matching the orders collection schema in dbArchitecture.js.
function buildOrderDoc(input) {
  if (!input?.order_number || !input?.channel || !input?.payment_method) {
    throw new TypeError("order_number, channel, and payment_method are required");
  }
  if (!Array.isArray(input.items) || input.items.length < 1) {
    throw new RangeError("orders.items must contain at least 1 item");
  }

  assertEnum(input.channel, ORDER_CHANNELS, "channel");
  const status = input.status ?? "PENDING";
  assertEnum(status, ORDER_STATUSES, "status");

  const items = input.items.map(buildOrderItemDoc);
  const computedTotal = Number(
    items.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
  );

  return {
    order_number: String(input.order_number).trim(),
    channel: input.channel,
    buyer_id: toNullableObjectId(input.buyer_id, "buyer_id"),
    shipping_address_snapshot: input.shipping_address_snapshot ?? null,
    cashier_id: toNullableObjectId(input.cashier_id, "cashier_id"),
    pos_branch_id: toNullableObjectId(input.pos_branch_id, "pos_branch_id"),
    items,
    total_amount: input.total_amount !== undefined ? Number(input.total_amount) : computedTotal,
    payment_method: String(input.payment_method),
    status,
    created_at: input.created_at instanceof Date ? input.created_at : new Date(),
  };
}

class OrderModel extends BaseModel {
  constructor() {
    super("orders");
  }

  async create(orderData) {
    const doc = buildOrderDoc(orderData);
    const col = await this.collection();
    const result = await col.insertOne(doc);
    return { _id: result.insertedId, ...doc };
  }

  async findByOrderNumber(orderNumber) {
    const col = await this.collection();
    return col.findOne({ order_number: String(orderNumber).trim() });
  }

  async findByBuyer(buyerId) {
    return this.findAll({ buyer_id: toObjectId(buyerId, "buyer_id") }, { sort: { created_at: -1 } });
  }

  async findByPosBranch(branchId) {
    return this.findAll(
      { pos_branch_id: toObjectId(branchId, "pos_branch_id") },
      { sort: { created_at: -1 } }
    );
  }

  async updateStatus(id, status) {
    assertEnum(status, ORDER_STATUSES, "status");
    return this.updateById(id, { status });
  }

  async updateManyStatusByIds(ids, status) {
    assertEnum(status, ORDER_STATUSES, "status");
    return this.updateManyByIds(ids, { status });
  }
}

module.exports = Object.assign(new OrderModel(), {
  OrderModel,
  ORDER_CHANNELS,
  ORDER_STATUSES,
  buildOrderDoc,
  buildOrderItemDoc,
});
