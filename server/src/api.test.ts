/**
 * Integration tests against the real database.
 *
 * These drive the assembled Express app with supertest, so they exercise the
 * middleware chain — authentication, permission loading, plan gating — as it is
 * actually wired, not as it is described. Each run creates its own company and
 * deletes it afterwards, so it does not disturb the development data.
 *
 * Requires DATABASE_URL to point at a migrated database.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { app } from './app.js';
import { outbox } from './lib/mail.service.js';
import { getClockPhotoPath } from './lib/clock-photo.service.js';
import fs from 'fs';

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);

const ADMIN_EMAIL = `admin-${suffix}@test.invalid`;
const USER_EMAIL = `user-${suffix}@test.invalid`;
const EMPLOYEE_EMAIL = `employee-${suffix}@test.invalid`;
const PASSWORD = 'test-password-1';

let companyId: string;
let departmentId: string;
let employeeId: string;
let companySlug: string;
let adminToken: string;
let userToken: string;

async function signIn(email: string) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

beforeAll(async () => {
  const hash = await bcrypt.hash(PASSWORD, 10);
  companySlug = `test-co-${suffix}`;

  const company = await prisma.company.create({
    data: {
      name: `Test Co ${suffix}`,
      slug: companySlug,
      workingDays: [1, 2, 3, 4, 5],
      onboardedAt: new Date(),
    },
  });
  companyId = company.id;

  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, password: hash, name: 'Test Admin', role: 'ADMIN', companyId },
      { email: USER_EMAIL, password: hash, name: 'Test User', role: 'USER', companyId },
    ],
  });

  const department = await prisma.department.create({
    data: { name: 'Engineering', companyId },
  });
  departmentId = department.id;

  const employee = await prisma.employee.create({
    data: {
      name: 'Test Employee',
      email: EMPLOYEE_EMAIL,
      password: hash,
      position: 'Engineer',
      departmentId,
      companyId,
      hireDate: new Date(),
      salary: 1000,
    },
  });
  employeeId = employee.id;

  adminToken = await signIn(ADMIN_EMAIL);
  userToken = await signIn(USER_EMAIL);
});

afterAll(async () => {
  // Deleting the company cascades the rows, but files on disk are not rows.
  const photos = await prisma.clockPhoto.findMany({
    where: { companyId },
    select: { storedName: true },
  });
  for (const photo of photos) {
    await fs.promises.rm(getClockPhotoPath(photo.storedName), { force: true });
  }

  // Cascades through users, employees, attendance, holidays and the rest.
  await prisma.company.deleteMany({ where: { id: companyId } });
  await prisma.$disconnect();
});

describe('authentication', () => {
  it('refuses an unauthenticated request', async () => {
    const res = await request(app).get('/api/employees');
    expect(res.status).toBe(401);
  });

  it('refuses a garbage token', async () => {
    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', 'Bearer not-a-token');
    expect(res.status).toBe(403);
  });

  it('accepts a valid token', async () => {
    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });
});

describe('permissions', () => {
  it('lets an admin create an employee', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Created By Admin',
        email: `created-${suffix}@test.invalid`,
        password: PASSWORD,
        position: 'Analyst',
        departmentId,
        hireDate: new Date().toISOString(),
      });
    expect(res.status).toBe(201);
  });

  it('refuses the same call from a plain USER', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Created By User',
        email: `nope-${suffix}@test.invalid`,
        password: PASSWORD,
        position: 'Analyst',
        departmentId,
        hireDate: new Date().toISOString(),
      });
    expect(res.status).toBe(403);
  });

  it('hides salary from a role that may not see it', async () => {
    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    for (const employee of res.body.employees) {
      expect(employee).not.toHaveProperty('salary');
    }
  });

  it('shows salary to an admin', async () => {
    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.body.employees.some((e: any) => 'salary' in e)).toBe(true);
  });

  it('refuses payroll to a role without salary access', async () => {
    const res = await request(app)
      .get('/api/payroll/runs')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });
});

describe('plan gating', () => {
  it('refuses custom roles on the free plan', async () => {
    const res = await request(app)
      .get('/api/roles/system')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(403);
  });

  it('allows them once the company is on ADVANCED', async () => {
    await prisma.company.update({
      where: { id: companyId },
      data: { planType: 'ADVANCED', planExpiresAt: null },
    });
    const res = await request(app)
      .get('/api/roles/system')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });

  it('treats an expired ADVANCED plan as free again', async () => {
    await prisma.company.update({
      where: { id: companyId },
      data: { planType: 'ADVANCED', planExpiresAt: new Date(Date.now() - 86_400_000) },
    });
    const res = await request(app)
      .get('/api/roles/system')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(403);

    await prisma.company.update({
      where: { id: companyId },
      data: { planType: 'FREE', planExpiresAt: null },
    });
  });
});

describe('password reset', () => {
  it('answers the same for a known and an unknown address', async () => {
    const known = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: ADMIN_EMAIL });
    const unknown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: `nobody-${suffix}@test.invalid` });

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
  });

  it('emails a link that resets the password and revokes old sessions', async () => {
    outbox.length = 0;
    await request(app).post('/api/auth/forgot-password').send({ email: ADMIN_EMAIL });

    const mail = outbox.find((m) => m.to === ADMIN_EMAIL);
    expect(mail).toBeDefined();

    const token = /token=([^\s&]+)/.exec(mail!.text)?.[1];
    expect(token).toBeTruthy();

    const newPassword = 'a-different-password';
    const reset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: decodeURIComponent(token!), newPassword });
    expect(reset.status).toBe(200);

    // The token issued before the reset must stop working.
    const stale = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(stale.status).toBe(401);

    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: newPassword });
    expect(relogin.status).toBe(200);
    adminToken = relogin.body.token;
  });

  it('refuses to reuse a spent link', async () => {
    outbox.length = 0;
    await request(app).post('/api/auth/forgot-password').send({ email: ADMIN_EMAIL });
    const mail = outbox.find((m) => m.to === ADMIN_EMAIL)!;
    const token = decodeURIComponent(/token=([^\s&]+)/.exec(mail.text)![1]);

    const first = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, newPassword: PASSWORD });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, newPassword: 'something-else' });
    expect(second.status).toBe(400);

    adminToken = await signIn(ADMIN_EMAIL);
  });

  it('refuses a token that was never issued', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'x'.repeat(43), newPassword: 'whatever-123' });
    expect(res.status).toBe(400);
  });
});

describe('clock app', () => {
  it('does not leak the employee roster to anonymous callers', async () => {
    const res = await request(app).get(`/api/public/companies/${companySlug}/employees`);
    expect(res.status).toBe(404);
  });

  it('verifies an employee with the right password', async () => {
    const res = await request(app).post('/api/public/employees/verify').send({
      companySlug,
      employeeEmail: EMPLOYEE_EMAIL,
      password: PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body.clockToken).toBeTruthy();
    // The verification response must not carry anything beyond identity.
    expect(res.body).not.toHaveProperty('salary');
    expect(res.body).not.toHaveProperty('email');
  });

  it('rejects a wrong password', async () => {
    const res = await request(app).post('/api/public/employees/verify').send({
      companySlug,
      employeeEmail: EMPLOYEE_EMAIL,
      password: 'wrong',
    });
    expect(res.status).toBe(401);
  });

  it('requires a photo once the company turns capture on', async () => {
    await prisma.company.update({
      where: { id: companyId },
      data: { kioskMode: true, kioskPhotoRequired: true },
    });

    const res = await request(app).post('/api/public/attendance/check-in').send({
      companySlug,
      employeeEmail: EMPLOYEE_EMAIL,
      password: PASSWORD,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('PHOTO_REQUIRED');
  });

  it('accepts a check-in with a photo and stores it', async () => {
    // A 1x1 PNG — the smallest thing that survives the decoder.
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const res = await request(app).post('/api/public/attendance/check-in').send({
      companySlug,
      employeeEmail: EMPLOYEE_EMAIL,
      password: PASSWORD,
      photo: png,
    });
    expect(res.status).toBe(201);

    const photos = await prisma.clockPhoto.findMany({ where: { employeeId } });
    expect(photos.length).toBe(1);
    expect(photos[0].kind).toBe('CHECK_IN');

    await prisma.company.update({
      where: { id: companyId },
      data: { kioskPhotoRequired: false },
    });
  });

  it('refuses a photo that is not an image', async () => {
    await prisma.attendanceRecord.deleteMany({ where: { employeeId } });
    const res = await request(app).post('/api/public/attendance/check-in').send({
      companySlug,
      employeeEmail: EMPLOYEE_EMAIL,
      password: PASSWORD,
      photo: 'data:text/html;base64,PGgxPmhpPC9oMT4=',
    });
    expect(res.status).toBe(400);
  });
});

describe('holidays and leave', () => {
  it('seeds the statutory calendar', async () => {
    const year = new Date().getUTCFullYear();
    const res = await request(app)
      .post('/api/organization/holidays/seed')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ year });
    expect(res.status).toBe(200);
    expect(res.body.added).toBeGreaterThan(0);

    const list = await request(app)
      .get(`/api/organization/holidays?year=${year}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.body.holidays.some((h: any) => h.name === 'Novruz')).toBe(true);
  });

  it('counts working days only, not calendar days', async () => {
    // A Monday-to-Sunday span is five working days, not seven.
    const res = await request(app)
      .post('/api/leave')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId,
        type: 'ANNUAL',
        startDate: '2026-06-01',
        endDate: '2026-06-07',
      });
    expect(res.status).toBe(201);
    expect(res.body.days).toBe(5);
  });

  it('refuses leave that overlaps an existing request', async () => {
    const res = await request(app)
      .post('/api/leave')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId,
        type: 'ANNUAL',
        startDate: '2026-06-03',
        endDate: '2026-06-10',
      });
    expect(res.status).toBe(409);
  });

  it('marks the attendance calendar when leave is approved', async () => {
    const pending = await prisma.leaveRequest.findFirst({
      where: { employeeId, status: 'PENDING' },
    });
    const res = await request(app)
      .patch(`/api/leave/${pending!.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    expect(res.status).toBe(200);

    const marked = await prisma.attendanceRecord.findMany({
      where: {
        employeeId,
        date: { gte: new Date('2026-06-01'), lte: new Date('2026-06-07') },
      },
    });
    expect(marked.length).toBe(5);
    expect(marked.every((r) => r.status === 'ON_VACATION')).toBe(true);
  });

  it('deducts approved leave from the balance', async () => {
    const res = await request(app)
      .get(`/api/leave/balance/${employeeId}?year=2026`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const annual = res.body.balances.find((b: any) => b.type === 'ANNUAL');
    expect(annual.entitledDays).toBe(21);
    expect(annual.approvedDays).toBe(5);
    expect(annual.remainingDays).toBe(16);
  });
});

describe('payroll', () => {
  it('previews a month using the company tax table', async () => {
    const res = await request(app)
      .post('/api/payroll/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ year: 2026, month: 6 });

    expect(res.status).toBe(200);
    expect(res.body.taxTable.id).toBe('AZ_PRIVATE_NON_OIL');

    const row = res.body.rows.find((r: any) => r.employeeId === employeeId);
    expect(row).toBeDefined();
    expect(row.baseSalary).toBe(1000);
    // Five days of approved annual leave are paid, so gross is unaffected.
    expect(row.vacationDays).toBe(5);

    // June 2026 has 22 weekdays; National Salvation Day and Armed Forces Day
    // remove two, leaving 20 expected working days. This employee has five days
    // of approved annual leave and no attendance at all, so five days are paid
    // and the other fifteen are unpaid absence.
    expect(row.expectedDays).toBe(20);
    expect(row.holidayDays).toBe(2);
    expect(row.absentDays).toBe(15);

    // Pay is pro-rated 5/20, and the charges are levied on the pro-rated gross
    // rather than the contractual salary.
    expect(row.grossPay).toBe(250);
    expect(row.incomeTax).toBe(0); // well under the 8,000 AZN exemption
    expect(row.socialInsurance).toBe(11); // 6 + 10% of (250 - 200)
    expect(row.unemploymentInsurance).toBe(1.25);
    expect(row.medicalInsurance).toBe(5);
    expect(row.netPay).toBe(232.75);

    // Employer contributions sit on top of gross, never deducted from it.
    expect(row.employerSocialInsurance).toBe(51.5); // 44 + 15% of (250 - 200)
    expect(row.employerCost).toBe(307.75);
  });

  it('creates a draft run and then refuses to change it once finalised', async () => {
    const created = await request(app)
      .post('/api/payroll/runs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ year: 2026, month: 6 });
    expect(created.status).toBe(201);
    expect(created.body.payslips.length).toBeGreaterThan(0);

    const finalised = await request(app)
      .post(`/api/payroll/runs/${created.body.id}/finalise`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(finalised.status).toBe(200);

    const rerun = await request(app)
      .post('/api/payroll/runs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ year: 2026, month: 6 });
    expect(rerun.status).toBe(409);

    const removal = await request(app)
      .delete(`/api/payroll/runs/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removal.status).toBe(409);
  });

  it('keeps a finalised payslip unchanged when the salary later changes', async () => {
    const before = await prisma.payslip.findFirst({ where: { employeeId } });
    await prisma.employee.update({ where: { id: employeeId }, data: { salary: 5000 } });

    const after = await prisma.payslip.findFirst({ where: { employeeId } });
    expect(Number(after!.grossPay)).toBe(Number(before!.grossPay));

    await prisma.employee.update({ where: { id: employeeId }, data: { salary: 1000 } });
  });
});


describe('employee self-service', () => {
  let clockToken: string;

  beforeAll(async () => {
    const res = await request(app).post('/api/public/employees/verify').send({
      companySlug,
      employeeEmail: EMPLOYEE_EMAIL,
      password: PASSWORD,
    });
    clockToken = res.body.clockToken;
  });

  it('refuses without a clock token', async () => {
    const res = await request(app).get('/api/public/attendance/history');
    expect(res.status).toBe(401);
  });

  it('refuses a company session token, which is a different key entirely', async () => {
    const res = await request(app)
      .get('/api/public/attendance/history')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(401);
  });

  it('returns the token holder’s own attendance', async () => {
    const res = await request(app)
      .get('/api/public/attendance/history?days=60')
      .set('Authorization', `Bearer ${clockToken}`);

    expect(res.status).toBe(200);
    expect(res.body.employee.id).toBe(employeeId);
    expect(Array.isArray(res.body.records)).toBe(true);
  });

  it('caps the window rather than letting a caller ask for everything', async () => {
    const res = await request(app)
      .get('/api/public/attendance/history?days=99999')
      .set('Authorization', `Bearer ${clockToken}`);
    expect(res.status).toBe(200);
    expect(res.body.days).toBe(90);
  });

  it('shows finalised payslips but not drafts', async () => {
    const res = await request(app)
      .get('/api/public/payslips')
      .set('Authorization', `Bearer ${clockToken}`);
    expect(res.status).toBe(200);

    // The June run was finalised earlier in this suite.
    expect(res.body.payslips.length).toBeGreaterThan(0);
    expect(res.body.payslips[0].payrollRun.month).toBe(6);

    // A draft for another month must not appear.
    await request(app)
      .post('/api/payroll/runs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ year: 2026, month: 7 });

    const after = await request(app)
      .get('/api/public/payslips')
      .set('Authorization', `Bearer ${clockToken}`);
    expect(after.body.payslips.every((p: any) => p.payrollRun.month === 6)).toBe(true);
  });
});

describe('employee documents', () => {
  it('refuses a role without manageEmployees, for reads as well as writes', async () => {
    const res = await request(app)
      .get(`/api/documents/employees/${employeeId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  it('lists for an admin', async () => {
    const res = await request(app)
      .get(`/api/documents/employees/${employeeId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.documents).toEqual([]);
  });
});

describe('upgrade requests', () => {
  it('records a request and does not duplicate it', async () => {
    const first = await request(app)
      .post('/api/upgrade')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ contactEmail: 'buyer@test.invalid', message: 'We need more seats' });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/upgrade')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ contactEmail: 'buyer@test.invalid' });
    expect(second.status).toBe(200);
    expect(second.body.alreadyOpen).toBe(true);
  });
});

describe('tenant isolation', () => {
  it('will not return another company\'s employee', async () => {
    const other = await prisma.company.create({
      data: { name: `Other ${suffix}`, slug: `other-${suffix}`, onboardedAt: new Date() },
    });
    const otherDept = await prisma.department.create({
      data: { name: 'Ops', companyId: other.id },
    });
    const otherEmployee = await prisma.employee.create({
      data: {
        name: 'Someone Else',
        email: `other-emp-${suffix}@test.invalid`,
        password: 'x',
        position: 'Ops',
        departmentId: otherDept.id,
        companyId: other.id,
        hireDate: new Date(),
      },
    });

    const res = await request(app)
      .get(`/api/employees/${otherEmployee.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);

    await prisma.company.delete({ where: { id: other.id } });
  });
});
