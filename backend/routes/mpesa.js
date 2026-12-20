const express = require("express");
const { config } = require("../config");
const { readStore } = require("../services/store");
const { initiateStkPush, queryStkStatus, normalizeKenyanPhone } = require("../services/daraja");
const {
  expireTimedOutTransactions,
  checkDuplicateSubmission,
  recordPendingStkTransaction,
  processDarajaCallback,
  scheduleSandboxSimulationCallback
} = require("../services/payments");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/stkpush", requireAuth, async (req, res) => {
  try {
    expireTimedOutTransactions();

    const { phoneNumber, amount, purpose = "contribution", loanId, idempotencyKey, simulationOutcome } = req.body || {};
    const parsedAmount = Math.round(Number(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
      return res.status(400).json({ error: "Please enter a valid KES amount (minimum KES 1)." });
    }

    const normalizedPhone = normalizeKenyanPhone(phoneNumber || req.user.phone);
    const db = readStore();
    const chama = db.chamas.find((c) => c.chamaNumber === req.user.chamaId || c.id === req.user.chamaId) || db.chamas[0];

    const dup = checkDuplicateSubmission({
      userId: req.user.id,
      amount: parsedAmount,
      purpose,
      idempotencyKey
    });

    if (dup.duplicate) {
      return res.status(409).json({
        error:
          dup.reason === "active_pending_request"
            ? "A matching M-Pesa STK Push prompt is already awaiting PIN confirmation on your phone."
            : "Duplicate transaction request blocked.",
        transaction: dup.transaction
      });
    }

    const accountReference = purpose === "loan_repayment" ? (loanId || req.user.membershipNumber) : chama.chamaNumber;
    const transactionDesc = purpose === "loan_repayment" ? "Chama Loan Repay" : "Chama Contribution";

    const stkResponse = await initiateStkPush({
      phone: normalizedPhone,
      amount: parsedAmount,
      accountReference,
      transactionDesc
    });

    const transaction = recordPendingStkTransaction({
      user: req.user,
      chama,
      amount: parsedAmount,
      phoneNumber: normalizedPhone,
      purpose,
      loanId,
      idempotencyKey,
      stkResponse
    });

    if (stkResponse.mode === "sandbox_simulation") {
      scheduleSandboxSimulationCallback(
        stkResponse.checkoutRequestId,
        stkResponse.merchantRequestId,
        parsedAmount,
        normalizedPhone,
        simulationOutcome || "success"
      );
    }

    return res.status(202).json({
      message: stkResponse.customerMessage,
      mode: stkResponse.mode,
      checkoutRequestId: stkResponse.checkoutRequestId,
      merchantRequestId: stkResponse.merchantRequestId,
      transaction
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Safaricom Daraja STK Push Callback endpoint
router.post("/callback", (req, res) => {
  try {
    if (config.daraja.callbackToken) {
      const provided = req.query.token || req.headers["x-daraja-token"] || "";
      if (provided !== config.daraja.callbackToken) {
        return res.status(403).json({ ResultCode: 1, ResultDesc: "Invalid callback verification token." });
      }
    }

    const result = processDarajaCallback(req.body);
    return res.json({
      ResultCode: 0,
      ResultDesc: "Callback processed successfully",
      transactionId: result.transaction.id,
      status: result.transaction.status
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      ResultCode: 1,
      ResultDesc: err.message
    });
  }
});

router.get("/status/:checkoutRequestId", requireAuth, (req, res) => {
  expireTimedOutTransactions();
  const db = readStore();
  const tx = db.transactions.find(
    (t) => t.checkoutRequestId === req.params.checkoutRequestId && (t.userId === req.user.id || req.user.role === "treasurer")
  );
  if (!tx) {
    return res.status(404).json({ error: "Transaction status record not found." });
  }
  return res.json({ transaction: tx });
});

router.post("/query/:checkoutRequestId", requireAuth, async (req, res) => {
  try {
    expireTimedOutTransactions();
    const db = readStore();
    const tx = db.transactions.find(
      (t) => t.checkoutRequestId === req.params.checkoutRequestId && (t.userId === req.user.id || req.user.role === "treasurer")
    );
    if (!tx) {
      return res.status(404).json({ error: "Transaction not found." });
    }
    const queryResult = await queryStkStatus(tx.checkoutRequestId);
    return res.json({ transaction: tx, queryResult });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router.get("/history", requireAuth, (req, res) => {
  expireTimedOutTransactions();
  const db = readStore();
  const transactions = db.transactions.filter((t) => t.userId === req.user.id);
  return res.json({ transactions });
});

router.get("/receipt/:id", requireAuth, (req, res) => {
  const db = readStore();
  const tx = db.transactions.find(
    (t) => t.id === req.params.id && (t.userId === req.user.id || req.user.role === "treasurer")
  );
  if (!tx) {
    return res.status(404).json({ error: "Receipt record not found." });
  }

  return res.json({
    receipt: {
      platform: "CHAMA YANGU",
      receiptId: `RCPT-${tx.mpesaCode}-${tx.id}`,
      mpesaCode: tx.mpesaCode,
      memberName: tx.memberName,
      membershipNumber: tx.membershipNumber,
      chamaName: tx.chamaName,
      chamaNumber: tx.chamaNumber,
      purpose: tx.purpose === "loan_repayment" ? "Loan Repayment" : "Chama Contribution",
      amountFormatted: `KES ${Number(tx.amount).toLocaleString("en-KE")}`,
      amount: tx.amount,
      currency: tx.currency,
      paymentDate: tx.paymentDate,
      paymentTime: tx.paymentTime,
      status: tx.status,
      phoneNumber: tx.phoneNumber,
      issuedAt: new Date().toISOString()
    }
  });
});

module.exports = router;
