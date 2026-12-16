
import { useState } from "react";
import {
  ClipboardCheck,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

import "./Login.css";

const API_BASE_URL = "http://localhost:5000/api";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        }
      );

      const contentType =
        response.headers.get("content-type") || "";

      const responseText = await response.text();

      if (!contentType.toLowerCase().includes("application/json")) {
        console.error("Unexpected login response:", {
          status: response.status,
          url: response.url,
          contentType,
          response: responseText.slice(0, 500),
        });

        throw new Error(
          `The server returned a non-JSON response (HTTP ${response.status}).`
        );
      }

      let data;

      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error("The server returned invalid JSON.");
      }

      if (!response.ok || data.success !== true) {
        throw new Error(
          data.message || "Invalid email or password."
        );
      }

      if (
        !data.user ||
        typeof data.user !== "object" ||
        typeof data.token !== "string" ||
        !data.token.trim()
      ) {
        console.error("Login response is missing user or token:", data);

        throw new Error(
          "The login API did not return user and token. Check the backend response in the browser console."
        );
      }

      // Pass user and token separately to App.jsx.
      onLogin(data.user, data.token);
    } catch (err) {
      console.error("Login request failed:", err);

      if (err instanceof TypeError) {
        setError(
          "Unable to connect to the server. Make sure your backend is running on port 5000."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to sign in. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-visual">
        <div className="login-brand">
          <div className="login-brand-icon">
            <ClipboardCheck size={26} />
          </div>

          <div>
            <strong>S.M ASSOCIATES</strong>
            <span>AUDIT MANAGEMENT</span>
          </div>
        </div>

        <div className="login-visual-content">
          <span className="login-overline">
            AUDIT MANAGEMENT PORTAL
          </span>

          <h1>
            Your work.
            <br />
            Your audits.
            <br />
            <span>One workspace.</span>
          </h1>

          <p>
            Manage clients, track audits, and organize
            important documents in one workspace.
          </p>

          <div className="login-feature">
            <div className="login-feature-icon">
              <ShieldCheck size={22} />
            </div>

            <div>
              <strong>Built for your workflow</strong>
              <span>
                Manage your audit operations in one place.
              </span>
            </div>
          </div>
        </div>

        <div className="login-visual-footer">
          S.M Associates · Audit Management System
        </div>
      </section>

      <section className="login-form-section">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <div className="login-brand-icon">
              <ClipboardCheck size={24} />
            </div>

            <strong>S.M ASSOCIATES</strong>
          </div>

          <span className="login-welcome">WELCOME BACK</span>

          <h2>Sign in to your account</h2>

          <p className="login-subtitle">
            Enter your credentials to access the portal.
          </p>

          {error && (
            <div className="login-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <label className="login-field">
              <span>Email address</span>

              <div className="login-input">
                <Mail size={18} />

                <input
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="admin@smassociates.com"
                  autoComplete="username"
                  required
                />
              </div>
            </label>

            <label className="login-field">
              <span>Password</span>

              <div className="login-input">
                <LockKeyhole size={18} />

                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </label>

            <button
              type="submit"
              className="login-submit"
              disabled={loading}
            >
              <span>
                {loading ? "Signing in..." : "Sign in"}
              </span>

              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <div className="login-security-note">
            <ShieldCheck size={17} />
            <span>Authorized access only</span>
          </div>

          <p className="login-copyright">
            © {new Date().getFullYear()} S.M Associates
          </p>
        </div>
      </section>
    </main>
  );
}
