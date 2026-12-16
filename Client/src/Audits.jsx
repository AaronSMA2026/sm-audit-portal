
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  ClipboardCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Download,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  Check,
} from "lucide-react";
import * as XLSX from "xlsx";
import "./Audits.css";

const API_BASE_URL = "http://localhost:5000/api";

const AUDIT_STATUSES = [
  "Planned",
  "In Progress",
  "Completed",
  "Overdue",
];

const AUDIT_TYPES = [
  "Internal Audit",
  "Statutory Audit",
  "Compliance Audit",
  "Operational Audit",
  "Financial Audit",
  "Other",
];

const RECTIFICATION_STATUSES = [
  "Pending",
  "In Progress",
  "Rectified",
  "Verified",
];

const RISK_RATINGS = ["Low", "Medium", "High", "Critical"];

const EXCEL_COLUMNS = [
  "Audit Code",
  "Point No",
  "Observation",
  "Risk Rating",
  "Recommendation",
  "Responsible Person",
  "Target Date",
  "Status",
  "Rectification Details",
  "Rectified Date",
];

const EMPTY_AUDIT_FORM = {
  auditCode: "",
  client: "",
  auditType: "",
  auditLocation: "",
  assignedAuditor: "",
  startDate: "",
  dueDate: "",
  status: "Planned",
  notes: "",
};

const EMPTY_RECTIFICATION_FORM = {
  auditCode: "",
  pointNo: "",
  observation: "",
  riskRating: "Medium",
  recommendation: "",
  responsiblePerson: "",
  targetDate: "",
  status: "Pending",
  rectificationDetails: "",
  rectifiedDate: "",
};

function getId(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  return String(item._id || item.id || "");
}

function getClientId(audit) {
  const client = audit?.client;
  if (client && typeof client === "object") return getId(client);
  return String(client || "");
}

function getClientName(client) {
  return (
    client?.name ||
    client?.companyName ||
    client?.clientName ||
    client?.businessName ||
    "Unknown client"
  );
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function readResponse(response) {
  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        `Invalid server response (HTTP ${response.status}). Check the backend terminal.`
      );
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.error ||
        `Request failed with HTTP ${response.status}.`
    );
  }

  return data;
}

function extractArray(responseData) {
  if (Array.isArray(responseData)) return responseData;
  if (Array.isArray(responseData?.data)) return responseData.data;
  if (Array.isArray(responseData?.audits)) return responseData.audits;
  if (Array.isArray(responseData?.clients)) return responseData.clients;
  if (Array.isArray(responseData?.rectifications))
    return responseData.rectifications;
  return [];
}

