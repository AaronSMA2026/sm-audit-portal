
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");

const Inventory = require("../models/inventory");
const Client = require("../models/Client");

const router = express.Router();

const UPLOAD_DIR = path.resolve(
  __dirname,
  "..",
  "uploads",
  "inventory"
);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const PERMANENT_CATEGORIES = [
  "Agreement",
  "Policies",
  "Insurance",
  "GST",
  "MoA",
  "AoA",
  "Shop & Establishment",
  "Labour Law",
];

const MONTHLY_CATEGORIES = [
  "Target & Performance",
  "KYC",
  "Data Purging",
  "Billing",
  "Repo",
];

const CATEGORIES = [
  ...PERMANENT_CATEGORIES,
  ...MONTHLY_CATEGORIES,
  "Other",
];

const WORKFLOW_STAGES = [
  "Document Collection",
  "Audit Requirements",
  "Audit & Point Observation",
  "Rectification",
];

const STATUSES = [
  "Pending",
  "Uploaded",
  "In Progress",
  "Completed",
  "On Hold",
];

const ROLES = ["TL", "IT", "Audit Lead", "Owner"];

/* ============================================
   AUTHENTICATION AND TL ACCESS CONTROL
   ============================================ */

function inventoryRoleAccess(req, res, next) {
  const authorization = req.headers.authorization || "";
  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }

  let payload;

  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token. Please log in again.",
    });
  }

  const role = String(payload.role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const userId = String(
    payload.id || payload.sub || payload.email || ""
  );

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Invalid login token. Please log in again.",
    });
  }

  req.auth = payload;
  req.user = {
    id: userId,
    _id: userId,
    email: payload.email || "",
    name: payload.name || payload.email || "Team member",
    role: payload.role || "user",
  };

  if (role === "tl" || role === "team_leader") {
    const isInventoryList =
      req.method === "GET" && req.path === "/";

    const isUpload =
      req.method === "POST" &&
      /^\/[a-f0-9]{24}\/upload$/i.test(req.path);

    const isCurrentDownload =
      req.method === "GET" &&
      /^\/[a-f0-9]{24}\/download$/i.test(req.path);

    const isHistoryDownload =
      req.method === "GET" &&
      /^\/[a-f0-9]{24}\/history\/[a-f0-9]{24}\/download$/i.test(
        req.path
      );

    if (
      !isInventoryList &&
      !isUpload &&
      !isCurrentDownload &&
      !isHistoryDownload
    ) {
      return res.status(403).json({
        success: false,
        message:
          "TL access is limited to viewing Inventory and uploading or downloading documents.",
      });
    }
  }

  return next();
}

router.use(inventoryRoleAccess);

/* ============================================
   FILE STORAGE
   ============================================ */

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, UPLOAD_DIR);
  },

  filename: (_req, file, callback) => {
    const safeName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, "_");

    callback(
      null,
      `${Date.now()}-${Math.round(
        Math.random() * 1e9
      )}-${safeName}`
    );
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    const allowedExtensions = new Set([
      ".pdf",
      ".doc",
      ".docx",
      ".xls",
      ".xlsx",
      ".jpg",
      ".jpeg",
      ".png",
    ]);

    const extension = path
      .extname(file.originalname)
      .toLowerCase();

    if (!allowedExtensions.has(extension)) {
      const error = new Error(
        "Unsupported file type. Upload PDF, Word, Excel, JPG or PNG files."
      );
      error.status = 400;
      return callback(error);
    }

    callback(null, true);
  },
});

/* ============================================
   ERROR HANDLING
   ============================================ */

function sendError(res, error, message) {
  console.error(message, error);

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message:
        "A document with this code already exists for this organization and period.",
    });
  }

  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === "LIMIT_FILE_SIZE";

    return res.status(tooLarge ? 413 : 400).json({
      success: false,
      message: tooLarge
        ? "File exceeds the 15 MB upload limit."
        : error.message,
    });
  }

  if (error.status === 400) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message,
  });
}

