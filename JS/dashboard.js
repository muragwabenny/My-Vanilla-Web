(function () {
  window.ChamaUI.renderLayout("dashboard");

  const alertBox = document.getElementById("dash-alert");
  let currentUser = null;
  let currentChama = null;
  let currentLoan = null;

  async function loadDashboard() {
    if (!window.ChamaApi.getToken()) {
      window.location.href = "./login.html";
      return;
    }

    try {
      const [session, historyRes, loanRes] = await Promise.all([
        window.ChamaApi.refreshSession(),
        window.ChamaApi.request("/api/mpesa/history"),
        window.ChamaApi.request("/api/loans/me")
      ]);

      currentUser = session.user;
      currentChama = session.chama;
      currentLoan = loanRes.loan;

      document.getElementById("dash-chama-badge").textContent = `${currentChama.name} · ${currentChama.chamaNumber}`;
      document.getElementById("dash-greeting").textContent = `Jambo, ${currentUser.fullName}`;
      document.getElementById("dash-member-meta").textContent =
        `Membership No: ${currentUser.membershipNumber} · M-Pesa Phone: ${currentUser.phone} · Role: ${currentUser.role.toUpperCase()}`;

      if (currentUser.role === "treasurer" || currentUser.role === "admin") {
        document.getElementById("dash-treasurer-btn").style.display = "inline-flex";
      }

      // Update Four Financial Cards
      document.getElementById("card-contribution").textContent = window.ChamaUI.formatKes(
        currentUser.expectedContribution || currentChama.contributionAmount
      );
      document.getElementById("card-frequency").textContent =
        currentUser.contributionFrequency || currentChama.frequency || "Weekly";
      document.getElementById("card-savings").textContent = window.ChamaUI.formatKes(currentUser.totalSavings || 0);
      document.getElementById("card-loan").textContent = window.ChamaUI.formatKes(currentLoan.totalOutstanding || 0);
      document.getElementById("card-interest").textContent = window.ChamaUI.formatKes(currentLoan.outstandingInterest || 0);

      // Update M-Pesa Transaction History table
      const txs = historyRes.transactions || [];
      const historyBody = document.getElementById("mpesa-history-body");
      if (!txs.length) {
        historyBody.innerHTML = `<tr><td colspan="5">No M-Pesa transactions recorded yet.</td></tr>`;
      } else {
        historyBody.innerHTML = txs
          .map(
            (tx) => `
            <tr>
              <td><span class="tx-code">${window.ChamaUI.escapeHtml(tx.mpesaCode)}</span></td>
              <td>${window.ChamaUI.escapeHtml(tx.paymentDate)}</td>
              <td class="num">${window.ChamaUI.formatKes(tx.amount)}</td>
              <td>${window.ChamaUI.renderStatusBadge(tx.status)}</td>
              <td>
                <button type="button" class="btn btn-sm btn-outline-brown download-receipt-btn" data-tx-id="${window.ChamaUI.escapeHtml(tx.id)}">
                  Download Receipt
                </button>
              </td>
            </tr>
          `
          )
          .join("");

        historyBody.querySelectorAll(".download-receipt-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            window.ChamaUI.downloadReceipt(btn.getAttribute("data-tx-id"));
          });
        });
      }

      // Update Loan Details
      document.getElementById("loan-id-pill").textContent = currentLoan.id
        ? `Loan ${currentLoan.id}`
        : "No Active Loan";
      document.getElementById("loan-rule-text").textContent = currentLoan.repaymentRule || "";
      document.getElementById("loan-total-outstanding").textContent = window.ChamaUI.formatKes(
        currentLoan.totalOutstanding || 0
      );
      document.getElementById("loan-remaining-principal").textContent = window.ChamaUI.formatKes(
        currentLoan.remainingPrincipal || 0
      );
      document.getElementById("loan-outstanding-interest").textContent = window.ChamaUI.formatKes(
        currentLoan.outstandingInterest || 0
      );
      document.getElementById("loan-amount-repaid").textContent = window.ChamaUI.formatKes(
        currentLoan.amountRepaid || 0
      );
      document.getElementById("loan-status-text").textContent = currentLoan.status || "No Active Loan";

      const repayBtn = document.getElementById("repay-loan-btn");
      repayBtn.disabled = Number(currentLoan.totalOutstanding || 0) <= 0;

      const repHistory = currentLoan.repaymentHistory || [];
      const repBody = document.getElementById("loan-repayment-body");
      if (!repHistory.length) {
        repBody.innerHTML = `<tr><td colspan="6">No loan repayments recorded yet.</td></tr>`;
      } else {
        repBody.innerHTML = repHistory
          .map(
            (rep) => `
            <tr>
              <td><span class="tx-code">${window.ChamaUI.escapeHtml(rep.mpesaCode)}</span></td>
              <td>${window.ChamaUI.escapeHtml(rep.date)} · ${window.ChamaUI.escapeHtml(rep.time)}</td>
              <td class="num">${window.ChamaUI.formatKes(rep.interestPaid)}</td>
              <td class="num">${window.ChamaUI.formatKes(rep.principalPaid)}</td>
              <td class="num">${window.ChamaUI.formatKes(rep.amount)}</td>
              <td>${window.ChamaUI.renderStatusBadge(rep.status)}</td>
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

  function openContributionPayment() {
    window.ChamaUI.openMpesaModal({
      purpose: "contribution",
      user: currentUser,
      chama: currentChama,
      onSuccess: () => {
        window.ChamaUI.showToast("Contribution confirmed! Updating your savings ledger.");
        loadDashboard();
      }
    });
  }

  document.getElementById("dash-pay-btn").addEventListener("click", openContributionPayment);
  document.getElementById("pay-contribution-now-btn").addEventListener("click", openContributionPayment);
  document.getElementById("history-pay-btn").addEventListener("click", openContributionPayment);

  document.getElementById("repay-loan-btn").addEventListener("click", () => {
    window.ChamaUI.openMpesaModal({
      purpose: "loan_repayment",
      user: currentUser,
      chama: currentChama,
      loan: currentLoan,
      onSuccess: () => {
        window.ChamaUI.showToast("Loan repayment confirmed! Updating remaining loan balance and interest.");
        loadDashboard();
      }
    });
  });

  loadDashboard();
})();
