import { useCurrentUser } from "@/hooks/use-api-query";
import type { RolePermissions } from "@/lib/api";

/**
 * The signed-in user's effective permissions.
 *
 * Resolved server-side and returned by /auth/me, so the client and the API agree
 * on the answer instead of the UI guessing from the role name. Everything
 * defaults to denied while the request is in flight: showing a button and then
 * taking it away is worse than showing it a moment late.
 *
 * This governs what is *offered*. It is not a security boundary — every one of
 * these is enforced again on the server, which is what actually decides.
 */
const DENIED: RolePermissions = {
  manageEmployees: false,
  manageAttendance: false,
  manageRecruitment: false,
  manageOrganization: false,
  manageSettings: false,
  canEditSalary: false,
  canExport: false,
  fields: {
    employees: { salary: false, phone: false, status: false, department: false },
    attendance: { checkInOut: false, editRecords: false },
  },
};

export function usePermissions(): { permissions: RolePermissions; isLoading: boolean } {
  const { data, isLoading } = useCurrentUser();
  const permissions = (data as any)?.permissions as RolePermissions | undefined;
  return { permissions: permissions ?? DENIED, isLoading };
}

/** Convenience for the common case of gating one thing. */
export function useCan(key: keyof Omit<RolePermissions, "fields">): boolean {
  return usePermissions().permissions[key] === true;
}

/** Salary is visible to anyone who may read it or edit it. */
export function useCanSeeSalary(): boolean {
  const { permissions } = usePermissions();
  return Boolean(permissions.fields?.employees?.salary || permissions.canEditSalary);
}
