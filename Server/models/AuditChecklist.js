
const mongoose = require("mongoose");

const documentVersionSchema = new mongoose.Schema(
  {
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    storedName: {
      type: String,
      required: true,
    },
    storagePath: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      default: "application/octet-stream",
    },
    size: {
      type: Number,
      default: 0,
    },
    uploadedBy: {
      type: String,
      default: "",
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const checklistItemSchema = new mongoose.Schema(
  {
    itemNumber: {
      type: Number,
      required: true,
    },
    category: {
      type: String,
      default: "General",
      trim: true,
    },
    documentName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["Pending", "Uploaded"],
      default: "Pending",
    },
    uploadedDate: {
      type: Date,
      default: null,
    },
    currentFile: {
      type: documentVersionSchema,
      default: null,
    },
    fileHistory: {
      type: [documentVersionSchema],
      default: [],
    },
    remarks: {
      type: String,
      default: "",
      trim: true,
      maxlength: 3000,
    },
    updatedBy: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const auditChecklistSchema = new mongoose.Schema(
  {
    institutionName: {
      type: String,
      required: true,
      trim: true,
    },
    institutionType: {
      type: String,
      required: true,
      enum: ["Bank", "NBFC"],
    },
    items: {
      type: [checklistItemSchema],
      default: [],
    },
    createdBy: {
      type: String,
      default: "",
    },
    updatedBy: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// One independent checklist per institution name and type.
auditChecklistSchema.index(
  { institutionName: 1, institutionType: 1 },
  { unique: true }
);

module.exports =
  mongoose.models.AuditChecklist ||
  mongoose.model("AuditChecklist", auditChecklistSchema);
