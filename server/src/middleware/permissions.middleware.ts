import { Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from './auth.middleware.js';

const prisma = new PrismaClient();

/**
 * The permission shape stored on CompanyRole.permissions, mirroring the schema
 * validated in roles.routes.ts and the editor in src/pages/Roles.tsx.
 *
 * Until now these were written, stored and shipped to the browser, but no route
 * ever read them: the UI hid buttons a role was not meant to have, while the API
 * behind those buttons accepted the call from anyone with a valid token.
 */
export interface RolePermissions {
  manageEmployees: boolean;
  manageAttendance: boolean;
  manageRecruitment: boolean;
  manageOrganization: boolean;
  manageSettings: boolean;
  canEditSalary: boolean;
  canExport: boolean;
  fields: {
    employees: { salary: boolean; phone: boolean; status: boolean; department: boolean };
    attendance: { checkInOut: boolean; editRecords: boolean };
  };
}

export type PermissionKey = Exclude<keyof RolePermissions, 'fields'>;

function build(values: Partial<Omit<RolePermissions, 'fields'>>, fields: Partial<RolePermissions['fields']['employees']> = {}, attendance: Partial<RolePermissions['fields']['attendance']> = {}): RolePermissions {
  return {
    manageEmployees: false,
    manageAttendance: false,
    manageRecruitment: false,
    manageOrganization: false,
    manageSettings: false,
    canEditSalary: false,
    canExport: false,
    ...values,
    fields: {
      employees: { salary: false, phone: false, status: false, department: false, ...fields },
      attendance: { checkInOut: false, editRecords: false, ...attendance },
    },
  };
}

const ALL = build(
  {
    manageEmployees: true,
    manageAttendance: true,
    manageRecruitment: true,
    manageOrganization: true,
    manageSettings: true,
    canEditSalary: true,
    canExport: true,
  },
  { salary: true, phone: true, status: true, department: true },
  { checkInOut: true, editRecords: true }
);

const NONE = build({});

/**
 * Defaults for the four built-in roles, used when a user has no custom company
 * role attached.
 *
 * ADMIN and HR_MANAGER run the company. MANAGER handles the attendance of the
 * people around them and can export, but neither hires nor sees pay. USER is an
 * ordinary employee who can clock in and read the directory.
 *
 * MANAGER and USER previously resolved to no permissions at all, which made
 * them interchangeable and left half the role picker inert. That was itself a
 * tightening: before permissions were enforced, both could create, edit and
 * delete employees, jobs and departments, because those routers checked
 * authentication but never authorisation.
 */
const SYSTEM_ROLE_DEFAULTS: Record<string, RolePermissions> = {
  ADMIN: ALL,
  HR_MANAGER: build(
    {
      manageEmployees: true,
      manageAttendance: true,
      manageRecruitment: true,
      manageOrganization: true,
      manageSettings: false,
      canEditSalary: true,
      canExport: true,
    },
    { salary: true, phone: true, status: true, department: true },
    { checkInOut: true, editRecords: true }
  ),
  /**
   * A line manager: runs the attendance of the people around them and can pull
   * the numbers out, but does not hire, restructure, or see pay.
   *
   * Previously NONE, which made the role indistinguishable from USER and left
   * two of the four built-in roles doing nothing at all.
   */
  MANAGER: build(
    {
      manageEmployees: false,
      manageAttendance: true,
      manageRecruitment: false,
      manageOrganization: false,
      manageSettings: false,
      canEditSalary: false,
      canExport: true,
    },
    { salary: false, phone: true, status: true, department: true },
    { checkInOut: true, editRecords: true }
  ),
  /**
   * An ordinary employee with a login: clocks themselves in and out and sees
   * the directory, nothing more. checkInOut is the permission that makes the
   * role usable at all — without it a USER could sign in and do nothing.
   */
  USER: build(
    {},
    { phone: true, department: true },
    { checkInOut: true, editRecords: false }
  ),
};

/** Coerce whatever is stored in the permissions JSON column into a full object. */
function normalise(stored: unknown): RolePermissions {
  const p = (stored ?? {}) as Record<string, any>;
  const f = (p.fields ?? {}) as Record<string, any>;
  return build(
    {
      manageEmployees: p.manageEmployees === true,
      manageAttendance: p.manageAttendance === true,
      manageRecruitment: p.manageRecruitment === true,
      manageOrganization: p.manageOrganization === true,
      manageSettings: p.manageSettings === true,
      canEditSalary: p.canEditSalary === true,
      canExport: p.canExport === true,
    },
    {
      salary: f.employees?.salary === true,
      phone: f.employees?.phone === true,
      status: f.employees?.status === true,
      department: f.employees?.department === true,
    },
    {
      checkInOut: f.attendance?.checkInOut === true,
      editRecords: f.attendance?.editRecords === true,
    }
  );
}

/**
 * Resolves the caller's effective permissions and attaches them to the request.
 *
 * Read from the database rather than the JWT on purpose. The token carries the
 * role and companyRoleId it had at sign-in and lives for seven days, so trusting
 * it would let a demoted user keep their old powers for a week.
 */
export const loadPermissions = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.userId
      ? await prisma.user.findUnique({
          where: { id: req.userId },
          select: {
            name: true,
            role: true,
            companyId: true,
            tokenVersion: true,
            companyRole: { select: { permissions: true } },
            // At most four rows per company, fetched in the same round trip so
            // resolving permissions still costs one query.
            company: {
              select: { systemRolePermissions: { select: { role: true, permissions: true } } },
            },
          },
        })
      : null;

    // The demo user may not be present in the database (auth.routes.ts has an
    // in-memory fallback path), so fall back to the role carried by the token.
    const role = user?.role ?? req.userRole ?? 'USER';

    // A user's company must still match the token's, or a token issued before a
    // move between companies would keep reaching into the old one.
    if (user && user.companyId !== req.companyId) {
      return res.status(403).json({ message: 'Invalid or expired token' });
    }

    // Tokens live for seven days and there is no server-side session to delete,
    // so a password change or a dismissal left the old token working for the
    // rest of the week. The token carries the generation it was issued in;
    // bumping the column on the user invalidates every one of them at once.
    if (user && (req.tokenVersion ?? 0) !== user.tokenVersion) {
      return res
        .status(401)
        .json({ message: 'Your session has ended. Please sign in again.' });
    }

    req.userRole = role;
    req.userName = user?.name;
    req.permissions = resolvePermissions(role, user?.companyRole?.permissions, user?.company?.systemRolePermissions);

    next();
  } catch (error) {
    next(error);
  }
};

