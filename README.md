# AutoInvoice API

A **billing automation REST API** for small businesses. Built with **Node.js**, **Express**, and **in-memory storage** (no database). Includes a dark-themed marketing landing page in `public/`.

## Features

- **CRUD** for invoices with automatic numbering (`INV-0001`, `INV-0002`, …)
- **15% VAT** and line-level totals
- **express-validator** for request validation
- **10 seeded invoices** on startup
- **CORS** enabled
- **Centralized error** handling middleware
- **Static site** for `/` (landing page) and **JSON** for `/api/*`

## Requirements

- **Node.js** 18+

## Install

```bash
cd autoinvoice-api
npm install
```

## Run locally

```bash
npm start
```

- API base: `http://localhost:3000`
- Landing page: `http://localhost:3000/`
- Health: `GET http://localhost:3000/api/health`

## API documentation

All JSON bodies use `Content-Type: application/json`.

### Invoice object

| Field            | Type     | Description                                      |
| ---------------- | -------- | ------------------------------------------------ |
| `id`             | string   | Stable ID, e.g. `inv-1`                          |
| `invoiceNumber`  | string   | Human-readable number, e.g. `INV-0001`          |
| `clientName`     | string   | Client or company name                          |
| `items`          | array    | Line items (see below)                          |
| `dueDate`        | string   | ISO date, typically `YYYY-MM-DD`                 |
| `status`         | string   | `draft`, `sent`, or `paid`                      |
| `subtotal`       | number   | Sum of line totals                               |
| `tax`            | number   | VAT (15% of subtotal)                            |
| `vatRate`        | number   | Always `0.15` in this build                      |
| `total`          | number   | `subtotal + tax`                                 |
| `createdAt`      | string   | ISO timestamp                                    |
| `updatedAt`      | string   | ISO timestamp (set on status change)            |

**Line item (stored):**

| Field        | Type   | Description        |
| ------------ | ------ | ------------------ |
| `name`       | string | Description        |
| `quantity`   | number | Must be &gt; 0     |
| `unitPrice`  | number | ≥ 0                |
| `lineTotal`  | number | `quantity * unitPrice` (rounded) |

### `POST /api/invoices`

Create a new invoice. Status is always `draft` for new records.

**Body:**

```json
{
  "clientName": "Acme Studio",
  "dueDate": "2026-05-20",
  "items": [
    { "name": "Consulting", "quantity": 10, "unitPrice": 120.5 },
    { "name": "Hosting", "quantity": 1, "unitPrice": 49.99 }
  ]
}
```

**Validation:**

- `clientName`: non-empty string
- `dueDate`: valid ISO 8601 date
- `items`: non-empty array; each item has non-empty `name`, `quantity` &gt; 0, `unitPrice` ≥ 0

**Response:** `201` — full invoice object including computed totals and `invoiceNumber`.

**Error:** `400` — `{ "error": "Validation failed", "details": [...] }`

---

### `GET /api/invoices`

List all invoices, newest `createdAt` first.

**Response:** `200`

```json
{
  "count": 10,
  "data": [ /* array of invoice objects */ ]
}
```

---

### `GET /api/invoices/stats`

Aggregates over all invoices. **This route is registered before** `/api/invoices/:id` so `stats` is not parsed as an ID.

**Response:** `200`

```json
{
  "totalRevenue": 1234.56,
  "paidCount": 3,
  "pendingCount": 7
}
```

- **totalRevenue** — sum of `total` for invoices with `status: "paid"`
- **pendingCount** — count where `status` is `draft` or `sent`

---

### `GET /api/invoices/:id`

Fetch one invoice by `id` (e.g. `inv-1` from the list response).

**Response:** `200` — invoice object  
**Error:** `404` — `{ "error": "Invoice not found" }`  
**Validation:** `400` if `id` is missing/invalid in path

---

### `PUT /api/invoices/:id/status`

Update status.

**Body:**

```json
{ "status": "sent" }
```

Allowed: `draft`, `sent`, `paid`.

**Response:** `200` — updated invoice (includes `updatedAt` when found)  
**Error:** `404` — not found

---

### `DELETE /api/invoices/:id`

Delete an invoice.

**Response:** `200`

```json
{
  "message": "Invoice deleted",
  "invoice": { /* removed invoice */ }
}
```

**Error:** `404` — not found

---

### `GET /api/health`

**Response:** `200` — `{ "ok": true, "service": "autoinvoice-api" }`

## Error format

- Validation errors: `400` with `details` array (`field` + `message`)
- Unhandled server errors: `500` with `{ "error": "..." }` (message from thrown error; stack is not exposed)
- Unknown API path: `404` — `{ "error": "Not found" }` for paths under `/api`

## Project layout

```
autoinvoice-api/
  server.js        # Express app, API, seed data, static files
  public/
    index.html     # Marketing + live demo
  package.json
  vercel.json      # Vercel serverless + catch-all to server.js
  README.md
```

## License

MIT
