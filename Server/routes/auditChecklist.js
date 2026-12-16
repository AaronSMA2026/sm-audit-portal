
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const AuditChecklist = require("../models/AuditChecklist");

// =====================================================
// CHECKLIST TEMPLATES
// =====================================================

const AUDIT_CHECKLIST_TEMPLATE = require("../data/auditChecklistTemplate");
const HDFC_CHECKLIST_TEMPLATE = require("../data/hdfcChecklistTemplate");
const RBL_CHECKLIST_TEMPLATE = require("../data/rblChecklistTemplate");
const YES_BANK_CHECKLIST_TEMPLATE = require("../data/yesChecklistTemplate");
const ICICI_CHECKLIST_TEMPLATE = require("../data/iciciChecklistTemplate");
const PAYTM_CHECKLIST_TEMPLATE = require("../data/paytmChecklistTemplate");

const router = express.Router();

// =====================================================
// FILE UPLOAD CONFIGURATION
// =====================================================

const uploadDirectory = path.join(
  __dirname,
  "../../private-uploads/audit-checklists"
);

fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedExtensions = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".png",
  ".jpg",
  ".jpeg",
  ".txt",
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDirectory);
    },

    filename: (req, file, cb) => {
      const extension = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${extension}`);
    },
  }),

  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!allowedExtensions.has(extension)) {
      return cb(new Error("Unsupported file type."));
    }

    cb(null, true);
  },
});

// =====================================================
// AUTHENTICATION
// =====================================================

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";

  const token = header.startsWith("Bearer ")
    ? header.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }
}

router.use(requireAuth);

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function validObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function getUserLabel(req) {
  return String(
    req.user.email ||
      req.user.username ||
      req.user.id ||
      req.user._id ||
      "authenticated-user"
  );
}

// =====================================================
// INSTITUTION-SPECIFIC CHECKLIST TEMPLATE SELECTION
// =====================================================

function getChecklistTemplate(institutionName, institutionType) {
  const normalizedName = institutionName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  // BANK-SPECIFIC TEMPLATES
  if (institutionType === "Bank") {
    // HDFC BANK
    if (normalizedName.includes("hdfc")) {
      return HDFC_CHECKLIST_TEMPLATE;
    }

    // YES BANK
    if (
      normalizedName === "yes" ||
      normalizedName.includes("yesbank")
    ) {
      return YES_BANK_CHECKLIST_TEMPLATE;
    }

    // RBL BANK
    if (normalizedName.includes("rbl")) {
      return RBL_CHECKLIST_TEMPLATE;
    }

    // ICICI BANK
    if (normalizedName.includes("icici")) {
      return ICICI_CHECKLIST_TEMPLATE;
    }
  }

  // PAYTM - BANK OR NBFC
  if (normalizedName.includes("paytm")) {
    return PAYTM_CHECKLIST_TEMPLATE;
  }

  // DEFAULT TEMPLATE
  return AUDIT_CHECKLIST_TEMPLATE;
}

// =====================================================
// LIST FINANCIAL INSTITUTIONS
// =====================================================

router.get("/institutions", async (req, res) => {
  try {
    const institutions = await AuditChecklist.find({})
      .select("institutionName institutionType updatedAt")
      .sort({ institutionType: 1, institutionName: 1 })
      .lean();

    return res.json({
      success: true,
      institutions,
    });
  } catch (error) {
    console.error("List Financial Institutions:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load Financial Institutions.",
    });
  }
});

// =====================================================
// CREATE A FINANCIAL INSTITUTION
// =====================================================

router.post("/institutions", async (req, res) => {
  try {
    const institutionName =
      typeof req.body.institutionName === "string"
        ? req.body.institutionName.trim().replace(/\s+/g, " ")
        : "";

    const institutionType = req.body.institutionType;

    if (
      !institutionName ||
      institutionName.length > 150 ||
      !["Bank", "NBFC"].includes(institutionType)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a Financial Institution name and choose Bank or NBFC.",
      });
    }

    const existing = await AuditChecklist.findOne({
      institutionName,
      institutionType,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message:
          "This Financial Institution already has a checklist.",
      });
    }

    const selectedTemplate = getChecklistTemplate(
      institutionName,
      institutionType
    );

    const items = selectedTemplate.map((templateItem, index) => ({
      itemNumber: templateItem.itemNumber || index + 1,
      category: templateItem.category || "Other",
      documentName: templateItem.documentName,
      description: templateItem.description || "",
      status: "Pending",
      uploadedDate: null,
      currentFile: null,
      fileHistory: [],
      remarks: "",
      updatedBy: "",
    }));

    const checklist = await AuditChecklist.create({
      institutionName,
      institutionType,
      items,
      createdBy: getUserLabel(req),
      updatedBy: getUserLabel(req),
    });

    return res.status(201).json({
      success: true,
      message: "Financial Institution created successfully.",
      checklist,
    });
  } catch (error) {
    console.error("Create Financial Institution:", error);

    // Handle duplicate institution index errors
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Financial Institution already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not create the checklist.",
    });
  }
});

// =====================================================
// DELETE A FINANCIAL INSTITUTION
// =====================================================

router.delete("/institutions/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Financial Institution ID.",
      });
    }

    const checklist = await AuditChecklist.findById(id);

    if (!checklist) {
      return res.status(404).json({
        success: false,
        message: "Financial Institution not found.",
      });
    }

    const institutionName = checklist.institutionName;

    await AuditChecklist.deleteOne({
      _id: checklist._id,
    });

    return res.status(200).json({
      success: true,
      message: `${institutionName} deleted successfully.`,
    });
  } catch (error) {
    console.error("Delete Financial Institution:", error);

    return res.status(500).json({
      success: false,
      message: "Could not delete the Financial Institution.",
    });
  }
});

// =====================================================
// GET ONE FINANCIAL INSTITUTION'S CHECKLIST
// =====================================================

router.get("/institutions/:id", async (req, res) => {
  try {
    if (!validObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Financial Institution ID.",
      });
    }

    const checklist = await AuditChecklist.findById(
      req.params.id
    ).lean();

    if (!checklist) {
      return res.status(404).json({
        success: false,
        message: "Checklist not found.",
      });
    }

    return res.json({
      success: true,
      checklist,
    });
  } catch (error) {
    console.error("Get checklist:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load the checklist.",
    });
  }
});

// =====================================================
// ADD A CHECKLIST ITEM
// =====================================================

router.post("/institutions/:id/items", async (req, res) => {
  try {
    if (!validObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Financial Institution ID.",
      });
    }

    const documentName =
      typeof req.body.documentName === "string"
        ? req.body.documentName.trim()
        : "";

    const category =
      typeof req.body.category === "string"
        ? req.body.category.trim()
        : "General";

    const description =
      typeof req.body.description === "string"
        ? req.body.description.trim()
        : "";

    if (!documentName || documentName.length > 300) {
      return res.status(400).json({
        success: false,
        message: "Enter a document name (maximum 300 characters).",
      });
    }

    const checklist = await AuditChecklist.findById(
      req.params.id
    );

    if (!checklist) {
      return res.status(404).json({
        success: false,
        message: "Checklist not found.",
      });
    }

    checklist.items.push({
      itemNumber: checklist.items.length + 1,
      category: category.slice(0, 100) || "General",
      documentName,
      description: description.slice(0, 1000),
      status: "Pending",
      remarks: "",
    });

    checklist.updatedBy = getUserLabel(req);

    await checklist.save();

    return res.status(201).json({
      success: true,
      checklist,
    });
  } catch (error) {
    console.error("Add checklist item:", error);

    return res.status(500).json({
      success: false,
      message: "Could not add the checklist item.",
    });
  }
});

// =====================================================
// EDIT A CHECKLIST ITEM
// =====================================================

router.patch(
  "/institutions/:id/items/:itemId",
  async (req, res) => {
    try {
      if (
        !validObjectId(req.params.id) ||
        !validObjectId(req.params.itemId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid ID.",
        });
      }

      const checklist = await AuditChecklist.findById(
        req.params.id
      );

      if (!checklist) {
        return res.status(404).json({
          success: false,
          message: "Checklist not found.",
        });
      }

      const item = checklist.items.id(req.params.itemId);

      if (!item) {
        return res.status(404).json({
          success: false,
          message: "Checklist item not found.",
        });
      }

      if (req.body.documentName !== undefined) {
        if (
          typeof req.body.documentName !== "string" ||
          !req.body.documentName.trim() ||
          req.body.documentName.trim().length > 300
        ) {
          return res.status(400).json({
            success: false,
            message: "Enter a valid document name.",
          });
        }

        item.documentName = req.body.documentName.trim();
      }

      if (req.body.category !== undefined) {
        if (typeof req.body.category !== "string") {
          return res.status(400).json({
            success: false,
            message: "Invalid category.",
          });
        }

        item.category =
          req.body.category.trim().slice(0, 100) || "General";
      }

      if (req.body.description !== undefined) {
        if (typeof req.body.description !== "string") {
          return res.status(400).json({
            success: false,
            message: "Invalid description.",
          });
        }

        item.description = req.body.description
          .trim()
          .slice(0, 1000);
      }

      if (req.body.remarks !== undefined) {
        if (
          typeof req.body.remarks !== "string" ||
          req.body.remarks.length > 3000
        ) {
          return res.status(400).json({
            success: false,
            message: "Remarks must be 3000 characters or fewer.",
          });
        }

        item.remarks = req.body.remarks.trim();
      }

      item.updatedBy = getUserLabel(req);
      checklist.updatedBy = getUserLabel(req);

      await checklist.save();

      return res.json({
        success: true,
        checklist,
      });
    } catch (error) {
      console.error("Edit checklist item:", error);

      return res.status(500).json({
        success: false,
        message: "Could not update the checklist item.",
      });
    }
  }
);

// =====================================================
// UPLOAD OR REPLACE A FILE
// =====================================================

router.post(
  "/institutions/:id/items/:itemId/upload",
  upload.single("file"),
  async (req, res) => {
    let newFilePath = req.file?.path;

    try {
      if (
        !validObjectId(req.params.id) ||
        !validObjectId(req.params.itemId)
      ) {
        if (newFilePath) {
          fs.unlink(newFilePath, () => {});
        }

        return res.status(400).json({
          success: false,
          message: "Invalid ID.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Choose a file to upload.",
        });
      }

      const checklist = await AuditChecklist.findById(
        req.params.id
      );

      if (!checklist) {
        if (newFilePath) {
          fs.unlink(newFilePath, () => {});
        }

        return res.status(404).json({
          success: false,
          message: "Checklist not found.",
        });
      }

      const item = checklist.items.id(req.params.itemId);

      if (!item) {
        if (newFilePath) {
          fs.unlink(newFilePath, () => {});
        }

        return res.status(404).json({
          success: false,
          message: "Checklist item not found.",
        });
      }

      if (item.currentFile) {
        item.fileHistory.push(item.currentFile.toObject());
      }

      const uploadedAt = new Date();

      item.currentFile = {
        originalName: path.basename(req.file.originalname),
        storedName: req.file.filename,
        storagePath: req.file.path,
        mimeType: req.file.mimetype,
        size: req.file.size,
        uploadedBy: getUserLabel(req),
        uploadedAt,
      };

      item.status = "Uploaded";
      item.uploadedDate = uploadedAt;
      item.updatedBy = getUserLabel(req);

      checklist.updatedBy = getUserLabel(req);

      await checklist.save();

      newFilePath = null;

      return res.status(201).json({
        success: true,
        checklist,
      });
    } catch (error) {
      if (newFilePath) {
        fs.unlink(newFilePath, () => {});
      }

      console.error("Upload checklist file:", error);

      return res.status(500).json({
        success: false,
        message: "Could not save the uploaded file.",
      });
    }
  }
);

// =====================================================
// DOWNLOAD CURRENT FILE OR A PREVIOUS VERSION
// =====================================================

router.get(
  "/institutions/:id/items/:itemId/file",
  async (req, res) => {
    try {
      if (
        !validObjectId(req.params.id) ||
        !validObjectId(req.params.itemId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid ID.",
        });
      }

      const checklist = await AuditChecklist.findById(
        req.params.id
      );

      if (!checklist) {
        return res.status(404).json({
          success: false,
          message: "Checklist not found.",
        });
      }

      const item = checklist.items.id(req.params.itemId);

      if (!item) {
        return res.status(404).json({
          success: false,
          message: "Checklist item not found.",
        });
      }

      const versionId = req.query.version;

      const file = versionId
        ? item.fileHistory.id(versionId)
        : item.currentFile;

      if (
        !file ||
        !file.storagePath ||
        !fs.existsSync(file.storagePath)
      ) {
        return res.status(404).json({
          success: false,
          message: "File not found.",
        });
      }

      res.setHeader("X-Content-Type-Options", "nosniff");

      res.setHeader(
        "Content-Type",
        file.mimeType || "application/octet-stream"
      );

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${path
          .basename(file.originalName)
          .replace(/["\\]/g, "_")}"`
      );

      return res.sendFile(path.resolve(file.storagePath));
    } catch (error) {
      console.error("Download checklist file:", error);

      return res.status(500).json({
        success: false,
        message: "Could not retrieve the file.",
      });
    }
  }
);

// =====================================================
// HANDLE UPLOAD ERRORS
// =====================================================

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "File is too large. Maximum size is 15 MB."
        : "Upload failed. Please check the file and try again.";

    return res.status(400).json({
      success: false,
      message,
    });
  }

  if (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Request failed.",
    });
  }

  next();
});

// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;
