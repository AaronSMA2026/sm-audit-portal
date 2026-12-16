
const mongoose = require("mongoose");

const auditSchema = new mongoose.Schema(
  {
    auditCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      required: true,
    },

    auditType: {
      type: String,
      required: true,
      enum: [
        "Internal Audit",
        "Statutory Audit",
        "Compliance Audit",
        "Operational Audit",
        "Financial Audit",
        "Inventory Audit",
        "External Audit",
        "Other",
      ],
    },

    location: {
      type: String,
      required: true,
      trim: true,
    },

    auditor: {
      type: String,
      required: true,
      trim: true,
    },

    startDate: {
      type: Date,
      required: true,
    },

    dueDate: {
      type: Date,
      required: true,
    },

    status: {
      type: String,
      required: true,
      enum: [
        "Planned",
        "In Progress",
        "Completed",
        "Overdue",
        "On Hold",
      ],
      default: "Planned",
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Audit", auditSchema);
 