function formatDate(date) {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function toInputDate(date) {
  if (!date) return "";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getStatusClass(status) {
  return String(status || "Pending").toLowerCase().replace(/\s+/g, "-");
}

function getAuditClient(audit, clients) {
  const clientId = getClientId(audit);

  return (
    clients.find((client) => getId(client) === clientId) ||
    (audit?.client && typeof audit.client === "object" ? audit.client : null)
  );
}

function getRectificationAuditCode(record) {
  return String(
    record?.auditCode ||
      record?.auditId?.auditCode ||
      record?.audit?.auditCode ||
      ""
  ).trim();
}

function normalizeRisk(value) {
  const match = RISK_RATINGS.find(
    (item) => item.toLowerCase() === String(value || "").trim().toLowerCase()
  );
  return match || "Medium";
}

function normalizeRectificationStatus(value) {
  const match = RECTIFICATION_STATUSES.find(
    (item) => item.toLowerCase() === String(value || "").trim().toLowerCase()
  );
  return match || "Pending";
}

function excelCellDate(value) {
  if (value === null || value === undefined || value === "") return "";

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toInputDate(value);
  }

  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return "";

    const year = String(parsed.y).padStart(4, "0");
    const month = String(parsed.m).padStart(2, "0");
    const day = String(parsed.d).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  const text = String(value).trim();
  if (!text) return "";

  // Handle YYYY-MM-DD without changing the day through timezone conversion.
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }

  // Handle DD/MM/YYYY and DD-MM-YYYY.
  const local = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (local) {
    return `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : toInputDate(parsed);
}

function downloadExcelTemplate() {
  const example = [
    {
      "Audit Code": "AUD-2026-001",
      "Point No": "OBS-001",
      Observation: "Example observation - replace this row with your data",
      "Risk Rating": "Medium",
      Recommendation: "Enter the recommended corrective action",
      "Responsible Person": "Employee name",
      "Target Date": "2026-12-31",
      Status: "Pending",
      "Rectification Details": "",
      "Rectified Date": "",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(example, {
    header: EXCEL_COLUMNS,
  });

  worksheet["!cols"] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 48 },
    { wch: 15 },
    { wch: 42 },
    { wch: 24 },
    { wch: 16 },
    { wch: 16 },
    { wch: 42 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Rectifications");
  XLSX.writeFile(workbook, "SM_Associates_Rectification_Template.xlsx");
}

export default function Audits() {
  const [audits, setAudits] = useState([]);
  const [clients, setClients] = useState([]);
  const [rectifications, setRectifications] = useState([]);

  const [auditForm, setAuditForm] = useState({ ...EMPTY_AUDIT_FORM });
  const [editingAuditId, setEditingAuditId] = useState("");

  const [rectificationForm, setRectificationForm] = useState({
    ...EMPTY_RECTIFICATION_FORM,
  });
  const [editingRectificationId, setEditingRectificationId] = useState("");
  const [rectificationModalOpen, setRectificationModalOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [clientFilter, setClientFilter] = useState("All");

  const [rectificationSearch, setRectificationSearch] = useState("");
  const [rectificationStatusFilter, setRectificationStatusFilter] =
    useState("All");
  const [rectificationRiskFilter, setRectificationRiskFilter] = useState("All");
  const [rectificationAuditFilter, setRectificationAuditFilter] = useState("All");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rectificationsLoading, setRectificationsLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [importReport, setImportReport] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [auditResponse, clientResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/audits`),
        fetch(`${API_BASE_URL}/clients`),
      ]);

      const [auditData, clientData] = await Promise.all([
        readResponse(auditResponse),
        readResponse(clientResponse),
      ]);

      setAudits(extractArray(auditData));
      setClients(extractArray(clientData));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRectifications = useCallback(async () => {
    setRectificationsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/rectifications`);
      const result = await readResponse(response);
      setRectifications(extractArray(result));
    } catch (err) {
      setError(`Unable to load rectifications: ${getErrorMessage(err)}`);
    } finally {
      setRectificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
      void loadRectifications();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadData, loadRectifications]);

  function updateAuditField(event) {
    const { name, value } = event.target;
    setAuditForm((current) => ({ ...current, [name]: value }));
  }

  function updateRectificationField(event) {
    const { name, value } = event.target;
    setRectificationForm((current) => ({ ...current, [name]: value }));
  }

  function resetAuditForm() {
    setAuditForm({ ...EMPTY_AUDIT_FORM });
    setEditingAuditId("");
  }

  function scrollToAuditForm() {
    document.getElementById("audit-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function handleEditAudit(audit) {
    const id = getId(audit);

    if (!id) {
      setError("Cannot edit this audit because its ID is missing.");
      return;
    }

    setEditingAuditId(id);
    setAuditForm({
      auditCode: audit.auditCode || "",
      client: getClientId(audit),
      auditType: audit.auditType || "",
      auditLocation: audit.auditLocation || "",
      assignedAuditor: audit.assignedAuditor || "",
      startDate: toInputDate(audit.startDate),
      dueDate: toInputDate(audit.dueDate),
      status: AUDIT_STATUSES.includes(audit.status) ? audit.status : "Planned",
      notes: audit.notes || "",
    });

    setError("");
    setMessage("");
    scrollToAuditForm();
  }

  async function handleAuditSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!auditForm.auditCode.trim()) {
      setError("Please enter an audit code.");
      return;
    }

    if (!auditForm.client) {
      setError("Please select a client.");
      return;
    }

    const selectedClient = clients.find(
      (client) => getId(client) === auditForm.client
    );

    if (!selectedClient) {
      setError("Please select a valid client.");
      return;
    }

    if (!AUDIT_TYPES.includes(auditForm.auditType)) {
      setError("Please select a valid audit type.");
      return;
    }

    if (
      auditForm.startDate &&
      auditForm.dueDate &&
      auditForm.dueDate < auditForm.startDate
    ) {
      setError("The due date cannot be earlier than the start date.");
      return;
    }

    const payload = {
      auditCode: auditForm.auditCode.trim(),
      client: auditForm.client,
      auditType: auditForm.auditType,
      auditLocation: auditForm.auditLocation.trim(),
      assignedAuditor: auditForm.assignedAuditor.trim(),
      startDate: auditForm.startDate || null,
      dueDate: auditForm.dueDate || null,
      status: auditForm.status,
      notes: auditForm.notes.trim(),
    };

    const isEditing = Boolean(editingAuditId);
    const url = isEditing
      ? `${API_BASE_URL}/audits/${encodeURIComponent(editingAuditId)}`
      : `${API_BASE_URL}/audits`;

    setSaving(true);

    try {
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await readResponse(response);
      setMessage(
        result.message ||
          (isEditing ? "Audit updated successfully." : "Audit created successfully.")
      );

      resetAuditForm();
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAudit(audit) {
    const id = getId(audit);
    if (!id) {
      setError("Cannot delete this audit because its ID is missing.");
      return;
    }

    const confirmed = window.confirm(
      `Delete audit "${audit.auditCode || id}"? This does not automatically delete its rectification records.`
    );
    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/audits/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const result = await readResponse(response);

      setMessage(result.message || "Audit deleted successfully.");
      if (editingAuditId === id) resetAuditForm();

      await Promise.all([loadData(), loadRectifications()]);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  function openNewRectification() {
    setEditingRectificationId("");
    setRectificationForm({ ...EMPTY_RECTIFICATION_FORM });
    setRectificationModalOpen(true);
    setError("");
    setMessage("");
  }

  function handleEditRectification(record) {
    const id = getId(record);

    if (!id) {
      setError("Cannot edit this rectification because its ID is missing.");
      return;
    }

    setEditingRectificationId(id);
    setRectificationForm({
      auditCode: getRectificationAuditCode(record),
      pointNo: record.pointNo || "",
      observation: record.observation || "",
      riskRating: normalizeRisk(record.riskRating),
      recommendation: record.recommendation || "",
      responsiblePerson: record.responsiblePerson || "",
      targetDate: toInputDate(record.targetDate),
      status: normalizeRectificationStatus(record.status),
      rectificationDetails: record.rectificationDetails || "",
      rectifiedDate: toInputDate(record.rectifiedDate),
    });

    setRectificationModalOpen(true);
    setError("");
    setMessage("");
  }

  async function handleRectificationSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!rectificationForm.auditCode) {
      setError("Please select an existing Audit Code.");
      return;
    }

    if (!rectificationForm.pointNo.trim()) {
      setError("Please enter the Point No.");
      return;
    }

    if (!rectificationForm.observation.trim()) {
      setError("Please enter the observation.");
      return;
    }

    if (
      rectificationForm.targetDate &&
      rectificationForm.rectifiedDate &&
      rectificationForm.rectifiedDate < rectificationForm.targetDate
    ) {
      // This is allowed in real audits; dates may be corrected earlier.
      // No blocking validation is applied.
    }

    const payload = {
      auditCode: rectificationForm.auditCode,
      pointNo: rectificationForm.pointNo.trim(),
      observation: rectificationForm.observation.trim(),
      riskRating: rectificationForm.riskRating,
      recommendation: rectificationForm.recommendation.trim(),
      responsiblePerson: rectificationForm.responsiblePerson.trim(),
      targetDate: rectificationForm.targetDate || null,
      status: rectificationForm.status,
      rectificationDetails: rectificationForm.rectificationDetails.trim(),
      rectifiedDate: rectificationForm.rectifiedDate || null,
    };

    const isEditing = Boolean(editingRectificationId);
    const url = isEditing
      ? `${API_BASE_URL}/rectifications/${encodeURIComponent(editingRectificationId)}`
      : `${API_BASE_URL}/rectifications`;

    setSaving(true);

    try {
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await readResponse(response);

      setMessage(
        result.message ||
          (isEditing
            ? "Rectification updated successfully."
            : "Rectification created successfully.")
      );

      setRectificationModalOpen(false);
      setEditingRectificationId("");
      setRectificationForm({ ...EMPTY_RECTIFICATION_FORM });

      await loadRectifications();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRectification(record) {
    const id = getId(record);

    if (!id) {
      setError("Cannot delete this rectification because its ID is missing.");
      return;
    }

    if (
      !window.confirm(
        `Delete rectification "${record.pointNo || id}" for audit "${getRectificationAuditCode(record)}"?`
      )
    ) {
      return;
    }

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/rectifications/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const result = await readResponse(response);

      setMessage(result.message || "Rectification deleted successfully.");
      await loadRectifications();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleExcelImport(event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setError("");
    setMessage("");
    setImportReport(null);

    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(extension)) {
      setError("Please select an .xlsx, .xls, or .csv file.");
      return;
    }

    setImporting(true);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      if (!sheet) {
        throw new Error("The selected workbook has no worksheet.");
      }

      const rows = XLSX.utils.sheet_to_json(sheet, {
        defval: "",
        raw: true,
      });

      if (rows.length === 0) {
        throw new Error("The selected worksheet contains no data rows.");
      }

      const records = rows.map((row) => {
        // Accept the exact template headings and common alternative headings.
        const normalized = {};
        Object.entries(row).forEach(([key, value]) => {
          normalized[String(key).trim().toLowerCase().replace(/[_-]+/g, " ")] =
            value;
        });

        const read = (...keys) => {
          for (const key of keys) {
            const value = normalized[key.toLowerCase()];
            if (value !== undefined && value !== null && value !== "") {
              return value;
            }
          }
          return "";
        };

        return {
          auditCode: String(read("Audit Code", "auditCode")).trim().toUpperCase(),
          pointNo: String(read("Point No", "Point Number", "pointNo")).trim(),
          observation: String(read("Observation", "Finding")).trim(),
          riskRating: normalizeRisk(read("Risk Rating", "riskRating")),
          recommendation: String(read("Recommendation")).trim(),
          responsiblePerson: String(
            read("Responsible Person", "responsiblePerson")
          ).trim(),
          targetDate: excelCellDate(read("Target Date", "targetDate")) || null,
          status: normalizeRectificationStatus(read("Status")),
          rectificationDetails: String(
            read("Rectification Details", "rectificationDetails")
          ).trim(),
          rectifiedDate:
            excelCellDate(read("Rectified Date", "rectifiedDate")) || null,
        };
      });

      const resultResponse = await fetch(`${API_BASE_URL}/rectifications/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ records }),
      });

      const result = await readResponse(resultResponse);

      setImportReport({
        created: Number(result.created || 0),
        skipped: Number(result.skipped || 0),
        errors: Array.isArray(result.errors) ? result.errors : [],
      });

      setMessage(
        result.message ||
          `Import complete: ${result.created || 0} imported, ${result.skipped || 0} skipped.`
      );

      await loadRectifications();
    } catch (err) {
      setError(`Excel import failed: ${getErrorMessage(err)}`);
    } finally {
      setImporting(false);
    }
  }

  const visibleAudits = useMemo(() => {
    const query = search.trim().toLowerCase();

    return audits.filter((audit) => {
      const client = getAuditClient(audit, clients);

      const searchableValues = [
        audit.auditCode,
        audit.auditType,
        audit.auditLocation,
        audit.assignedAuditor,
        audit.status,
        audit.notes,
        client?.name,
        client?.clientCode,
        typeof audit.client === "string" ? audit.client : "",
      ];

      const matchesSearch =
        !query ||
        searchableValues.some((value) =>
          String(value || "").toLowerCase().includes(query)
        );

      const matchesStatus =
        statusFilter === "All" || audit.status === statusFilter;
      const matchesClient =
        clientFilter === "All" || getClientId(audit) === clientFilter;

      return matchesSearch && matchesStatus && matchesClient;
    });
  }, [audits, clients, search, statusFilter, clientFilter]);

  const visibleRectifications = useMemo(() => {
    const query = rectificationSearch.trim().toLowerCase();

    return rectifications.filter((record) => {
      const auditCode = getRectificationAuditCode(record);
      const searchableValues = [
        auditCode,
        record.pointNo,
        record.observation,
        record.riskRating,
        record.recommendation,
        record.responsiblePerson,
        record.status,
        record.rectificationDetails,
      ];

      const matchesSearch =
        !query ||
        searchableValues.some((value) =>
          String(value || "").toLowerCase().includes(query)
        );

      const matchesStatus =
        rectificationStatusFilter === "All" ||
        record.status === rectificationStatusFilter;

      const matchesRisk =
        rectificationRiskFilter === "All" ||
        record.riskRating === rectificationRiskFilter;

      const matchesAudit =
        rectificationAuditFilter === "All" ||
        auditCode.toUpperCase() === rectificationAuditFilter.toUpperCase();

      return matchesSearch && matchesStatus && matchesRisk && matchesAudit;
    });
  }, [
    rectifications,
    rectificationSearch,
    rectificationStatusFilter,
    rectificationRiskFilter,
    rectificationAuditFilter,
  ]);

  const totalAudits = audits.length;
  const inProgressAudits = audits.filter(
    (audit) => audit.status === "In Progress"
  ).length;
  const completedAudits = audits.filter(
    (audit) => audit.status === "Completed"
  ).length;
  const overdueAudits = audits.filter(
    (audit) => audit.status === "Overdue"
  ).length;

  const pendingRectifications = rectifications.filter(
    (item) => item.status === "Pending"
  ).length;
  const inProgressRectifications = rectifications.filter(
    (item) => item.status === "In Progress"
  ).length;
  const rectifiedCount = rectifications.filter(
    (item) => item.status === "Rectified"
  ).length;
  const verifiedCount = rectifications.filter(
    (item) => item.status === "Verified"
  ).length;

  const auditCodes = useMemo(() => {
    return [...new Set(audits.map((audit) => String(audit.auditCode || "").trim()).filter(Boolean))].sort();
  }, [audits]);

  return (
    <section className="audits-page">
      <header className="audits-page-header">
        <div>
          <p className="audits-eyebrow">S.M. ASSOCIATES</p>
          <h1>Audit Management</h1>
          <p className="audits-subtitle">
            Plan audits, assign auditors, monitor deadlines, and track findings through rectification.
          </p>
        </div>

        <button
          type="button"
          className="audit-primary-button"
          onClick={() => {
            resetAuditForm();
            setError("");
            setMessage("");
            scrollToAuditForm();
          }}
        >
          <Plus size={17} />
          Create Audit
        </button>
      </header>

      {error && (
        <div className="audit-notice audit-notice-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
            <X size={17} />
          </button>
        </div>
      )}

      {message && (
        <div className="audit-notice audit-notice-success" role="status">
          <Check size={18} />
          <span>{message}</span>
          <button type="button" onClick={() => setMessage("")} aria-label="Dismiss message">
            <X size={17} />
          </button>
        </div>
      )}

      <div className="audit-stats-grid">
        <article className="audit-stat-card">
          <div className="audit-stat-icon blue"><ClipboardCheck size={21} /></div>
          <div><span>Total Audits</span><strong>{totalAudits}</strong></div>
        </article>
        <article className="audit-stat-card">
          <div className="audit-stat-icon amber"><Clock size={21} /></div>
          <div><span>In Progress</span><strong>{inProgressAudits}</strong></div>
        </article>
        <article className="audit-stat-card">
          <div className="audit-stat-icon green"><CheckCircle2 size={21} /></div>
          <div><span>Completed</span><strong>{completedAudits}</strong></div>
        </article>
        <article className="audit-stat-card">
          <div className="audit-stat-icon red"><AlertTriangle size={21} /></div>
          <div><span>Overdue</span><strong>{overdueAudits}</strong></div>
        </article>
      </div>

      <section className="audit-panel" id="audit-form">
        <div className="audit-section-heading">
          <div>
            <h2>{editingAuditId ? "Edit Audit" : "Create New Audit"}</h2>
            <p>Enter the audit details below. Fields marked * are required.</p>
          </div>
          {editingAuditId && (
            <button type="button" className="audit-secondary-button" onClick={resetAuditForm}>
              <X size={16} /> Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleAuditSubmit}>
          <div className="audit-form-grid">
            <label>
              Audit Code *
              <input
                name="auditCode"
                value={auditForm.auditCode}
                onChange={updateAuditField}
                placeholder="e.g. AUD-2026-001"
                required
              />
            </label>

            <label>
              Client *
              <select name="client" value={auditForm.client} onChange={updateAuditField} required>
                <option value="">Select a client</option>
                {clients.map((client) => (
                  <option key={getId(client)} value={getId(client)}>
                    {getClientName(client)}{client.clientCode ? ` (${client.clientCode})` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Audit Type *
              <select name="auditType" value={auditForm.auditType} onChange={updateAuditField} required>
                <option value="">Select an audit type</option>
                {AUDIT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>

            <label>
              Audit Location
              <input
                name="auditLocation"
                value={auditForm.auditLocation}
                onChange={updateAuditField}
                placeholder="Enter branch or location"
              />
            </label>

            <label>
              Assigned Auditor
              <input
                name="assignedAuditor"
                value={auditForm.assignedAuditor}
                onChange={updateAuditField}
                placeholder="Enter auditor name"
              />
            </label>

            <label>
              Status
              <select name="status" value={auditForm.status} onChange={updateAuditField}>
                {AUDIT_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>

            <label>
              Start Date
              <input type="date" name="startDate" value={auditForm.startDate} onChange={updateAuditField} />
            </label>

            <label>
              Due Date
              <input
                type="date"
                name="dueDate"
                value={auditForm.dueDate}
                onChange={updateAuditField}
                min={auditForm.startDate || undefined}
              />
            </label>

            <label className="audit-form-full">
              Notes
              <textarea
                name="notes"
                rows={3}
                value={auditForm.notes}
                onChange={updateAuditField}
                placeholder="Enter audit scope, requirements, or notes..."
              />
            </label>
          </div>

          <div className="audit-form-actions">
            <button type="submit" className="audit-primary-button" disabled={saving}>
              <Plus size={17} />
              {saving ? "Saving..." : editingAuditId ? "Update Audit" : "Save Audit"}
            </button>
            <button type="button" className="audit-secondary-button" onClick={resetAuditForm} disabled={saving}>
              Clear Form
            </button>
          </div>
        </form>
      </section>

      <section className="audit-panel">
        <div className="audit-section-heading">
          <div>
            <h2>Audit Register</h2>
            <p>Review existing audits, update their details, or remove records.</p>
          </div>
          <button
            type="button"
            className="audit-secondary-button"
            onClick={() => void Promise.all([loadData(), loadRectifications()])}
            disabled={loading || rectificationsLoading}
          >
            <RefreshCw size={16} className={loading ? "audit-spin" : ""} />
            Refresh
          </button>
        </div>

        <div className="audit-filter-row">
          <label className="audit-search-box">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search audit code, client, auditor..."
              aria-label="Search audits"
            />
          </label>
          <select value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} aria-label="Filter by client">
            <option value="All">All Clients</option>
            {clients.map((client) => <option key={getId(client)} value={getId(client)}>{getClientName(client)}</option>)}
          </select>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by audit status">
            <option value="All">All Audit Statuses</option>
            {AUDIT_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </div>

        {loading ? (
          <div className="audit-empty-state"><RefreshCw size={26} className="audit-spin" /><span>Loading audits...</span></div>
        ) : visibleAudits.length === 0 ? (
          <div className="audit-empty-state"><ClipboardCheck size={32} /><strong>No audits found</strong><span>Create an audit or change the search and filters.</span></div>
        ) : (
          <div className="audit-table-wrap">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Audit Code</th><th>Client</th><th>Audit Type</th><th>Auditor</th>
                  <th>Start Date</th><th>Due Date</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleAudits.map((audit) => {
                  const client = getAuditClient(audit, clients);
                  const status = AUDIT_STATUSES.includes(audit.status) ? audit.status : "Planned";
                  return (
                    <tr key={getId(audit)}>
                      <td className="audit-code-cell">{audit.auditCode || "—"}</td>
                      <td>{client ? getClientName(client) : "Client unavailable"}</td>
                      <td>{audit.auditType || "—"}</td>
                      <td>{audit.assignedAuditor || "Unassigned"}</td>
                      <td>{formatDate(audit.startDate)}</td>
                      <td>{formatDate(audit.dueDate)}</td>
                      <td><span className={`status-pill status-${getStatusClass(status)}`}>{status}</span></td>
                      <td>
                        <div className="audit-actions">
                          <button type="button" title="Edit audit" aria-label="Edit audit" onClick={() => handleEditAudit(audit)}><Pencil size={16} /></button>
                          <button type="button" className="danger" title="Delete audit" aria-label="Delete audit" onClick={() => void handleDeleteAudit(audit)}><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="audit-table-footer">Showing {visibleAudits.length} of {audits.length} audits.</p>
      </section>

      <section className="audit-panel" id="rectification-register">
        <div className="audit-section-heading">
          <div>
            <h2>Audit Rectification Register</h2>
            <p>Track audit observations, corrective actions, responsibilities, and verification.</p>
          </div>
          <button type="button" className="audit-primary-button" onClick={openNewRectification}>
            <Plus size={17} /> Add Rectification
          </button>
        </div>

        <div className="rectification-stats">
          <div><span>Total Findings</span><strong>{rectifications.length}</strong></div>
          <div><span>Pending</span><strong>{pendingRectifications}</strong></div>
          <div><span>In Progress</span><strong>{inProgressRectifications}</strong></div>
          <div><span>Rectified / Verified</span><strong>{rectifiedCount + verifiedCount}</strong></div>
        </div>

        <div className="rectification-toolbar">
          <label className="audit-search-box">
            <Search size={17} />
            <input
              value={rectificationSearch}
              onChange={(event) => setRectificationSearch(event.target.value)}
              placeholder="Search audit, point, observation, owner..."
              aria-label="Search rectifications"
            />
          </label>

          <select value={rectificationAuditFilter} onChange={(event) => setRectificationAuditFilter(event.target.value)} aria-label="Filter by audit code">
            <option value="All">All Audit Codes</option>
            {auditCodes.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>

          <select value={rectificationStatusFilter} onChange={(event) => setRectificationStatusFilter(event.target.value)} aria-label="Filter by rectification status">
            <option value="All">All Rectification Statuses</option>
            {RECTIFICATION_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>

          <select value={rectificationRiskFilter} onChange={(event) => setRectificationRiskFilter(event.target.value)} aria-label="Filter by risk rating">
            <option value="All">All Risk Ratings</option>
            {RISK_RATINGS.map((risk) => <option key={risk} value={risk}>{risk}</option>)}
          </select>
        </div>

        <div className="rectification-toolbar rectification-file-actions">
          <button type="button" className="audit-secondary-button" onClick={downloadExcelTemplate}>
            <Download size={16} /> Download Excel Template
          </button>

          <label className={`audit-secondary-button upload-excel-button ${importing ? "is-disabled" : ""}`}>
            <Upload size={16} />
            {importing ? "Importing..." : "Import Excel"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelImport}
              disabled={importing}
              aria-label="Import rectifications from Excel"
            />
          </label>

          <button
            type="button"
            className="audit-secondary-button"
            onClick={() => void loadRectifications()}
            disabled={rectificationsLoading}
          >
            <RefreshCw size={16} className={rectificationsLoading ? "audit-spin" : ""} />
            Refresh Findings
          </button>
        </div>

        <p className="rectification-help">
          <FileText size={16} />
          Download the template, enter one observation per row, and keep the Audit Code identical to an existing record in the Audit Register. Required Excel columns: Audit Code, Point No, and Observation.
        </p>

        {importReport && (
          <div className="import-report">
            <div className="import-report-summary">
              <span><CheckCircle2 size={17} /> Imported: <strong>{importReport.created}</strong></span>
              <span><AlertTriangle size={17} /> Skipped: <strong>{importReport.skipped}</strong></span>
            </div>
            {importReport.errors.length > 0 && (
              <details className="import-errors">
                <summary>View {importReport.errors.length} import warning(s)</summary>
                <ul>
                  {importReport.errors.map((item, index) => (
                    <li key={`${item.row}-${index}`}>
                      <strong>Row {item.row}:</strong> {item.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {rectificationsLoading ? (
          <div className="audit-empty-state"><RefreshCw size={26} className="audit-spin" /><span>Loading rectifications...</span></div>
        ) : visibleRectifications.length === 0 ? (
          <div className="audit-empty-state">
            <FileSpreadsheet size={32} />
            <strong>No rectification records found</strong>
            <span>Add a finding or import records from the Excel template.</span>
          </div>
        ) : (
          <div className="audit-table-wrap">
            <table className="audit-table rectification-table">
              <thead>
                <tr>
                  <th>Audit Code</th><th>Point No</th><th>Observation</th><th>Risk</th>
                  <th>Recommendation</th><th>Responsible Person</th><th>Target Date</th>
                  <th>Status</th><th>Rectification Details</th><th>Rectified Date</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRectifications.map((record) => {
                  const status = normalizeRectificationStatus(record.status);
                  const risk = normalizeRisk(record.riskRating);

                  return (
                    <tr key={getId(record)}>
                      <td className="audit-code-cell">{getRectificationAuditCode(record) || "—"}</td>
                      <td>{record.pointNo || "—"}</td>
                      <td className="observation-cell">{record.observation || "—"}</td>
                      <td><span className={`risk-pill risk-${risk.toLowerCase()}`}>{risk}</span></td>
                      <td className="observation-cell">{record.recommendation || "—"}</td>
                      <td>{record.responsiblePerson || "—"}</td>
                      <td>{formatDate(record.targetDate)}</td>
                      <td><span className={`status-pill status-${getStatusClass(status)}`}>{status}</span></td>
                      <td className="observation-cell">{record.rectificationDetails || "—"}</td>
                      <td>{formatDate(record.rectifiedDate)}</td>
                      <td>
                        <div className="audit-actions">
                          <button type="button" title="Edit rectification" aria-label="Edit rectification" onClick={() => handleEditRectification(record)}><Pencil size={16} /></button>
                          <button type="button" className="danger" title="Delete rectification" aria-label="Delete rectification" onClick={() => void handleDeleteRectification(record)}><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="audit-table-footer">
          Showing {visibleRectifications.length} of {rectifications.length} rectification records.
        </p>
      </section>

      {rectificationModalOpen && (
        <div
          className="audit-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setRectificationModalOpen(false);
            }
          }}
        >
          <section className="audit-modal" role="dialog" aria-modal="true" aria-labelledby="rectification-modal-title">
            <div className="audit-modal-header">
              <div>
                <h2 id="rectification-modal-title">
                  {editingRectificationId ? "Edit Rectification" : "Add Rectification"}
                </h2>
                <p>Link the finding to an existing audit and record the corrective action.</p>
              </div>
              <button
                type="button"
                className="audit-modal-close"
                onClick={() => setRectificationModalOpen(false)}
                disabled={saving}
                aria-label="Close rectification form"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRectificationSubmit}>
              <div className="audit-form-grid">
                <label>
                  Audit Code *
                  <select name="auditCode" value={rectificationForm.auditCode} onChange={updateRectificationField} required>
                    <option value="">Select an existing audit</option>
                    {auditCodes.map((code) => <option key={code} value={code}>{code}</option>)}
                  </select>
                  {auditCodes.length === 0 && <small className="field-hint">Create an audit before adding rectification findings.</small>}
                </label>

                <label>
                  Point No *
                  <input name="pointNo" value={rectificationForm.pointNo} onChange={updateRectificationField} placeholder="e.g. OBS-001" required />
                </label>

                <label className="audit-form-full">
                  Observation *
                  <textarea name="observation" rows={3} value={rectificationForm.observation} onChange={updateRectificationField} placeholder="Describe the audit finding or observation" required />
                </label>

                <label>
                  Risk Rating
                  <select name="riskRating" value={rectificationForm.riskRating} onChange={updateRectificationField}>
                    {RISK_RATINGS.map((risk) => <option key={risk} value={risk}>{risk}</option>)}
                  </select>
                </label>

                <label>
                  Status
                  <select name="status" value={rectificationForm.status} onChange={updateRectificationField}>
                    {RECTIFICATION_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>

                <label className="audit-form-full">
                  Recommendation
                  <textarea name="recommendation" rows={2} value={rectificationForm.recommendation} onChange={updateRectificationField} placeholder="Recommended corrective action" />
                </label>

                <label>
                  Responsible Person
                  <input name="responsiblePerson" value={rectificationForm.responsiblePerson} onChange={updateRectificationField} placeholder="Employee name" />
                </label>

                <label>
                  Target Date
                  <input type="date" name="targetDate" value={rectificationForm.targetDate} onChange={updateRectificationField} />
                </label>

                <label className="audit-form-full">
                  Rectification Details
                  <textarea name="rectificationDetails" rows={3} value={rectificationForm.rectificationDetails} onChange={updateRectificationField} placeholder="Action taken to rectify the observation" />
                </label>

                <label>
                  Rectified Date
                  <input type="date" name="rectifiedDate" value={rectificationForm.rectifiedDate} onChange={updateRectificationField} />
                </label>
              </div>

              <div className="audit-modal-footer">
                <button type="button" className="audit-secondary-button" onClick={() => setRectificationModalOpen(false)} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="audit-primary-button" disabled={saving || auditCodes.length === 0}>
                  <Check size={17} />
                  {saving ? "Saving..." : editingRectificationId ? "Update Rectification" : "Save Rectification"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
