
const mongoose = require("mongoose");

const rectificationSchema = new mongoose.Schema(
  {
    auditId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      required: true,
      index: true,
    },

    auditCode: {
      type: String,
      trim: true,
      uppercase: true,
      required: true,
      index: true,
    },

    pointNo: {
      type: String,
      trim: true,
      required: true,
    },

    observation: {
      type: String,
      trim: true,
      required: true,
    },

    riskRating: {
      type: String,
      enum: ["Low", "Medium", "High", "Critical"],
      default: "Medium",
    },

    recommendation: {
      type: String,
      trim: true,
      default: "",
    },

    responsiblePerson: {
      type: String,
      trim: true,
      default: "",
    },

    targetDate: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["Pending", "In Progress", "Rectified", "Verified"],
      default: "Pending",
    },

    rectificationDetails: {
      type: String,
      trim: true,
      default: "",
    },

    rectifiedDate: {
      type: Date,
      default: null,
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
  {
    timestamps: true,
  }
);

rectificationSchema.index({
  auditId: 1,
  pointNo: 1,
});

module.exports =
  mongoose.models.Rectification ||
  mongoose.model("Rectification", rectificationSchema);
