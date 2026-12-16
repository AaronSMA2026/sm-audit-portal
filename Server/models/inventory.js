
const mongoose = require("mongoose");

const fileVersionSchema = new mongoose.Schema(
  {
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    filePath: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      default: "",
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const inventorySchema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      required: true,
      index: true,
    },

    documentCode: {
      type: String,
      required: true,
      trim: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      required: true,
      enum: [
        "Agreement",
        "Policies",
        "Insurance",
        "GST",
        "MoA",
        "AoA",
        "Shop & Establishment",
        "Labour Law",
        "Target & Performance",
        "KYC",
        "Data Purging",
        "Billing",
        "Repo",
        "Other",
      ],
    },

    documentType: {
      type: String,
      enum: ["Permanent", "Monthly"],
      default: "Permanent",
      required: true,
    },

    periodMonth: {
      type: Number,
      min: 1,
      max: 12,
      default: null,
    },

    periodYear: {
      type: Number,
      min: 2000,
      max: 2100,
      default: null,
    },

    periodKey: {
      type: String,
      default: "PERMANENT",
      required: true,
    },

    workflowStage: {
      type: String,
      enum: [
        "Document Collection",
        "Audit Requirements",
        "Audit & Point Observation",
        "Rectification",
      ],
      default: "Document Collection",
    },

    status: {
      type: String,
      enum: [
        "Pending",
        "Uploaded",
        "In Progress",
        "Completed",
        "On Hold",
      ],
      default: "Pending",
    },

    responsibleRole: {
      type: String,
      enum: ["TL", "IT", "Audit Lead", "Owner"],
      default: "TL",
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },

    fileName: {
      type: String,
      default: "",
    },

    filePath: {
      type: String,
      default: "",
    },

    mimeType: {
      type: String,
      default: "",
    },

    fileSize: {
      type: Number,
      default: 0,
    },

    fileHistory: {
      type: [fileVersionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

inventorySchema.index(
  {
    clientId: 1,
    documentCode: 1,
    periodKey: 1,
  },
  {
    unique: true,
    name: "client_document_period_unique",
  }
);

inventorySchema.index({
  clientId: 1,
  createdAt: -1,
});

inventorySchema.index({
  clientId: 1,
  documentType: 1,
  periodYear: 1,
  periodMonth: 1,
});

module.exports = mongoose.model("Inventory", inventorySchema);
