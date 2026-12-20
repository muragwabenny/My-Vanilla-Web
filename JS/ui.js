(function (global) {
  function formatKes(amount) {
    const num = Number(amount || 0);
    return `KES ${num.toLocaleString("en-KE")}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message) {
    let stack = document.getElementById("cy-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "cy-toast-stack";
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    stack.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4500);
  }

  function renderLayout(activePage) {
    const prefix = global.ChamaApi.getBasePrefix();
    const user = global.ChamaApi.getStoredUser();
    const isTreasurer = user && (user.role === "treasurer" || user.role === "admin");

    const navItems = [
      { id: "register", label: "Register", href: `${prefix}/index.html` },
      { id: "directory", label: "Chama Directory", href: `${prefix}/PAGES/directory.html` },
      { id: "portal", label: "Chama Portal", href: `${prefix}/PAGES/portal.html` },
      { id: "dashboard", label: "My Dashboard", href: `${prefix}/PAGES/dashboard.html` }
    ];

    if (isTreasurer) {
      navItems.push({ id: "treasurer", label: "Treasurer M-Pesa", href: `${prefix}/PAGES/treasurer.html` });
    }

    const headerMount = document.getElementById("cy-header");
    if (headerMount) {
      headerMount.innerHTML = `
        <header class="site-header">
          <div class="container nav-inner">
            <a class="brand-link" href="${prefix}/index.html" aria-label="CHAMA YANGU Home">
              <img class="brand-logo" src="${prefix}/ASSETS/logo-white.svg" alt="CHAMA YANGU" />
            </a>

            <button class="nav-toggle" type="button" id="cy-nav-toggle" aria-label="Toggle navigation">&#9776;</button>

            <nav class="nav-links" id="cy-nav-links" aria-label="Primary navigation">
              ${navItems
                .map(
                  (item) =>
                    `<a class="nav-link ${activePage === item.id ? "active" : ""}" href="${item.href}">${item.label}</a>`
                )
                .join("")}
            </nav>

            <div class="nav-actions">
              ${
                user
                  ? `
                    <span class="nav-user-pill" title="${escapeHtml(user.membershipNumber)}">
                      ${escapeHtml(user.fullName.split(" ")[0])} &middot; ${escapeHtml(user.membershipNumber)}
                    </span>
                    <button type="button" class="btn btn-sm btn-white" id="cy-logout-btn">Logout</button>
                  `
                  : `
                    <a class="btn btn-sm ${activePage === "login" ? "btn-primary" : "btn-white"}" href="${prefix}/PAGES/login.html">Login</a>
                  `
              }
            </div>
          </div>
        </header>
      `;

      const toggle = document.getElementById("cy-nav-toggle");
      const navLinks = document.getElementById("cy-nav-links");
      if (toggle && navLinks) {
        toggle.addEventListener("click", () => navLinks.classList.toggle("open"));
      }

      const logoutBtn = document.getElementById("cy-logout-btn");
      if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
          global.ChamaApi.clearSession();
          window.location.href = `${prefix}/PAGES/login.html`;
        });
      }
    }

    const footerMount = document.getElementById("cy-footer");
    if (footerMount) {
      footerMount.innerHTML = `
        <footer class="site-footer">
          <div class="container footer-inner">
            <div>
              <strong>CHAMA YANGU</strong> &mdash; Transparent Group Savings, Loans &amp; Safaricom M-Pesa Daraja Integration.
            </div>
            <div>
              Currency: <strong>KES</strong> &middot; Secured Server-Side Daraja STK Push &middot; &copy; 2026
            </div>
          </div>
        </footer>
      `;
    }
  }

  function renderStatusBadge(status) {
    const safe = escapeHtml(status || "Pending");
    return `<span class="status-badge status-${safe}">${safe}</span>`;
  }

  async function downloadReceipt(transactionId) {
    try {
      const data = await global.ChamaApi.request(`/api/mpesa/receipt/${encodeURIComponent(transactionId)}`);
      const r = data.receipt;
      const receiptHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CHAMA YANGU Receipt - ${escapeHtml(r.mpesaCode)}</title>
  <style>
    body { font-family: "Segoe UI", Arial, sans-serif; background: #8B6A61; color: #471405; margin: 0; padding: 32px; }
    .sheet { max-width: 640px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; padding: 32px; box-shadow: 0 18px 40px rgba(38,12,5,0.25); }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #8B6A61; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: 1px; color: #471405; }
    .badge { background: #471405; color: #FFFFFF; padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    td { padding: 10px 4px; border-bottom: 1px solid #EDE5E2; font-size: 14px; }
    td:first-child { color: #6F5149; font-weight: 600; width: 42%; }
    td:last-child { font-weight: 700; text-align: right; color: #471405; }
    .note { margin-top: 20px; font-size: 12px; color: #6F5149; text-align: center; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div class="brand">CHAMA YANGU</div>
      <div class="badge">OFFICIAL M-PESA RECEIPT</div>
    </div>
    <table>
      <tr><td>Receipt ID</td><td>${escapeHtml(r.receiptId)}</td></tr>
      <tr><td>M-Pesa Transaction Code</td><td>${escapeHtml(r.mpesaCode)}</td></tr>
      <tr><td>Member Full Name</td><td>${escapeHtml(r.memberName)}</td></tr>
      <tr><td>Membership Number</td><td>${escapeHtml(r.membershipNumber)}</td></tr>
      <tr><td>Chama Name</td><td>${escapeHtml(r.chamaName)}</td></tr>
      <tr><td>Chama Number</td><td>${escapeHtml(r.chamaNumber)}</td></tr>
      <tr><td>Payment Purpose</td><td>${escapeHtml(r.purpose)}</td></tr>
      <tr><td>Amount Paid</td><td>${escapeHtml(r.amountFormatted)}</td></tr>
      <tr><td>M-Pesa Phone Number</td><td>${escapeHtml(r.phoneNumber)}</td></tr>
      <tr><td>Payment Date &amp; Time</td><td>${escapeHtml(r.paymentDate)} at ${escapeHtml(r.paymentTime)}</td></tr>
      <tr><td>Payment Status</td><td>${escapeHtml(r.status)}</td></tr>
    </table>
    <p class="note">Generated by CHAMA YANGU Financial Ledger. Confirmed M-Pesa transaction codes cannot be altered.</p>
  </div>
</body>
</html>`;

      const blob = new Blob([receiptHtml], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chama-yangu-receipt-${r.mpesaCode || transactionId}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Receipt ${r.mpesaCode} downloaded.`);
    } catch (err) {
      showToast(err.message);
    }
  }

  let healthCache = null;
  async function getBackendHealth() {
    if (healthCache) return healthCache;
    try {
      healthCache = await global.ChamaApi.request("/api/health", { method: "GET" });
      return healthCache;
    } catch {
      return null;
    }
  }

  function ensureModalRoot() {
    let backdrop = document.getElementById("cy-mpesa-modal");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "cy-mpesa-modal";
      backdrop.className = "modal-backdrop";
      document.body.appendChild(backdrop);
    }
    return backdrop;
  }

  async function openMpesaModal({ purpose = "contribution", user, chama, loan = null, defaultAmount, onSuccess }) {
    if (!user || !chama) {
      showToast("Please log in first to make an M-Pesa payment.");
      return;
    }

    const health = await getBackendHealth();
    const isSim = Boolean(health && health.sandboxSimulationEnabled);
    const backdrop = ensureModalRoot();

    const isLoan = purpose === "loan_repayment";
    const suggestedAmount =
      defaultAmount !== undefined
        ? defaultAmount
        : isLoan && loan
          ? Math.min(Number(loan.totalOutstanding || 0), 5000) || Number(loan.totalOutstanding || 0)
          : Number(user.expectedContribution || chama.contributionAmount || 2000);

    const title = isLoan ? "REPAY LOAN WITH M-PESA" : "PAY WITH M-PESA";
    const subtitle = isLoan
      ? `Loan ${loan && loan.id ? loan.id : ""} • Outstanding Balance: ${formatKes(loan ? loan.totalOutstanding : 0)}`
      : `${chama.name} (${chama.chamaNumber}) • ${user.contributionFrequency || chama.frequency} Contribution`;

    backdrop.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="cy-mpesa-modal-title">
        <div class="modal-header">
          <div>
            <span class="eyebrow eyebrow-on-white">Safaricom M-Pesa Daraja STK Push</span>
            <h2 id="cy-mpesa-modal-title" style="margin:0.45rem 0 0.2rem;font-size:1.35rem;">${title}</h2>
            <p class="muted-on-white" style="margin:0;font-size:0.88rem;">${escapeHtml(subtitle)}</p>
          </div>
          <button type="button" class="modal-close" id="cy-modal-close" aria-label="Close payment modal">&times;</button>
        </div>

        <form id="cy-stk-form" class="form-grid">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label">Member Full Name</label>
              <input class="form-control" type="text" value="${escapeHtml(user.fullName)}" readonly />
            </div>
            <div class="form-group">
              <label class="form-label">Individual Membership Number</label>
              <input class="form-control" type="text" value="${escapeHtml(user.membershipNumber)}" readonly />
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label">Chama Name</label>
              <input class="form-control" type="text" value="${escapeHtml(chama.name)}" readonly />
            </div>
            <div class="form-group">
              <label class="form-label">Chama Number</label>
              <input class="form-control" type="text" value="${escapeHtml(chama.chamaNumber)}" readonly />
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="cy-stk-amount">${isLoan ? "Repayment Amount (KES)" : "Contribution Amount (KES)"}</label>
              <input id="cy-stk-amount" class="form-control" type="number" min="1" step="1" required value="${escapeHtml(suggestedAmount)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="cy-stk-phone">M-Pesa Phone Number</label>
              <input id="cy-stk-phone" class="form-control" type="tel" required placeholder="0712345678 or 254712345678" value="${escapeHtml(user.phone || "")}" />
            </div>
          </div>

          ${
            isSim
              ? `
                <div class="form-group">
                  <label class="form-label" for="cy-stk-sim">Daraja Sandbox Test Mode (Local Backend Simulation)</label>
                  <select id="cy-stk-sim" class="form-control">
                    <option value="success">Simulate Confirmed M-Pesa PIN Entry (Successful)</option>
                    <option value="cancel">Simulate Member Cancelling Prompt on Handset (Cancelled)</option>
                    <option value="fail">Simulate Insufficient Balance / Timeout (Failed)</option>
                  </select>
                </div>
              `
              : ""
          }

          <div class="stk-pin-notice">
            Security Notice: Never enter your M-Pesa PIN on the Chama Yangu website. After clicking Confirm Payment, Safaricom will push a prompt to your phone so you can enter your PIN privately.
          </div>

          <div id="cy-stk-alert" class="alert"></div>

          <button type="submit" id="cy-stk-submit" class="btn btn-primary btn-lg btn-block">
            Confirm Payment &amp; Send M-Pesa Prompt
          </button>
        </form>

        <div id="cy-stk-progress" style="display:none;">
          <div class="stk-stepper">
            <div class="stk-step done" id="step-1">
              <span class="stk-step-dot">1</span>
              <span>STK Push request sent via Daraja API</span>
            </div>
            <div class="stk-step active" id="step-2">
              <span class="stk-step-dot">2</span>
              <span>Check your Safaricom phone &amp; enter your M-Pesa PIN privately</span>
            </div>
            <div class="stk-step" id="step-3">
              <span class="stk-step-dot">3</span>
              <span>Awaiting Safaricom callback confirmation...</span>
            </div>
            <div class="stk-step" id="step-4">
              <span class="stk-step-dot">4</span>
              <span>Recording confirmed transaction &amp; updating balance</span>
            </div>
          </div>
          <div id="cy-stk-result-box" class="alert"></div>
          <div style="display:flex;gap:0.75rem;margin-top:1rem;">
            <button type="button" id="cy-stk-done-btn" class="btn btn-primary btn-block" style="display:none;">Done</button>
          </div>
        </div>
      </div>
    `;

    backdrop.classList.add("open");

    let pollTimer = null;
    const closeModal = () => {
      if (pollTimer) clearInterval(pollTimer);
      backdrop.classList.remove("open");
    };

    document.getElementById("cy-modal-close").addEventListener("click", closeModal);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const form = document.getElementById("cy-stk-form");
    const alertBox = document.getElementById("cy-stk-alert");
    const submitBtn = document.getElementById("cy-stk-submit");
    const progressEl = document.getElementById("cy-stk-progress");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      alertBox.className = "alert";
      alertBox.textContent = "";

      const amount = Number(document.getElementById("cy-stk-amount").value);
      const phoneNumber = document.getElementById("cy-stk-phone").value.trim();
      const simEl = document.getElementById("cy-stk-sim");
      const simulationOutcome = simEl ? simEl.value : undefined;

      submitBtn.disabled = true;
      submitBtn.textContent = "Sending STK Push...";

      try {
        const idempotencyKey =
          (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : `IDEM-${Date.now()}-${Math.random()}`);

        const resp = await global.ChamaApi.request("/api/mpesa/stkpush", {
          method: "POST",
          body: JSON.stringify({
            phoneNumber,
            amount,
            purpose,
            loanId: loan ? loan.id : null,
            idempotencyKey,
            simulationOutcome
          })
        });

        form.style.display = "none";
        progressEl.style.display = "block";

        const checkoutId = resp.checkoutRequestId;
        const resultBox = document.getElementById("cy-stk-result-box");
        const doneBtn = document.getElementById("cy-stk-done-btn");
        doneBtn.addEventListener("click", closeModal);

        pollTimer = setInterval(async () => {
          try {
            const statusResp = await global.ChamaApi.request(`/api/mpesa/status/${encodeURIComponent(checkoutId)}`);
            const tx = statusResp.transaction;
            if (!tx || tx.status === "Pending") return;

            clearInterval(pollTimer);
            document.getElementById("step-2").className = "stk-step done";
            document.getElementById("step-3").className = "stk-step done";

            if (tx.status === "Successful") {
              document.getElementById("step-4").className = "stk-step done";
              resultBox.className = "alert alert-success show";
              resultBox.innerHTML = `
                Payment Confirmed! M-Pesa Code: <strong>${escapeHtml(tx.mpesaCode)}</strong> &middot;
                Amount: <strong>${formatKes(tx.amount)}</strong> &middot;
                ${escapeHtml(tx.paymentDate)} ${escapeHtml(tx.paymentTime)}
              `;
              await global.ChamaApi.refreshSession().catch(() => {});
              if (typeof onSuccess === "function") onSuccess(tx);
            } else {
              document.getElementById("step-4").className = "stk-step";
              resultBox.className = "alert alert-error show";
              resultBox.textContent = `Payment ${tx.status}: ${tx.failureReason || "Transaction was not completed. Your balance was not changed."}`;
            }

            doneBtn.style.display = "inline-flex";
          } catch (pollErr) {
            clearInterval(pollTimer);
            resultBox.className = "alert alert-error show";
            resultBox.textContent = pollErr.message;
            doneBtn.style.display = "inline-flex";
          }
        }, 1800);
      } catch (err) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Confirm Payment & Send M-Pesa Prompt";
        alertBox.className = "alert alert-error show";
        alertBox.textContent = err.message;
      }
    });
  }

  global.ChamaUI = {
    formatKes,
    escapeHtml,
    showToast,
    renderLayout,
    renderStatusBadge,
    downloadReceipt,
    openMpesaModal
  };
})(window);
