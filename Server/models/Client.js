
const mongoose = require("mongoose");

const PRODUCT_OPTIONS = [
  "Personal loan",
  "Auto loan",
  "Housing loan",
  "Two Wheeler loan",
  "Business loan",
  "Credit card",
];

const clientSchema = new mongoose.Schema(
  {
    clientCode: {
      type: String,
      required: [true, "Client code is required"],
      unique: true,
      trim: true,
      uppercase: true,
    },

    name: {
      type: String,
      required: [true, "Client name is required"],
      trim: true,
    },

    category: {
      type: String,
      required: [true, "Client category is required"],
      enum: ["Banking", "NBFC"],
    },

    managerName: {
      type: String,
      trim: true,
      default: "",
    },

    product: {
      type: String,
      enum: [...PRODUCT_OPTIONS, ""],
      default: "",
      trim: true,
    },

    bank: {
      type: String,
      trim: true,
      default: "",
    },

    mobileNumber: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: function (value) {
          if (!value) return true;
          return /^[6-9]\d{9}$/.test(value);
        },
        message:
          "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9.",
      },
    },

    branch: {
      type: String,
      trim: true,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    // Legacy fields retained for existing records and compatibility.
    contactPerson: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    industry: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Client", clientSchema);
