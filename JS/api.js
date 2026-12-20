(function (global) {
  const TOKEN_KEY = "cy_auth_token";
  const USER_KEY = "cy_auth_user";
  const CHAMA_KEY = "cy_auth_chama";

  function getBasePrefix() {
    return window.location.pathname.toLowerCase().includes("/pages/") ? ".." : ".";
  }

  function getApiOrigin() {
    if (window.location.protocol === "file:") {
      return "http://localhost:3000";
    }
    if (window.location.port && window.location.port !== "3000") {
      // Allow static preview servers to connect to backend running on port 3000
      return `${window.location.protocol}//${window.location.hostname}:3000`;
    }
    return window.location.origin;
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  function setSession({ token, user, chama }) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (chama) localStorage.setItem(CHAMA_KEY, JSON.stringify(chama));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(CHAMA_KEY);
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getStoredChama() {
    try {
      const raw = localStorage.getItem(CHAMA_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function request(path, options = {}) {
    const token = getToken();
    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {})
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response;
    try {
      response = await fetch(`${getApiOrigin()}${path}`, {
        ...options,
        headers
      });
    } catch (networkErr) {
      throw new Error(
        "Unable to reach the Chama Yangu backend server. Start the backend with `npm start` inside `backend/` on http://localhost:3000."
      );
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/csv")) {
      if (!response.ok) throw new Error("Failed to export report.");
      return response.text();
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && token) {
        clearSession();
      }
      const err = new Error(data.error || `Request failed (${response.status})`);
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  async function refreshSession() {
    if (!getToken()) return null;
    const data = await request("/api/auth/me", { method: "GET" });
    setSession({ user: data.user, chama: data.chama });
    return data;
  }

  global.ChamaApi = {
    getBasePrefix,
    getApiOrigin,
    getToken,
    setSession,
    clearSession,
    getStoredUser,
    getStoredChama,
    request,
    refreshSession
  };
})(window);
