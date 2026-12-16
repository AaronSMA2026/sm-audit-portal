
import { useCallback, useMemo, useState } from "react";
import {
  LayoutDashboard,
  Users,
  ClipboardCheck,
  FolderOpen,
  FileText,
  Menu,
  Search,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  LogOut,
  MessageCircle,
  MapPin,
  UserRound,
  Building2,
  BriefcaseBusiness,
  X,
} from "lucide-react";

import Dashboard from "./Dashboard";
import Audits from "./Audits";
import Inventory from "./Inventory";
import Messenger from "./Messenger";
import AuditChecklist from "./AuditChecklist";
import Logo from "./Logo";
import OrganizationLogo from "./OrganizationLogo";
import "./App.css";

const API_BASE_URL = "http://localhost:5000/api";

const PRODUCT_OPTIONS = [
  "Personal loan",
  "Auto loan",
  "Housing loan",
  "Two Wheeler loan",
  "Business loan",
  "Credit card",
];

const INSTITUTIONS = [
  { name: "AXIS Bank", category: "Banking" },
  { name: "ICICI Bank", category: "Banking" },
  { name: "HDFC Bank", category: "Banking" },
  { name: "RBL Bank", category: "Banking" },
  { name: "Bandhan Bank", category: "Banking" },
  { name: "Yes Bank", category: "Banking" },
  { name: "Money View", category: "NBFC" },
  { name: "PhonePe", category: "NBFC" },
  { name: "Paytm", category: "NBFC" },
];

const NAVIGATION = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Clients", icon: Users },
  { label: "Audits", icon: ClipboardCheck },
  { label: "Audit Checklist", icon: FileText },
  { label: "Inventory", icon: FolderOpen },
  { label: "Messenger", icon: MessageCircle },
];

const TEAM_LEADER_PAGES = ["Inventory", "Messenger"];

const EMPTY_CLIENT = {
  clientCode: "",
  category: "Banking",
  managerName: "",
  product: "",
  bank: "",
  mobileNumber: "",
  branch: "",
  address: "",
};

function normalizeRole(role) {
  return String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function isTeamLeaderRole(role) {
  return ["tl", "team_leader", "teamleader"].includes(
    normalizeRole(role)
  );
}

async function readResponse(response) {
  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.error ||
        `Request failed (${response.status})`
    );
  }

  return data;
}

function getArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.clients)) return data.clients;
  if (Array.isArray(data?.records)) return data.records;
  return [];
}

function getClientId(client) {
  return client?._id || client?.id || "";
}

function getClientName(client) {
  return client?.bank || client?.name || "Unnamed client";
}

function renderClientOrganization(client) {
  return client?.bank || client?.name || "";
}

