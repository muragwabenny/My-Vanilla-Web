const path = require("path");
const express = require("express");
const { config, hasLiveDarajaCredentials } = require("./config");
const { expireTimedOutTransactions } = require("./services/payments");
const authRoutes = require("./routes/auth");
const chamaRoutes = require("./routes/chamas");
const mpesaRoutes = require("./routes/mpesa");
const loanRoutes = require("./routes/loans");
const treasurerRoutes = require("./routes/treasurer");

const app = express();
const FRONTEND_ROOT = path.resolve(__dirname, "..");

app.use(express.json({ limit: "1mb" }));

// Health & integration mode check (never exposes credentials)
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "chama-yangu-api",
    darajaEnvironment: config.daraja.env,
    darajaConfigured: hasLiveDarajaCredentials(),
    sandboxSimulationEnabled: !hasLiveDarajaCredentials() && config.simulateCallback,
    stkTimeoutSeconds: config.stkTimeoutSeconds
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/chamas", chamaRoutes);
app.use("/api/mpesa", mpesaRoutes);
app.use("/api/loans", loanRoutes);
app.use("/api/treasurer", treasurerRoutes);

// Serve static frontend assets cleanly (block backend directory access)
app.use((req, res, next) => {
  if (req.path.startsWith("/backend") || req.path.includes("..")) {
    return res.status(403).send("Forbidden");
  }
  return next();
});

app.use(express.static(FRONTEND_ROOT));

app.get("/", (req, res) => {
  res.sendFile(path.join(FRONTEND_ROOT, "index.html"));
});

// Background sweeper to time out stale Pending STK Push requests
setInterval(() => {
  try {
    expireTimedOutTransactions();
  } catch (err) {
    console.error("Timeout sweeper error:", err.message);
  }
}, 30_000).unref();

app.listen(config.port, () => {
  console.log(`CHAMA YANGU server listening on http://localhost:${config.port}`);
  console.log(
    `Daraja mode: ${hasLiveDarajaCredentials() ? `LIVE (${config.daraja.env})` : config.simulateCallback ? "SANDBOX SIMULATION (set credentials in backend/.env for live Daraja)" : "UNCONFIGURED"}`
  );
});
