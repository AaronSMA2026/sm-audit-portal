
import { useState } from "react";
import {
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";

import Logo from "./Logo";
import "./Auth.css";

const API_BASE_URL = "http://localhost:5000/api";

export default function Auth({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    if (loading) return;

    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      setError("Please enter your email address and password.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      const responseText = await response.text();

      if (!contentType.toLowerCase().includes("application/json")) {
        console.error("Unexpected login response:", {
          status: response.status,
          contentType,
          response: responseText.slice(0, 500),
        });

        throw new Error(
          `The server returned a non-JSON response (HTTP ${response.status}). Check that the backend is running on port 5000.`
        );
      }

      let data;

      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error("The server returned invalid JSON.");
      }

      if (!response.ok || data?.success !== true) {
        throw new Error(
          data?.message || "Login failed. Please check your credentials."
        );
      }

      const user = data.user || data.data?.user;
      const token =
        data.token || data.data?.token || data.accessToken;

      if (!user || typeof token !== "string" || !token.trim()) {
        console.error("Unexpected login response:", data);

        throw new Error(
          "The login response is missing the user or token. Check the backend login API."
        );
      }

      // Pass the complete response to App.jsx.
      onLogin(data);
    } catch (err) {
      console.error("Login error:", err);

      if (err instanceof TypeError) {
        setError(
          "Cannot connect to the server. Make sure the backend is running on port 5000."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-background-shape auth-shape-one" />
      <div className="auth-background-shape auth-shape-two" />

      <main className="auth-card">
        <div className="auth-brand">
          <Logo size={76} showText={false} />

          <div className="auth-brand-text">
            <h1>S. M. Associates</h1>
            <p>Risk Management Pvt. Ltd.</p>
            <span>Audit Management Portal</span>
          </div>
        </div>

        <div className="auth-heading">
          <h2>Welcome back</h2>
          <p>Sign in to access your audit workspace.</p>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            <AlertCircle size={19} />
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="auth-email">Email address</label>

            <div className="auth-input-wrapper">
              <Mail className="auth-input-icon" size={19} />

              <input
                id="auth-email"
                type="email"
                name="email"
                placeholder="admin@smassociates.com"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>

            <div className="auth-input-wrapper">
              <LockKeyhole
                className="auth-input-icon"
                size={19}
              />

              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={loading}
              />

              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                disabled={loading}
              >
                {showPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="auth-submit-button"
            disabled={loading}
          >
            {loading ? (
              <>
                <LoaderCircle size={19} className="auth-spinner" />
                Signing in...
              </>
            ) : (
              <>
                Sign in to Portal
                <ArrowRight size={19} />
              </>
            )}
          </button>
        </form>

        <div className="auth-security-note">
          <ShieldCheck size={17} />
          <span>Secure access for authorized users</span>
        </div>

        <footer className="auth-footer">
          © {new Date().getFullYear()} S.M Associates
        </footer>
      </main>
    </div>
  );
}
