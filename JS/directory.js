(function () {
  window.ChamaUI.renderLayout("directory");

  const grid = document.getElementById("dir-grid");
  const alertBox = document.getElementById("dir-alert");
  const searchInput = document.getElementById("dir-search");
  const freqSelect = document.getElementById("dir-frequency");
  const searchBtn = document.getElementById("dir-search-btn");

  async function loadDirectory() {
    const q = encodeURIComponent(searchInput.value.trim());
    const frequency = encodeURIComponent(freqSelect.value);
    try {
      const data = await window.ChamaApi.request(`/api/chamas?q=${q}&frequency=${frequency}`);
      const currentUser = window.ChamaApi.getStoredUser();
      const chamas = data.chamas || [];

      if (!chamas.length) {
        grid.innerHTML = `<div class="card-white"><p style="margin:0;">No chamas matched your search criteria.</p></div>`;
        return;
      }

      grid.innerHTML = chamas
        .map((c) => {
          const isCurrent = currentUser && currentUser.chamaId === c.chamaNumber;
          return `
            <article class="card-white chama-card">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.5rem;">
                  <span class="eyebrow eyebrow-on-white">${window.ChamaUI.escapeHtml(c.chamaNumber)}</span>
                  <span style="font-size:0.82rem;font-weight:700;color:#6F5149;">${window.ChamaUI.escapeHtml(c.location)}</span>
                </div>
                <h2 style="margin:0.25rem 0 0.45rem;font-size:1.3rem;">${window.ChamaUI.escapeHtml(c.name)}</h2>
                <p class="muted-on-white" style="margin:0 0 1rem;font-size:0.92rem;">${window.ChamaUI.escapeHtml(c.description)}</p>
                <div class="chama-meta-list">
                  <div class="chama-meta-item">
                    <small>Contribution</small>
                    <strong>${window.ChamaUI.formatKes(c.contributionAmount)} / ${window.ChamaUI.escapeHtml(c.frequency)}</strong>
                  </div>
                  <div class="chama-meta-item">
                    <small>Total Chama Pool</small>
                    <strong>${window.ChamaUI.formatKes(c.totalPool)}</strong>
                  </div>
                  <div class="chama-meta-item">
                    <small>Active Members</small>
                    <strong>${Number(c.memberCount)} Members</strong>
                  </div>
                  <div class="chama-meta-item">
                    <small>M-Pesa Paybill</small>
                    <strong>${window.ChamaUI.escapeHtml(c.paybillShortCode)}</strong>
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
                <button
                  type="button"
                  class="btn ${isCurrent ? "btn-outline-brown" : "btn-primary"} join-chama-btn"
                  data-chama-id="${window.ChamaUI.escapeHtml(c.chamaNumber)}"
                  ${isCurrent ? "disabled" : ""}
                >
                  ${isCurrent ? "Current Active Chama" : "Join This Chama"}
                </button>
                <a class="btn btn-outline-brown" href="./portal.html?chama=${encodeURIComponent(c.chamaNumber)}">View Portal</a>
              </div>
            </article>
          `;
        })
        .join("");

      grid.querySelectorAll(".join-chama-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const user = window.ChamaApi.getStoredUser();
          if (!user) {
            window.location.href = "./login.html";
            return;
          }
          const id = btn.getAttribute("data-chama-id");
          try {
            const res = await window.ChamaApi.request(`/api/chamas/${encodeURIComponent(id)}/join`, {
              method: "POST"
            });
            window.ChamaApi.setSession({ user: res.user, chama: res.chama });
            window.ChamaUI.showToast(res.message);
            loadDirectory();
          } catch (err) {
            window.ChamaUI.showToast(err.message);
          }
        });
      });
    } catch (err) {
      alertBox.className = "alert alert-error show";
      alertBox.textContent = err.message;
    }
  }

  searchBtn.addEventListener("click", loadDirectory);
  searchInput.addEventListener("input", loadDirectory);
  freqSelect.addEventListener("change", loadDirectory);

  loadDirectory();
})();
