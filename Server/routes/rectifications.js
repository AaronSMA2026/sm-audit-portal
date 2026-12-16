
const express = require("express");
const mongoose = require("mongoose");

const Rectification = require("../models/Rectification");
const Audit = require("../models/Audit");

const router = express.Router();

function sendError(res, error, message = "Request failed.") {
  console.error("Rectifications API error:", error);

  return res.status(500).json({
    success: false,
    message,
  });
}

function validId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function normalizeStatus(value) {
  const allowed = [
    "Pending",
    "In Progress",
    "Rectified",
    "Verified",
  ];

  const match = allowed.find(
    (status) =>
      status.toLowerCase() ===
      String(value || "").trim().toLowerCase()
  );

  return match || "Pending";
}

function normalizeRisk(value) {
  const allowed = ["Low", "Medium", "High", "Critical"];

  const match = allowed.find(
    (risk) =>
      risk.toLowerCase() ===
      String(value || "").trim().toLowerCase()
  );

  return match || "Medium";
}

function normalizeDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

async function findAudit(auditId, auditCode) {
  if (auditId && validId(auditId)) {
    const audit = await Audit.findById(auditId);
    if (audit) return audit;
  }

  if (auditCode) {
    return Audit.findOne({
      auditCode: String(auditCode).trim(),
    });
  }

  return null;
}

function makeRecord(body, audit) {
  return {
    auditId: audit._id,
    auditCode: String(
      audit.auditCode || body.auditCode || ""
    ).trim().toUpperCase(),

    pointNo: String(body.pointNo || "").trim(),
    observation: String(body.observation || "").trim(),

    riskRating: normalizeRisk(body.riskRating),

    recommendation: String(body.recommendation || "").trim(),
    responsiblePerson: String(body.responsiblePerson || "").trim(),

    targetDate: normalizeDate(body.targetDate),

    status: normalizeStatus(body.status),

    rectificationDetails: String(
      body.rectificationDetails || ""
    ).trim(),

    rectifiedDate: normalizeDate(body.rectifiedDate),

    updatedBy: String(body.updatedBy || "").trim(),
  };
}

// GET /api/rectifications
// Optional filters: ?auditCode=AUD-001&status=Pending
router.get("/", async (req, res) => {
  try {
    const filter = {};

    if (req.query.auditCode) {
      filter.auditCode = String(req.query.auditCode)
        .trim()
        .toUpperCase();
    }

    if (req.query.auditId) {
      if (!validId(req.query.auditId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid auditId.",
        });
      }

      filter.auditId = req.query.auditId;
    }

    if (req.query.status) {
      filter.status = normalizeStatus(req.query.status);
    }

    const records = await Rectification.find(filter)
      .populate("auditId")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      count: records.length,
      data: records,
    });
  } catch (error) {
    return sendError(res, error, "Unable to load rectifications.");
  }
});

// GET /api/rectifications/:id
router.get("/:id", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid rectification ID.",
      });
    }

    const record = await Rectification.findById(
      req.params.id
    ).populate("auditId");

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Rectification not found.",
      });
    }

    return res.json({
      success: true,
      data: record,
    });
  } catch (error) {
    return sendError(res, error);
  }
});

// POST /api/rectifications
router.post("/", async (req, res) => {
  try {
    const body = req.body || {};

    if (!body.pointNo || !body.observation) {
      return res.status(400).json({
        success: false,
        message: "Audit Code, Point No, and Observation are required.",
      });
    }

    const audit = await findAudit(
      body.auditId,
      body.auditCode
    );

    if (!audit) {
      return res.status(400).json({
        success: false,
        message: "The supplied Audit Code does not match an existing audit.",
      });
    }

    const record = await Rectification.create(
      makeRecord(body, audit)
    );

    return res.status(201).json({
      success: true,
      message: "Rectification created successfully.",
      data: record,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return sendError(res, error, "Unable to create rectification.");
  }
});

// POST /api/rectifications/bulk
// Accepts { records: [{ auditCode, pointNo, observation, ... }] }
router.post("/bulk", async (req, res) => {
  try {
    const records = req.body?.records;

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide a non-empty records array.",
      });
    }

    const results = {
      created: 0,
      skipped: 0,
      errors: [],
    };

    for (let index = 0; index < records.length; index += 1) {
      const body = records[index] || {};

      try {
        if (!body.auditCode || !body.pointNo || !body.observation) {
          results.skipped += 1;
          results.errors.push({
            row: index + 2,
            message: "Audit Code, Point No, and Observation are required.",
          });
          continue;
        }

        const audit = await findAudit(
          body.auditId,
          body.auditCode
        );

        if (!audit) {
          results.skipped += 1;
          results.errors.push({
            row: index + 2,
            message: `Audit Code "${body.auditCode}" was not found.`,
          });
          continue;
        }

        await Rectification.create(makeRecord(body, audit));
        results.created += 1;
      } catch (error) {
        results.skipped += 1;
        results.errors.push({
          row: index + 2,
          message: error.message || "Could not import this row.",
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: `Imported ${results.created} record(s); skipped ${results.skipped}.`,
      ...results,
    });
  } catch (error) {
    return sendError(res, error, "Excel data import failed.");
  }
});

// PUT /api/rectifications/:id
router.put("/:id", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid rectification ID.",
      });
    }

    const existing = await Rectification.findById(
      req.params.id
    );

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Rectification not found.",
      });
    }

    const body = req.body || {};

    const audit = await findAudit(
      body.auditId || existing.auditId,
      body.auditCode || existing.auditCode
    );

    if (!audit) {
      return res.status(400).json({
        success: false,
        message: "The supplied Audit Code does not match an existing audit.",
      });
    }

    if (
      body.pointNo !== undefined &&
      !String(body.pointNo).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Point No cannot be empty.",
      });
    }

    if (
      body.observation !== undefined &&
      !String(body.observation).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Observation cannot be empty.",
      });
    }

    const update = makeRecord(
      {
        ...existing.toObject(),
        ...body,
      },
      audit
    );

    const record = await Rectification.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true }
    ).populate("auditId");

    return res.json({
      success: true,
      message: "Rectification updated successfully.",
      data: record,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return sendError(res, error, "Unable to update rectification.");
  }
});

// DELETE /api/rectifications/:id
router.delete("/:id", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid rectification ID.",
      });
    }

    const record = await Rectification.findByIdAndDelete(
      req.params.id
    );

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Rectification not found.",
      });
    }

    return res.json({
      success: true,
      message: "Rectification deleted successfully.",
    });
  } catch (error) {
    return sendError(res, error, "Unable to delete rectification.");
  }
});

module.exports = router;
