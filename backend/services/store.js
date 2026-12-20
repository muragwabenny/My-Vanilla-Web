const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || "").split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function createInitialData() {
  return {
    chamas: [
      {
        id: "CHM-1001",
        chamaNumber: "CHM-1001",
        name: "Umoja Prosperity Chama",
        category: "Savings & Table Banking",
        location: "Nairobi, Westlands",
        contributionAmount: 2000,
        frequency: "Weekly",
        paybillShortCode: "174379",
        totalPool: 486000,
        memberCount: 24,
        description: "Disciplined weekly table-banking group focused on treasury bills, emergency support, and low-interest member loans."
      },
      {
        id: "CHM-1002",
        chamaNumber: "CHM-1002",
        name: "Amani Women Investment Group",
        category: "Real Estate & Wealth",
        location: "Kiambu & Nairobi",
        contributionAmount: 5000,
        frequency: "Monthly",
        paybillShortCode: "174379",
        totalPool: 1250000,
        memberCount: 32,
        description: "Monthly investment chama acquiring high-yield SACCO deposits, plots, and women-led agribusiness ventures."
      },
      {
        id: "CHM-1003",
        chamaNumber: "CHM-1003",
        name: "Harambee Youth Builders",
        category: "Tech & Entrepreneurship",
        location: "Kisumu, Milimani",
        contributionAmount: 1000,
        frequency: "Weekly",
        paybillShortCode: "174379",
        totalPool: 198000,
        memberCount: 19,
        description: "Accessible weekly savings circle empowering young Kenyan founders with working capital loans."
      },
      {
        id: "CHM-1004",
        chamaNumber: "CHM-1004",
        name: "Kilimanjaro Traders Circle",
        category: "Wholesale & Trade",
        location: "Mombasa & Eldoret",
        contributionAmount: 10000,
        frequency: "Monthly",
        paybillShortCode: "174379",
        totalPool: 2400000,
        memberCount: 28,
        description: "High-trust merchant chama providing rapid M-Pesa backed stock financing and collective savings."
      }
    ],
    users: [
      {
        id: "USR-1001",
        fullName: "Wanjiku Mwangi",
        email: "wanjiku@chamayangu.co.ke",
        phone: "254712345678",
        membershipNumber: "MEM-2026-0042",
        chamaId: "CHM-1001",
        role: "member",
        expectedContribution: 2000,
        contributionFrequency: "Weekly",
        totalSavings: 24000,
        passwordHash: hashPassword("Member@2026"),
        joinedAt: "2026-01-04T08:00:00.000Z"
      },
      {
        id: "USR-1002",
        fullName: "Kamau Njoroge",
        email: "treasurer@chamayangu.co.ke",
        phone: "254722112233",
        membershipNumber: "MEM-2026-0001",
        chamaId: "CHM-1001",
        role: "treasurer",
        expectedContribution: 2000,
        contributionFrequency: "Weekly",
        totalSavings: 52000,
        passwordHash: hashPassword("Treasurer@2026"),
        joinedAt: "2025-11-15T08:00:00.000Z"
      },
      {
        id: "USR-1003",
        fullName: "Akinyi Otieno",
        email: "akinyi@chamayangu.co.ke",
        phone: "254733445566",
        membershipNumber: "MEM-2026-0018",
        chamaId: "CHM-1001",
        role: "member",
        expectedContribution: 2000,
        contributionFrequency: "Weekly",
        totalSavings: 30000,
        passwordHash: hashPassword("Member@2026"),
        joinedAt: "2025-12-01T08:00:00.000Z"
      },
      {
        id: "USR-1004",
        fullName: "Kiprop Mutai",
        email: "kiprop@chamayangu.co.ke",
        phone: "254700998877",
        membershipNumber: "MEM-2026-0027",
        chamaId: "CHM-1001",
        role: "member",
        expectedContribution: 2000,
        contributionFrequency: "Weekly",
        totalSavings: 18000,
        passwordHash: hashPassword("Member@2026"),
        joinedAt: "2026-01-12T08:00:00.000Z"
      }
    ],
    loans: [
      {
        id: "LN-2026-019",
        userId: "USR-1001",
        chamaId: "CHM-1001",
        principalAmount: 20000,
        remainingPrincipal: 12000,
        outstandingInterest: 1500,
        amountRepaid: 9500,
        interestRatePercent: 10,
        dueDate: "2026-06-30",
        status: "Active",
        repaymentRule: "Accrued interest is settled first, then remaining payment reduces loan principal.",
        repaymentHistory: [
          {
            id: "REP-101",
            mpesaCode: "PKL884210",
            amount: 5000,
            interestPaid: 500,
            principalPaid: 4500,
            date: "18 Jan 2026",
            time: "10:20:14",
            status: "Successful"
          },
          {
            id: "REP-102",
            mpesaCode: "MNB552901",
            amount: 4500,
            interestPaid: 1000,
            principalPaid: 3500,
            date: "18 Feb 2026",
            time: "15:44:02",
            status: "Successful"
          }
        ]
      }
    ],
    transactions: [
      {
        id: "TX-DEMO-1",
        mpesaCode: "QWE123456",
        merchantRequestId: "DEMO-MR-1001",
        checkoutRequestId: "DEMO-CR-1001",
        idempotencyKey: "DEMO-IDEM-1",
        userId: "USR-1001",
        memberName: "Wanjiku Mwangi",
        membershipNumber: "MEM-2026-0042",
        chamaName: "Umoja Prosperity Chama",
        chamaNumber: "CHM-1001",
        purpose: "contribution",
        amount: 2000,
        currency: "KES",
        paymentDate: "10 Jan 2026",
        paymentTime: "09:14:22",
        status: "Successful",
        phoneNumber: "254712345678",
        reconciled: true,
        reconciledAt: "2026-01-10T09:15:00.000Z",
        isDemo: true,
        createdAt: "2026-01-10T06:14:22.000Z"
      },
      {
        id: "TX-DEMO-2",
        mpesaCode: "RTY789012",
        merchantRequestId: "DEMO-MR-1002",
        checkoutRequestId: "DEMO-CR-1002",
        idempotencyKey: "DEMO-IDEM-2",
        userId: "USR-1001",
        memberName: "Wanjiku Mwangi",
        membershipNumber: "MEM-2026-0042",
        chamaName: "Umoja Prosperity Chama",
        chamaNumber: "CHM-1001",
        purpose: "contribution",
        amount: 2000,
        currency: "KES",
        paymentDate: "10 Feb 2026",
        paymentTime: "14:32:05",
        status: "Successful",
        phoneNumber: "254712345678",
        reconciled: true,
        reconciledAt: "2026-02-10T14:33:00.000Z",
        isDemo: true,
        createdAt: "2026-02-10T11:32:05.000Z"
      },
      {
        id: "TX-DEMO-3",
        mpesaCode: "UIO345678",
        merchantRequestId: "DEMO-MR-1003",
        checkoutRequestId: "DEMO-CR-1003",
        idempotencyKey: "DEMO-IDEM-3",
        userId: "USR-1001",
        memberName: "Wanjiku Mwangi",
        membershipNumber: "MEM-2026-0042",
        chamaName: "Umoja Prosperity Chama",
        chamaNumber: "CHM-1001",
        purpose: "contribution",
        amount: 2000,
        currency: "KES",
        paymentDate: "10 Mar 2026",
        paymentTime: "11:05:48",
        status: "Pending",
        phoneNumber: "254712345678",
        reconciled: false,
        reconciledAt: null,
        isDemo: true,
        createdAt: "2026-03-10T08:05:48.000Z"
      },
      {
        id: "TX-DEMO-4",
        mpesaCode: "ZXC991120",
        merchantRequestId: "DEMO-MR-1004",
        checkoutRequestId: "DEMO-CR-1004",
        idempotencyKey: "DEMO-IDEM-4",
        userId: "USR-1003",
        memberName: "Akinyi Otieno",
        membershipNumber: "MEM-2026-0018",
        chamaName: "Umoja Prosperity Chama",
        chamaNumber: "CHM-1001",
        purpose: "contribution",
        amount: 2000,
        currency: "KES",
        paymentDate: "09 Mar 2026",
        paymentTime: "16:21:10",
        status: "Successful",
        phoneNumber: "254733445566",
        reconciled: true,
        reconciledAt: "2026-03-09T16:22:00.000Z",
        isDemo: true,
        createdAt: "2026-03-09T13:21:10.000Z"
      },
      {
        id: "TX-DEMO-5",
        mpesaCode: "PENDING",
        merchantRequestId: "DEMO-MR-1005",
        checkoutRequestId: "DEMO-CR-1005",
        idempotencyKey: "DEMO-IDEM-5",
        userId: "USR-1004",
        memberName: "Kiprop Mutai",
        membershipNumber: "MEM-2026-0027",
        chamaName: "Umoja Prosperity Chama",
        chamaNumber: "CHM-1001",
        purpose: "contribution",
        amount: 2000,
        currency: "KES",
        paymentDate: "08 Mar 2026",
        paymentTime: "18:04:39",
        status: "Failed",
        failureReason: "Insufficient M-Pesa balance or PIN timeout",
        phoneNumber: "254700998877",
        reconciled: true,
        reconciledAt: "2026-03-08T18:07:00.000Z",
        isDemo: true,
        createdAt: "2026-03-08T15:04:39.000Z"
      }
    ],
    adjustments: [],
    reconciliations: []
  };
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialData();
    writeStore(initial);
  }
}

function readStore() {
  ensureStore();
  const raw = fs.readFileSync(DB_PATH, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}

function mutateStore(mutatorFn) {
  const data = readStore();
  const result = mutatorFn(data);
  writeStore(data);
  return result;
}

module.exports = {
  readStore,
  writeStore,
  mutateStore,
  hashPassword,
  verifyPassword
};
