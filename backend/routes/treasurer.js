const express = require("express");
const { readStore, mutateStore } = require("../services/store");
const { queryStkStatus } = require("../services/daraja");
const { expireTimedOutTransactions, createTreasurerAdjustment } = require("../services/payments");
const { requireAuth, requireTreasurer } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth, requireTreasurer);

router.get("/transactions", (req, res) => {
  expireTimedOutTransactions();
  const { status, code, member, date } = req.query;
  const db = readStore();

  const chamaTransactions = db.transactions.filter((t) => t.chamaNumber === req.user.chamaId);

  const filtered = chamaTransactions.filter((tx) => {
    if (status && status !== "all" && tx.status.toLowerCase() !== String(status).toLowerCase()) {
      return false;
    }
    if (code) {
      const q = String(code).trim().toLowerCase();
      const matchCode = String(tx.mpesaCode || "").toLowerCase().includes(q);
      const matchCheckout = String(tx.checkoutRequestId || "").toLowerCase().includes(q);
      if (!matchCode && !matchCheckout) return false;
    }
    if (member) {
      const m = String(member).trim().toLowerCase();
      const matchName = String(tx.memberName || "").toLowerCase().includes(m);
      const matchNum = String(tx.membershipNumber || "").toLowerCase().includes(m);
      if (!matchName && !matchNum) return false;
    }
    if (date) {
      const d = String(date).trim().toLowerCase();
      const isoDate = String(tx.createdAt || "").slice(0, 10).toLowerCase();
      const dispDate = String(tx.paymentDate || "").toLowerCase();
      if (isoDate !== d && !dispDate.includes(d)) return false;
    }
    return true;
  });

  const summary = {
    totalCount: chamaTransactions.length,
    successfulCount: chamaTransactions.filter((t) => t.status === "Successful").length,
    pendingCount: chamaTransactions.filter((t) => t.status === "Pending").length,
    failedCount: chamaTransactions.filter((t) => t.status === "Failed" || t.status === "Cancelled").length,
    successfulVolume: chamaTransactions
      .filter((t) => t.status === "Successful")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0),
    unreconciledCount: chamaTransactions.filter((t) => !t.reconciled).length
  };

  return res.json({
    transactions: filtered,
    summary
  });
});

// Explicitly forbid direct tampering with confirmed M-Pesa transaction amounts or codes
function rejectImmutableMutation(req, res) {
  return res.status(403).json({
    error: "Confirmed M-Pesa transaction amounts and transaction codes are immutable. Use the auditable adjustment process instead."
  });
}

router.put("/transactions/:id", rejectImmutableMutation);
router.patch("/transactions/:id", rejectImmutableMutation);

router.post("/reconcile", async (req, res) => {
  try {
    expireTimedOutTransactions();
    const db = readStore();
    const candidates = db.transactions.filter(
      (t) => t.chamaNumber === req.user.chamaId && !t.reconciled
    );

    const results = [];
    for (const tx of candidates) {
      let darajaCheck = null;
      if (!tx.isDemo && tx.checkoutRequestId && !tx.checkoutRequestId.startsWith("ws_CO_SIM_")) {
        try {
          darajaCheck = await queryStkStatus(tx.checkoutRequestId);
        } catch (err) {
          darajaCheck = { checked: false, error: err.message };
        }
      }

      mutateStore((state) => {
        const target = state.transactions.find((item) => item.id === tx.id);
        if (target && target.status !== "Pending") {
          target.reconciled = true;
          target.reconciledAt = new Date().toISOString();
          target.reconciledBy = req.user.fullName;
        }
        state.reconciliations = state.reconciliations || [];
        state.reconciliations.unshift({
          id: `REC-${Date.now()}-${tx.id}`,
          transactionId: tx.id,
          mpesaCode: tx.mpesaCode,
          statusAtCheck: target ? target.status : tx.status,
          reconciled: Boolean(target && target.reconciled),
          checkedBy: req.user.fullName,
          checkedAt: new Date().toISOString(),
          darajaCheck
        });
      });

      results.push({
        transactionId: tx.id,
        mpesaCode: tx.mpesaCode,
        status: tx.status,
        note: tx.status === "Pending" ? "Still awaiting Safaricom callback confirmation" : "Reconciled against ledger"
      });
    }

    return res.json({
      message: `Reconciliation complete. Checked ${candidates.length} unreconciled transaction(s).`,
      checkedCount: candidates.length,
      results
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get("/adjustments", (req, res) => {
  const db = readStore();
  const adjustments = (db.adjustments || []).filter((a) => a.chamaNumber === req.user.chamaId);
  return res.json({ adjustments });
});

router.post("/adjustments", (req, res) => {
  try {
    const { transactionId, adjustmentType, amountDelta, reason } = req.body || {};
    const adjustment = createTreasurerAdjustment({
      treasurerUser: req.user,
      transactionId,
      adjustmentType,
      amountDelta,
      reason
    });
    return res.status(201).json({
      message: "Auditable adjustment recorded without modifying original M-Pesa record.",
      adjustment
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router.get("/report", (req, res) => {
  expireTimedOutTransactions();
  const db = readStore();
  const chama = db.chamas.find((c) => c.chamaNumber === req.user.chamaId);
  const txs = db.transactions.filter((t) => t.chamaNumber === req.user.chamaId);
  const adjustments = (db.adjustments || []).filter((a) => a.chamaNumber === req.user.chamaId);

  if (req.query.format === "csv") {
    const headers = [
      "M-Pesa Code",
      "Member Name",
      "Membership Number",
      "Chama Name",
      "Chama Number",
      "Purpose",
      "Amount (KES)",
      "Date",
      "Time",
      "Status",
      "Phone Number",
      "Reconciled"
    ];
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = txs.map((t) =>
      [
        t.mpesaCode,
        t.memberName,
        t.membershipNumber,
        t.chamaName,
        t.chamaNumber,
        t.purpose,
        t.amount,
        t.paymentDate,
        t.paymentTime,
        t.status,
        t.phoneNumber,
        t.reconciled ? "Yes" : "No"
      ]
        .map(escapeCsv)
        .join(",")
    );
    const csv = [headers.map(escapeCsv).join(","), ...rows].join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="chama-yangu-mpesa-report-${req.user.chamaId}.csv"`);
    return res.send(csv);
  }

  return res.json({
    generatedAt: new Date().toISOString(),
    generatedBy: req.user.fullName,
    chama,
    totals: {
      totalTransactions: txs.length,
      confirmedKes: txs.filter((t) => t.status === "Successful").reduce((s, t) => s + Number(t.amount || 0), 0),
      pendingKes: txs.filter((t) => t.status === "Pending").reduce((s, t) => s + Number(t.amount || 0), 0),
      adjustmentsNetKes: adjustments.reduce((s, a) => s + Number(a.amountDelta || 0), 0)
    },
    transactions: txs,
    adjustments
  });
});

module.exports = router;