/* ============================================
   VALIDATION HELPERS
   ============================================ */

function normalizeBody(body = {}) {
  const category = String(body.category || "");

  const documentType =
    body.documentType ||
    (MONTHLY_CATEGORIES.includes(category)
      ? "Monthly"
      : "Permanent");

  const periodMonth =
    documentType === "Monthly"
      ? Number(body.periodMonth)
      : null;

  const periodYear =
    documentType === "Monthly"
      ? Number(body.periodYear)
      : null;

  const validMonthlyPeriod =
    Number.isInteger(periodMonth) &&
    Number.isInteger(periodYear);

  const periodKey =
    documentType === "Monthly" && validMonthlyPeriod
      ? `${periodYear}-${String(periodMonth).padStart(2, "0")}`
      : "PERMANENT";

  return {
    clientId: body.clientId,
    documentCode: String(body.documentCode || "").trim(),
    title: String(body.title || "").trim(),
    category,
    documentType,
    periodMonth,
    periodYear,
    periodKey,
    workflowStage:
      body.workflowStage || "Document Collection",
    status: body.status || "Pending",
    responsibleRole: body.responsibleRole || "TL",
    notes: String(body.notes || "").trim(),
  };
}

function validateBody(data) {
  if (!mongoose.isValidObjectId(data.clientId)) {
    return "Please select a valid client.";
  }

  if (!data.documentCode) {
    return "Please enter a document code.";
  }

  if (!data.title) {
    return "Please enter a document title.";
  }

  if (!CATEGORIES.includes(data.category)) {
    return "Please select a valid category.";
  }

  if (!["Permanent", "Monthly"].includes(data.documentType)) {
    return "Choose Permanent or Monthly document type.";
  }

  if (data.documentType === "Monthly") {
    if (!MONTHLY_CATEGORIES.includes(data.category)) {
      return "Monthly documents must use a monthly category.";
    }

    if (
      !Number.isInteger(data.periodMonth) ||
      data.periodMonth < 1 ||
      data.periodMonth > 12
    ) {
      return "Choose a valid month for this monthly document.";
    }

    if (
      !Number.isInteger(data.periodYear) ||
      data.periodYear < 2000 ||
      data.periodYear > 2100
    ) {
      return "Choose a valid year for this monthly document.";
    }

    const expectedKey =
      `${data.periodYear}-${String(data.periodMonth).padStart(2, "0")}`;

    if (data.periodKey !== expectedKey) {
      return "Monthly document period is invalid.";
    }
  } else {
    if (MONTHLY_CATEGORIES.includes(data.category)) {
      return "This category requires a Monthly document type.";
    }

    if (data.periodKey !== "PERMANENT") {
      return "Permanent document period is invalid.";
    }
  }

  if (!WORKFLOW_STAGES.includes(data.workflowStage)) {
    return "Please select a valid workflow stage.";
  }

  if (!STATUSES.includes(data.status)) {
    return "Please select a valid status.";
  }

  if (!ROLES.includes(data.responsibleRole)) {
    return "Please select a valid responsible role.";
  }

  return null;
}

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

/* ============================================
   SAFE FILE MANAGEMENT
   ============================================ */

function isManagedUpload(filePath) {
  if (!filePath || typeof filePath !== "string") {
    return false;
  }

  const resolved = path.resolve(filePath);
  const relative = path.relative(UPLOAD_DIR, resolved);

  return (
    relative !== "" &&
    !relative.startsWith("..") &&
    !path.isAbsolute(relative)
  );
}

