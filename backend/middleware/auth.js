const crypto = require("crypto");
const { config } = require("../config");
const { readStore } = require("../services/store");

function base64UrlEncode(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

function signToken(payload, expiresInSeconds = 60 * 60 * 24 * 7) {
  const header = { alg: "HS256", typ: "JWT" };
  const body = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + expiresInSeconds
  };
  const encodedHeader = base64UrlEncode(header);
  const encodedBody = base64UrlEncode(body);
  const sig = crypto
    .createHmac("sha256", config.jwtSecret)
    .update(`${encodedHeader}.${encodedBody}`)
    .digest("base64url");
  return `${encodedHeader}.${encodedBody}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedBody, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", config.jwtSecret)
    .update(`${encodedHeader}.${encodedBody}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  const payload = JSON.parse(Buffer.from(encodedBody, "base64url").toString("utf8"));
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return payload;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const payload = verifyToken(token);
  if (!payload || !payload.sub) {
    return res.status(401).json({ error: "Authentication required. Please log in." });
  }

  const db = readStore();
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user) {
    return res.status(401).json({ error: "Member account no longer exists." });
  }

  req.user = user;
  return next();
}

function requireTreasurer(req, res, next) {
  if (!req.user || (req.user.role !== "treasurer" && req.user.role !== "admin")) {
    return res.status(403).json({
      error: "Access restricted to authorized Chama treasurers."
    });
  }
  return next();
}

module.exports = {
  signToken,
  verifyToken,
  sanitizeUser,
  requireAuth,
  requireTreasurer
};
