import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { usePermissions, useCan, useCanSeeSalary } from "./use-permissions";

const useCurrentUser = vi.fn();
vi.mock("@/hooks/use-api-query", () => ({ useCurrentUser: () => useCurrentUser() }));

const perms = (over: Record<string, unknown> = {}, employees: Record<string, boolean> = {}) => ({
  permissions: {
    manageEmployees: false,
    manageAttendance: false,
    manageRecruitment: false,
    manageOrganization: false,
    manageSettings: false,
    canEditSalary: false,
    canExport: false,
    fields: {
      employees: { salary: false, phone: false, status: false, department: false, ...employees },
      attendance: { checkInOut: false, editRecords: false },
    },
    ...over,
  },
});

beforeEach(() => useCurrentUser.mockReset());

describe("permissions", () => {
  it("denies everything while the user is still loading", () => {
    useCurrentUser.mockReturnValue({ data: undefined, isLoading: true });
    const { result } = renderHook(() => usePermissions());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.permissions.manageEmployees).toBe(false);
    expect(result.current.permissions.canExport).toBe(false);
  });

  it("gates a single capability with useCan", () => {
    useCurrentUser.mockReturnValue({ data: perms({ manageAttendance: true }), isLoading: false });
    expect(renderHook(() => useCan("manageAttendance")).result.current).toBe(true);
    expect(renderHook(() => useCan("manageEmployees")).result.current).toBe(false);
  });

  it("lets someone who can edit salaries see them, even without the field permission", () => {
    useCurrentUser.mockReturnValue({ data: perms({ canEditSalary: true }), isLoading: false });
    expect(renderHook(() => useCanSeeSalary()).result.current).toBe(true);
  });

  it("hides salary from a role with neither permission", () => {
    useCurrentUser.mockReturnValue({ data: perms(), isLoading: false });
    expect(renderHook(() => useCanSeeSalary()).result.current).toBe(false);
  });
});