export default function Portal({ user, token, onLogout }) {
  const isTL = isTeamLeaderRole(user?.role);

  const [activePage, setActivePage] = useState(
    isTL ? "Inventory" : "Dashboard"
  );

  const currentPage = isTL
    ? TEAM_LEADER_PAGES.includes(activePage)
      ? activePage
      : "Inventory"
    : activePage;

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [clients, setClients] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientError, setClientError] = useState("");
  const [clientMessage, setClientMessage] = useState("");

  const [search, setSearch] = useState("");
  const [showClientForm, setShowClientForm] = useState(false);
  const [editingClientId, setEditingClientId] = useState(null);
  const [clientForm, setClientForm] = useState({ ...EMPTY_CLIENT });
  const [savingClient, setSavingClient] = useState(false);

  const loadClients = useCallback(async () => {
    if (isTL) return;

    if (!token) {
      setClientError("Please log in to access clients.");
      return;
    }

    setClientsLoading(true);
    setClientError("");

    try {
      const response = await fetch(`${API_BASE_URL}/clients`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await readResponse(response);
      setClients(getArray(data));
    } catch (error) {
      setClientError(
        error instanceof Error
          ? error.message
          : "Unable to load clients."
      );
    } finally {
      setClientsLoading(false);
    }
  }, [token, isTL]);

  const filteredClients = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return clients;

    return clients.filter((client) => {
      const searchableText = [
        client?.clientCode,
        client?.name,
        client?.category,
        client?.managerName,
        client?.contactPerson,
        client?.product,
        client?.bank,
        client?.mobileNumber,
        client?.phone,
        client?.branch,
        client?.address,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchableText.includes(query);
    });
  }, [clients, search]);

  function navigateTo(page) {
    if (isTL && !TEAM_LEADER_PAGES.includes(page)) {
      setSidebarOpen(false);
      return;
    }

    setActivePage(page);
    setSidebarOpen(false);
    setClientError("");
    setClientMessage("");

    if (page === "Clients") {
      void loadClients();
    }
  }

  function openAddClient() {
    if (isTL) return;

    setEditingClientId(null);
    setClientForm({ ...EMPTY_CLIENT });
    setClientError("");
    setClientMessage("");
    setShowClientForm(true);
  }

  function openEditClient(client) {
    if (isTL) return;

    const id = getClientId(client);

    if (!id) {
      setClientError(
        "Unable to edit this client: client ID is missing."
      );
      return;
    }

    setEditingClientId(id);

    setClientForm({
      clientCode: client?.clientCode || "",
      category: client?.category || "Banking",
      managerName:
        client?.managerName || client?.contactPerson || "",
      product: client?.product || "",
      bank: client?.bank || client?.name || "",
      mobileNumber:
        client?.mobileNumber || client?.phone || "",
      branch: client?.branch || "",
      address: client?.address || "",
    });

    setClientError("");
    setClientMessage("");
    setShowClientForm(true);
  }

  function closeClientForm() {
    if (savingClient) return;

    setShowClientForm(false);
    setEditingClientId(null);
    setClientForm({ ...EMPTY_CLIENT });
  }

  function handleClientInput(event) {
    const { name, value } = event.target;

    setClientForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleClientSubmit(event) {
    event.preventDefault();

    if (isTL) return;

    setClientError("");
    setClientMessage("");

    const payload = {
      clientCode: clientForm.clientCode.trim().toUpperCase(),
      name: clientForm.bank.trim(),
      category: clientForm.category,
      managerName: clientForm.managerName.trim(),
      product: clientForm.product,
      bank: clientForm.bank.trim(),
      mobileNumber: clientForm.mobileNumber.trim(),
      branch: clientForm.branch.trim(),
      address: clientForm.address.trim(),
    };

    if (!payload.clientCode) {
      setClientError("Enter the client code.");
      return;
    }

    if (!payload.name) {
      setClientError("Enter the Bank / Institution.");
      return;
    }

    if (!["Banking", "NBFC"].includes(payload.category)) {
      setClientError("Select Banking or NBFC.");
      return;
    }

    if (
      payload.product &&
      !PRODUCT_OPTIONS.includes(payload.product)
    ) {
      setClientError("Please select a valid product.");
      return;
    }

    if (!token) {
      setClientError(
        "Your session has expired. Please log in again."
      );
      return;
    }

    const isEditing = Boolean(editingClientId);

    const url = isEditing
      ? `${API_BASE_URL}/clients/${encodeURIComponent(
          editingClientId
        )}`
      : `${API_BASE_URL}/clients`;

    setSavingClient(true);

    try {
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await readResponse(response);

      setShowClientForm(false);
      setEditingClientId(null);
      setClientForm({ ...EMPTY_CLIENT });

      setClientMessage(
        data?.message ||
          (isEditing
            ? "Client updated successfully."
            : "Client added successfully.")
      );

      await loadClients();
    } catch (error) {
      setClientError(
        error instanceof Error
          ? error.message
          : "Unable to save client."
      );
    } finally {
      setSavingClient(false);
    }
  }

  async function handleDeleteClient(client) {
    if (isTL) return;

    const id = getClientId(client);

    if (!id) {
      setClientError("This client does not have a valid ID.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${getClientName(
        client
      )}" (${client?.clientCode || ""})?`
    );

    if (!confirmed) return;

    setClientError("");
    setClientMessage("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/clients/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readResponse(response);

      setClientMessage(
        data?.message || "Client deleted successfully."
      );

      await loadClients();
    } catch (error) {
      setClientError(
        error instanceof Error
          ? error.message
          : "Unable to delete client."
      );
    }
  }

  function renderNotice() {
    return (
      <>
        {clientError && (
          <div
            className="app-notice app-notice-error"
            role="alert"
          >
            <AlertCircle size={18} />
            <span>{clientError}</span>

            <button
              type="button"
              className="app-notice-close"
              onClick={() => setClientError("")}
              aria-label="Dismiss error"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {clientMessage && (
          <div
            className="app-notice app-notice-success"
            role="status"
          >
            <CheckCircle2 size={18} />
            <span>{clientMessage}</span>

            <button
              type="button"
              className="app-notice-close"
              onClick={() => setClientMessage("")}
              aria-label="Dismiss message"
            >
              <X size={17} />
            </button>
          </div>
        )}
      </>
    );
  }

  function renderInstitutionCards() {
    return (
      <section className="app-institution-section">
        <div className="app-institution-heading">
          <div>
            <h2>Banking &amp; NBFC Institutions</h2>
            <p>
              Overview of supported financial institutions.
            </p>
          </div>

          <span className="app-institution-count">
            {INSTITUTIONS.length} Institutions
          </span>
        </div>

        <div className="app-institution-table-wrap">
          <table className="app-institution-table">
            <thead>
              <tr>
                <th className="app-institution-logo-column">
                  Logo
                </th>
                <th>Institution Name</th>
                <th>Category</th>
              </tr>
            </thead>

            <tbody>
              {INSTITUTIONS.map((institution) => (
                <tr key={institution.name}>
                  <td>
                    <OrganizationLogo
                      name={institution.name}
                      size="small"
                    />
                  </td>

                  <td>
                    <div className="app-institution-name-cell">
                      <strong>{institution.name}</strong>
                    </div>
                  </td>

                  <td>
                    <span
                      className={`app-institution-category ${
                        institution.category === "Banking"
                          ? "is-banking"
                          : "is-nbfc"
                      }`}
                    >
                      {institution.category}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  function renderClientsPage() {
    if (isTL) return null;

    return (
      <main className="app-content-page">
        <div className="app-page-header">
          <div>
            <div className="app-eyebrow">
              CLIENT MANAGEMENT
            </div>
            <h1>Clients</h1>
            <p>
              Manage registered banks, NBFCs, products and branch
              details.
            </p>
          </div>

          <button
            className="app-primary-button"
            type="button"
            onClick={openAddClient}
          >
            <Plus size={17} />
            Add Client
          </button>
        </div>

        {renderNotice()}
        {renderInstitutionCards()}

        <section className="app-client-summary">
          <div className="app-client-summary-icon">
            <Users size={22} />
          </div>

          <div>
            <span>Total registered clients</span>
            <strong>{clients.length}</strong>
          </div>

          <button
            type="button"
            className="app-secondary-button"
            onClick={() => void loadClients()}
            disabled={clientsLoading}
          >
            <RefreshCw
              size={15}
              className={clientsLoading ? "app-spinning" : ""}
            />
            Refresh
          </button>
        </section>

        <section className="app-client-card">
          <div className="app-client-toolbar">
            <div>
              <h2>Client Directory</h2>
              <p>
                Search and manage your registered clients.
              </p>
            </div>

            <label className="app-search-box">
              <Search size={17} />
              <input
                type="search"
                placeholder="Search clients..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />
            </label>
          </div>

          <div className="app-client-table-wrap">
            <table className="app-client-table">
              <thead>
                <tr>
                  <th>Client Code</th>
                  <th>Category</th>
                  <th>Manager Name</th>
                  <th>Product</th>
                  <th>Bank / Institution</th>
                  <th>Mobile Number</th>
                  <th>Branch</th>
                  <th>Address</th>
                  <th className="app-actions-column">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {clientsLoading ? (
                  <tr>
                    <td colSpan={9} className="app-table-empty">
                      <RefreshCw
                        size={20}
                        className="app-spinning"
                      />
                      <span>Loading clients...</span>
                    </td>
                  </tr>
                ) : filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="app-table-empty">
                      <Users size={25} />

                      <strong>
                        {search
                          ? "No matching clients"
                          : "No clients found"}
                      </strong>

                      <span>
                        {search
                          ? "Try a different search."
                          : "Add your first client to get started."}
                      </span>
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client, index) => (
                    <tr
                      key={
                        getClientId(client) ||
                        `${getClientName(client)}-${index}`
                      }
                    >
                      <td>
                        <span className="app-code-badge">
                          {client?.clientCode || "—"}
                        </span>
                      </td>

                      <td>
                        <span className="app-category-badge">
                          {client?.category || "—"}
                        </span>
                      </td>

                      <td>
                        {client?.managerName ||
                          client?.contactPerson ||
                          "—"}
                      </td>

                      <td>{client?.product || "—"}</td>

                      <td>
                        <div className="app-client-institution">
                          <OrganizationLogo
                            name={renderClientOrganization(client)}
                            size="small"
                          />

                          <span>
                            {renderClientOrganization(client) || "—"}
                          </span>
                        </div>
                      </td>

                      <td>
                        {client?.mobileNumber ||
                          client?.phone ||
                          "—"}
                      </td>

                      <td>{client?.branch || "—"}</td>

                      <td className="app-client-address-cell">
                        {client?.address || "—"}
                      </td>

                      <td className="app-actions-column">
                        <div className="app-client-actions">
                          <button
                            type="button"
                            className="app-icon-action"
                            title="Edit client"
                            aria-label={`Edit ${getClientName(client)}`}
                            onClick={() => openEditClient(client)}
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            className="app-icon-action app-icon-danger"
                            title="Delete client"
                            aria-label={`Delete ${getClientName(client)}`}
                            onClick={() =>
                              void handleDeleteClient(client)
                            }
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {showClientForm && (
          <div
            className="app-modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeClientForm();
              }
            }}
          >
            <section
              className="app-modal app-client-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="client-form-title"
            >
              <header className="app-modal-header">
                <div>
                  <h2 id="client-form-title">
                    {editingClientId ? "Edit Client" : "Add Client"}
                  </h2>

                  <p>
                    Enter the client, product, manager and branch
                    details.
                  </p>
                </div>

                <button
                  type="button"
                  className="app-icon-action"
                  onClick={closeClientForm}
                  disabled={savingClient}
                  aria-label="Close form"
                >
                  <X size={19} />
                </button>
              </header>

              <form onSubmit={handleClientSubmit}>
                <div className="app-modal-body app-client-form-grid">
                  <div className="app-form-section-heading">
                    <Building2 size={18} />
                    <span>Client Information</span>
                  </div>

                  <label className="app-form-field">
                    <span>Client Code *</span>
                    <input
                      name="clientCode"
                      value={clientForm.clientCode}
                      onChange={handleClientInput}
                      placeholder="e.g. AXIS001"
                      maxLength={40}
                      required
                    />
                  </label>

                  <label className="app-form-field">
                    <span>Category *</span>
                    <select
                      name="category"
                      value={clientForm.category}
                      onChange={handleClientInput}
                      required
                    >
                      <option value="Banking">Banking</option>
                      <option value="NBFC">NBFC</option>
                    </select>
                  </label>

                  <label className="app-form-field app-form-field-full">
                    <span>Bank / Institution *</span>
                    <input
                      name="bank"
                      value={clientForm.bank}
                      onChange={handleClientInput}
                      placeholder="e.g. AXIS Bank"
                      maxLength={150}
                      required
                    />
                  </label>

                  <div className="app-form-section-heading">
                    <BriefcaseBusiness size={18} />
                    <span>Product Details</span>
                  </div>

                  <label className="app-form-field">
                    <span>Product</span>
                    <select
                      name="product"
                      value={clientForm.product}
                      onChange={handleClientInput}
                    >
                      <option value="">Select product</option>

                      {PRODUCT_OPTIONS.map((product) => (
                        <option key={product} value={product}>
                          {product}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="app-form-field">
                    <span>Branch</span>
                    <input
                      name="branch"
                      value={clientForm.branch}
                      onChange={handleClientInput}
                      placeholder="Enter branch name"
                      maxLength={150}
                    />
                  </label>

                  <div className="app-form-section-heading">
                    <UserRound size={18} />
                    <span>Manager Contact Details</span>
                  </div>

                  <label className="app-form-field">
                    <span>Manager Name</span>
                    <input
                      name="managerName"
                      value={clientForm.managerName}
                      onChange={handleClientInput}
                      placeholder="Enter manager name"
                      maxLength={150}
                    />
                  </label>

                  <label className="app-form-field">
                    <span>Mobile Number</span>
                    <input
                      type="tel"
                      name="mobileNumber"
                      value={clientForm.mobileNumber}
                      onChange={handleClientInput}
                      placeholder="Enter mobile number"
                      maxLength={20}
                    />
                  </label>

                  <div className="app-form-section-heading">
                    <MapPin size={18} />
                    <span>Address Details</span>
                  </div>

                  <label className="app-form-field app-form-field-full">
                    <span>Address</span>
                    <textarea
                      name="address"
                      value={clientForm.address}
                      onChange={handleClientInput}
                      placeholder="Enter complete branch address"
                      rows={3}
                      maxLength={1000}
                    />
                  </label>
                </div>

                <footer className="app-modal-footer">
                  <button
                    type="button"
                    className="app-secondary-button"
                    onClick={closeClientForm}
                    disabled={savingClient}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="app-primary-button"
                    disabled={savingClient}
                  >
                    {savingClient
                      ? "Saving..."
                      : editingClientId
                        ? "Save Changes"
                        : "Add Client"}
                  </button>
                </footer>
              </form>
            </section>
          </div>
        )}
      </main>
    );
  }

  function renderActivePage() {
    if (isTL && currentPage === "Inventory") {
      return (
        <Inventory
          key={token}
          token={token}
          user={user}
        />
      );
    }

    if (isTL && currentPage === "Messenger") {
      return (
        <Messenger
          key={token}
          token={token}
          user={user}
          readOnly
        />
      );
    }

    switch (currentPage) {
      case "Dashboard":
        return <Dashboard />;

      case "Clients":
        return renderClientsPage();

      case "Audits":
        return <Audits />;

      case "Audit Checklist":
        return <AuditChecklist />;

      case "Inventory":
        return (
          <Inventory
            key={token}
            token={token}
            user={user}
          />
        );

      case "Messenger":
        return (
          <Messenger
            key={token}
            token={token}
            user={user}
            readOnly={false}
          />
        );

      default:
        return <Dashboard />;
    }
  }

  const visibleNavigation = isTL
    ? NAVIGATION.filter(({ label }) =>
        TEAM_LEADER_PAGES.includes(label)
      )
    : NAVIGATION;

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          type="button"
          className="app-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`app-sidebar ${sidebarOpen ? "is-open" : ""}`}
      >
        <div className="app-sidebar-inner">
          <div className="app-sidebar-brand">
            <Logo size={38} showText />
          </div>

          <div className="app-sidebar-section-label">
            {isTL ? "TEAM LEADER WORKSPACE" : "WORKSPACE"}
          </div>

          <nav
            className="app-navigation"
            aria-label="Main navigation"
          >
            {visibleNavigation.map(({ label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                className={`app-nav-item ${
                  currentPage === label ? "active" : ""
                }`}
                onClick={() => navigateTo(label)}
                aria-current={
                  currentPage === label ? "page" : undefined
                }
              >
                <Icon size={19} />
                <span>{label}</span>

                {currentPage === label && (
                  <ChevronRight
                    size={16}
                    className="app-nav-chevron"
                  />
                )}
              </button>
            ))}
          </nav>

          {!isTL && (
            <div className="app-sidebar-workspace-card">
              <div className="app-workspace-icon">
                <ClipboardCheck size={22} />
              </div>

              <strong>Audit Workspace</strong>

              <p>
                Manage clients, audits, checklists, inventory and team
                communication.
              </p>
            </div>
          )}

          <div className="app-sidebar-footer">
            <div className="app-user-avatar">
              {(user?.name || "SM").slice(0, 2).toUpperCase()}
            </div>

            <div className="app-user-info">
              <strong>{user?.name || "S.M. Associates"}</strong>
              <span>{user?.role || "Audit Management"}</span>
            </div>

            <button
              type="button"
              className="app-logout-button"
              onClick={onLogout}
              aria-label="Log out"
              title="Log out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="app-menu-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={21} />
          </button>

          <div className="app-breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={15} />
            <strong>{currentPage}</strong>
          </div>

          <div className="app-topbar-right">
            <span className="app-system-status">
              <span />
              Portal Active
            </span>
          </div>
        </header>

        <div className="app-page-content">
          {renderActivePage()}
        </div>
      </div>
    </div>
  );
}
