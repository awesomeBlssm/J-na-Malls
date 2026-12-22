const { ObjectId } = require("mongodb");
const { connectToDatabase } = require("../config/dbConnect");

// Converts a string or ObjectId into a valid MongoDB ObjectId.
function toObjectId(value, fieldName = "id") {
  if (value instanceof ObjectId) {
    return value;
  }
  if (typeof value === "string" && ObjectId.isValid(value)) {
    return new ObjectId(value);
  }
  throw new TypeError(`Invalid ObjectId for ${fieldName}`);
}

// Converts an optional value to ObjectId, preserving null/undefined as null.
function toNullableObjectId(value, fieldName = "id") {
  if (value === null || value === undefined) {
    return null;
  }
  return toObjectId(value, fieldName);
}

// Validates that a value belongs to an allowed enum list.
function assertEnum(value, allowedValues, fieldName) {
  if (!allowedValues.includes(value)) {
    throw new RangeError(
      `Invalid ${fieldName} "${value}". Expected one of: ${allowedValues.join(", ")}`
    );
  }
}

// Shared MongoDB collection data-access base for J-na Malls models.
class BaseModel {
  constructor(collectionName) {
    this.collectionName = collectionName;
  }

  async collection() {
    const db = await connectToDatabase();
    return db.collection(this.collectionName);
  }

  async findById(id) {
    const col = await this.collection();
    return col.findOne({ _id: toObjectId(id, "_id") });
  }

  async findManyByIds(ids, options = {}) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new TypeError("ids must be a non-empty array");
    }
    const objectIds = ids.map((id) => toObjectId(id, "ids[]"));
    const col = await this.collection();
    return col.find({ _id: { $in: objectIds } }, options).toArray();
  }

  async findAll(filter = {}, options = {}) {
    const col = await this.collection();
    return col.find(filter, options).toArray();
  }

  async count(filter = {}) {
    const col = await this.collection();
    return col.countDocuments(filter);
  }

  async updateById(id, updateFields) {
    const col = await this.collection();
    return col.findOneAndUpdate(
      { _id: toObjectId(id, "_id") },
      { $set: updateFields },
      { returnDocument: "after" }
    );
  }

  async updateManyByIds(ids, updateFields) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new TypeError("ids must be a non-empty array");
    }
    const objectIds = ids.map((id) => toObjectId(id, "ids[]"));
    const col = await this.collection();
    return col.updateMany({ _id: { $in: objectIds } }, { $set: updateFields });
  }

  async updateMany(filter, updateFields) {
    const col = await this.collection();
    return col.updateMany(filter, { $set: updateFields });
  }

  async deleteById(id) {
    const col = await this.collection();
    return col.deleteOne({ _id: toObjectId(id, "_id") });
  }

  async deleteManyByIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new TypeError("ids must be a non-empty array");
    }
    const objectIds = ids.map((id) => toObjectId(id, "ids[]"));
    const col = await this.collection();
    return col.deleteMany({ _id: { $in: objectIds } });
  }

  async deleteMany(filter = {}) {
    const col = await this.collection();
    return col.deleteMany(filter);
  }
}

module.exports = {
  BaseModel,
  toObjectId,
  toNullableObjectId,
  assertEnum,
};
