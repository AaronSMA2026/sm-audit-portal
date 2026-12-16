
const express = require("express");
const mongoose = require("mongoose");
const Client = require("../models/Client");

const router = express.Router();

const PRODUCT_OPTIONS = [
  "Personal loan",
  "Auto loan",
  "Housing loan",
  "Two Wheeler loan",
  "Business loan",
  "Credit card",
];

// Build a consistent payload for creating and updating clients.
function getClientPayload(body = {}) {
  const managerName = String(
    body.managerName ?? body.contactPerson ?? ""
  ).trim();

  const mobileNumber = String(
    body.mobileNumber ?? body.phone ?? ""
  ).trim();

  return {
    clientCode: String(body.clientCode || "").trim().toUpperCase(),

    name: String(body.name || "").trim(),

    category: String(body.category || "").trim(),

    managerName,
    product: String(body.product || "").trim(),
    bank: String(body.bank || "").trim(),
    mobileNumber,
    branch: String(body.branch || "").trim(),
    address: String(body.address || "").trim(),

    // Retain older field names for compatibility.
    contactPerson: managerName,
    phone: mobileNumber,

    email: String(body.email || "").trim().toLowerCase(),
    industry: String(body.industry || "").trim(),
  };
}

function validateClient(payload, res) {
  if (!payload.clientCode || !payload.name) {
    res.status(400).json({
      success: false,
      message: "Client code and client name are required.",
    });
    return false;
  }

  if (!["Banking", "NBFC"].includes(payload.category)) {
    res.status(400).json({
      success: false,
      message: "Category must be Banking or NBFC.",
    });
    return false;
  }

  if (
    payload.product &&
    !PRODUCT_OPTIONS.includes(payload.product)
  ) {
    res.status(400).json({
      success: false,
      message: "Please select a valid product.",
    });
    return false;
  }

  return true;
}

// GET ALL CLIENTS
// GET /api/clients
router.get("/", async (req, res) => {
  try {
    const clients = await Client.find({})
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: clients,
    });
  } catch (error) {
    console.error("Fetch clients error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch clients.",
    });
  }
});

// GET ONE CLIENT
// GET /api/clients/:id
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid client ID.",
      });
    }

    const client = await Client.findById(id).lean();

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: client,
    });
  } catch (error) {
    console.error("Fetch client error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch client.",
    });
  }
});

// CREATE CLIENT
// POST /api/clients
router.post("/", async (req, res) => {
  const payload = getClientPayload(req.body);

  if (!validateClient(payload, res)) return;

  try {
    const client = await Client.create(payload);

    return res.status(201).json({
      success: true,
      message: "Client created successfully.",
      data: client,
    });
  } catch (error) {
    console.error("Create client error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "That client code already exists.",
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
      message: "Failed to create client.",
    });
  }
});

// UPDATE CLIENT
// PUT /api/clients/:id
router.put("/:id", async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid client ID.",
    });
  }

  const payload = getClientPayload(req.body);

  if (!validateClient(payload, res)) return;

  try {
    const client = await Client.findByIdAndUpdate(
      id,
      payload,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Client updated successfully.",
      data: client,
    });
  } catch (error) {
    console.error("Update client error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "That client code already exists.",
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
      message: "Failed to update client.",
    });
  }
});

// DELETE CLIENT
// DELETE /api/clients/:id
router.delete("/:id", async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid client ID.",
    });
  }

  try {
    const client = await Client.findByIdAndDelete(id);

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Client deleted successfully.",
    });
  } catch (error) {
    console.error("Delete client error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete client.",
    });
  }
});

module.exports = router;
