
const mongoose = require("mongoose");

const attachmentSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, default: "" },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const replySchema = new mongoose.Schema(
  {
    messageId: { type: String, default: "" },
    senderName: { type: String, default: "" },
    text: { type: String, default: "" },
    attachmentNames: { type: [String], default: [] },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: String, required: true, index: true },
    senderId: { type: String, required: true },
    senderName: { type: String, default: "Team member" },
    senderEmail: { type: String, default: "" },
    text: { type: String, default: "", maxlength: 5000 },
    attachments: { type: [attachmentSchema], default: [] },
    replyTo: { type: replySchema, default: null },
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

module.exports =
  mongoose.models.Message ||
  mongoose.model("Message", messageSchema);
