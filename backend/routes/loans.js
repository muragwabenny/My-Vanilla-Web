const express = require("express");
const { readStore } = require("../services/store");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/me", requireAuth, (req, res) => {
  const db = readStore();
  const loan = db.loans.find((l) => l.userId === req.user.id) || {
    id: null,
    userId: req.user.id,
    chamaId: req.user.chamaId,
    principalAmount: 0,
    remainingPrincipal: 0,
    outstandingInterest: 0,
    amountRepaid: 0,
    interestRatePercent: 10,
    status: "No Active Loan",
    repaymentRule: "Accrued interest is settled first, then remaining payment reduces loan principal.",
    repaymentHistory: []
  };

  const totalOutstanding = Number(loan.remainingPrincipal || 0) + Number(loan.outstandingInterest || 0);
  return res.json({
    loan: {
      ...loan,
      totalOutstanding
    }
  });
});

module.exports = router;
