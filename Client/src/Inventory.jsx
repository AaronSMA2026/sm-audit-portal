
import { useCallback, useEffect, useMemo, useState } from "react";
import "./Inventory.css";
import OrganizationLogo from "./OrganizationLogo";

const API_BASE_URL = "http://localhost:5000/api";
const MAX_FILE_SIZE = 15 * 1024 * 1024;

const BANKING_ORGANIZATIONS = [
  "AXIS Bank",
  "ICICI Bank",
  "HDFC Bank",
  "RBL Bank",
  "Bandhan Bank",
  "Yes Bank",
];

const NBFC_ORGANIZATIONS = ["Money View", "PhonePe", "Paytm"];

const ORGANIZATION_TYPES = {
  "AXIS Bank": "Banking",
  "ICICI Bank": "Banking",
  "HDFC Bank": "Banking",
  "RBL Bank": "Banking",
  "Bandhan Bank": "Banking",
  "Yes Bank": "Banking",
  "Money View": "NBFC",
  PhonePe: "NBFC",
  Paytm: "NBFC",
};

const ALL_ORGANIZATIONS = [
  ...BANKING_ORGANIZATIONS,
  ...NBFC_ORGANIZATIONS,
];

const PERMANENT_CATEGORIES = [
  "Agreement",
  "Policies",
  "Insurance",
  "GST",
  "AoA",
  "MoA",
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

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const CURRENT_YEAR = new Date().getFullYear();

const EMPTY_FORM = {
  clientId: "",
  documentCode: "",
  title: "",
  category: "Agreement",
  month: "",
  year: String(CURRENT_YEAR),
  workflowStage: "Document Collection",
  status: "Pending",
  notes: "",
};

function getToken() {
  return (
    localStorage.getItem("sm_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("accessToken") ||
    ""
  );
}

function getUser() {
  try {
    return JSON.parse(
      localStorage.getItem("sm_user") ||
        localStorage.getItem("user") ||
        "null"
    );
  } catch {
    return null;
  }
}

function normalizeRole(role) {
  return String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function isTeamLeader(user) {
  return ["tl", "team_leader", "teamleader"].includes(
    normalizeRole(user?.role)
  );
}

async function readResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  let result;

  if (contentType.includes("application/json")) {
    result = await response.json();
  } else {
    const body = await response.text();

    if (!response.ok) {
      throw new Error(
        `Server error (${response.status}): ${body.slice(0, 200)}`
      );
    }

    throw new Error(
      "The server returned an unexpected response. Check the backend."
    );
  }

  if (response.status === 401) {
    throw new Error("Your session has expired. Please log in again.");
  }

  if (response.status === 403) {
    throw new Error(
      "You do not have permission to perform this action. Check your backend permissions."
    );
  }

  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || "The request failed.");
  }

  return result;
}

function getRows(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.inventory)) return result.inventory;
  if (Array.isArray(result?.clients)) return result.clients;
  return [];
}

function getSavedRecord(result) {
  return result?.data || result?.inventory || result?.record || result;
}

function getClientId(record) {
  if (record?.clientId && typeof record.clientId === "object") {
    return record.clientId._id || record.clientId.id || "";
  }

  return record?.clientId || "";
}

function getClientName(record, clients = []) {
  if (record?.clientId && typeof record.clientId === "object") {
    return (
      record.clientId.name ||
      record.clientId.bank ||
      record.clientId.clientCode ||
      "Unknown client"
    );
  }

  const id = getClientId(record);

  const client = clients.find(
    (item) => String(item._id || item.id) === String(id)
  );

  return (
    client?.name ||
    client?.bank ||
    record?.clientName ||
    "Unknown client"
  );
}

