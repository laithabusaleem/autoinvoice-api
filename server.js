const express = require("express");
const cors = require("cors");
const { body, param, validationResult } = require("express-validator");

const PORT = process.env.PORT || 3000;
const VAT_RATE = 0.15;
const INVOICE_NUMBER_PAD = 4;

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

let invoices = [];
let nextNumericId = 1;
let nextSequence = 1;

function formatInvoiceNumber(n) {
  return `INV-${String(n).padStart(INVOICE_NUMBER_PAD, "0")}`;
}

function computeLineAndTotals(items) {
  const lineItems = items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    const lineTotal = Math.round(quantity * unitPrice * 100) / 100;
    return {
      name: String(item.name).trim(),
      quantity,
      unitPrice,
      lineTotal,
    };
  });
  const subtotal =
    Math.round(lineItems.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
  const tax = Math.round(subtotal * VAT_RATE * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  return { lineItems, subtotal, tax, total };
}

function createInvoiceFromInput(bodyInput, { status = "draft" } = {}) {
  const { lineItems, subtotal, tax, total } = computeLineAndTotals(
    bodyInput.items
  );
  const id = `inv-${nextNumericId++}`;
  const sequence = nextSequence++;
  const invoice = {
    id,
    invoiceNumber: formatInvoiceNumber(sequence),
    clientName: String(bodyInput.clientName).trim(),
    items: lineItems,
    dueDate: bodyInput.dueDate,
    status,
    subtotal,
    tax,
    vatRate: VAT_RATE,
    total,
    createdAt: new Date().toISOString(),
  };
  return invoice;
}

function seedInvoices() {
  const clients = [
    "Acme Corp",
    "Blue River Design",
    "Cedar Health",
    "Dune Analytics",
    "Echo Studio",
    "Flux Labs",
    "Greenleaf Cafe",
    "Horizon Media",
    "Iris Software",
    "Juniper Co.",
  ];
  const statuses = ["draft", "sent", "paid"];
  for (let i = 0; i < 10; i++) {
    const inv = createInvoiceFromInput(
      {
        clientName: clients[i],
        items: [
          { name: "Professional services", quantity: 4 + (i % 3), unitPrice: 120 + i * 5 },
          { name: "Materials", quantity: 1, unitPrice: 45 + i * 2 },
        ],
        dueDate: new Date(
          Date.now() + (14 + i) * 86400000
        )
          .toISOString()
          .slice(0, 10),
      },
      { status: statuses[i % 3] }
    );
    invoices.push(inv);
  }
}

seedInvoices();

const createInvoiceValidations = [
  body("clientName")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("clientName is required"),
  body("items")
    .isArray({ min: 1 })
    .withMessage("items must be a non-empty array"),
  body("items.*.name")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("Each item must have a non-empty name"),
  body("items.*.quantity")
    .isFloat({ min: 0.01 })
    .withMessage("Each item quantity must be a positive number"),
  body("items.*.unitPrice")
    .isFloat({ min: 0 })
    .withMessage("Each item unitPrice must be a non-negative number"),
  body("dueDate")
    .isISO8601()
    .withMessage("dueDate must be a valid ISO 8601 date string"),
];

const statusValidations = [
  param("id").isString().notEmpty(),
  body("status")
    .isIn(["draft", "sent", "paid"])
    .withMessage("status must be one of: draft, sent, paid"),
];

function sendValidationError(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: "Validation failed",
      details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  next();
}

app.post(
  "/api/invoices",
  createInvoiceValidations,
  sendValidationError,
  (req, res) => {
    const d = new Date(req.body.dueDate);
    const dueDate = Number.isNaN(d.getTime())
      ? req.body.dueDate
      : d.toISOString().slice(0, 10);
    const invoice = createInvoiceFromInput(
      {
        clientName: req.body.clientName,
        items: req.body.items,
        dueDate,
      },
      { status: "draft" }
    );
    invoices.push(invoice);
    res.status(201).json(invoice);
  }
);

// Stats must be registered before :id
app.get("/api/invoices/stats", (req, res) => {
  const paid = invoices.filter((i) => i.status === "paid");
  const pending = invoices.filter(
    (i) => i.status === "draft" || i.status === "sent"
  );
  const totalRevenue = Math.round(
    paid.reduce((sum, i) => sum + i.total, 0) * 100
  ) / 100;
  res.json({
    totalRevenue,
    paidCount: paid.length,
    pendingCount: pending.length,
  });
});

app.get("/api/invoices", (req, res) => {
  res.json({
    count: invoices.length,
    data: [...invoices].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
  });
});

app.get(
  "/api/invoices/:id",
  [param("id").isString().notEmpty().withMessage("id is required")],
  sendValidationError,
  (req, res) => {
    const found = invoices.find((i) => i.id === req.params.id);
    if (!found) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    res.json(found);
  }
);

app.put(
  "/api/invoices/:id/status",
  statusValidations,
  sendValidationError,
  (req, res) => {
    const found = invoices.find((i) => i.id === req.params.id);
    if (!found) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    found.status = req.body.status;
    found.updatedAt = new Date().toISOString();
    res.json(found);
  }
);

app.delete(
  "/api/invoices/:id",
  [param("id").isString().notEmpty().withMessage("id is required")],
  sendValidationError,
  (req, res) => {
    const idx = invoices.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    const [removed] = invoices.splice(idx, 1);
    res.json({ message: "Invoice deleted", invoice: removed });
  }
);

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "autoinvoice-api" });
});

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  const status = err.status && Number.isInteger(err.status) ? err.status : 500;
  res.status(status).json({
    error: err.message || "Internal Server Error",
  });
});

app.use((req, res) => {
  if (req.path.startsWith("/api")) {
    return res.status(404).json({ error: "Not found" });
  }
  res.status(404).send("Not found");
});

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`AutoInvoice API listening on http://localhost:${PORT}`);
  });
}

module.exports = app;
