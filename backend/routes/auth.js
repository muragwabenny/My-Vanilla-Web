const express = require("express");
const crypto = require("crypto");
const { readStore, mutateStore, hashPassword, verifyPassword } = require("../services/store");
const { normalizeKenyanPhone } = require("../services/daraja");
const { signToken, sanitizeUser, requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/register", (req, res) => {
  try {
    const { fullName, email, phone, password, chamaId, role } = req.body || {};
    if (!fullName || !email || !phone || !password) {
      return res.status(400).json({ error: "Full name, email, M-Pesa phone number, and password are required." });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters long." });
    }

    const normalizedPhone = normalizeKenyanPhone(phone);
    const cleanEmail = String(email).trim().toLowerCase();

    const created = mutateStore((db) => {
      const existing = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (existing) {
        const err = new Error("An account with this email already exists.");
        err.statusCode = 409;
        throw err;
      }

      const chama = db.chamas.find((c) => c.id === chamaId || c.chamaNumber === chamaId) || db.chamas[0];
      const nextNum = String(db.users.length + 101).padStart(4, "0");
      const allowedRole = role === "treasurer" ? "treasurer" : "member";

      const newUser = {
        id: `USR-${Date.now()}-${crypto.randomInt(10, 99)}`,
        fullName: String(fullName).trim(),
        email: cleanEmail,
        phone: normalizedPhone,
        membershipNumber: `MEM-2026-${nextNum}`,
        chamaId: chama.chamaNumber,
        role: allowedRole,
        expectedContribution: chama.contributionAmount,
        contributionFrequency: chama.frequency,
        totalSavings: 0,
        passwordHash: hashPassword(password),
        joinedAt: new Date().toISOString()
      };

      db.users.push(newUser);
      chama.memberCount = Number(chama.memberCount || 0) + 1;
      return { user: newUser, chama };
    });

    const token = signToken({ sub: created.user.id, role: created.user.role });
    return res.status(201).json({
      message: "Registration successful. Welcome to CHAMA YANGU.",
      token,
      user: sanitizeUser(created.user),
      chama: created.chama
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router.post("/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const db = readStore();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  const chama = db.chamas.find((c) => c.chamaNumber === user.chamaId || c.id === user.chamaId) || db.chamas[0];
  const token = signToken({ sub: user.id, role: user.role });

  return res.json({
    message: "Login successful.",
    token,
    user: sanitizeUser(user),
    chama
  });
});

router.get("/me", requireAuth, (req, res) => {
  const db = readStore();
  const chama = db.chamas.find((c) => c.chamaNumber === req.user.chamaId || c.id === req.user.chamaId) || db.chamas[0];
  return res.json({
    user: sanitizeUser(req.user),
    chama
  });
});

module.exports = router;
