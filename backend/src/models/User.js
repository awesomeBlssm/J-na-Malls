const { ObjectId } = require("mongodb");
const { BaseModel, toObjectId, toNullableObjectId, assertEnum } = require("./BaseModel");

const USER_ROLES = ["buyer", "seller", "admin", "super_admin", "cashier"];

// Normalizes an embedded buyer shipping address to match the users $jsonSchema.
function buildAddressDoc(input) {
  const required = [
    "label",
    "recipient_name",
    "recipient_phone",
    "street_address",
    "city",
    "province",
  ];
  for (const field of required) {
    if (!input?.[field]) {
      throw new TypeError(`Address field "${field}" is required`);
    }
  }

  return {
    address_id: input.address_id ? toObjectId(input.address_id, "address_id") : new ObjectId(),
    label: String(input.label),
    recipient_name: String(input.recipient_name),
    recipient_phone: String(input.recipient_phone),
    street_address: String(input.street_address),
    barangay: input.barangay ?? null,
    city: String(input.city),
    province: String(input.province),
    postal_code: input.postal_code ?? null,
    is_default: Boolean(input.is_default),
  };
}

// Builds a validated user document matching the users collection schema in dbArchitecture.js.
function buildUserDoc(input) {
  if (!input?.full_name || !input?.email || !input?.password_hash || !input?.role) {
    throw new TypeError("full_name, email, password_hash, and role are required");
  }
  assertEnum(input.role, USER_ROLES, "role");

  const assignedBranchId =
    input.role === "cashier"
      ? toNullableObjectId(input.assigned_branch_id, "assigned_branch_id")
      : null;

  return {
    full_name: String(input.full_name).trim(),
    email: String(input.email).trim().toLowerCase(),
    phone_number: input.phone_number ?? null,
    password_hash: String(input.password_hash),
    role: input.role,
    assigned_branch_id: assignedBranchId,
    addresses: Array.isArray(input.addresses) ? input.addresses.map(buildAddressDoc) : [],
    is_active: input.is_active !== undefined ? Boolean(input.is_active) : true,
    created_at: input.created_at instanceof Date ? input.created_at : new Date(),
  };
}

class UserModel extends BaseModel {
  constructor() {
    super("users");
  }

  async create(userData) {
    const doc = buildUserDoc(userData);
    const col = await this.collection();
    const result = await col.insertOne(doc);
    return { _id: result.insertedId, ...doc };
  }

  async findByEmail(email) {
    const col = await this.collection();
    return col.findOne({ email: String(email).trim().toLowerCase() });
  }

  async findByRole(role) {
    assertEnum(role, USER_ROLES, "role");
    return this.findAll({ role });
  }

  async addAddress(userId, addressInput) {
    const address = buildAddressDoc(addressInput);
    const col = await this.collection();
    return col.findOneAndUpdate(
      { _id: toObjectId(userId, "userId") },
      { $push: { addresses: address } },
      { returnDocument: "after" }
    );
  }
}

module.exports = Object.assign(new UserModel(), {
  UserModel,
  USER_ROLES,
  buildUserDoc,
  buildAddressDoc,
});
