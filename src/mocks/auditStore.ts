import type { AuditEventInput } from "../pages/finance/receivables/api";

export interface AuditRecord extends AuditEventInput {
  id: string;
  occurred_at: string;
}

const records: AuditRecord[] = [];

export function recordAuditEvent(event: AuditEventInput): AuditRecord {
  const record: AuditRecord = {
    ...event,
    id: "AU-" + (records.length + 1),
    occurred_at: new Date().toISOString()
  };
  records.push(record);
  return record;
}

export function listAuditEvents(): AuditRecord[] {
  return records.slice();
}

export function resetAuditEvents(): void {
  records.length = 0;
}

if (typeof window !== "undefined") {
  (window as unknown as { __RECEIVABLES_AUDIT__?: () => AuditRecord[] }).__RECEIVABLES_AUDIT__ = listAuditEvents;
}
