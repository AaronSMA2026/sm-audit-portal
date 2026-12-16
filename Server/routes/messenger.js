
const express = require("express");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const Message = require("../models/Message");

const {
  getAccessibleBranches,
  canUseMessenger,
  canAccessBranch,
  getBranchRoom,
  normalizeRole,
} = require("../config/messengerBranches");

const router = express.Router();

const uploadDirectory = path.resolve(
  __dirname,
  "../private-uploads/messenger"
);

fs.mkdirSync(uploadDirectory, { recursive: true });

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 5;
const MAX_MESSAGE_LENGTH = 5000;

const allowedExtensions = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
  ".txt",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
]);

/* ============================================
   FILE UPLOAD CONFIGURATION
   ============================================ */

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, uploadDirectory);
  },

  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();

    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES,
  },

  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!allowedExtensions.has(extension)) {
      return callback(
        new Error(
          "Unsupported file type. Allowed: PDF, DOC, DOCX, XLS, XLSX, CSV, TXT, PNG, JPG, JPEG and WEBP."
        )
      );
    }

    callback(null, true);
  },
});

/* ============================================
   AUTHENTICATION
   ============================================ */

function authenticateToken(req, res, next) {
  const authorization = req.headers.authorization || "";

  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return res.status(401).json({
      success: false,
      message: "Please log in to use Messenger.",
      code: "AUTH_REQUIRED",
    });
  }

  if (!process.env.JWT_SECRET) {
    console.error("Messenger: JWT_SECRET is missing.");

    return res.status(500).json({
      success: false,
      message: "Server authentication is not configured.",
    });
  }

  try {
    const payload = jwt.verify(
      match[1],
      process.env.JWT_SECRET
    );

    const source =
      payload.user && typeof payload.user === "object"
        ? payload.user
        : payload;

    const id = String(
      source.id ||
        source._id ||
        source.userId ||
        source.sub ||
        source.email ||
        ""
    );

    if (!id) {
      return res.status(401).json({
        success: false,
        message: "Your login token does not contain a valid user ID.",
        code: "INVALID_USER",
      });
    }

    req.user = {
      ...source,

      id,
      _id: id,

      name:
        source.name ||
        source.fullName ||
        source.email ||
        "Team member",

      email: String(source.email || "")
        .trim()
        .toLowerCase(),

      role: normalizeRole(source.role),
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Your login session has expired. Please log in again.",
      code: "INVALID_TOKEN",
    });
  }
}

/* ============================================
   GENERAL HELPERS
   ============================================ */

function removeUploadedFiles(files = []) {
  for (const file of files) {
    if (file?.path) {
      fs.unlink(file.path, (error) => {
        if (error && error.code !== "ENOENT") {
          console.error(
            "Could not remove temporary upload:",
            error
          );
        }
      });
    }
  }
}

function getAuthorizedBranch(req, res) {
  const branchId = String(req.params.branchId || "");

  if (!branchId || !canAccessBranch(req.user, branchId)) {
    res.status(403).json({
      success: false,
      message: "You do not have access to this branch.",
    });

    return null;
  }

  return branchId;
}

function serializeMessage(message) {
  const result =
    typeof message?.toObject === "function"
      ? message.toObject()
      : message;

  return {
    ...result,
    id: String(result._id),
    conversationId: String(result.conversationId),
  };
}

function isTeamLeader(user) {
  return [
    "tl",
    "team_leader",
    "teamleader",
  ].includes(normalizeRole(user?.role));
}

/* ============================================
   AUTHORIZATION
   ============================================ */

router.use(authenticateToken);

router.use((req, res, next) => {
  if (!canUseMessenger(req.user)) {
    return res.status(403).json({
      success: false,
      message: "Your role does not have access to Messenger.",
      code: "MESSENGER_ACCESS_DENIED",
    });
  }

  next();
});

/* ============================================
   SOCKET.IO ROOM JOINING
   ============================================ */

router.post("/socket/join", (req, res) => {
  return res.status(410).json({
    success: false,
    message:
      "Join rooms through the authenticated Socket.IO connection, not an HTTP request.",
  });
});

/* ============================================
   GET CONVERSATIONS
   GET /api/messenger
   ============================================ */

router.get("/", (req, res) => {
  try {
    const branches = getAccessibleBranches(req.user);

    const conversations = branches.map((branch) => ({
      _id: String(branch.id),
      id: String(branch.id),
      conversationId: String(branch.id),
      name: branch.name,
      title: branch.name,
      city: branch.city || "",
      address: branch.address || "",
      participants: [],
    }));

    return res.json({
      success: true,
      conversations,
    });
  } catch (error) {
    console.error(
      "Messenger: load conversations:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Could not load conversations.",
    });
  }
});

/* ============================================
   GET MESSAGE HISTORY
   GET /api/messenger/:branchId/messages
   ============================================ */

router.get("/:branchId/messages", async (req, res) => {
  const branchId = getAuthorizedBranch(req, res);

  if (!branchId) {
    return;
  }

  try {
    const messages = await Message.find({
      conversationId: branchId,
    })
      .sort({ createdAt: 1 })
      .limit(500)
      .lean();

    return res.json({
      success: true,
      messages: messages.map(serializeMessage),
    });
  } catch (error) {
    console.error(
      "Messenger: load messages:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Could not load messages.",
    });
  }
});