async function removeStoredFile(filePath) {
  if (!isManagedUpload(filePath)) {
    return;
  }

  try {
    await fs.promises.unlink(path.resolve(filePath));
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
}

async function removeFilesSafely(filePaths) {
  const uniquePaths = [...new Set(filePaths.filter(Boolean))];

  const results = await Promise.allSettled(
    uniquePaths.map(removeStoredFile)
  );

  const failures = results.filter(
    (result) => result.status === "rejected"
  );

  if (failures.length) {
    console.error(
      "Some inventory files could not be removed:",
      failures.map((failure) => failure.reason)
    );
    return false;
  }

  return true;
}

function getRecordFilePaths(record) {
  return [
    record.filePath,
    ...(record.fileHistory || []).map(
      (version) => version.filePath
    ),
  ].filter(Boolean);
}

function cleanupNewUpload(file) {
  if (file?.path) {
    removeFilesSafely([file.path]).catch((error) => {
      console.error("Upload cleanup failed:", error);
    });
  }
}

/* ============================================
   GET /api/inventory
   View inventory records
   ============================================ */

router.get("/", async (req, res) => {
  try {
    const {
      clientId,
      month,
      year,
      category,
      documentType,
      organizationType,
    } = req.query;

    const filter = {};

    if (clientId) {
      if (!isValidId(clientId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid client ID.",
        });
      }
      filter.clientId = clientId;
    }

    if (category) {
      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category.",
        });
      }
      filter.category = category;
    }

    if (documentType) {
      if (!["Permanent", "Monthly"].includes(documentType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid document type.",
        });
      }
      filter.documentType = documentType;
    }

    if (month !== undefined || year !== undefined) {
      const parsedMonth = Number(month);
      const parsedYear = Number(year);

      if (
        !Number.isInteger(parsedMonth) ||
        parsedMonth < 1 ||
        parsedMonth > 12 ||
        !Number.isInteger(parsedYear) ||
        parsedYear < 2000 ||
        parsedYear > 2100
      ) {
        return res.status(400).json({
          success: false,
          message: "Provide a valid month (1–12) and year.",
        });
      }

      filter.documentType = "Monthly";
      filter.periodMonth = parsedMonth;
      filter.periodYear = parsedYear;
    }

    let records = await Inventory.find(filter)
      .populate("clientId", "clientCode name category")
      .sort({
        periodYear: -1,
        periodMonth: -1,
        createdAt: -1,
      });

    if (organizationType) {
      records = records.filter(
        (record) =>
          String(record.clientId?.category || "").toLowerCase() ===
          String(organizationType).toLowerCase()
      );
    }

    return res.json({
      success: true,
      data: records,
    });
  } catch (error) {
    return sendError(res, error, "Failed to fetch inventory.");
  }
});

/* ============================================
   POST /api/inventory
   Create inventory record (non-TL only)
   ============================================ */

router.post("/", async (req, res) => {
  try {
    const data = normalizeBody(req.body);
    const validationError = validateBody(data);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const client = await Client.findById(data.clientId);

    if (!client) {
      return res.status(400).json({
        success: false,
        message: "Selected client was not found.",
      });
    }

    const record = await Inventory.create({
      ...data,
      clientId: client._id,
    });

    const saved = await Inventory.findById(record._id)
      .populate("clientId", "clientCode name category");

    return res.status(201).json({
      success: true,
      message: "Inventory record created successfully.",
      data: saved,
    });
  } catch (error) {
    return sendError(res, error, "Failed to create inventory record.");
  }
});

/* ============================================
   POST /api/inventory/generate-monthly
   Generate missing monthly records
   ============================================ */

