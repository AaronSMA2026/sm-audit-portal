
const mongoose = require("mongoose");

const messengerUserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    role: {
      type: String,
      enum: ["admin", "manager", "auditor", "employee"],
      default: "employee",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    lastSeenAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

messengerUserSchema.index({ name: 1 });

module.exports = mongoose.model("MessengerUser", messengerUserSchema);