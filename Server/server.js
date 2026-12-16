
/* ============================================
   S.M. ASSOCIATES AUDIT MANAGEMENT PORTAL
   Main Backend Server
   ============================================ */

require("dotenv").config({
  path: require("path").join(__dirname, ".env"),
});

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

/* ============================================
   ROUTE IMPORTS
   ============================================ */

const clientRoutes = require("./routes/clients");
const auditRoutes = require("./routes/audits");
const inventoryRoutes = require("./routes/inventory");
const messengerRoutes = require("./routes/messenger");
const auditChecklistRoutes = require("./routes/auditChecklist");
const rectificationRoutes = require("./routes/rectifications");

/* ============================================
   MESSENGER BRANCH PERMISSIONS
   ============================================ */

const {
  canUseMessenger,
  getAllowedBranchIds,
  getBranchRoom,
} = require("./config/messengerBranches");

/* ============================================
   CONFIGURATION
   ============================================ */

const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET;

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

/* Validate environment configuration */

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error(
    "ERROR: JWT_SECRET must be at least 32 characters in server/.env"
  );
  process.exit(1);
}

if (!MONGO_URI) {
  console.error(
    "ERROR: MONGODB_URI is missing from server/.env"
  );
  process.exit(1);
}

/* ============================================
   REQUEST LOGGER
   ============================================ */

app.use((req, res, next) => {
  console.log(
    `[API REQUEST] ${new Date().toISOString()} ${req.method} ${req.originalUrl}`
  );
  next();
});

/* ============================================
   SOCKET.IO
   ============================================ */

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  },
});

app.set("io", io);

/* ============================================
   EXPRESS MIDDLEWARE
   ============================================ */

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(helmet());

app.use(express.json({ limit: "10mb" }));

app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  req.io = io;
  next();
});

/* ============================================
   LOGIN ACCOUNTS
   ============================================ */

const loginAccounts = [
  {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    name: process.env.ADMIN_NAME || "Administrator",
    role: "admin",
  },
  {
    email: process.env.IT_EMAIL,
    password: process.env.IT_PASSWORD,
    name: process.env.IT_NAME || "IT Admin",
    role: "it",
  },
  {
    email: process.env.AUDIT_LEAD_EMAIL,
    password: process.env.AUDIT_LEAD_PASSWORD,
    name: process.env.AUDIT_LEAD_NAME || "Audit Lead",
    role: "audit_lead",
  },
  {
    email: process.env.OWNER_EMAIL,
    password: process.env.OWNER_PASSWORD,
    name: process.env.OWNER_NAME || "Managing Director",
    role: "owner",
  },
  {
    email: process.env.TL1_EMAIL,
    password: process.env.TL1_PASSWORD,
    name: process.env.TL1_NAME || "Team Leader 1",
    role: "tl",
  },
  {
    email: process.env.TL2_EMAIL,
    password: process.env.TL2_PASSWORD,
    name: process.env.TL2_NAME || "Team Leader 2",
    role: "tl",
  },
  {
    email: process.env.TL3_EMAIL,
    password: process.env.TL3_PASSWORD,
    name: process.env.TL3_NAME || "Team Leader 3",
    role: "tl",
  },
  {
    email: process.env.TL4_EMAIL,
    password: process.env.TL4_PASSWORD,
    name: process.env.TL4_NAME || "Team Leader 4",
    role: "tl",
  },
  {
    email: process.env.TL5_EMAIL,
    password: process.env.TL5_PASSWORD,
    name: process.env.TL5_NAME || "Team Leader 5",
    role: "tl",
  },
].filter(
  (account) =>
    typeof account.email === "string" &&
    account.email.trim() !== "" &&
    typeof account.password === "string" &&
    account.password !== ""
);

/* ============================================
   JWT AUTHENTICATION
   ============================================ */

function authenticateToken(req, res, next) {
  const authorization = req.headers.authorization || "";
  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);

    req.auth = payload;

    const userId = String(
      payload.id || payload.sub || payload.email || ""
    );

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid login token. Please log in again.",
      });
    }

    req.user = {
      id: userId,
      _id: userId,
      email: payload.email || "",
      name: payload.name || payload.email || "Team member",
      role: payload.role || "user",
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token. Please log in again.",
    });
  }
}

/* ============================================
   ROLE AUTHORIZATION
   ============================================ */

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    const role = String(req.user?.role || "")
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    if (!req.user || !allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message:
          "You do not have permission to perform this action.",
      });
    }

    next();
  };
}

/* ============================================
   HEALTH CHECK
   GET /api/health
   ============================================ */

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "S.M. Associates Audit Portal API is running.",
    database:
      mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
  });
});

/* ============================================
   LOGIN
   POST /api/login
   POST /api/auth/login
   ============================================ */