router.post("/generate-monthly", async (req, res) => {
  try {
    const clientId = req.body.clientId;
    const month = Number(req.body.month);
    const year = Number(req.body.year);

    if (!isValidId(clientId)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid organization.",
      });
    }

    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100
    ) {
      return res.status(400).json({
        success: false,
        message: "Choose a valid month and year.",
      });
    }

    const client = await Client.findById(clientId);

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Organization not found in Clients.",
      });
    }

    const periodKey =
      `${year}-${String(month).padStart(2, "0")}`;

    const codePrefix = String(
      client.clientCode || client.name || "ORG"
    )
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const operations = MONTHLY_CATEGORIES.map((category) => {
      const categoryCode = category
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-");

      return {
        updateOne: {
          filter: {
            clientId: client._id,
            category,
            documentType: "Monthly",
            periodKey,
          },
          update: {
            $setOnInsert: {
              clientId: client._id,
              documentCode: `${codePrefix}-${categoryCode}`,
              title:
                `${category} - ${String(month).padStart(2, "0")}/${year}`,
              category,
              documentType: "Monthly",
              periodMonth: month,
              periodYear: year,
              periodKey,
              workflowStage: "Document Collection",
              status: "Pending",
              responsibleRole: "TL",
              notes: "",
              fileName: "",
              filePath: "",
              mimeType: "",
              fileSize: 0,
              fileHistory: [],
            },
          },
          upsert: true,
        },
      };
    });

    await Inventory.bulkWrite(operations, { ordered: false });

    const data = await Inventory.find({
      clientId: client._id,
      documentType: "Monthly",
      periodKey,
    })
      .populate("clientId", "clientCode name category")
      .sort({ category: 1 });

    return res.status(200).json({
      success: true,
      message:
        `Monthly checklist ready for ${periodKey}. Existing records were preserved.`,
      data,
    });
  } catch (error) {
    return sendError(
      res,
      error,
      "Failed to generate monthly inventory records."
    );
  }
});

/* ============================================
   PUT /api/inventory/:id
   Update metadata (non-TL only)
   ============================================ */

router.put("/:id", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory record ID.",
      });
    }

    const data = normalizeBody(req.body);
    const validationError = validateBody(data);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const client = await Client.findById(data.clientId);

    if (!client) {
      return res.status(400).json({
        success: false,
        message: "Selected client was not found.",
      });
    }

    const updated = await Inventory.findByIdAndUpdate(
      req.params.id,
      {
        ...data,
        clientId: client._id,
      },
      {
        new: true,
        runValidators: true,
      }
    ).populate("clientId", "clientCode name category");

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Inventory record not found.",
      });
    }

    return res.json({
      success: true,
      message: "Inventory record updated successfully.",
      data: updated,
    });
  } catch (error) {
    return sendError(res, error, "Failed to update inventory record.");
  }
});

/* ============================================
   POST /api/inventory/:id/upload
   TL and other authenticated users can upload
   ============================================ */

router.post(
  "/:id/upload",
  (req, res, next) => {
    upload.single("file")(req, res, (error) => {
      if (error) {
        cleanupNewUpload(req.file);
        return sendError(res, error, "File upload failed.");
      }
      next();
    });
  },
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        cleanupNewUpload(req.file);
        return res.status(400).json({
          success: false,
          message: "Invalid inventory record ID.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Choose a file to upload.",
        });
      }

      const record = await Inventory.findById(req.params.id);

      if (!record) {
        cleanupNewUpload(req.file);
        return res.status(404).json({
          success: false,
          message: "Inventory record not found.",
        });
      }

      if (record.filePath) {
        record.fileHistory.push({
          fileName:
            record.fileName || path.basename(record.filePath),
          filePath: record.filePath,
          mimeType: record.mimeType || "",
          fileSize: record.fileSize || 0,
          uploadedAt: new Date(),
        });
      }

      record.fileName = req.file.originalname;
      record.filePath = req.file.path;
      record.mimeType = req.file.mimetype;
      record.fileSize = req.file.size;
      record.status = "Uploaded";

      await record.save();

      return res.json({
        success: true,
        message:
          "File uploaded successfully. Status changed to Uploaded. Previous version preserved.",
        data: record,
      });
    } catch (error) {
      cleanupNewUpload(req.file);
      return sendError(res, error, "Failed to upload file.");
    }
  }
);

/* ============================================
   GET /api/inventory/:id/download
   ============================================ */

router.get("/:id/download", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory record ID.",
      });
    }

    const record = await Inventory.findById(req.params.id);

    if (
      !record?.filePath ||
      !isManagedUpload(record.filePath) ||
      !fs.existsSync(record.filePath)
    ) {
      return res.status(404).json({
        success: false,
        message: "No uploaded file was found for this record.",
      });
    }

    return res.download(
      record.filePath,
      record.fileName || path.basename(record.filePath)
    );
  } catch (error) {
    return sendError(res, error, "Failed to download file.");
  }
});

