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

  async findAll(filter = {}, options = {}) {
    const col = await this.collection();
    return col.find(filter, options).toArray();
  }

  async updateById(id, updateFields) {
    const col = await this.collection();
    return col.findOneAndUpdate(
      { _id: toObjectId(id, "_id") },
      { $set: updateFields },
      { returnDocument: "after" }
    );
  }

  async deleteById(id) {
    const col = await this.collection();
    return col.deleteOne({ _id: toObjectId(id, "_id") });
  }
}

module.exports = {
  BaseModel,
  toObjectId,
  toNullableObjectId,
  assertEnum,
};