type SystemRoleRow = { role: string; permissions: unknown };

/**
 * Most specific wins: a custom CompanyRole attached to the user, then the
 * company's override for their built-in role, then the built-in default.
 *
 * ADMIN is exempt. An admin who saved a restrictive override for their own role
 * would lock every administrator out of the company with no way back, so the
 * override is not applied to them (roles.routes.ts refuses to store one).
 */
export function resolvePermissions(
  role: string,
  customRolePermissions?: unknown,
  systemRows?: SystemRoleRow[]
): RolePermissions {
  if (role === 'ADMIN') return ALL;
  if (customRolePermissions) return normalise(customRolePermissions);

  const override = systemRows?.find((r) => r.role === role);
  if (override) return normalise(override.permissions);

  return SYSTEM_ROLE_DEFAULTS[role] ?? NONE;
}

/** Gate a route on one permission. Assumes loadPermissions has already run. */
export const requirePermission =
  (key: PermissionKey) => (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.permissions?.[key]) {
      return res.status(403).json({ message: 'You do not have permission to perform this action' });
    }
    next();
  };

/** Demo accounts may read anything they can see, but must not write. */
export const denyDemoWrites = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (req.isDemo) {
    return res.status(403).json({ message: 'Demo accounts are read-only' });
  }
  next();
};

/** Salary is only visible to roles explicitly granted it. */
export function canSeeSalary(req: AuthRequest): boolean {
  return Boolean(req.permissions?.fields.employees.salary || req.permissions?.canEditSalary);
}

/** Strip fields the caller is not allowed to see from an employee record. */
export function redactEmployee<T extends Record<string, any>>(req: AuthRequest, employee: T): T {
  if (canSeeSalary(req) || !employee || !('salary' in employee)) return employee;
  const { salary: _omitted, ...rest } = employee;
  return rest as T;
}

export function redactEmployees<T extends Record<string, any>>(req: AuthRequest, employees: T[]): T[] {
  if (canSeeSalary(req)) return employees;
  return employees.map((e) => redactEmployee(req, e));
}

/**
 * May the caller clock *themselves* in or out?
 *
 * Distinct from fields.attendance.editRecords, which governs acting on someone
 * else's record. Both were stored and shown in the role editor; only editRecords
 * was ever read, so a role with check-in switched off could still clock in.
 */
export function canSelfClock(req: AuthRequest): boolean {
  return Boolean(req.permissions?.fields.attendance.checkInOut);
}

/**
 * Gate a bulk export.
 *
 * Worth being precise about what this does and does not buy. The rows in an
 * export are rows the caller can already fetch one page at a time through the
 * ordinary API, so this cannot stop a determined user from rebuilding the file
 * themselves — it is an organisational control over the convenient path, not a
 * confidentiality boundary. What actually protects sensitive columns is the
 * field-level redaction in redactEmployee, which runs on every response
 * regardless of how the data is being read.
 */
export const requireExport = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.permissions?.canExport) {
    return res.status(403).json({ message: 'You do not have permission to export data' });
  }
  next();
};