function loginHandler(req, res) {
  const { email, username, password } = req.body || {};

  const submittedEmail = String(email || username || "")
    .trim()
    .toLowerCase();

  if (
    !submittedEmail ||
    typeof password !== "string" ||
    !password
  ) {
    return res.status(400).json({
      success: false,
      message: "Please enter your email and password.",
    });
  }

  const account = loginAccounts.find(
    (item) =>
      item.email.trim().toLowerCase() === submittedEmail &&
      item.password === password
  );

  if (!account) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password.",
    });
  }

  const userId = submittedEmail;

  const user = {
    id: userId,
    _id: userId,
    name: account.name,
    email: submittedEmail,
    role: account.role,
  };

  const token = jwt.sign(
    {
      sub: userId,
      id: userId,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: "8h" }
  );

  return res.json({
    success: true,
    message: "Login successful.",
    user,
    token,
  });
}

app.post("/api/login", loginHandler);
app.post("/api/auth/login", loginHandler);

/* ============================================
   CURRENT USER
   GET /api/auth/me
   ============================================ */

app.get("/api/auth/me", authenticateToken, (req, res) => {
  res.json({
    success: true,
    user: req.user,
  });
});

/* ============================================
   PORTAL ROUTES
   ============================================ */

app.use("/api/clients", clientRoutes);
app.use("/api/audits", auditRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/messenger", messengerRoutes);
app.use("/api/audit-checklist", auditChecklistRoutes);
app.use("/api/rectifications", rectificationRoutes);

/* ============================================
   SOCKET.IO AUTHENTICATION
   Team Leaders are permitted to connect.
   Their branch access is restricted below.
   ============================================ */

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  if (typeof token !== "string" || !token) {
    return next(new Error("Authentication required."));
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);

    const userId = payload.id || payload.sub || payload.email;

    if (!userId) {
      return next(
        new Error("Invalid user identifier in token.")
      );
    }

    const role = String(payload.role || "user")
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    const user = {
      id: String(userId),
      _id: String(userId),
      email: String(payload.email || "").trim().toLowerCase(),
      name: payload.name || payload.email || "Team member",
      role,
    };

    // Only roles permitted to use Messenger can connect.
    if (!canUseMessenger(user)) {
      return next(
        new Error("You do not have Messenger access.")
      );
    }

    // Get branch permissions from the backend configuration.
    const allowedBranchIds = getAllowedBranchIds(user);

    if (!Array.isArray(allowedBranchIds) || allowedBranchIds.length === 0) {
      return next(
        new Error("No Messenger branches are assigned to this account.")
      );
    }

    socket.data.user = user;
    socket.data.allowedBranchIds = allowedBranchIds;

    next();
  } catch (error) {
    console.error("Socket authentication error:", error.message);
    next(new Error("Invalid or expired token."));
  }
});

/* ============================================
   SOCKET.IO CONNECTION
   Automatically join authorized branch rooms.
   Clients cannot request arbitrary room access.
   ============================================ */

io.on("connection", (socket) => {
  const user = socket.data.user;
  const allowedBranchIds = socket.data.allowedBranchIds || [];

  console.log(
    `Authenticated Messenger user connected: ${user.name} (${user.role})`
  );

  // Automatically join only the user's permitted branches.
  allowedBranchIds.forEach((branchId) => {
    const room = getBranchRoom(branchId);

    socket.join(room);

    console.log(
      `Socket joined authorized Messenger room: ${room} (${user.email})`
    );
  });

  socket.on("disconnect", (reason) => {
    console.log(
      `User disconnected: ${user.id} (${reason})`
    );
  });
});

/* ============================================
   404 HANDLER
   ============================================ */

app.use((req, res) => {
  console.error(
    `[API 404] ${req.method} ${req.originalUrl} was not matched by any route.`
  );

  res.status(404).json({
    success: false,
    message: "API endpoint not found.",
    path: req.originalUrl,
  });
});

/* ============================================
   GLOBAL ERROR HANDLER
   ============================================ */

app.use((err, req, res, next) => {
  console.error("Server error:", err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "An internal server error occurred."
        : err.message || "Internal server error.",
  });
});

/* ============================================
   DATABASE AND SERVER STARTUP
   ============================================ */

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI);

    console.log("MongoDB connected successfully.");

    server.listen(PORT, () => {
      console.log(
        `S.M. Associates API running at http://localhost:${PORT}`
      );

      console.log("Socket.IO is enabled.");
      console.log(
        `Configured login accounts: ${loginAccounts.length}`
      );

      console.log("Registered API prefixes:");
      console.log("  GET  /api/health");
      console.log("  POST /api/login");
      console.log("  POST /api/auth/login");
      console.log("  GET  /api/auth/me");
      console.log("  /api/clients");
      console.log("  /api/audits");
      console.log("  /api/inventory");
      console.log("  /api/messenger");
      console.log("  /api/audit-checklist");
      console.log("  /api/rectifications");
    });
  } catch (error) {
    console.error(
      "Server startup failed:",
      error.message
    );

    process.exit(1);
  }
}

startServer();

/* ============================================
   EXPORTS
   ============================================ */

module.exports = {
  app,
  server,
  io,
  authenticateToken,
  authorizeRoles,
};
