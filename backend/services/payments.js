const crypto = require("crypto");
const { config } = require("../config");
const { mutateStore, readStore } = require("./store");
const { formatDisplayDate, formatDisplayTime } = require("./daraja");

function generateMpesaReceiptCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "CY";
  for (let i = 0; i < 8; i += 1) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function expireTimedOutTransactions() {
  const cutoffMs = Date.now() - config.stkTimeoutSeconds * 1000;
  return mutateStore((db) => {
    let expiredCount = 0;
    for (const tx of db.transactions) {
      if (tx.status === "Pending" && !tx.isDemo) {
        const createdMs = Date.parse(tx.createdAt);
        if (Number.isFinite(createdMs) && createdMs < cutoffMs) {
          tx.status = "Failed";
          tx.failureReason = `Payment request timed out after ${config.stkTimeoutSeconds}s without M-Pesa PIN confirmation.`;
          tx.updatedAt = new Date().toISOString();
          expiredCount += 1;
        }
      }
    }
    return expiredCount;
  });
}

function checkDuplicateSubmission({ userId, amount, purpose, idempotencyKey }) {
  const db = readStore();

  if (idempotencyKey) {
    const existingByKey = db.transactions.find((t) => t.idempotencyKey === idempotencyKey);
    if (existingByKey) {
      return { duplicate: true, reason: "idempotency_replay", transaction: existingByKey };
    }
  }

  const thirtySecondsAgo = Date.now() - 30_000;
  const recentPending = db.transactions.find(
    (t) =>
      t.userId === userId &&
      t.purpose === purpose &&
      Number(t.amount) === Number(amount) &&
      t.status === "Pending" &&
      !t.isDemo &&
      Date.parse(t.createdAt) >= thirtySecondsAgo
  );

  if (recentPending) {
    return { duplicate: true, reason: "active_pending_request", transaction: recentPending };
  }

  return { duplicate: false };
}

