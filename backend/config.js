const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env") });

const darajaEnv = (process.env.DARAJA_ENV || "sandbox").toLowerCase() === "production"
  ? "production"
  : "sandbox";

const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || "chama-yangu-dev-secret-change-in-production",
  stkTimeoutSeconds: Math.max(30, Number(process.env.STK_TIMEOUT_SECONDS) || 120),
  simulateCallback: String(process.env.DARAJA_SIMULATE_CALLBACK || "true").toLowerCase() === "true",
  daraja: {
    env: darajaEnv,
    baseUrl: darajaEnv === "production"
      ? "https://api.safaricom.co.ke"
      : "https://sandbox.safaricom.co.ke",
    consumerKey: process.env.DARAJA_CONSUMER_KEY || "",
    consumerSecret: process.env.DARAJA_CONSUMER_SECRET || "",
    shortCode: process.env.DARAJA_SHORTCODE || "174379",
    passkey: process.env.DARAJA_PASSKEY || "",
    transactionType: process.env.DARAJA_TRANSACTION_TYPE || "CustomerPayBillOnline",
    callbackUrl: process.env.DARAJA_CALLBACK_URL || "",
    callbackToken: process.env.DARAJA_CALLBACK_TOKEN || ""
  }
};

function hasLiveDarajaCredentials() {
  const d = config.daraja;
  const placeholders = [
    "",
    "your_safaricom_daraja_consumer_key",
    "your_safaricom_daraja_consumer_secret",
    "your_safaricom_lipa_na_mpesa_passkey"
  ];
  return (
    !placeholders.includes(d.consumerKey) &&
    !placeholders.includes(d.consumerSecret) &&
    !placeholders.includes(d.passkey) &&
    Boolean(d.shortCode) &&
    Boolean(d.callbackUrl) &&
    !d.callbackUrl.includes("your-domain.example.com")
  );
}

module.exports = { config, hasLiveDarajaCredentials };
