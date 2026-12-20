const express = require("express");
const { readStore, mutateStore } = require("../services/store");
const { requireAuth, sanitizeUser } = require("../middleware/auth");

const router = express.Router();

router.get("/", (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase();
  const frequency = String(req.query.frequency || "").trim().toLowerCase();
  const db = readStore();

  const chamas = db.chamas.filter((chama) => {
    const matchesText =
      !q ||
      chama.name.toLowerCase().includes(q) ||
      chama.chamaNumber.toLowerCase().includes(q) ||
      chama.category.toLowerCase().includes(q) ||
      chama.location.toLowerCase().includes(q);
    const matchesFreq = !frequency || frequency === "all" || chama.frequency.toLowerCase() === frequency;
    return matchesText && matchesFreq;
  });

  return res.json({ chamas });
});

router.post("/:id/join", requireAuth, (req, res) => {
  const chamaId = req.params.id;
  try {
    const result = mutateStore((db) => {
      const chama = db.chamas.find((c) => c.id === chamaId || c.chamaNumber === chamaId);
      if (!chama) {
        const err = new Error("Chama not found.");
        err.statusCode = 404;
        throw err;
      }

      const user = db.users.find((u) => u.id === req.user.id);
      if (user.chamaId !== chama.chamaNumber) {
        user.chamaId = chama.chamaNumber;
        user.expectedContribution = chama.contributionAmount;
        user.contributionFrequency = chama.frequency;
        chama.memberCount = Number(chama.memberCount || 0) + 1;
      }
      return { user: sanitizeUser(user), chama };
    });

    return res.json({
      message: `Joined ${result.chama.name} (${result.chama.chamaNumber}).`,
      ...result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router.get("/:id/portal", requireAuth, (req, res) => {
  const db = readStore();
  const targetId = req.params.id === "current" ? req.user.chamaId : req.params.id;
  const chama = db.chamas.find((c) => c.id === targetId || c.chamaNumber === targetId);
  if (!chama) {
    return res.status(404).json({ error: "Chama not found." });
  }

  const members = db.users
    .filter((u) => u.chamaId === chama.chamaNumber)
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      membershipNumber: u.membershipNumber,
      role: u.role,
      expectedContribution: u.expectedContribution,
      contributionFrequency: u.contributionFrequency,
      totalSavings: u.totalSavings,
      joinedAt: u.joinedAt
    }));

  const recentContributions = db.transactions
    .filter((t) => t.chamaNumber === chama.chamaNumber)
    .slice(0, 12);

  return res.json({
    chama,
    members,
    recentContributions
  });
});

module.exports = router;