function recordPendingStkTransaction({
  user,
  chama,
  amount,
  phoneNumber,
  purpose,
  loanId,
  idempotencyKey,
  stkResponse
}) {
  const now = new Date();
  return mutateStore((db) => {
    const tx = {
      id: `TX-${Date.now()}-${crypto.randomInt(100, 999)}`,
      mpesaCode: "PENDING",
      merchantRequestId: stkResponse.merchantRequestId,
      checkoutRequestId: stkResponse.checkoutRequestId,
      idempotencyKey: idempotencyKey || crypto.randomUUID(),
      userId: user.id,
      memberName: user.fullName,
      membershipNumber: user.membershipNumber,
      chamaName: chama.name,
      chamaNumber: chama.chamaNumber,
      purpose,
      loanId: loanId || null,
      amount: Number(amount),
      currency: "KES",
      paymentDate: formatDisplayDate(now),
      paymentTime: formatDisplayTime(now),
      status: "Pending",
      phoneNumber,
      reconciled: false,
      reconciledAt: null,
      mode: stkResponse.mode,
      isDemo: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    db.transactions.unshift(tx);
    return tx;
  });
}

function applySuccessfulTransactionEffects(db, tx) {
  const user = db.users.find((u) => u.id === tx.userId);
  const chama = db.chamas.find((c) => c.chamaNumber === tx.chamaNumber || c.id === tx.chamaNumber);

  if (tx.purpose === "contribution") {
    if (user) {
      user.totalSavings = Number(user.totalSavings || 0) + Number(tx.amount);
    }
    if (chama) {
      chama.totalPool = Number(chama.totalPool || 0) + Number(tx.amount);
    }
    return { type: "contribution", applied: true };
  }

  if (tx.purpose === "loan_repayment") {
    const loan = db.loans.find((l) => (tx.loanId ? l.id === tx.loanId : l.userId === tx.userId && l.status === "Active"));
    if (loan) {
      const payment = Number(tx.amount);
      const currentInterest = Number(loan.outstandingInterest || 0);
      const currentPrincipal = Number(loan.remainingPrincipal || 0);

      // Repayment rule: settle accrued interest first, then reduce loan principal
      const interestPaid = Math.min(payment, currentInterest);
      const afterInterest = payment - interestPaid;
      const principalPaid = Math.min(afterInterest, currentPrincipal);

      loan.outstandingInterest = Math.max(0, currentInterest - interestPaid);
      loan.remainingPrincipal = Math.max(0, currentPrincipal - principalPaid);
      loan.amountRepaid = Number(loan.amountRepaid || 0) + payment;

      if (loan.remainingPrincipal === 0 && loan.outstandingInterest === 0) {
        loan.status = "Cleared";
      }

      loan.repaymentHistory = loan.repaymentHistory || [];
      loan.repaymentHistory.unshift({
        id: `REP-${Date.now()}`,
        mpesaCode: tx.mpesaCode,
        amount: payment,
        interestPaid,
        principalPaid,
        date: tx.paymentDate,
        time: tx.paymentTime,
        status: "Successful"
      });

      if (chama) {
        chama.totalPool = Number(chama.totalPool || 0) + payment;
      }

      return {
        type: "loan_repayment",
        applied: true,
        interestPaid,
        principalPaid,
        remainingLoanBalance: loan.remainingPrincipal + loan.outstandingInterest
      };
    }
  }

  return { type: tx.purpose, applied: false };
}

function parseCallbackMetadata(metadataItems = []) {
  const map = {};
  for (const item of metadataItems) {
    if (item && item.Name) {
      map[item.Name] = item.Value;
    }
  }
  return map;
}

function processDarajaCallback(payload) {
  const stkCallback = payload && payload.Body && payload.Body.stkCallback;
  if (!stkCallback || !stkCallback.CheckoutRequestID || stkCallback.ResultCode === undefined) {
    const err = new Error("Invalid Safaricom Daraja callback payload.");
    err.statusCode = 400;
    throw err;
  }

  return mutateStore((db) => {
    const tx = db.transactions.find(
      (t) =>
        t.checkoutRequestId === stkCallback.CheckoutRequestID &&
        (!stkCallback.MerchantRequestID || t.merchantRequestId === stkCallback.MerchantRequestID)
    );

    if (!tx) {
      const err = new Error("Callback CheckoutRequestID does not match any pending transaction.");
      err.statusCode = 404;
      throw err;
    }

    // Idempotent guard: never apply balance updates twice for an already finalized transaction
    if (tx.status !== "Pending") {
      return {
        alreadyFinalized: true,
        transaction: tx
      };
    }

    const resultCode = Number(stkCallback.ResultCode);
    const now = new Date();
    tx.updatedAt = now.toISOString();
    tx.callbackResultCode = resultCode;
    tx.callbackResultDesc = stkCallback.ResultDesc || "";

    if (resultCode === 0) {
      const meta = parseCallbackMetadata(stkCallback.CallbackMetadata && stkCallback.CallbackMetadata.Item);
      const receiptNumber = String(meta.MpesaReceiptNumber || generateMpesaReceiptCode()).trim().toUpperCase();
      const callbackAmount = meta.Amount !== undefined ? Number(meta.Amount) : tx.amount;

      // Duplicate M-Pesa receipt protection
      const duplicateReceipt = db.transactions.find(
        (other) => other.id !== tx.id && other.mpesaCode === receiptNumber && other.status === "Successful"
      );
      if (duplicateReceipt) {
        const err = new Error(`Duplicate M-Pesa receipt code ${receiptNumber} detected.`);
        err.statusCode = 409;
        throw err;
      }

      if (Math.round(callbackAmount) !== Math.round(tx.amount)) {
        tx.status = "Failed";
        tx.failureReason = `Amount mismatch: expected KES ${tx.amount}, received KES ${callbackAmount}.`;
        return { alreadyFinalized: false, transaction: tx };
      }

      tx.status = "Successful";
      tx.mpesaCode = receiptNumber;
      tx.paymentDate = formatDisplayDate(now);
      tx.paymentTime = formatDisplayTime(now);
      tx.reconciled = true;
      tx.reconciledAt = now.toISOString();

      const effect = applySuccessfulTransactionEffects(db, tx);
      return { alreadyFinalized: false, transaction: tx, effect };
    }

    if (resultCode === 1032) {
      tx.status = "Cancelled";
      tx.mpesaCode = "CANCELLED";
      tx.failureReason = stkCallback.ResultDesc || "Request cancelled by user on handset.";
    } else {
      tx.status = "Failed";
      tx.mpesaCode = "FAILED";
      tx.failureReason = stkCallback.ResultDesc || "M-Pesa payment could not be completed.";
    }

    return { alreadyFinalized: false, transaction: tx };
  });
}

function scheduleSandboxSimulationCallback(checkoutRequestId, merchantRequestId, amount, phoneNumber, outcome = "success") {
  setTimeout(() => {
    try {
      const resultCode = outcome === "cancel" ? 1032 : outcome === "fail" ? 1037 : 0;
      const resultDesc =
        resultCode === 0
          ? "The service request is processed successfully."
          : resultCode === 1032
            ? "Request cancelled by user"
            : "DS timeout user cannot be reached";

      const payload = {
        Body: {
          stkCallback: {
            MerchantRequestID: merchantRequestId,
            CheckoutRequestID: checkoutRequestId,
            ResultCode: resultCode,
            ResultDesc: resultDesc,
            ...(resultCode === 0
              ? {
                  CallbackMetadata: {
                    Item: [
                      { Name: "Amount", Value: Number(amount) },
                      { Name: "MpesaReceiptNumber", Value: generateMpesaReceiptCode() },
                      { Name: "PhoneNumber", Value: Number(phoneNumber) }
                    ]
                  }
                }
              : {})
          }
        }
      };
      processDarajaCallback(payload);
    } catch (err) {
      console.error("Sandbox callback simulation error:", err.message);
    }
  }, 3500);
}

function createTreasurerAdjustment({ treasurerUser, transactionId, adjustmentType, amountDelta, reason }) {
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 8) {
    const err = new Error("Please enter a clear audit reason (at least 8 characters).");
    err.statusCode = 400;
    throw err;
  }

  const delta = Number(amountDelta);
  if (adjustmentType !== "reconciliation_note" && (!Number.isFinite(delta) || delta === 0)) {
    const err = new Error("Adjustment amount delta must be a non-zero KES value.");
    err.statusCode = 400;
    throw err;
  }

  return mutateStore((db) => {
    const tx = db.transactions.find((t) => t.id === transactionId);
    if (!tx) {
      const err = new Error("Referenced M-Pesa transaction not found.");
      err.statusCode = 404;
      throw err;
    }

    // Confirmed M-Pesa transaction code & amount remain strictly immutable;
    // corrections are recorded separately as auditable adjustments.
    const member = db.users.find((u) => u.id === tx.userId);
    const chama = db.chamas.find((c) => c.chamaNumber === tx.chamaNumber);

    let signedDelta = 0;
    if (adjustmentType === "credit_adjustment") {
      signedDelta = Math.abs(delta);
      if (member) member.totalSavings = Number(member.totalSavings || 0) + signedDelta;
      if (chama) chama.totalPool = Number(chama.totalPool || 0) + signedDelta;
    } else if (adjustmentType === "debit_reversal") {
      signedDelta = -Math.abs(delta);
      if (member) member.totalSavings = Math.max(0, Number(member.totalSavings || 0) - Math.abs(delta));
      if (chama) chama.totalPool = Math.max(0, Number(chama.totalPool || 0) - Math.abs(delta));
    }

    const adjustment = {
      id: `ADJ-${Date.now()}`,
      transactionId: tx.id,
      mpesaCode: tx.mpesaCode,
      memberName: tx.memberName,
      membershipNumber: tx.membershipNumber,
      chamaNumber: tx.chamaNumber,
      adjustmentType,
      amountDelta: signedDelta,
      reason: cleanReason,
      recordedByUserId: treasurerUser.id,
      recordedByName: treasurerUser.fullName,
      createdAt: new Date().toISOString()
    };

    db.adjustments = db.adjustments || [];
    db.adjustments.unshift(adjustment);
    return adjustment;
  });
}

module.exports = {
  expireTimedOutTransactions,
  checkDuplicateSubmission,
  recordPendingStkTransaction,
  processDarajaCallback,
  scheduleSandboxSimulationCallback,
  createTreasurerAdjustment
};
