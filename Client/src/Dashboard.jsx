
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  ClipboardCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  RefreshCw,
  ArrowUpRight,
  CalendarDays,
  Activity,
} from "lucide-react";
import "./Dashboard.css";

const API_BASE_URL = "http://localhost:5000/api";

function getArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.clients)) return data.clients;
  if (Array.isArray(data?.audits)) return data.audits;
  if (Array.isArray(data?.inventory)) return data.inventory;
  if (Array.isArray(data?.documents)) return data.documents;
  if (Array.isArray(data?.records)) return data.records;
  return [];
}

async function fetchArray(endpoint) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`);

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Invalid response from ${endpoint}`);
  }

  if (!response.ok) {
    throw new Error(
      data?.message || `Request failed: ${endpoint} (${response.status})`
    );
  }

  return getArray(data);
}

function getId(item) {
  return item?._id || item?.id || "";
}

function getClientName(client) {
  return (
    client?.companyName ||
    client?.clientName ||
    client?.name ||
    client?.businessName ||
    "Unnamed client"
  );
}

function getAuditStatus(audit) {
  const status = String(audit?.status || "Planned")
    .trim()
    .toLowerCase();

  if (status.includes("complete")) return "Completed";
  if (status.includes("progress") || status.includes("ongoing")) {
    return "In Progress";
  }
  if (status.includes("overdue")) return "Overdue";

  const dueDate = audit?.dueDate || audit?.endDate;
  if (dueDate && !status.includes("complete")) {
    const due = new Date(dueDate);
    if (!Number.isNaN(due.getTime())) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      due.setHours(0, 0, 0, 0);

      if (due < today) return "Overdue";
    }
  }

  return "Planned";
}

function getAuditTitle(audit) {
  return (
    audit?.auditCode ||
    audit?.title ||
    audit?.auditName ||
    audit?.auditType ||
    "Audit"
  );
}

function getAuditClient(audit, clients) {
  const clientValue = audit?.client;
  const clientId =
    typeof clientValue === "object"
      ? getId(clientValue)
      : clientValue || audit?.clientId;

  const found = clients.find(
    (client) => String(getId(client)) === String(clientId)
  );

  if (found) return getClientName(found);

  if (typeof clientValue === "object" && clientValue) {
    return getClientName(clientValue);
  }

  return audit?.clientName || "Client not specified";
}

function formatDate(value) {
  if (!value) return "Not set";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not set";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getDateValue(audit) {
  return audit?.dueDate || audit?.endDate || audit?.startDate || "";
}

