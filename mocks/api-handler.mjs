import { handlePaymentItems } from "./payment-items-contract.mjs";

// 审计表只存在内存里，进程重启清空
const AUDIT_LOG = [];

export function registerApiRoutes(app) {
  app.get("/api/finance/payment-items", (req, res) => {
    const result = handlePaymentItems(req.query, req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post("/api/audit/events", (req, res) => {
    const body = req.body && typeof req.body === "object" ? req.body : { action: "unknown", row_count: 0 };
    const event = { ...body, received_at: new Date().toISOString() };
    AUDIT_LOG.push(event);
    res.status(201).json({ id: "AU-" + AUDIT_LOG.length, action: event.action, row_count: event.row_count });
  });

  app.get("/api/audit/events", (_req, res) => {
    res.json({ items: AUDIT_LOG });
  });

  return AUDIT_LOG;
}

export { AUDIT_LOG };
