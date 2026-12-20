const { config, hasLiveDarajaCredentials } = require("../config");

let cachedToken = null;
let cachedTokenExpiresAt = 0;

function normalizeKenyanPhone(phoneInput) {
  const cleaned = String(phoneInput || "").replace(/[\s\-()]/g, "");
  if (/^\+?254(7|1)\d{8}$/.test(cleaned)) {
    return cleaned.replace(/^\+/, "");
  }
  if (/^0(7|1)\d{8}$/.test(cleaned)) {
    return `254${cleaned.slice(1)}`;
  }
  if (/^(7|1)\d{8}$/.test(cleaned)) {
    return `254${cleaned}`;
  }
  const err = new Error("Enter a valid Kenyan Safaricom M-Pesa phone number (e.g., 0712345678 or 254712345678).");
  err.statusCode = 400;
  throw err;
}

function formatEatTimestamp(date = new Date()) {
  // Africa/Nairobi is fixed UTC+3
  const eatMs = date.getTime() + 3 * 60 * 60 * 1000;
  const d = new Date(eatMs);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    String(d.getUTCFullYear()) +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds())
  );
}

function formatDisplayDate(date = new Date()) {
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Nairobi"
  });
}

function formatDisplayTime(date = new Date()) {
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Africa/Nairobi"
  });
}

function buildStkPassword(shortCode, passkey, timestamp) {
  return Buffer.from(`${shortCode}${passkey}${timestamp}`).toString("base64");
}

async function getAccessToken() {
  if (!hasLiveDarajaCredentials()) {
    const err = new Error("Daraja API credentials are not configured in backend/.env.");
    err.statusCode = 503;
    throw err;
  }

  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiresAt - 60_000) {
    return cachedToken;
  }

  const auth = Buffer.from(`${config.daraja.consumerKey}:${config.daraja.consumerSecret}`).toString("base64");
  const url = `${config.daraja.baseUrl}/oauth/v1/generate?grant_type=client_credentials`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Basic ${auth}`
    }
  });

  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`Daraja OAuth failed (${res.status}): ${text}`);
    err.statusCode = 502;
    throw err;
  }

  const data = await res.json();
  cachedToken = data.access_token;
  const ttlSec = Number(data.expires_in) || 3599;
  cachedTokenExpiresAt = now + ttlSec * 1000;
  return cachedToken;
}

function appendCallbackToken(callbackUrl) {
  if (!config.daraja.callbackToken) return callbackUrl;
  const sep = callbackUrl.includes("?") ? "&" : "?";
  return `${callbackUrl}${sep}token=${encodeURIComponent(config.daraja.callbackToken)}`;
}

async function initiateStkPush({ phone, amount, accountReference, transactionDesc }) {
  const normalizedPhone = normalizeKenyanPhone(phone);
  const roundedAmount = Math.round(Number(amount));
  if (!Number.isFinite(roundedAmount) || roundedAmount < 1) {
    const err = new Error("Contribution or repayment amount must be at least KES 1.");
    err.statusCode = 400;
    throw err;
  }

  if (!hasLiveDarajaCredentials()) {
    if (!config.simulateCallback) {
      const err = new Error(
        "Safaricom Daraja credentials are not yet configured in backend/.env. Set DARAJA_CONSUMER_KEY, DARAJA_CONSUMER_SECRET, DARAJA_PASSKEY, and DARAJA_CALLBACK_URL."
      );
      err.statusCode = 503;
      throw err;
    }

    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    return {
      mode: "sandbox_simulation",
      phoneNumber: normalizedPhone,
      amount: roundedAmount,
      merchantRequestId: `SIM-MR-${suffix}`,
      checkoutRequestId: `ws_CO_SIM_${suffix}`,
      responseCode: "0",
      responseDescription: "Success. Request accepted for processing (Daraja Sandbox Simulation Mode)",
      customerMessage: "Success. Request accepted for processing. Enter your M-Pesa PIN on your phone."
    };
  }

  const token = await getAccessToken();
  const timestamp = formatEatTimestamp();
  const password = buildStkPassword(config.daraja.shortCode, config.daraja.passkey, timestamp);

  const payload = {
    BusinessShortCode: config.daraja.shortCode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: config.daraja.transactionType,
    Amount: roundedAmount,
    PartyA: normalizedPhone,
    PartyB: config.daraja.shortCode,
    PhoneNumber: normalizedPhone,
    CallBackURL: appendCallbackToken(config.daraja.callbackUrl),
    AccountReference: String(accountReference || "CHAMA YANGU").slice(0, 12),
    TransactionDesc: String(transactionDesc || "Chama Contribution").slice(0, 20)
  };

  const url = `${config.daraja.baseUrl}/mpesa/stkpush/v1/processrequest`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!res.ok || data.ResponseCode !== "0") {
    const err = new Error(data.errorMessage || data.ResponseDescription || "Daraja STK Push request failed.");
    err.statusCode = 502;
    throw err;
  }

  return {
    mode: `daraja_${config.daraja.env}`,
    phoneNumber: normalizedPhone,
    amount: roundedAmount,
    merchantRequestId: data.MerchantRequestID,
    checkoutRequestId: data.CheckoutRequestID,
    responseCode: data.ResponseCode,
    responseDescription: data.ResponseDescription,
    customerMessage: data.CustomerMessage
  };
}

async function queryStkStatus(checkoutRequestId) {
  if (!hasLiveDarajaCredentials()) {
    return {
      mode: "sandbox_simulation",
      checked: false,
      message: "Live Daraja query skipped because local simulation mode is active."
    };
  }

  const token = await getAccessToken();
  const timestamp = formatEatTimestamp();
  const password = buildStkPassword(config.daraja.shortCode, config.daraja.passkey, timestamp);

  const url = `${config.daraja.baseUrl}/mpesa/stkpushquery/v1/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      BusinessShortCode: config.daraja.shortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId
    })
  });

  const data = await res.json();
  return {
    mode: `daraja_${config.daraja.env}`,
    checked: true,
    raw: data
  };
}

module.exports = {
  normalizeKenyanPhone,
  formatDisplayDate,
  formatDisplayTime,
  initiateStkPush,
  queryStkStatus
};
