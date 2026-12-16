
const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["private", "group"],
      required: true,
      default: "private",
    },

    name: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },

    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MessengerUser",
        required: true,
      },
    ],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MessengerUser",
      required: true,
    },

    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, lastActivityAt: -1 });

module.exports = mongoose.model("Conversation", conversationSchema);
