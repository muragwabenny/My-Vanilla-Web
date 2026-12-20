(function () {
  window.ChamaUI.renderLayout("treasurer");

  const alertBox = document.getElementById("tr-alert");
  const adjModal = document.getElementById("cy-adj-modal");
  const adjForm = document.getElementById("cy-adj-form");
  const adjAlert = document.getElementById("adj-alert");

  function closeAdjModal() {
    adjModal.classList.remove("open");
  }

  document.getElementById("cy-adj-close").addEventListener("click", closeAdjModal);
  adjModal.addEventListener("click", (e) => {
    if (e.target === adjModal) closeAdjModal();
  });

  async function loadTreasurerData() {
    if (!window.ChamaApi.getToken()) {
      window.location.href = "./login.html";
      return;
    }

    try {
      const session = await window.ChamaApi.refreshSession();
      if (!session || !session.user || (session.user.role !== "treasurer" && session.user.role !== "admin")) {
        alertBox.className = "alert alert-error show";
        alertBox.innerHTML = `Access denied: This area is restricted to authorized Chama Treasurers. <a href="./dashboard.html" style="text-decoration:underline;font-weight:800;">Return to My Dashboard</a>`;
        return;
      }

      document.getElementById("tr-chama-subtitle").textContent =
        `${session.chama.name} (${session.chama.chamaNumber}) · Authorized Treasurer: ${session.user.fullName}`;

      const params = new URLSearchParams();
      const code = document.getElementById("tr-filter-code").value.trim();
      const member = document.getElementById("tr-filter-member").value.trim();
      const date = document.getElementById("tr-filter-date").value;
      const status = document.getElementById("tr-filter-status").value;

      if (code) params.set("code", code);
      if (member) params.set("member", member);
      if (date) params.set("date", date);
      if (status) params.set("status", status);

      const [txRes, adjRes] = await Promise.all([
        window.ChamaApi.request(`/api/treasurer/transactions?${params.toString()}`),
        window.ChamaApi.request("/api/treasurer/adjustments")
      ]);

      const sum = txRes.summary || {};
      document.getElementById("tr-sum-volume").textContent = window.ChamaUI.formatKes(sum.successfulVolume || 0);
      document.getElementById("tr-sum-success").textContent = String(sum.successfulCount || 0);
      document.getElementById("tr-sum-pending").textContent = String(sum.pendingCount || 0);
      document.getElementById("tr-sum-failed").textContent = String(sum.failedCount || 0);

      const txs = txRes.transactions || [];
      const tbody = document.getElementById("tr-tx-body");
      if (!txs.length) {
        tbody.innerHTML = `<tr><td colspan="10">No transactions matched the current filter.</td></tr>`;
      } else {
        tbody.innerHTML = txs
          .map(
            (tx) => `
            <tr>
              <td><span class="tx-code">${window.ChamaUI.escapeHtml(tx.mpesaCode)}</span></td>
              <td><strong>${window.ChamaUI.escapeHtml(tx.memberName)}</strong></td>
              <td>${window.ChamaUI.escapeHtml(tx.membershipNumber)}</td>
              <td>${tx.purpose === "loan_repayment" ? "Loan Repayment" : "Contribution"}</td>
              <td>${window.ChamaUI.escapeHtml(tx.phoneNumber)}</td>
              <td>${window.ChamaUI.escapeHtml(tx.paymentDate)} · ${window.ChamaUI.escapeHtml(tx.paymentTime)}</td>
              <td class="num">${window.ChamaUI.formatKes(tx.amount)}</td>
              <td>${window.ChamaUI.renderStatusBadge(tx.status)}</td>
              <td>${tx.reconciled ? "Reconciled" : "Unreconciled"}</td>
              <td>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-brown open-adj-btn"
                  data-id="${window.ChamaUI.escapeHtml(tx.id)}"
                  data-code="${window.ChamaUI.escapeHtml(tx.mpesaCode)}"
                  data-member="${window.ChamaUI.escapeHtml(tx.memberName)}"
                >
                  Record Adjustment
                </button>
              </td>
            </tr>
          `
          )
          .join("");

        tbody.querySelectorAll(".open-adj-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            document.getElementById("adj-tx-id").value = btn.getAttribute("data-id");
            document.getElementById("adj-tx-code").value = btn.getAttribute("data-code");
            document.getElementById("adj-tx-member").value = btn.getAttribute("data-member");
            adjTypeSelect.value = "credit_adjustment";
            adjAmountInput.readOnly = false;
            adjAmountInput.value = "";
            document.getElementById("adj-reason").value = "";
            adjAlert.className = "alert";
            adjModal.classList.add("open");
          });
        });
      }

      const adjs = adjRes.adjustments || [];
      const adjBody = document.getElementById("tr-adj-body");
      if (!adjs.length) {
        adjBody.innerHTML = `<tr><td colspan="8">No manual adjustments have been recorded. All ledger entries match original M-Pesa records.</td></tr>`;
      } else {
        adjBody.innerHTML = adjs
          .map(
            (a) => `
            <tr>
              <td><span class="tx-code">${window.ChamaUI.escapeHtml(a.id)}</span></td>
              <td><span class="tx-code">${window.ChamaUI.escapeHtml(a.mpesaCode)}</span></td>
              <td>${window.ChamaUI.escapeHtml(a.memberName)}</td>
              <td>${window.ChamaUI.escapeHtml(a.adjustmentType)}</td>
              <td class="num">${window.ChamaUI.formatKes(a.amountDelta)}</td>
              <td>${window.ChamaUI.escapeHtml(a.reason)}</td>
              <td>${window.ChamaUI.escapeHtml(a.recordedByName)}</td>
              <td>${new Date(a.createdAt).toLocaleString("en-KE")}</td>
            </tr>
          `
          )
          .join("");
      }
    } catch (err) {
      alertBox.className = "alert alert-error show";
      alertBox.textContent = err.message;
    }
  }

  document.getElementById("tr-apply-filters").addEventListener("click", loadTreasurerData);
  document.getElementById("tr-filter-status").addEventListener("change", loadTreasurerData);
  document.getElementById("tr-filter-code").addEventListener("input", loadTreasurerData);
  document.getElementById("tr-filter-member").addEventListener("input", loadTreasurerData);
  document.getElementById("tr-filter-date").addEventListener("change", loadTreasurerData);

  document.getElementById("tr-reconcile-btn").addEventListener("click", async () => {
    try {
      const res = await window.ChamaApi.request("/api/treasurer/reconcile", { method: "POST" });
      window.ChamaUI.showToast(res.message);
      loadTreasurerData();
    } catch (err) {
      window.ChamaUI.showToast(err.message);
    }
  });

  document.getElementById("tr-export-csv-btn").addEventListener("click", async () => {
    try {
      const csv = await window.ChamaApi.request("/api/treasurer/report?format=csv", { method: "GET" });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chama-yangu-mpesa-financial-report.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      window.ChamaUI.showToast("Financial report CSV downloaded.");
    } catch (err) {
      window.ChamaUI.showToast(err.message);
    }
  });

  const adjTypeSelect = document.getElementById("adj-type");
  const adjAmountInput = document.getElementById("adj-amount");

  adjTypeSelect.addEventListener("change", () => {
    if (adjTypeSelect.value === "reconciliation_note") {
      adjAmountInput.value = "0";
      adjAmountInput.readOnly = true;
    } else {
      adjAmountInput.readOnly = false;
      if (adjAmountInput.value === "0") adjAmountInput.value = "";
    }
  });

  adjForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    adjAlert.className = "alert";
    try {
      const res = await window.ChamaApi.request("/api/treasurer/adjustments", {
        method: "POST",
        body: JSON.stringify({
          transactionId: document.getElementById("adj-tx-id").value,
          adjustmentType: document.getElementById("adj-type").value,
          amountDelta: Number(document.getElementById("adj-amount").value),
          reason: document.getElementById("adj-reason").value.trim()
        })
      });
      window.ChamaUI.showToast(res.message);
      closeAdjModal();
      loadTreasurerData();
    } catch (err) {
      adjAlert.className = "alert alert-error show";
      adjAlert.textContent = err.message;
    }
  });

  loadTreasurerData();
})();
