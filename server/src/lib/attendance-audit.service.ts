import { PrismaClient, Prisma, AttendanceAuditAction, AttendanceAuditActor } from '@prisma/client';

const prisma = new PrismaClient();

/** The mutable fields of an attendance record — what a dispute is ever about. */
export interface AttendanceSnapshot {
  checkIn: string | null;
  checkOut: string | null;
  status: string | null;
  hours: number | null;
}

type RecordLike = {
  checkIn?: Date | string | null;
  checkOut?: Date | string | null;
  status?: string | null;
  hours?: number | null;
} | null | undefined;

/**
 * Reduce an attendance row to the fields worth remembering. Returns null for a
 * record that did not exist yet, which is what distinguishes a creation from an
 * edit in the log.
 */
export function snapshot(record: RecordLike): AttendanceSnapshot | null {
  if (!record) return null;
  const iso = (v: Date | string | null | undefined) =>
    v ? (v instanceof Date ? v.toISOString() : new Date(v).toISOString()) : null;
  return {
    checkIn: iso(record.checkIn),
    checkOut: iso(record.checkOut),
    status: record.status ?? null,
    hours: record.hours ?? null,
  };
}

export interface AuditActor {
  type: AttendanceAuditActor;
  id: string | null;
  name: string;
}

export interface RecordAuditInput {
  companyId: string;
  employeeId: string;
  employeeName: string;
  attendanceId: string | null;
  /** The day the attendance covers. */
  date: Date;
  action: AttendanceAuditAction;
  actor: AuditActor;
  before: AttendanceSnapshot | null;
  after: AttendanceSnapshot | null;
}

function toJson(value: AttendanceSnapshot | null): Prisma.InputJsonValue | undefined {
  return value === null ? undefined : (value as unknown as Prisma.InputJsonObject);
}

/**
 * Append one entry.
 *
 * Deliberately never throws. A failure to write history should not stop an
 * employee clocking in — a café cannot have its staff blocked at the door
 * because an audit insert failed — so errors are logged loudly instead.
 *
 * The trade-off that buys: the entry is not written in the same transaction as
 * the attendance change, so a crash between the two loses the entry. Making it
 * atomic means threading a transaction client through all nine call sites; if
 * this log ever needs to be relied on as legal evidence, that is the change to
 * make.
 */
export async function recordAttendanceAudit(input: RecordAuditInput): Promise<void> {
  try {
    await prisma.attendanceAuditLog.create({
      data: {
        companyId: input.companyId,
        attendanceId: input.attendanceId,
        employeeId: input.employeeId,
        employeeName: input.employeeName,
        date: input.date,
        action: input.action,
        actorType: input.actor.type,
        actorId: input.actor.id,
        actorName: input.actor.name,
        // A null snapshot means "no record existed"; leaving the column unset
        // stores SQL NULL, which is what distinguishes a creation from an edit.
        before: toJson(input.before),
        after: toJson(input.after),
      },
    });
  } catch (error) {
    console.error('[AttendanceAudit] Failed to record entry', {
      employeeId: input.employeeId,
      action: input.action,
      error,
    });
  }
}

/** Actor helper for a change an employee made to their own record. */
export function employeeActor(employee: { id: string; name: string }): AuditActor {
  return { type: 'EMPLOYEE', id: employee.id, name: employee.name };
}

/** Actor helper for a change made by a signed-in company user. */
export function userActor(userId?: string, userName?: string): AuditActor {
  return { type: 'USER', id: userId ?? null, name: userName || 'Unknown user' };
}