/* ============================================
   GET /api/inventory/:id/history/:versionId/download
   ============================================ */

router.get(
  "/:id/history/:versionId/download",
  async (req, res) => {
    try {
      if (
        !isValidId(req.params.id) ||
        !isValidId(req.params.versionId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid inventory or version ID.",
        });
      }

      const record = await Inventory.findById(req.params.id);
      const version = record?.fileHistory.id(
        req.params.versionId
      );

      if (
        !version?.filePath ||
        !isManagedUpload(version.filePath) ||
        !fs.existsSync(version.filePath)
      ) {
        return res.status(404).json({
          success: false,
          message: "Previous file version not found.",
        });
      }

      return res.download(
        version.filePath,
        version.fileName || path.basename(version.filePath)
      );
    } catch (error) {
      return sendError(
        res,
        error,
        "Failed to download previous file version."
      );
    }
  }
);

/* ============================================
   DELETE /api/inventory/:id/file
   Delete current document and history (non-TL)
   ============================================ */

router.delete("/:id/file", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory record ID.",
      });
    }

    const record = await Inventory.findById(req.params.id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Inventory record not found.",
      });
    }

    const filePaths = getRecordFilePaths(record);

    record.fileName = "";
    record.filePath = "";
    record.mimeType = "";
    record.fileSize = 0;
    record.fileHistory = [];
    record.status = "Pending";

    await record.save();

    const filesRemoved = await removeFilesSafely(filePaths);

    return res.json({
      success: true,
      filesRemoved,
      message: filesRemoved
        ? "Uploaded document and file history deleted. Status reset to Pending. Inventory record preserved."
        : "File references were removed, but some stored files could not be deleted. Check backend logs.",
    });
  } catch (error) {
    return sendError(res, error, "Failed to delete uploaded document.");
  }
});

/* ============================================
   DELETE /api/inventory/:id/history/:versionId
   Delete one previous version (non-TL)
   ============================================ */

router.delete(
  "/:id/history/:versionId",
  async (req, res) => {
    try {
      if (
        !isValidId(req.params.id) ||
        !isValidId(req.params.versionId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid inventory or version ID.",
        });
      }

      const record = await Inventory.findById(req.params.id);

      if (!record) {
        return res.status(404).json({
          success: false,
          message: "Inventory record not found.",
        });
      }

      const version = record.fileHistory.id(
        req.params.versionId
      );

      if (!version) {
        return res.status(404).json({
          success: false,
          message: "File history version not found.",
        });
      }

      const filePath = version.filePath;

      record.fileHistory.pull({
        _id: req.params.versionId,
      });

      await record.save();

      const filesRemoved = await removeFilesSafely([filePath]);

      return res.json({
        success: true,
        filesRemoved,
        message: filesRemoved
          ? "Previous file version deleted."
          : "Version removed from history, but its stored file could not be deleted. Check backend logs.",
      });
    } catch (error) {
      return sendError(
        res,
        error,
        "Failed to delete previous file version."
      );
    }
  }
);

/* ============================================
   DELETE /api/inventory/:id
   Delete inventory record (non-TL)
   ============================================ */

router.delete("/:id", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory record ID.",
      });
    }

    const record = await Inventory.findById(req.params.id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Inventory record not found.",
      });
    }

    const filePaths = getRecordFilePaths(record);

    await Inventory.deleteOne({ _id: record._id });

    const filesRemoved = await removeFilesSafely(filePaths);

    return res.json({
      success: true,
      filesRemoved,
      message: filesRemoved
        ? "Inventory record and its uploaded files deleted."
        : "Inventory record deleted, but some stored files could not be deleted. Check backend logs.",
    });
  } catch (error) {
    return sendError(
      res,
      error,
      "Failed to delete inventory record."
    );
  }
});

module.exports = router;