function getCreatedDate(record) {
  if (!record?.createdAt) return null;

  const date = new Date(record.createdAt);

  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeMonth(value) {
  if (value === "" || value == null) return "";

  const text = String(value).trim();

  if (/^(1[0-2]|[1-9])$/.test(text)) {
    return Number(text);
  }

  const index = MONTHS.findIndex(
    (month) => month.toLowerCase() === text.toLowerCase()
  );

  return index >= 0 ? index + 1 : "";
}

function getRecordMonth(record) {
  return normalizeMonth(
    record?.month ??
      record?.documentMonth ??
      record?.periodMonth ??
      ""
  );
}

function getRecordYear(record) {
  const value =
    record?.year ??
    record?.documentYear ??
    record?.periodYear ??
    "";

  return value === "" || value == null ? "" : String(value);
}

function normalizeOrganizationName(name) {
  const value = String(name || "").trim().toLowerCase();

  return (
    ALL_ORGANIZATIONS.find(
      (organization) => organization.toLowerCase() === value
    ) ||
    ALL_ORGANIZATIONS.find(
      (organization) =>
        value.includes(organization.toLowerCase()) ||
        organization.toLowerCase().includes(value)
    ) ||
    ""
  );
}

function getOrganizationType(record, clients = []) {
  const clientId = getClientId(record);

  const client = clients.find(
    (item) => String(item._id || item.id) === String(clientId)
  );

  const category = String(
    client?.category ||
      (typeof record?.clientId === "object"
        ? record.clientId.category
        : "") ||
      ""
  )
    .trim()
    .toLowerCase();

  const name = getClientName(record, clients);
  const normalizedName = normalizeOrganizationName(name);

  if (
    category === "banking" ||
    ORGANIZATION_TYPES[normalizedName] === "Banking"
  ) {
    return "Banking";
  }

  if (
    category === "nbfc" ||
    ORGANIZATION_TYPES[normalizedName] === "NBFC"
  ) {
    return "NBFC";
  }

  return "";
}

function getErrorMessage(error) {
  return error instanceof Error
    ? error.message
    : "Something went wrong.";
}

function isAllowedFile(file) {
  return /\.(pdf|doc|docx|xls|xlsx|jpg|jpeg|png)$/i.test(file.name);
}

export default function Inventory() {
  const token = getToken();
  const user = getUser();
  const isTL = isTeamLeader(user);

  const authHeaders = useMemo(
    () => (token ? { Authorization: `Bearer ${token}` } : {}),
    [token]
  );

  const [clients, setClients] = useState([]);
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedFile, setSelectedFile] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [uploadFiles, setUploadFiles] = useState({});

  const [organizationType, setOrganizationType] = useState("Banking");
  const [selectedOrganization, setSelectedOrganization] = useState("All");
  const [filterMonth, setFilterMonth] = useState("All");
  const [filterYear, setFilterYear] = useState("All");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterStage, setFilterStage] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [searchText, setSearchText] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const organizations =
    organizationType === "Banking"
      ? BANKING_ORGANIZATIONS
      : NBFC_ORGANIZATIONS;

  const isMonthlyCategory = MONTHLY_CATEGORIES.includes(form.category);

  const availableYears = useMemo(
    () =>
      Array.from({ length: 6 }, (_, index) =>
        String(CURRENT_YEAR - index)
      ),
    []
  );

  const loadData = useCallback(
    async (signal) => {
      if (!token) {
        setRecords([]);
        setClients([]);
        setError("Authentication required. Please log in again.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [inventoryResponse, clientsResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/inventory`, {
            headers: authHeaders,
            signal,
          }),
          fetch(`${API_BASE_URL}/clients`, {
            headers: authHeaders,
            signal,
          }),
        ]);

        const inventoryResult = await readResponse(inventoryResponse);

        if (signal?.aborted) return;

        const clientsResult = await readResponse(clientsResponse);

        if (signal?.aborted) return;

        setRecords(getRows(inventoryResult));
        setClients(getRows(clientsResult));
      } catch (err) {
        if (err?.name !== "AbortError" && !signal?.aborted) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [token, authHeaders]
  );


