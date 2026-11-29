import { describe, expect, it } from 'vitest';
import { resolvePermissions } from './permissions.middleware.js';

describe('resolvePermissions', () => {
  it('gives ADMIN everything', () => {
    const p = resolvePermissions('ADMIN');
    expect(p.manageSettings).toBe(true);
    expect(p.canExport).toBe(true);
    expect(p.fields.employees.salary).toBe(true);
  });

  it('withholds settings from HR_MANAGER', () => {
    const p = resolvePermissions('HR_MANAGER');
    expect(p.manageEmployees).toBe(true);
    expect(p.manageSettings).toBe(false);
  });

  it('gives MANAGER attendance but not pay or hiring', () => {
    const p = resolvePermissions('MANAGER');
    expect(p.manageAttendance).toBe(true);
    expect(p.fields.attendance.editRecords).toBe(true);
    expect(p.manageRecruitment).toBe(false);
    expect(p.canEditSalary).toBe(false);
    expect(p.fields.employees.salary).toBe(false);
  });

  it('lets a plain USER clock themselves in and nothing more', () => {
    const p = resolvePermissions('USER');
    expect(p.fields.attendance.checkInOut).toBe(true);
    expect(p.fields.attendance.editRecords).toBe(false);
    expect(p.manageEmployees).toBe(false);
    expect(p.manageAttendance).toBe(false);
  });

  it('gives an unknown role nothing at all', () => {
    const p = resolvePermissions('SOMETHING_ELSE');
    expect(p.manageEmployees).toBe(false);
    expect(p.fields.attendance.checkInOut).toBe(false);
  });

  it('prefers a custom company role over the built-in default', () => {
    const p = resolvePermissions('USER', { manageRecruitment: true });
    expect(p.manageRecruitment).toBe(true);
    // Anything the custom role does not mention is denied, not inherited.
    expect(p.fields.attendance.checkInOut).toBe(false);
  });

  it('prefers a company override over the built-in default', () => {
    const p = resolvePermissions('MANAGER', undefined, [
      { role: 'MANAGER', permissions: { manageRecruitment: true } },
    ]);
    expect(p.manageRecruitment).toBe(true);
    expect(p.manageAttendance).toBe(false);
  });

  it('prefers a custom role over a company override', () => {
    const p = resolvePermissions('MANAGER', { manageSettings: true }, [
      { role: 'MANAGER', permissions: { manageRecruitment: true } },
    ]);
    expect(p.manageSettings).toBe(true);
    expect(p.manageRecruitment).toBe(false);
  });

  it('never applies an override to ADMIN, so a company cannot lock itself out', () => {
    const p = resolvePermissions('ADMIN', undefined, [
      { role: 'ADMIN', permissions: { manageSettings: false } },
    ]);
    expect(p.manageSettings).toBe(true);
  });

  it('ignores an override belonging to a different role', () => {
    const p = resolvePermissions('USER', undefined, [
      { role: 'MANAGER', permissions: { manageSettings: true } },
    ]);
    expect(p.manageSettings).toBe(false);
  });

  it('coerces junk in the permissions column into a full denied object', () => {
    const p = resolvePermissions('USER', { manageEmployees: 'yes', fields: 'nonsense' });
    // Only a literal true grants a permission.
    expect(p.manageEmployees).toBe(false);
    expect(p.fields.employees.salary).toBe(false);
  });
});