export default function Dashboard() {
  const [clients, setClients] = useState([]);
  const [audits, setAudits] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      // Clients and audits are required. Inventory is optional.
      const [clientData, auditData, inventoryResult] =
        await Promise.all([
          fetchArray("/clients"),
          fetchArray("/audits"),
          fetchArray("/inventory").then(
            (data) => ({ data, error: "" }),
            (err) => ({ data: [], error: err.message })
          ),
        ]);

      setClients(clientData);
      setAudits(auditData);
      setDocuments(inventoryResult.data);
      setLastUpdated(new Date());

      if (inventoryResult.error) {
        console.warn(
          "Dashboard could not load inventory:",
          inventoryResult.error
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

useEffect(() => {
  const timer = setTimeout(() => {
    loadDashboard();
  }, 0);

  return () => clearTimeout(timer);
}, [loadDashboard]);

  const stats = useMemo(() => {
    const statuses = audits.map(getAuditStatus);
    const completed = statuses.filter(
      (status) => status === "Completed"
    ).length;
    const overdue = statuses.filter(
      (status) => status === "Overdue"
    ).length;
    const inProgress = statuses.filter(
      (status) => status === "In Progress"
    ).length;
    const pending = audits.length - completed;

    return {
      totalClients: clients.length,
      totalAudits: audits.length,
      completed,
      overdue,
      inProgress,
      pending,
      completionRate:
        audits.length > 0
          ? Math.round((completed / audits.length) * 100)
          : 0,
    };
  }, [clients, audits]);

  const upcomingAudits = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return audits
      .filter((audit) => getAuditStatus(audit) !== "Completed")
      .filter((audit) => {
        const date = getDateValue(audit);
        if (!date) return false;

        const parsed = new Date(date);
        return (
          !Number.isNaN(parsed.getTime()) &&
          parsed >= today
        );
      })
      .sort(
        (a, b) =>
          new Date(getDateValue(a)) - new Date(getDateValue(b))
      )
      .slice(0, 5);
  }, [audits]);

  const recentAudits = useMemo(() => {
    return [...audits]
      .sort((a, b) => {
        const dateA = new Date(
          a?.updatedAt || a?.createdAt || a?.startDate || 0
        ).getTime();
        const dateB = new Date(
          b?.updatedAt || b?.createdAt || b?.startDate || 0
        ).getTime();

        return dateB - dateA;
      })
      .slice(0, 5);
  }, [audits]);

  const auditTypes = useMemo(() => {
    const counts = {};

    audits.forEach((audit) => {
      const type = audit?.auditType || "Other";
      counts[type] = (counts[type] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percentage:
          audits.length > 0
            ? Math.round((count / audits.length) * 100)
            : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [audits]);

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">
            <span className="dashboard-eyebrow-dot" />
            S.M ASSOCIATES · MANAGEMENT OVERVIEW
          </div>

          <h1>Dashboard</h1>
          <p>
            Your audit operations, clients and documents at a glance.
          </p>
        </div>

        <button
          className="dashboard-refresh-btn"
          onClick={loadDashboard}
          disabled={loading}
          type="button"
        >
          <RefreshCw
            size={17}
            className={loading ? "dashboard-spinning" : ""}
          />
          {loading ? "Refreshing..." : "Refresh data"}
        </button>
      </header>

      {error && (
        <div className="dashboard-alert" role="alert">
          <AlertTriangle size={19} />
          <div>
            <strong>Unable to load dashboard data</strong>
            <p>{error}</p>
            <button type="button" onClick={loadDashboard}>
              Try again
            </button>
          </div>
        </div>
      )}

      <section className="dashboard-welcome">
        <div className="dashboard-welcome-content">
          <span className="dashboard-welcome-label">
            YOUR WORKSPACE
          </span>
          <h2>Good to see you.</h2>
          <p>
            Keep track of client relationships, audit progress and
            upcoming deadlines from one place.
          </p>
        </div>

        <div className="dashboard-welcome-icon">
          <ClipboardCheck size={45} strokeWidth={1.5} />
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h2>Overview</h2>
            <p>Key metrics across your audit operations</p>
          </div>

          {lastUpdated && (
            <span className="dashboard-updated">
              Updated {lastUpdated.toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>

        <div className="dashboard-stats-grid">
          <StatCard
            label="Total Clients"
            value={stats.totalClients}
            icon={<Users size={21} />}
            tone="blue"
            note="Registered clients"
            loading={loading}
          />

          <StatCard
            label="Total Audits"
            value={stats.totalAudits}
            icon={<ClipboardCheck size={21} />}
            tone="purple"
            note="All audit records"
            loading={loading}
          />

          <StatCard
            label="Completed Audits"
            value={stats.completed}
            icon={<CheckCircle2 size={21} />}
            tone="green"
            note={`${stats.completionRate}% completion rate`}
            loading={loading}
          />

          <StatCard
            label="Overdue Audits"
            value={stats.overdue}
            icon={<AlertTriangle size={21} />}
            tone="red"
            note="Require attention"
            loading={loading}
          />
        </div>
      </section>

      <section className="dashboard-middle-grid">
        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title-icon">
              <Activity size={19} />
            </div>
            <div>
              <h3>Audit Status</h3>
              <p>Current status across all audits</p>
            </div>
          </div>

          <div className="dashboard-progress-summary">
            <div>
              <span className="dashboard-progress-number">
                {loading ? "—" : stats.completionRate}%
              </span>
              <span className="dashboard-progress-caption">
                Completed
              </span>
            </div>
            <span className="dashboard-progress-total">
              {loading ? "Loading..." : `${stats.totalAudits} total audits`}
            </span>
          </div>

          <div className="dashboard-progress-track">
            <div
              className="dashboard-progress-fill"
              style={{
                width: `${loading ? 0 : stats.completionRate}%`,
              }}
            />
          </div>

          <div className="dashboard-status-list">
            <StatusRow
              label="Completed"
              count={stats.completed}
              total={stats.totalAudits}
              color="green"
            />
            <StatusRow
              label="In Progress"
              count={stats.inProgress}
              total={stats.totalAudits}
              color="blue"
            />
            <StatusRow
              label="Planned / Pending"
              count={Math.max(
                0,
                stats.totalAudits -
                  stats.completed -
                  stats.inProgress -
                  stats.overdue
              )}
              total={stats.totalAudits}
              color="purple"
            />
            <StatusRow
              label="Overdue"
              count={stats.overdue}
              total={stats.totalAudits}
              color="red"
            />
          </div>
        </div>

        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title-icon">
              <FileText size={19} />
            </div>
            <div>
              <h3>Audit Categories</h3>
              <p>Breakdown by audit type</p>
            </div>
          </div>

          {auditTypes.length > 0 ? (
            <div className="dashboard-category-list">
              {auditTypes.map((item) => (
                <div className="dashboard-category-item" key={item.name}>
                  <div className="dashboard-category-label">
                    <span>{item.name}</span>
                    <strong>{item.count}</strong>
                  </div>
                  <div className="dashboard-category-track">
                    <div
                      className="dashboard-category-fill"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              loading={loading}
              message="Audit categories will appear when audits are added."
            />
          )}

          <div className="dashboard-document-summary">
            <div className="dashboard-document-icon">
              <FileText size={19} />
            </div>
            <div>
              <strong>{loading ? "—" : documents.length}</strong>
              <span>Inventory documents / records</span>
            </div>
          </div>
        </div>
      </section>

      <section className="dashboard-bottom-grid">
        <div className="dashboard-panel dashboard-table-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title-icon">
              <CalendarDays size={19} />
            </div>
            <div>
              <h3>Upcoming Deadlines</h3>
              <p>Audits with upcoming due dates</p>
            </div>
          </div>

          {upcomingAudits.length > 0 ? (
            <div className="dashboard-list">
              {upcomingAudits.map((audit, index) => (
                <div
                  className="dashboard-list-item"
                  key={getId(audit) || `${getAuditTitle(audit)}-${index}`}
                >
                  <div className="dashboard-list-icon">
                    <Clock size={18} />
                  </div>
                  <div className="dashboard-list-main">
                    <strong>{getAuditTitle(audit)}</strong>
                    <span>{getAuditClient(audit, clients)}</span>
                  </div>
                  <div className="dashboard-list-date">
                    {formatDate(getDateValue(audit))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              loading={loading}
              message="No upcoming audit deadlines found."
            />
          )}
        </div>

        <div className="dashboard-panel dashboard-table-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title-icon">
              <Activity size={19} />
            </div>
            <div>
              <h3>Recent Audits</h3>
              <p>Recently created or updated records</p>
            </div>
          </div>

          {recentAudits.length > 0 ? (
            <div className="dashboard-list">
              {recentAudits.map((audit, index) => (
                <div
                  className="dashboard-list-item"
                  key={getId(audit) || `${getAuditTitle(audit)}-${index}`}
                >
                  <div className="dashboard-list-icon">
                    <ClipboardCheck size={18} />
                  </div>
                  <div className="dashboard-list-main">
                    <strong>{getAuditTitle(audit)}</strong>
                    <span>{getAuditClient(audit, clients)}</span>
                  </div>
                  <span
                    className={`dashboard-status-badge dashboard-status-${getAuditStatus(
                      audit
                    )
                      .toLowerCase()
                      .replace(/\s+/g, "-")}`}
                  >
                    {getAuditStatus(audit)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              loading={loading}
              message="Recent audits will appear here."
            />
          )}
        </div>
      </section>

      <footer className="dashboard-footer">
        <span>S.M Associates Audit Portal</span>
        <span>
          <ArrowUpRight size={14} />
          Audit management workspace
        </span>
      </footer>
    </main>
  );
}

function StatCard({ label, value, icon, tone, note, loading }) {
  return (
    <article className="dashboard-stat-card">
      <div className={`dashboard-stat-icon dashboard-tone-${tone}`}>
        {icon}
      </div>
      <span className="dashboard-stat-label">{label}</span>
      <strong className="dashboard-stat-value">
        {loading ? "—" : value}
      </strong>
      <span className="dashboard-stat-note">{note}</span>
    </article>
  );
}

function StatusRow({ label, count, total, color }) {
  const percentage =
    total > 0 ? Math.round((count / total) * 100) : 0;

  return (
    <div className="dashboard-status-row">
      <span className={`dashboard-status-dot dashboard-dot-${color}`} />
      <span className="dashboard-status-label">{label}</span>
      <strong>{count}</strong>
      <span className="dashboard-status-percent">{percentage}%</span>
    </div>
  );
}

function EmptyState({ loading, message }) {
  return (
    <div className="dashboard-empty">
      {loading ? "Loading data..." : message}
    </div>
  );
}
