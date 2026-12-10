import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/types.js';
import { auditLogs, type AuditAction } from './audit.schema.js';

export interface AuditEntry {
  /** Null for the command line. */
  actorUserId: string | null;
  action: AuditAction;
  targetUserId: string;
}

@Injectable()
export class AuditService {
  /** Writes in the caller's transaction, so that a change and its row agree. */
  async record(tx: Tx, entry: AuditEntry): Promise<void> {
    await tx.insert(auditLogs).values(entry);
  }
}
