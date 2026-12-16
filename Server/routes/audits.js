
const express = require("express");
const mongoose = require("mongoose");

const Audit = require("../models/Audit");
const Client = require("../models/Client");

const router = express.Router();

const AUDIT_TYPES = [
  "Internal Audit",
  "Statutory Audit",
  "Compliance Audit",
  "Operational Audit",
  "Financial Audit",
  "Inventory Audit",
  "External Audit",
  "Other",
];

const AUDIT_STATUSES = [
  "Planned",
  "In Progress",
  "Completed",
  "Overdue",
  "On Hold",
];

// Use local calendar dates so audits change status by date,
// not by the exact hour stored in MongoDB.
function getLocalDateKey(value = new Date()) {
  const date = new Date(value);

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

// Calculate the correct status without overriding Completed or On Hold.
function calculateAuditStatus(audit, today = new Date()) {
  if (audit.status === "Completed") {
    return "Completed";
  }

  if (audit.status === "On Hold") {
    return "On Hold";
  }

  const todayKey = getLocalDateKey(today);

  const startDateKey = audit.startDate
    ? getLocalDateKey(audit.startDate)
    : null;

  const dueDateKey = audit.dueDate
    ? getLocalDateKey(audit.dueDate)
    : null;

  // Due date has passed: mark overdue.
  if (dueDateKey && dueDateKey < todayKey) {
    return "Overdue";
  }

  // Start date is in the future: keep it planned.
  if (startDateKey && startDateKey > todayKey) {
    return "Planned";
  }

  // Start date is today or earlier.
  if (startDateKey && startDateKey <= todayKey) {
    return "In Progress";
  }

  // If no start date exists, retain the current status.
  return audit.status || "Planned";
}

// Update statuses in MongoDB whenever the audit list is requested.
async function refreshAuditStatuses() {
  const audits = await Audit.find();

  const operations = [];

  for (const audit of audits) {
    const correctStatus = calculateAuditStatus(audit);

    if (audit.status !== correctStatus) {
      operations.push({
        updateOne: {
          filter: { _id: audit._id },
          update: { $set: { status: correctStatus } },
        },
      });
    }
  }

  if (operations.length > 0) {
    await Audit.bulkWrite(operations);
  }
}

// Convert frontend field names into MongoDB field names.
function normalizeAudit(body = {}) {
  return {
    auditCode: body.auditCode,
    clientId: body.clientId || body.client,
    auditType: body.auditType,
    location: body.location ?? body.auditLocation ?? "",
    auditor: body.auditor ?? body.assignedAuditor ?? "",
    startDate: body.startDate,
    dueDate: body.dueDate,
    status: body.status || "Planned",
    notes: body.notes || "",
  };
}

function validateAudit(data) {
  if (
    typeof data.auditCode !== "string" ||
    !data.auditCode.trim()
  ) {
    return "Please enter a valid audit code.";
  }

  if (!mongoose.isValidObjectId(data.clientId)) {
    return "Please select a valid client.";
  }

  if (!AUDIT_TYPES.includes(data.auditType)) {
    return "Please select a valid audit type.";
  }

  if (
    data.location &&
    typeof data.location !== "string"
  ) {
    return "Audit location must be text.";
  }

  if (
    data.auditor &&
    typeof data.auditor !== "string"
  ) {
    return "Assigned auditor must be text.";
  }

  if (
    data.startDate &&
    Number.isNaN(Date.parse(data.startDate))
  ) {
    return "Please enter a valid start date.";
  }

  if (
    data.dueDate &&
    Number.isNaN(Date.parse(data.dueDate))
  ) {
    return "Please enter a valid due date.";
  }

  if (
    data.startDate &&
    data.dueDate &&
    getLocalDateKey(data.dueDate) <
      getLocalDateKey(data.startDate)
  ) {
    return "Due date cannot be earlier than the start date.";
  }

  if (!AUDIT_STATUSES.includes(data.status)) {
    return "Please select a valid audit status.";
  }

  if (typeof data.notes !== "string") {
    return "Notes must be text.";
  }

  return null;
}

function sendError(res, error, defaultMessage) {
  console.error(defaultMessage, error);

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "This audit code already exists.",
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: defaultMessage,
  });
}

function formatAudit(audit) {
  const item = audit.toObject();

  return {
    ...item,
    client: item.clientId,
    auditLocation: item.location || "",
    assignedAuditor: item.auditor || "",
  };
}

// GET /api/audits
router.get("/", async (req, res) => {
  try {
    await refreshAuditStatuses();

    const audits = await Audit.find()
      .populate("clientId", "clientCode name category")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      data: audits.map(formatAudit),
    });
  } catch (error) {
    return sendError(res, error, "Failed to fetch audits.");
  }
});

// POST /api/audits
router.post("/", async (req, res) => {
  try {
    const data = normalizeAudit(req.body);
    const validationError = validateAudit(data);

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

    const auditData = {
      auditCode: data.auditCode.trim(),
      clientId: client._id,
      auditType: data.auditType,
      location: data.location.trim(),
      auditor: data.auditor.trim(),
      startDate: data.startDate
        ? new Date(data.startDate)
        : undefined,
      dueDate: data.dueDate
        ? new Date(data.dueDate)
        : undefined,
      status: data.status,
      notes: data.notes.trim(),
    };

    auditData.status = calculateAuditStatus(auditData);

    const audit = await Audit.create(auditData);

    const savedAudit = await Audit.findById(audit._id)
      .populate("clientId", "clientCode name category");

    return res.status(201).json({
      success: true,
      message: "Audit created successfully.",
      data: formatAudit(savedAudit),
    });
  } catch (error) {
    return sendError(res, error, "Failed to create audit.");
  }
});

// PUT /api/audits/:id
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid audit ID.",
      });
    }

    const data = normalizeAudit(req.body);
    const validationError = validateAudit(data);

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

    const auditData = {
      auditCode: data.auditCode.trim(),
      clientId: client._id,
      auditType: data.auditType,
      location: data.location.trim(),
      auditor: data.auditor.trim(),
      startDate: data.startDate
        ? new Date(data.startDate)
        : undefined,
      dueDate: data.dueDate
        ? new Date(data.dueDate)
        : undefined,
      status: data.status,
      notes: data.notes.trim(),
    };

    auditData.status = calculateAuditStatus(auditData);

    const audit = await Audit.findByIdAndUpdate(
      req.params.id,
      { $set: auditData },
      {
        new: true,
        runValidators: true,
      }
    ).populate("clientId", "clientCode name category");

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    return res.json({
      success: true,
      message: "Audit updated successfully.",
      data: formatAudit(audit),
    });
  } catch (error) {
    return sendError(res, error, "Failed to update audit.");
  }
});

// DELETE /api/audits/:id
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid audit ID.",
      });
    }

    const audit = await Audit.findByIdAndDelete(req.params.id);

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    return res.json({
      success: true,
      message: "Audit deleted successfully.",
    });
  } catch (error) {
    return sendError(res, error, "Failed to delete audit.");
  }
});

module.exports = router;
