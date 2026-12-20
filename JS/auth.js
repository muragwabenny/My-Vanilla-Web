(function () {
  const isRegister = Boolean(document.getElementById("register-form"));
  const isLogin = Boolean(document.getElementById("login-form"));

  window.ChamaUI.renderLayout(isRegister ? "register" : "login");

  const prefix = window.ChamaApi.getBasePrefix();

  if (isRegister) {
    const chamaSelect = document.getElementById("reg-chama");
    window.ChamaApi.request("/api/chamas")
      .then((data) => {
        if (data.chamas && data.chamas.length) {
          chamaSelect.innerHTML = data.chamas
            .map(
              (c) =>
                `<option value="${window.ChamaUI.escapeHtml(c.chamaNumber)}">${window.ChamaUI.escapeHtml(
                  c.name
                )} (${window.ChamaUI.escapeHtml(c.frequency)} · ${window.ChamaUI.formatKes(c.contributionAmount)})</option>`
            )
            .join("");
        }
      })
      .catch(() => {});

    const form = document.getElementById("register-form");
    const alertBox = document.getElementById("register-alert");
    const btn = document.getElementById("register-submit");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      alertBox.className = "alert";
      btn.disabled = true;
      btn.textContent = "Creating Account...";

      try {
        const payload = {
          fullName: document.getElementById("reg-fullname").value.trim(),
          email: document.getElementById("reg-email").value.trim(),
          phone: document.getElementById("reg-phone").value.trim(),
          chamaId: document.getElementById("reg-chama").value,
          role: document.getElementById("reg-role").value,
          password: document.getElementById("reg-password").value
        };
        const res = await window.ChamaApi.request("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        window.ChamaApi.setSession(res);
        window.location.href = `${prefix}/PAGES/dashboard.html`;
      } catch (err) {
        alertBox.className = "alert alert-error show";
        alertBox.textContent = err.message;
        btn.disabled = false;
        btn.textContent = "Sign Up & Open My Dashboard";
      }
    });
  }

  if (isLogin) {
    const form = document.getElementById("login-form");
    const alertBox = document.getElementById("login-alert");
    const btn = document.getElementById("login-submit");

    async function performLogin(email, password) {
      alertBox.className = "alert";
      btn.disabled = true;
      btn.textContent = "Signing In...";
      try {
        const res = await window.ChamaApi.request("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        window.ChamaApi.setSession(res);
        window.location.href =
          res.user.role === "treasurer"
            ? `${prefix}/PAGES/treasurer.html`
            : `${prefix}/PAGES/dashboard.html`;
      } catch (err) {
        alertBox.className = "alert alert-error show";
        alertBox.textContent = err.message;
        btn.disabled = false;
        btn.textContent = "Sign In";
      }
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      performLogin(
        document.getElementById("login-email").value.trim(),
        document.getElementById("login-password").value
      );
    });

    const demoMemberBtn = document.getElementById("demo-member-btn");
    if (demoMemberBtn) {
      demoMemberBtn.addEventListener("click", () => {
        document.getElementById("login-email").value = "wanjiku@chamayangu.co.ke";
        document.getElementById("login-password").value = "Member@2026";
        performLogin("wanjiku@chamayangu.co.ke", "Member@2026");
      });
    }

    const demoTreasurerBtn = document.getElementById("demo-treasurer-btn");
    if (demoTreasurerBtn) {
      demoTreasurerBtn.addEventListener("click", () => {
        document.getElementById("login-email").value = "treasurer@chamayangu.co.ke";
        document.getElementById("login-password").value = "Treasurer@2026";
        performLogin("treasurer@chamayangu.co.ke", "Treasurer@2026");
      });
    }
  }
})();