/* ============================================
   SEND MESSAGE
   POST /api/messenger/:branchId/messages

   Team Leaders are read-only.
   Other authorized roles can send messages.
   ============================================ */

router.post(
  "/:branchId/messages",

  // Block Team Leaders before processing file uploads.
  (req, res, next) => {
    if (isTeamLeader(req.user)) {
      return res.status(403).json({
        success: false,
        message:
          "Team Leaders have read-only Messenger access.",
        code: "MESSENGER_READ_ONLY",
      });
    }

    next();
  },

  // Verify branch permission.
  (req, res, next) => {
    const branchId = getAuthorizedBranch(req, res);

    if (!branchId) {
      return;
    }

    req.authorizedBranchId = branchId;

    next();
  },

  // Upload attachments for authorized non-TL users.
  upload.array("attachments", MAX_FILES),

  async (req, res) => {
    const files = req.files || [];

    try {
      const text =
        typeof req.body.text === "string"
          ? req.body.text.trim()
          : "";

      if (text.length > MAX_MESSAGE_LENGTH) {
        removeUploadedFiles(files);

        return res.status(400).json({
          success: false,
          message: "Messages cannot exceed 5000 characters.",
        });
      }

      if (!text && files.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Enter a message or attach a file.",
        });
      }

      const attachments = files.map((file) => ({
        originalName: path.basename(file.originalname),
        storedName: file.filename,
        mimeType: file.mimetype,
        size: file.size,
      }));

      const savedMessage = await Message.create({
        conversationId: req.authorizedBranchId,
        senderId: req.user.id,
        senderName: req.user.name,
        senderEmail: req.user.email,
        text,
        attachments,
        replyTo: null,
      });

      const message = serializeMessage(savedMessage);

      // Notify connected clients in the branch room.
      const socketServer = req.app.get("io");

      if (socketServer) {
        const room = getBranchRoom(
          req.authorizedBranchId
        );

        socketServer.to(room).emit(
          "new_message",
          message
        );
      }

      return res.status(201).json({
        success: true,
        message,
      });
    } catch (error) {
      removeUploadedFiles(files);

      console.error(
        "Messenger: send message:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Could not send the message.",
      });
    }
  }
);

/* ============================================
   DOWNLOAD ATTACHMENT
   GET /api/messenger/files/:messageId/:attachmentIndex
   ============================================ */

router.get(
  "/files/:messageId/:attachmentIndex",
  async (req, res) => {
    try {
      const {
        messageId,
        attachmentIndex,
      } = req.params;

      if (
        !/^[a-f0-9]{24}$/i.test(messageId) ||
        !/^\d+$/.test(attachmentIndex)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid file reference.",
        });
      }

      const message = await Message.findById(
        messageId
      ).lean();

      if (!message) {
        return res.status(404).json({
          success: false,
          message: "Message not found.",
        });
      }

      // Ensure the user can access the message's branch.
      if (
        !canAccessBranch(
          req.user,
          message.conversationId
        )
      ) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to this file.",
        });
      }

      const attachment =
        message.attachments?.[
          Number(attachmentIndex)
        ];

      if (!attachment?.storedName) {
        return res.status(404).json({
          success: false,
          message: "Attachment not found.",
        });
      }

      const storedName = path.basename(
        attachment.storedName
      );

      const extension = path.extname(
        storedName
      ).toLowerCase();

      if (!allowedExtensions.has(extension)) {
        return res.status(400).json({
          success: false,
          message: "Invalid stored filename.",
        });
      }

      const filePath = path.resolve(
        uploadDirectory,
        storedName
      );

      if (
        !filePath.startsWith(
          uploadDirectory + path.sep
        ) ||
        !fs.existsSync(filePath)
      ) {
        return res.status(404).json({
          success: false,
          message: "File is unavailable.",
        });
      }

      res.setHeader(
        "X-Content-Type-Options",
        "nosniff"
      );

      res.setHeader(
        "Cache-Control",
        "private, no-store"
      );

      return res.download(
        filePath,
        path.basename(
          attachment.originalName || storedName
        ),
        (error) => {
          if (error && !res.headersSent) {
            console.error(
              "Messenger: download attachment:",
              error
            );

            res.status(500).json({
              success: false,
              message: "Download failed.",
            });
          }
        }
      );
    } catch (error) {
      console.error(
        "Messenger: download attachment:",
        error
      );

      if (!res.headersSent) {
        return res.status(500).json({
          success: false,
          message: "Download failed.",
        });
      }
    }
  }
);

/* ============================================
   UPLOAD ERROR HANDLER
   ============================================ */

router.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof multer.MulterError) {
    let message = "Attachment upload failed.";

    if (error.code === "LIMIT_FILE_SIZE") {
      message = "Each file must be 10 MB or smaller.";
    } else if (error.code === "LIMIT_FILE_COUNT") {
      message = "You can attach up to 5 files per message.";
    } else if (error.code === "LIMIT_UNEXPECTED_FILE") {
      message = "Unexpected attachment field.";
    }

    return res.status(400).json({
      success: false,
      message,
    });
  }

  console.error(
    "Messenger: request error:",
    error
  );

  return res.status(400).json({
    success: false,
    message:
      error.message || "Messenger request failed.",
  });
});

module.exports = router;
