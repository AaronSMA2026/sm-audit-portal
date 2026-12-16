
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import "./AuditChecklist.css";

const API_BASE_URL = "http://localhost:5000/api/audit-checklist";
const EMPTY_ITEMS = [];

function getToken() {
  return (
    localStorage.getItem("sm_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("accessToken") ||
    ""
  );
}

async function readResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  let data;

  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null
        ? data.message || data.error
        : data;

    throw new Error(
      message || `Request failed with status ${response.status}.`
    );
  }

  return data;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatFileSize(bytes) {
  if (!Number.isFinite(Number(bytes)) || Number(bytes) <= 0) {
    return "";
  }

  const size = Number(bytes);

  if (size < 1024) return `${size} B`;

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getChecklist(data) {
  return data?.checklist || data?.data || data?.record || null;
}

function getFriendlyError(error) {
  if (
    error?.message === "Failed to fetch" ||
    error instanceof TypeError
  ) {
    return (
      "Cannot connect to the backend. Check that your server " +
      "is running at http://localhost:5000."
    );
  }

  return error?.message || "Something went wrong. Please try again.";
}

export default function AuditChecklist() {
  const [institutions, setInstitutions] = useState([]);
  const [institutionId, setInstitutionId] = useState("");
  const [checklist, setChecklist] = useState(null);

  const [loadingInstitutions, setLoadingInstitutions] = useState(true);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const [showInstitutionForm, setShowInstitutionForm] = useState(false);
  const [institutionName, setInstitutionName] = useState("");
  const [institutionType, setInstitutionType] = useState("Bank");

  const [viewingItem, setViewingItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);

  const [editForm, setEditForm] = useState({
    documentName: "",
    category: "General",
    description: "",
  });

  const [uploadingItemId, setUploadingItemId] = useState("");
  const [historyItem, setHistoryItem] = useState(null);

  const request = useCallback(async (url, options = {}) => {
    const token = getToken();

    if (!token) {
      throw new Error("Authentication required. Please log in again.");
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      ...(options.body instanceof FormData
        ? {}
        : options.body
          ? { "Content-Type": "application/json" }
          : {}),
      ...options.headers,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    return readResponse(response);
  }, []);

  const loadInstitutions = useCallback(async () => {
    const data = await request(`${API_BASE_URL}/institutions`);

    return Array.isArray(data?.institutions)
      ? data.institutions
      : Array.isArray(data?.data)
        ? data.data
        : [];
  }, [request]);

  const loadChecklist = useCallback(
    async (id) => {
      if (!id) return null;

      const data = await request(
        `${API_BASE_URL}/institutions/${encodeURIComponent(id)}`
      );

      return getChecklist(data);
    },
    [request]
  );

  const refreshPage = useCallback(async () => {
    setError("");
    setMessage("");
    setLoadingInstitutions(true);

    try {
      const list = await loadInstitutions();
      setInstitutions(list);

      const selectedStillExists = list.some(
        (item) => String(item._id) === String(institutionId)
      );

      const nextId = selectedStillExists
        ? institutionId
        : list[0]?._id || "";

      setInstitutionId(nextId);

      if (nextId) {
        setLoadingChecklist(true);

        try {
          setChecklist(await loadChecklist(nextId));
        } finally {
          setLoadingChecklist(false);
        }
      } else {
        setChecklist(null);
      }
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setLoadingInstitutions(false);
    }
  }, [institutionId, loadInstitutions, loadChecklist]);

  useEffect(() => {
    let cancelled = false;

    async function fetchInstitutions() {
      setLoadingInstitutions(true);
      setError("");

      try {
        const list = await loadInstitutions();

        if (cancelled) return;

        setInstitutions(list);

        setInstitutionId((currentId) => {
          const exists = list.some(
            (item) => String(item._id) === String(currentId)
          );

          return exists ? currentId : list[0]?._id || "";
        });
      } catch (err) {
        if (!cancelled) setError(getFriendlyError(err));
      } finally {
        if (!cancelled) setLoadingInstitutions(false);
      }
    }

    void fetchInstitutions();

    return () => {
      cancelled = true;
    };
  }, [loadInstitutions]);

  useEffect(() => {
    let cancelled = false;

    async function fetchChecklist() {
      if (!institutionId) {
        setChecklist(null);
        return;
      }

      setLoadingChecklist(true);
      setError("");

      try {
        const data = await loadChecklist(institutionId);

        if (!cancelled) setChecklist(data);
      } catch (err) {
        if (!cancelled) {
          setChecklist(null);
          setError(getFriendlyError(err));
        }
      } finally {
        if (!cancelled) setLoadingChecklist(false);
      }
    }

    void fetchChecklist();

    return () => {
      cancelled = true;
    };
  }, [institutionId, loadChecklist]);

  const items = checklist?.items ?? EMPTY_ITEMS;

  const categories = useMemo(
    () =>
      [
        ...new Set(
          items
            .map((item) => item.category || "General")
            .filter(Boolean)
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [items]
  );

  const filteredItems = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch =
        !searchText ||
        String(item.itemNumber ?? "").includes(searchText) ||
        (item.documentName || "").toLowerCase().includes(searchText) ||
        (item.description || "").toLowerCase().includes(searchText) ||
        (item.category || "").toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "All" || item.status === statusFilter;

      const matchesCategory =
        categoryFilter === "All" ||
        (item.category || "General") === categoryFilter;

      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [items, search, statusFilter, categoryFilter]);

  const uploadedCount = useMemo(
    () =>
      items.filter(
        (item) => item.status === "Uploaded" && item.currentFile
      ).length,
    [items]
  );

  const pendingCount = items.length - uploadedCount;

  const progress = items.length
    ? Math.round((uploadedCount / items.length) * 100)
    : 0;

  function clearAlerts() {
    setError("");
    setMessage("");
  }

  function openView(item) {
    setViewingItem(item);
    setEditingItem(null);
    setHistoryItem(null);
    clearAlerts();
  }

  function openEdit(item) {
    setEditingItem(item);
    setViewingItem(null);

    setEditForm({
      documentName: item.documentName || "",
      category: item.category || "General",
      description: item.description || "",
    });

    clearAlerts();
  }

  async function handleCreateInstitution(event) {
    event.preventDefault();

    const cleanName = institutionName.trim();

    if (!cleanName) {
      setError("Enter a Financial Institution name.");
      return;
    }

    setSaving(true);
    clearAlerts();

    try {
      const data = await request(`${API_BASE_URL}/institutions`, {
        method: "POST",
        body: JSON.stringify({
          institutionName: cleanName,
          institutionType,
        }),
      });

      const created = getChecklist(data);
      const list = await loadInstitutions();

      setInstitutions(list);

      if (created?._id) {
        setInstitutionId(created._id);
        setChecklist(created);
      } else {
        const match = list.find(
          (item) =>
            item.institutionName === cleanName &&
            item.institutionType === institutionType
        );

        setInstitutionId(match?._id || "");
      }

      setInstitutionName("");
      setInstitutionType("Bank");
      setShowInstitutionForm(false);
      setMessage(
        data?.message || "Financial Institution created successfully."
      );
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteInstitution() {
    if (!checklist?._id) {
      setError("Select a Financial Institution first.");
      return;
    }

    const name = checklist.institutionName || "this Financial Institution";

    const confirmed = window.confirm(
      `Delete "${name}" and its entire audit checklist? ` +
        "This action cannot be undone."
    );

    if (!confirmed) return;

    setSaving(true);
    clearAlerts();

    try {
      const data = await request(
        `${API_BASE_URL}/institutions/${encodeURIComponent(checklist._id)}`,
        { method: "DELETE" }
      );

      const list = await loadInstitutions();

      setInstitutions(list);
      setChecklist(null);
      setInstitutionId(list[0]?._id || "");
      setViewingItem(null);
      setHistoryItem(null);
      setEditingItem(null);

      setMessage(data?.message || `${name} deleted successfully.`);
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveItem(event) {
    event.preventDefault();

    if (!checklist?._id || !editingItem?._id) return;

    setSaving(true);
    clearAlerts();

    try {
      const data = await request(
        `${API_BASE_URL}/institutions/${encodeURIComponent(checklist._id)}` +
          `/items/${encodeURIComponent(editingItem._id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(editForm),
        }
      );

      const updatedChecklist = getChecklist(data);

      if (updatedChecklist) {
        setChecklist(updatedChecklist);
      } else {
        setChecklist(await loadChecklist(checklist._id));
      }

      setEditingItem(null);
      setMessage("Checklist requirement updated successfully.");
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(item, event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file || !checklist?._id) return;

    const allowedExtensions = [
      ".pdf", ".doc", ".docx", ".xls", ".xlsx",
      ".png", ".jpg", ".jpeg", ".txt",
    ];

    const extension = file.name
      .slice(file.name.lastIndexOf("."))
      .toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      setError(
        "Unsupported file type. Use PDF, DOC, DOCX, XLS, XLSX, PNG, JPG, JPEG, or TXT."
      );
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setError("File is too large. Maximum size is 15 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setUploadingItemId(item._id);
    clearAlerts();

    try {
      const data = await request(
        `${API_BASE_URL}/institutions/${encodeURIComponent(checklist._id)}` +
          `/items/${encodeURIComponent(item._id)}/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      const updatedChecklist = getChecklist(data);
      const refreshed = updatedChecklist ||
        await loadChecklist(checklist._id);

      setChecklist(refreshed);

      setViewingItem((current) =>
        current?._id === item._id
          ? refreshed?.items?.find(
              (updated) => updated._id === item._id
            ) || current
          : current
      );

      setMessage(`"${file.name}" uploaded successfully.`);
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setUploadingItemId("");
    }
  }

  async function downloadFile(item, versionId = "") {
    if (!checklist?._id || !item?._id) return;

    clearAlerts();

    try {
      const token = getToken();

      if (!token) {
        throw new Error("Authentication required. Please log in again.");
      }

      const params = versionId
        ? `?version=${encodeURIComponent(versionId)}`
        : "";

      const response = await fetch(
        `${API_BASE_URL}/institutions/${encodeURIComponent(checklist._id)}` +
          `/items/${encodeURIComponent(item._id)}/file${params}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        await readResponse(response);
        throw new Error("Unable to download the document.");
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      const version = versionId
        ? item.fileHistory?.find(
            (entry) => String(entry._id) === String(versionId)
          )
        : item.currentFile;

      link.href = objectUrl;
      link.download =
        version?.originalName || item.currentFile?.originalName ||
        item.documentName || "document";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      setError(getFriendlyError(err));
    }
  }

  async function viewFile(item) {
    if (!checklist?._id || !item?._id || !item.currentFile) {
      openView(item);
      return;
    }

    const fileName =
      item.currentFile.originalName || item.documentName || "document";
    const extension = fileName.split(".").pop().toLowerCase();

    const mimeTypes = {
      pdf: "application/pdf",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      gif: "image/gif",
      webp: "image/webp",
      txt: "text/plain",
    };

    // Browsers do not reliably preview Word or Excel files.
    if (!mimeTypes[extension]) {
      await downloadFile(item);
      return;
    }

    // Open the tab directly from the click to avoid popup blockers.
    const newTab = window.open("about:blank", "_blank");

    if (!newTab) {
      setError("Allow pop-ups for this site, then click the Eye button again.");
      return;
    }

    setError("");
    setMessage("");

    try {
      const token = getToken();

      if (!token) {
        throw new Error("Authentication required. Please log in again.");
      }

      const response = await fetch(
        `${API_BASE_URL}/institutions/${encodeURIComponent(checklist._id)}` +
          `/items/${encodeURIComponent(item._id)}/file`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        let messageText = "Unable to open the uploaded document.";

        if (contentType.includes("application/json")) {
          const result = await response.json();
          messageText = result.message || result.error || messageText;
        }

        throw new Error(messageText);
      }

      const blob = await response.blob();

      const viewableBlob = new Blob([blob], {
        type: mimeTypes[extension],
      });

      const objectUrl = URL.createObjectURL(viewableBlob);
      newTab.location.href = objectUrl;

      // Keep the URL alive while the browser reads the document.
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (err) {
      newTab.close();
      setError(getFriendlyError(err));
    }
  }

  return (
    <div className="audit-checklist-page">
      <div className="audit-checklist-page-header">
        <div className="audit-checklist-heading">
          <div className="audit-checklist-heading-icon">
            <FileText size={24} />
          </div>

          <div>
            <h1>Audit Checklist</h1>
            <p>
              Manage audit requirements and supporting documents for each
              Financial Institution.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="audit-checklist-primary-button"
          onClick={() => {
            setShowInstitutionForm((current) => !current);
            clearAlerts();
          }}
        >
          {showInstitutionForm ? <X size={16} /> : <Plus size={17} />}
          {showInstitutionForm
            ? "Close Form"
            : "Add Financial Institution"}
        </button>
      </div>

      {error && (
        <div className="audit-checklist-alert audit-checklist-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {message && (
        <div className="audit-checklist-alert audit-checklist-alert-success">
          <CheckCircle2 size={18} />
          <span>{message}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setMessage("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {showInstitutionForm && (
        <section className="audit-checklist-create-card">
          <div className="audit-checklist-section-heading">
            <div className="audit-checklist-section-icon">
              <Building2 size={21} />
            </div>
            <div>
              <h2>Add Financial Institution</h2>
              <p>Create a separate checklist for a Bank or NBFC.</p>
            </div>
          </div>

          <form onSubmit={handleCreateInstitution}>
            <div className="audit-checklist-form-grid">
              <label className="audit-checklist-field">
                <span>Financial Institution Name *</span>
                <input
                  type="text"
                  value={institutionName}
                  onChange={(event) => setInstitutionName(event.target.value)}
                  placeholder="Enter institution name"
                  maxLength={150}
                  required
                />
              </label>

              <label className="audit-checklist-field">
                <span>Institution Type *</span>
                <select
                  value={institutionType}
                  onChange={(event) => setInstitutionType(event.target.value)}
                  required
                >
                  <option value="Bank">Bank</option>
                  <option value="NBFC">NBFC</option>
                </select>
              </label>
            </div>

            <div className="audit-checklist-form-actions">
              <button
                type="button"
                className="audit-checklist-secondary-button"
                onClick={() => setShowInstitutionForm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="audit-checklist-primary-button"
                disabled={saving}
              >
                {saving ? (
                  <RefreshCw size={15} className="audit-checklist-spinning" />
                ) : (
                  <Plus size={16} />
                )}
                {saving ? "Creating..." : "Create Checklist"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="audit-checklist-selector-card">
        <div className="audit-checklist-selector-label">
          <div className="audit-checklist-section-icon">
            <Building2 size={21} />
          </div>
          <div>
            <h2>Financial Institution</h2>
            <p>Select the institution whose checklist you want to manage.</p>
          </div>
        </div>

        <div className="audit-checklist-selector-controls">
          <select
            aria-label="Select Financial Institution"
            value={institutionId}
            onChange={(event) => {
              setInstitutionId(event.target.value);
              setViewingItem(null);
              setEditingItem(null);
              setHistoryItem(null);
              clearAlerts();
            }}
            disabled={loadingInstitutions || institutions.length === 0}
          >
            <option value="">Select Financial Institution</option>
            {institutions.map((institution) => (
              <option key={institution._id} value={institution._id}>
                {institution.institutionName} ({institution.institutionType})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="audit-checklist-secondary-button"
            onClick={() => void refreshPage()}
            disabled={loadingInstitutions || loadingChecklist || saving}
          >
            <RefreshCw
              size={15}
              className={
                loadingInstitutions || loadingChecklist
                  ? "audit-checklist-spinning"
                  : ""
              }
            />
            Refresh
          </button>

          <button
            type="button"
            className="audit-checklist-delete-button"
            onClick={() => void handleDeleteInstitution()}
            disabled={!checklist?._id || saving || loadingChecklist}
          >
            <Trash2 size={15} />
            Delete Financial Institution
          </button>
        </div>
      </section>

      {loadingInstitutions || loadingChecklist ? (
        <div className="audit-checklist-empty-state">
          <div className="audit-checklist-empty-icon">
            <RefreshCw size={27} className="audit-checklist-spinning" />
          </div>
          <h2>Loading checklist</h2>
          <p>Please wait while your Financial Institution data loads.</p>
        </div>
      ) : !institutionId || !checklist ? (
        <div className="audit-checklist-empty-state">
          <div className="audit-checklist-empty-icon">
            <Building2 size={29} />
          </div>
          <h2>No Financial Institutions yet</h2>
          <p>
            Add a Bank or NBFC to create its audit checklist and start
            uploading documents.
          </p>
          <button
            type="button"
            className="audit-checklist-primary-button"
            onClick={() => setShowInstitutionForm(true)}
          >
            <Plus size={16} />
            Add Financial Institution
          </button>
        </div>
      ) : (
        <>
          <div className="audit-checklist-summary-grid">
            <div className="audit-checklist-summary-card">
              <div className="audit-checklist-summary-icon summary-icon-blue">
                <Building2 size={21} />
              </div>
              <div>
                <span>Financial Institution</span>
                <strong className="audit-checklist-type-value">
                  {checklist.institutionType}
                </strong>
              </div>
            </div>

            <div className="audit-checklist-summary-card">
              <div className="audit-checklist-summary-icon summary-icon-purple">
                <FileText size={21} />
              </div>
              <div>
                <span>Total Requirements</span>
                <strong>{items.length}</strong>
              </div>
            </div>

            <div className="audit-checklist-summary-card">
              <div className="audit-checklist-summary-icon summary-icon-green">
                <CheckCircle2 size={21} />
              </div>
              <div>
                <span>Uploaded</span>
                <strong>{uploadedCount}</strong>
              </div>
            </div>

            <div className="audit-checklist-summary-card">
              <div className="audit-checklist-summary-icon summary-icon-orange">
                <Clock size={21} />
              </div>
              <div>
                <span>Pending</span>
                <strong>{pendingCount}</strong>
              </div>
            </div>
          </div>

          <section className="audit-checklist-progress-card">
            <div className="audit-checklist-progress-top">
              <div>
                <h2>Checklist Completion</h2>
                <p>
                  {uploadedCount} of {items.length} requirements uploaded
                </p>
              </div>
              <strong>{progress}%</strong>
            </div>

            <div
              className="audit-checklist-progress-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Checklist completion"
            >
              <div
                className="audit-checklist-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>

            <p className="audit-checklist-progress-caption">
              Upload the required supporting documents to complete the
              checklist.
            </p>
          </section>

          <section className="audit-checklist-table-card">
            <div className="audit-checklist-table-heading">
              <div>
                <h2>Audit Requirements</h2>
                <p>
                  {checklist.institutionName} · {checklist.institutionType}
                </p>
              </div>
              <span className="audit-checklist-count-pill">
                {filteredItems.length} of {items.length} requirements
              </span>
            </div>

            <div className="audit-checklist-filters">
              <div className="audit-checklist-search">
                <Search size={17} />
                <input
                  type="search"
                  placeholder="Search requirements or categories..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="All">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Uploaded">Uploaded</option>
              </select>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="All">All categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            {filteredItems.length === 0 ? (
              <div className="audit-checklist-no-results">
                <Search size={25} />
                <strong>No matching requirements</strong>
                <span>Try changing your search text or filters.</span>
              </div>
            ) : (
              <div className="audit-checklist-table-wrapper">
                <table className="audit-checklist-table">
                  <thead>
                    <tr>
                      <th className="audit-checklist-number-column">No.</th>
                      <th>Requirement</th>
                      <th>Status</th>
                      <th>Uploaded Date</th>
                      <th>Document</th>
                      <th className="audit-checklist-actions-column">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredItems.map((item, index) => {
                      const isUploading = uploadingItemId === item._id;
                      const historyCount = Array.isArray(item.fileHistory)
                        ? item.fileHistory.length
                        : 0;

                      return (
                        <tr key={item._id || `${item.itemNumber}-${index}`}>
                          <td className="audit-checklist-number-cell">
                            {item.itemNumber ?? index + 1}
                          </td>

                          <td>
                            <div className="audit-checklist-requirement">
                              <strong>{item.documentName}</strong>
                              <span className="audit-checklist-category">
                                {item.category || "General"}
                              </span>
                              {item.description && <p>{item.description}</p>}
                            </div>
                          </td>

                          <td>
                            {item.status === "Uploaded" && item.currentFile ? (
                              <span className="audit-checklist-status audit-checklist-status-uploaded">
                                <CheckCircle2 size={13} />
                                Uploaded
                              </span>
                            ) : (
                              <span className="audit-checklist-status audit-checklist-status-pending">
                                <Clock size={13} />
                                Pending
                              </span>
                            )}
                          </td>

                          <td className="audit-checklist-date-cell">
                            {item.currentFile
                              ? formatDate(
                                  item.uploadedDate ||
                                    item.currentFile.uploadedAt
                                )
                              : "—"}
                          </td>

                          <td>
                            {item.currentFile ? (
                              <button
                                type="button"
                                className="audit-checklist-file-link"
                                title={`View ${item.currentFile.originalName}`}
                                onClick={() => void viewFile(item)}
                              >
                                <Eye size={15} />
                                <span>{item.currentFile.originalName}</span>
                              </button>
                            ) : (
                              <span className="audit-checklist-no-file">
                                No document
                              </span>
                            )}
                          </td>

                          <td>
                            <div className="audit-checklist-row-actions">
                              <button
                                type="button"
                                className="audit-checklist-icon-button audit-checklist-view-action"
                                title={
                                  item.currentFile
                                    ? "View uploaded document"
                                    : "View requirement details"
                                }
                                aria-label={`View ${item.documentName}`}
                                onClick={() => {
                                  if (item.currentFile) {
                                    void viewFile(item);
                                  } else {
                                    openView(item);
                                  }
                                }}
                              >
                                <Eye size={16} />
                              </button>

                              <label
                                className={
                                  "audit-checklist-icon-button " +
                                  "audit-checklist-upload-action " +
                                  (isUploading ? "is-disabled" : "")
                                }
                                title={
                                  item.currentFile
                                    ? "Replace document"
                                    : "Upload document"
                                }
                              >
                                {isUploading ? (
                                  <RefreshCw
                                    size={16}
                                    className="audit-checklist-spinning"
                                  />
                                ) : (
                                  <Upload size={16} />
                                )}
                                <input
                                  type="file"
                                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt"
                                  disabled={isUploading || saving}
                                  onChange={(event) =>
                                    void handleUpload(item, event)
                                  }
                                />
                              </label>

                              <button
                                type="button"
                                className="audit-checklist-icon-button"
                                title="Edit requirement"
                                onClick={() => openEdit(item)}
                                disabled={saving || isUploading}
                              >
                                <Pencil size={15} />
                              </button>

                              <button
                                type="button"
                                className="audit-checklist-icon-button"
                                title="View file history"
                                onClick={() => {
                                  setHistoryItem(item);
                                  setViewingItem(null);
                                  setEditingItem(null);
                                }}
                                disabled={!item.currentFile && historyCount === 0}
                              >
                                <History size={16} />
                                {historyCount > 0 && (
                                  <span className="audit-checklist-history-count">
                                    {historyCount}
                                  </span>
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="audit-checklist-table-footer">
              <span>
                Showing {filteredItems.length} of {items.length} requirements
              </span>
              <span>
                Uploaded: {uploadedCount} · Pending: {pendingCount}
              </span>
            </div>
          </section>
        </>
      )}

      {viewingItem && (
        <div
          className="audit-checklist-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewingItem(null);
          }}
        >
          <section
            className="audit-checklist-modal audit-checklist-view-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-checklist-view-title"
          >
            <div className="audit-checklist-modal-header">
              <div>
                <h2 id="audit-checklist-view-title">Requirement Details</h2>
                <p>View audit checklist information.</p>
              </div>
              <button
                type="button"
                className="audit-checklist-modal-close"
                aria-label="Close view"
                onClick={() => setViewingItem(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="audit-checklist-modal-body">
              <div className="audit-checklist-view-detail">
                <span>Requirement No.</span>
                <strong>{viewingItem.itemNumber ?? "—"}</strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Requirement Name</span>
                <strong>{viewingItem.documentName || "—"}</strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Financial Institution</span>
                <strong>{checklist?.institutionName || "—"}</strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Institution Type</span>
                <strong>{checklist?.institutionType || "—"}</strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Category</span>
                <strong>{viewingItem.category || "General"}</strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Description</span>
                <p>{viewingItem.description || "No description provided."}</p>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Status</span>
                <strong>
                  {viewingItem.currentFile &&
                  viewingItem.status === "Uploaded"
                    ? "Uploaded"
                    : "Pending"}
                </strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Uploaded Date</span>
                <strong>
                  {viewingItem.currentFile
                    ? formatDate(
                        viewingItem.uploadedDate ||
                          viewingItem.currentFile.uploadedAt
                      )
                    : "—"}
                </strong>
              </div>

              <div className="audit-checklist-view-detail">
                <span>Current Document</span>
                {viewingItem.currentFile ? (
                  <button
                    type="button"
                    className="audit-checklist-file-link"
                    onClick={() => void viewFile(viewingItem)}
                  >
                    <Eye size={15} />
                    <span>{viewingItem.currentFile.originalName}</span>
                  </button>
                ) : (
                  <p>No document uploaded yet.</p>
                )}

                {viewingItem.currentFile?.size ? (
                  <small>
                    File size: {formatFileSize(viewingItem.currentFile.size)}
                  </small>
                ) : null}
              </div>

              <div className="audit-checklist-view-detail">
                <span>Previous Versions</span>
                <strong>
                  {Array.isArray(viewingItem.fileHistory)
                    ? viewingItem.fileHistory.length
                    : 0}
                </strong>
              </div>
            </div>

            <div className="audit-checklist-modal-footer">
              {viewingItem.currentFile && (
                <button
                  type="button"
                  className="audit-checklist-secondary-button"
                  onClick={() => {
                    setHistoryItem(viewingItem);
                    setViewingItem(null);
                  }}
                >
                  <History size={15} />
                  View History
                </button>
              )}
              <button
                type="button"
                className="audit-checklist-secondary-button"
                onClick={() => setViewingItem(null)}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {editingItem && (
        <div
          className="audit-checklist-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setEditingItem(null);
            }
          }}
        >
          <section
            className="audit-checklist-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-checklist-edit-title"
          >
            <div className="audit-checklist-modal-header">
              <div>
                <h2 id="audit-checklist-edit-title">Edit Requirement</h2>
                <p>Update the requirement details.</p>
              </div>
              <button
                type="button"
                className="audit-checklist-modal-close"
                aria-label="Close edit dialog"
                onClick={() => setEditingItem(null)}
                disabled={saving}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveItem}>
              <div className="audit-checklist-modal-body">
                <label className="audit-checklist-field">
                  <span>Requirement Name *</span>
                  <input
                    type="text"
                    value={editForm.documentName}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        documentName: event.target.value,
                      }))
                    }
                    maxLength={300}
                    required
                  />
                </label>

                <label className="audit-checklist-field">
                  <span>Category</span>
                  <input
                    type="text"
                    value={editForm.category}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        category: event.target.value,
                      }))
                    }
                    maxLength={100}
                    placeholder="General"
                  />
                </label>

                <label className="audit-checklist-field">
                  <span>Description</span>
                  <textarea
                    value={editForm.description}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    maxLength={1000}
                    rows={3}
                    placeholder="Enter requirement details"
                  />
                </label>
              </div>

              <div className="audit-checklist-modal-footer">
                <button
                  type="button"
                  className="audit-checklist-secondary-button"
                  onClick={() => setEditingItem(null)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="audit-checklist-primary-button"
                  disabled={saving}
                >
                  {saving ? (
                    <RefreshCw
                      size={15}
                      className="audit-checklist-spinning"
                    />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {historyItem && (
        <div
          className="audit-checklist-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setHistoryItem(null);
            }
          }}
        >
          <section
            className="audit-checklist-modal audit-checklist-history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-checklist-history-title"
          >
            <div className="audit-checklist-modal-header">
              <div>
                <h2 id="audit-checklist-history-title">Document History</h2>
                <p>{historyItem.documentName}</p>
              </div>
              <button
                type="button"
                className="audit-checklist-modal-close"
                aria-label="Close history"
                onClick={() => setHistoryItem(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="audit-checklist-modal-body">
              {historyItem.currentFile && (
                <div className="audit-checklist-version-card audit-checklist-current-version">
                  <div className="audit-checklist-version-icon">
                    <FileText size={21} />
                  </div>
                  <div className="audit-checklist-version-details">
                    <strong>{historyItem.currentFile.originalName}</strong>
                    <span>
                      Current version · Uploaded{" "}
                      {formatDate(historyItem.currentFile.uploadedAt)}
                    </span>
                    <span>
                      {formatFileSize(historyItem.currentFile.size)}
                      {historyItem.currentFile.uploadedBy
                        ? ` · ${historyItem.currentFile.uploadedBy}`
                        : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="audit-checklist-icon-button"
                    title="View current version"
                    onClick={() => void viewFile(historyItem)}
                  >
                    <Eye size={16} />
                  </button>
                </div>
              )}

              {(historyItem.fileHistory || [])
                .slice()
                .reverse()
                .map((version, index) => (
                  <div
                    className="audit-checklist-version-card"
                    key={version._id || `${version.storedName}-${index}`}
                  >
                    <div className="audit-checklist-version-icon">
                      <History size={21} />
                    </div>
                    <div className="audit-checklist-version-details">
                      <strong>{version.originalName}</strong>
                      <span>
                        Previous version · Uploaded{" "}
                        {formatDate(version.uploadedAt)}
                      </span>
                      <span>
                        {formatFileSize(version.size)}
                        {version.uploadedBy
                          ? ` · ${version.uploadedBy}`
                          : ""}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="audit-checklist-icon-button"
                      title="Download previous version"
                      onClick={() =>
                        void downloadFile(historyItem, version._id)
                      }
                    >
                      <Download size={16} />
                    </button>
                  </div>
                ))}

              {!historyItem.currentFile &&
                !(historyItem.fileHistory || []).length && (
                  <div className="audit-checklist-no-results">
                    <History size={25} />
                    <strong>No document history</strong>
                    <span>
                      Upload a document to start keeping file versions.
                    </span>
                  </div>
                )}
            </div>

            <div className="audit-checklist-modal-footer">
              <button
                type="button"
                className="audit-checklist-secondary-button"
                onClick={() => setHistoryItem(null)}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