useEffect(() => {
  const controller = new AbortController();

  Promise.resolve().then(() => {
    if (!controller.signal.aborted) {
      void loadData(controller.signal);
    }
  });

  return () => controller.abort();
}, [loadData]);


  const organizationClients = useMemo(() => {
    const allowedNames = organizations.map((name) => name.toLowerCase());

    return clients.filter((client) => {
      const category = String(client.category || "").toLowerCase();
      const name = String(client.name || client.bank || "").toLowerCase();

      return (
        (organizationType === "Banking" && category === "banking") ||
        (organizationType === "NBFC" && category === "nbfc") ||
        allowedNames.includes(name)
      );
    });
  }, [clients, organizationType, organizations]);

  const availableOrganizations = useMemo(() => {
    const clientNames = organizationClients
      .map((client) => client.name || client.bank)
      .filter(Boolean);

    const recordNames = records
      .filter(
        (record) =>
          getOrganizationType(record, clients) === organizationType
      )
      .map((record) => getClientName(record, clients))
      .filter((name) => name !== "Unknown client");

    return [
      "All",
      ...new Set([...organizations, ...clientNames, ...recordNames]),
    ];
  }, [
    organizationClients,
    organizations,
    records,
    clients,
    organizationType,
  ]);

  const years = useMemo(() => {
    const values = records
      .map((record) => {
        const year = getRecordYear(record);

        if (year) return year;

        const date = getCreatedDate(record);

        return date ? String(date.getFullYear()) : "";
      })
      .filter(Boolean);

    return [...new Set([...values, String(CURRENT_YEAR)])].sort(
      (a, b) => Number(b) - Number(a)
    );
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return records.filter((record) => {
      const clientName = getClientName(record, clients);

      if (getOrganizationType(record, clients) !== organizationType) {
        return false;
      }

      if (
        selectedOrganization !== "All" &&
        clientName.toLowerCase() !== selectedOrganization.toLowerCase()
      ) {
        return false;
      }

      const createdDate = getCreatedDate(record);
      const month = getRecordMonth(record);
      const year = getRecordYear(record);

      if (filterMonth !== "All") {
        const effectiveMonth =
          month || (createdDate ? createdDate.getMonth() + 1 : "");

        if (String(effectiveMonth) !== filterMonth) return false;
      }

      if (filterYear !== "All") {
        const effectiveYear =
          year || (createdDate ? createdDate.getFullYear() : "");

        if (String(effectiveYear) !== filterYear) return false;
      }

      if (
        filterCategory !== "All" &&
        record.category !== filterCategory
      ) {
        return false;
      }

      if (
        filterStage !== "All" &&
        record.workflowStage !== filterStage
      ) {
        return false;
      }

      if (filterStatus !== "All" && record.status !== filterStatus) {
        return false;
      }

      const searchableText = [
        record.documentCode,
        record.title,
        record.category,
        record.workflowStage,
        record.status,
        record.notes,
        record.fileName,
        clientName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return !query || searchableText.includes(query);
    });
  }, [
    records,
    clients,
    organizationType,
    selectedOrganization,
    filterMonth,
    filterYear,
    filterCategory,
    filterStage,
    filterStatus,
    searchText,
  ]);

  function updateField(event) {
    const { name, value } = event.target;

    setForm((previous) => {
      const next = { ...previous, [name]: value };

      if (
        name === "category" &&
        !MONTHLY_CATEGORIES.includes(value)
      ) {
        next.month = "";
        next.year = String(CURRENT_YEAR);
      }

      return next;
    });
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setSelectedFile(null);
    setEditingId(null);

    const fileInput = document.getElementById("inventory-file");

    if (fileInput) fileInput.value = "";
  }

  function startEdit(record) {
    // Team Leaders cannot edit existing records.
    if (isTL) return;

    setEditingId(record._id);

    setForm({
      clientId: getClientId(record),
      documentCode: record.documentCode || "",
      title: record.title || "",
      category: record.category || "Agreement",
      month: String(getRecordMonth(record) || ""),
      year: getRecordYear(record) || String(CURRENT_YEAR),
      workflowStage: record.workflowStage || "Document Collection",
      status: record.status || "Pending",
      notes: record.notes || "",
    });

    setSelectedFile(null);
    setError("");
    setSuccess("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function uploadFile(recordId, file) {
    if (!token) {
      setError("Authentication required. Please log in again.");
      return;
    }

    if (!file) {
      setError("Choose a document before uploading.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("The file exceeds the 15 MB upload limit.");
      return;
    }

    if (!isAllowedFile(file)) {
      setError(
        "Unsupported file type. Upload PDF, DOC, DOCX, XLS, XLSX, JPG or PNG."
      );
      return;
    }

    setUploadingId(recordId);
    setError("");
    setSuccess("");

    try {
      const data = new FormData();
      data.append("file", file);

      const response = await fetch(
        `${API_BASE_URL}/inventory/${encodeURIComponent(recordId)}/upload`,
        {
          method: "POST",
          headers: authHeaders,
          body: data,
        }
      );

      await readResponse(response);

      setUploadFiles((previous) => ({
        ...previous,
        [recordId]: null,
      }));

      setSuccess("Document uploaded successfully.");

      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploadingId("");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    // Team Leaders may create records but cannot edit existing ones.
    if (isTL && editingId) {
      setError("Team Leaders cannot edit existing inventory records.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (!token) throw new Error("Please log in again.");

      if (!form.clientId) {
        throw new Error("Please select a bank or NBFC.");
      }

      if (!form.documentCode.trim() || !form.title.trim()) {
        throw new Error("Enter both document code and document title.");
      }

      const month = normalizeMonth(form.month);

      if (isMonthlyCategory) {
        if (!month) {
          throw new Error("Choose a valid month for this monthly document.");
        }

        if (
          !/^\d{4}$/.test(String(form.year)) ||
          Number(form.year) < 2000
        ) {
          throw new Error("Choose a valid year for this monthly document.");
        }
      }

      const payload = {
        ...form,
        documentCode: form.documentCode.trim(),
        title: form.title.trim(),
        month: isMonthlyCategory ? month : "",
        year: isMonthlyCategory ? Number(form.year) : "",
        periodMonth: isMonthlyCategory ? month : null,
        periodYear: isMonthlyCategory ? Number(form.year) : null,
      };

      // TL requests always create new records, never update records.
      const isEditing = Boolean(editingId);
      const url = isEditing
        ? `${API_BASE_URL}/inventory/${encodeURIComponent(editingId)}`
        : `${API_BASE_URL}/inventory`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await readResponse(response);
      const savedRecord = getSavedRecord(result);
      const recordId = savedRecord?._id || editingId;

      if (selectedFile && recordId) {
        const data = new FormData();
        data.append("file", selectedFile);

        const uploadResponse = await fetch(
          `${API_BASE_URL}/inventory/${encodeURIComponent(recordId)}/upload`,
          {
            method: "POST",
            headers: authHeaders,
            body: data,
          }
        );

        await readResponse(uploadResponse);
      }

      await loadData();

      setSuccess(
        isEditing
          ? "Inventory record updated successfully."
          : "Inventory record added successfully."
      );

      resetForm();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(record) {
    if (isTL) return;

    const confirmed = window.confirm(
      `Delete "${record.title || record.documentCode || "this record"}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/inventory/${encodeURIComponent(record._id)}`,
        {
          method: "DELETE",
          headers: authHeaders,
        }
      );

      await readResponse(response);

      setRecords((previous) =>
        previous.filter((item) => item._id !== record._id)
      );

      if (editingId === record._id) resetForm();

      setSuccess("Inventory record deleted successfully.");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleDownload(record) {
    if (!token) {
      setError("Authentication required. Please log in again.");
      return;
    }

    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/inventory/${encodeURIComponent(record._id)}/download`,
        { headers: authHeaders }
      );

      if (!response.ok) {
        await readResponse(response);
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = objectUrl;
      link.download =
        record.fileName || record.documentCode || "document";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  function clearFilters() {
    setSelectedOrganization("All");
    setFilterMonth("All");
    setFilterYear("All");
    setFilterCategory("All");
    setFilterStage("All");
    setFilterStatus("All");
    setSearchText("");
  }

  function selectOrganization(name) {
    const type = ORGANIZATION_TYPES[name];

    if (!type) return;

    setOrganizationType(type);
    setSelectedOrganization(name);

    setForm((previous) => ({
      ...previous,
      clientId: "",
    }));
  }

  const totalForType = records.filter(
    (record) =>
      getOrganizationType(record, clients) === organizationType
  ).length;

  const recordsWithFiles = filteredRecords.filter(
    (record) => Boolean(record.fileName && record.filePath)
  ).length;

  return (
    <div className="inventory-page">
      <header className="inventory-header">
        <div>
          <h1>Inventory Management</h1>
          <p>
            {isTL
              ? "Create inventory records, view existing records, and upload documents. Editing and deletion are restricted."
              : "Manage permanent and monthly audit documents for Banking and NBFC clients."}
          </p>
        </div>

        <button
          type="button"
          className="inventory-refresh-button"
          onClick={() => void loadData()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      {error && (
        <div className="inventory-alert inventory-alert-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div
          className="inventory-alert inventory-alert-success"
          role="status"
        >
          {success}
        </div>
      )}

      <section className="inventory-panel">
        <h2>
          {editingId
            ? "Edit Inventory Record"
            : isTL
              ? "Create Inventory Record"
              : "Add Inventory Record"}
        </h2>

        <form onSubmit={handleSubmit} className="inventory-form">
          <div className="inventory-form-grid">
            <label>
              Client / Organization *
              <select
                name="clientId"
                value={form.clientId}
                onChange={updateField}
                required
              >
                <option value="">Select client</option>
                {organizationClients.map((client) => (
                  <option
                    key={client._id || client.id}
                    value={client._id || client.id}
                  >
                    {client.name || client.bank} (
                    {client.clientCode || "Client"})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Category *
              <select
                name="category"
                value={form.category}
                onChange={updateField}
                required
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            {isMonthlyCategory && (
              <>
                <label>
                  Document Month *
                  <select
                    name="month"
                    value={form.month}
                    onChange={updateField}
                    required
                  >
                    <option value="">Select month</option>
                    {MONTHS.map((month, index) => (
                      <option key={month} value={String(index + 1)}>
                        {month}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Document Year *
                  <select
                    name="year"
                    value={form.year}
                    onChange={updateField}
                    required
                  >
                    {availableYears.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label>
              Document Code *
              <input
                name="documentCode"
                value={form.documentCode}
                onChange={updateField}
                placeholder="e.g. AXIS-GST-2026"
                required
              />
            </label>

            <label>
              Document Title *
              <input
                name="title"
                value={form.title}
                onChange={updateField}
                placeholder="Enter document title"
                required
              />
            </label>

            <label>
              Workflow Stage *
              <select
                name="workflowStage"
                value={form.workflowStage}
                onChange={updateField}
                required
              >
                {WORKFLOW_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Status *
              <select
                name="status"
                value={form.status}
                onChange={updateField}
                required
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Upload Document
              <input
                id="inventory-file"
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                onChange={(event) =>
                  setSelectedFile(event.target.files?.[0] || null)
                }
              />
              <small>Maximum file size: 15 MB.</small>
            </label>

            <label className="inventory-full-width">
              Notes
              <textarea
                name="notes"
                value={form.notes}
                onChange={updateField}
                rows="3"
                placeholder="Enter observations or additional notes"
              />
            </label>
          </div>

          <div className="inventory-form-actions">
            <button type="submit" disabled={saving}>
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Record"
                  : "Add Record"}
            </button>

            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
            >
              Clear Form
            </button>
          </div>
        </form>
      </section>

      <section className="inventory-panel">
        <h2>
          {isTL ? "Available Inventory Records" : "Inventory Records"}
        </h2>

        <div className="inventory-type-tabs">
          <button
            type="button"
            className={organizationType === "Banking" ? "active" : ""}
            onClick={() => {
              setOrganizationType("Banking");
              setSelectedOrganization("All");
              setForm((previous) => ({ ...previous, clientId: "" }));
            }}
          >
            Banking
          </button>

          <button
            type="button"
            className={organizationType === "NBFC" ? "active" : ""}
            onClick={() => {
              setOrganizationType("NBFC");
              setSelectedOrganization("All");
              setForm((previous) => ({ ...previous, clientId: "" }));
            }}
          >
            NBFC
          </button>
        </div>

        <div className="inventory-summary">
          <div>
            <span>Records</span>
            <strong>{totalForType}</strong>
          </div>

          <div>
            <span>Filtered results</span>
            <strong>{filteredRecords.length}</strong>
          </div>

          <div>
            <span>Records with files</span>
            <strong>{recordsWithFiles}</strong>
          </div>
        </div>

        <div className="inventory-organization-section">
          <div className="inventory-organization-heading">
            <div>
              <h3>Organizations</h3>
              <p>Select an organization to view its inventory records.</p>
            </div>

            <span>{ALL_ORGANIZATIONS.length} organizations</span>
          </div>

          <div className="inventory-organization-grid">
            {ALL_ORGANIZATIONS.map((name) => {
              const type = ORGANIZATION_TYPES[name];

              const isActive =
                organizationType === type &&
                selectedOrganization === name;

              return (
                <button
                  key={name}
                  type="button"
                  className={`inventory-organization-card ${
                    isActive ? "active" : ""
                  }`}
                  aria-pressed={isActive}
                  onClick={() => selectOrganization(name)}
                >
                  <OrganizationLogo
                    name={name}
                    size="large"
                    className="inventory-org-logo"
                  />

                  <span className="inventory-organization-card-name">
                    {name}
                  </span>

                  <span className="inventory-organization-card-type">
                    {type}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedOrganization !== "All" && (
            <button
              type="button"
              className="inventory-show-all-button"
              onClick={() => setSelectedOrganization("All")}
            >
              Show all {organizationType} records
            </button>
          )}
        </div>

        <div className="inventory-filters">
          <label>
            Organization
            <select
              value={selectedOrganization}
              onChange={(event) =>
                setSelectedOrganization(event.target.value)
              }
            >
              {availableOrganizations.map((organization) => (
                <option key={organization} value={organization}>
                  {organization}
                </option>
              ))}
            </select>
          </label>

          <label>
            Category
            <select
              value={filterCategory}
              onChange={(event) => setFilterCategory(event.target.value)}
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label>
            Month
            <select
              value={filterMonth}
              onChange={(event) => setFilterMonth(event.target.value)}
            >
              <option value="All">All Months</option>
              {MONTHS.map((month, index) => (
                <option key={month} value={String(index + 1)}>
                  {month}
                </option>
              ))}
            </select>
          </label>

          <label>
            Year
            <select
              value={filterYear}
              onChange={(event) => setFilterYear(event.target.value)}
            >
              <option value="All">All Years</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>

          <label>
            Workflow Stage
            <select
              value={filterStage}
              onChange={(event) => setFilterStage(event.target.value)}
            >
              <option value="All">All Stages</option>
              {WORKFLOW_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </label>

          <label>
            Status
            <select
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              <option value="All">All Statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>

          <label>
            Search
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search code, title, client..."
            />
          </label>

          <button type="button" onClick={clearFilters}>
            Clear Filters
          </button>
        </div>

        <div className="inventory-record-count">
          Showing {filteredRecords.length} of {totalForType} records
        </div>

        {loading ? (
          <p>Loading inventory...</p>
        ) : filteredRecords.length === 0 ? (
          <div className="inventory-empty-state">
            No inventory records match your filters.
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Created</th>
                  <th>Organization</th>
                  <th>Document Code</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Document Period</th>
                  <th>Workflow Stage</th>
                  <th>Status</th>
                  <th>File</th>
                  {isTL && <th>Upload Document</th>}
                  {!isTL && <th>Actions</th>}
                </tr>
              </thead>

              <tbody>
                {filteredRecords.map((record) => {
                  const createdDate = getCreatedDate(record);

                  const hasFile = Boolean(
                    record.fileName && record.filePath
                  );

                  const month = getRecordMonth(record);
                  const year = getRecordYear(record);

                  const period =
                    month && year
                      ? `${MONTHS[month - 1]} ${year}`
                      : "—";

                  const clientName = getClientName(record, clients);

                  return (
                    <tr key={record._id}>
                      <td>
                        {createdDate
                          ? createdDate.toLocaleDateString("en-IN")
                          : "—"}
                      </td>

                      <td>
                        <div className="inventory-organization-cell">
                          <OrganizationLogo
                            name={clientName}
                            size="small"
                          />
                          <span>{clientName}</span>
                        </div>
                      </td>

                      <td>{record.documentCode || "—"}</td>

                      <td>
                        <strong>{record.title || "—"}</strong>
                        {record.notes && (
                          <div className="inventory-notes">
                            {record.notes}
                          </div>
                        )}
                      </td>

                      <td>{record.category || "—"}</td>
                      <td>{period}</td>
                      <td>{record.workflowStage || "—"}</td>

                      <td>
                        <span
                          className={`inventory-status inventory-status-${String(
                            record.status || "Pending"
                          )
                            .toLowerCase()
                            .replace(/\s+/g, "-")}`}
                        >
                          {record.status || "Pending"}
                        </span>
                      </td>

                      <td>
                        {hasFile ? (
                          <button
                            type="button"
                            className="inventory-link-button"
                            onClick={() => void handleDownload(record)}
                          >
                            Download
                          </button>
                        ) : (
                          "No file"
                        )}
                      </td>

                      {isTL && (
                        <td>
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                            aria-label={`Choose document for ${
                              record.title ||
                              record.documentCode ||
                              "record"
                            }`}
                            onChange={(event) =>
                              setUploadFiles((previous) => ({
                                ...previous,
                                [record._id]:
                                  event.target.files?.[0] || null,
                              }))
                            }
                          />

                          <button
                            type="button"
                            disabled={
                              uploadingId === record._id ||
                              !uploadFiles[record._id]
                            }
                            onClick={() =>
                              void uploadFile(
                                record._id,
                                uploadFiles[record._id]
                              )
                            }
                          >
                            {uploadingId === record._id
                              ? "Uploading..."
                              : "Upload"}
                          </button>
                        </td>
                      )}

                      {!isTL && (
                        <td>
                          <div className="inventory-row-actions">
                            <button
                              type="button"
                              onClick={() => startEdit(record)}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className="inventory-delete-button"
                              onClick={() => void handleDelete(record)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}