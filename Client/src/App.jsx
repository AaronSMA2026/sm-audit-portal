
import { useState } from "react";
import Auth from "./Auth";
import Portal from "./Portal";
import "./App.css";

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sm_user") || "null");
    } catch {
      localStorage.removeItem("sm_user");
      localStorage.removeItem("sm_token");
      return null;
    }
  });

  const [token, setToken] = useState(
    () => localStorage.getItem("sm_token") || ""
  );

  function handleLogin(authData) {
    const loggedInUser =
      authData?.user || authData?.data?.user;

    const authToken =
      authData?.token ||
      authData?.data?.token ||
      authData?.accessToken;

    if (!loggedInUser || !authToken) {
      console.error("Invalid login response:", authData);

      alert(
        authData?.message ||
          "Login response is missing user or token. Check Auth.jsx and the backend response."
      );

      return;
    }

    localStorage.setItem(
      "sm_user",
      JSON.stringify(loggedInUser)
    );

    localStorage.setItem("sm_token", authToken);

    setUser(loggedInUser);
    setToken(authToken);
  }

  function handleLogout() {
    localStorage.removeItem("sm_user");
    localStorage.removeItem("sm_token");

    setUser(null);
    setToken("");
  }

  if (!user || !token) {
    return (
      <div className="sm-app sm-auth-shell">
        <Auth onLogin={handleLogin} />
      </div>
    );
  }

  return (
    <div className="sm-app">
      <Portal
        user={user}
        token={token}
        onLogout={handleLogout}
      />
    </div>
  );
}
