(function () {
  window.ChamaUI.renderLayout("portal");

  const alertBox = document.getElementById("portal-alert");
  const tabs = document.querySelectorAll(".portal-tab");
  const panelMembers = document.getElementById("portal-panel-members");
  const panelTx = document.getElementById("portal-panel-contributions");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const target = tab.getAttribute("data-tab");
      panelMembers.style.display = target === "members" ? "block" : "none";
      panelTx.style.display = target === "contributions" ? "block" : "none";
    });
  });

  async function loadPortal() {
    const token = window.ChamaApi.getToken();
    if (!token) {
      window.location.href = "./login.html";
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const chamaParam = params.get("chama") || "current";

    try {
      const session = await window.ChamaApi.refreshSession();
      const data = await window.ChamaApi.request(`/api/chamas/${encodeURIComponent(chamaParam)}/portal`);

      document.getElementById("portal-chama-code").textContent = `${data.chama.chamaNumber} · Paybill ${data.chama.paybillShortCode}`;
      document.getElementById("portal-chama-name").textContent = data.chama.name;
      document.getElementById("portal-chama-desc").textContent = data.chama.description;
      document.getElementById("portal-pool-pill").textContent = `Total Pool: ${window.ChamaUI.formatKes(data.chama.totalPool)}`;

      if (session && session.user && session.user.role === "treasurer") {
        document.getElementById("portal-treasurer-link").style.display = "inline-flex";
      }

      document.getElementById("portal-members-body").innerHTML = (data.members || [])
        .map(
          (m) => `
          <tr>
            <td><strong>${window.ChamaUI.escapeHtml(m.fullName)}</strong></td>
            <td><span class="tx-code">${window.ChamaUI.escapeHtml(m.membershipNumber)}</span></td>
            <td style="text-transform:capitalize;">${window.ChamaUI.escapeHtml(m.role)}</td>
            <td>${window.ChamaUI.escapeHtml(m.contributionFrequency)}</td>
            <td class="num">${window.ChamaUI.formatKes(m.totalSavings)}</td>
          </tr>
        `
        )
        .join("");

      document.getElementById("portal-tx-body").innerHTML = (data.recentContributions || [])
        .map(
          (t) => `
          <tr>
            <td><span class="tx-code">${window.ChamaUI.escapeHtml(t.mpesaCode)}</span></td>
            <td>${window.ChamaUI.escapeHtml(t.memberName)}</td>
            <td>${window.ChamaUI.escapeHtml(t.paymentDate)}</td>
            <td class="num">${window.ChamaUI.formatKes(t.amount)}</td>
            <td>${window.ChamaUI.renderStatusBadge(t.status)}</td>
          </tr>
        `
        )
        .join("");

      document.getElementById("portal-pay-btn").onclick = () => {
        window.ChamaUI.openMpesaModal({
          purpose: "contribution",
          user: session.user,
          chama: data.chama,
          onSuccess: loadPortal
        });
      };
    } catch (err) {
      alertBox.className = "alert alert-error show";
      alertBox.textContent = err.message;
    }
  }

  loadPortal();
})();
