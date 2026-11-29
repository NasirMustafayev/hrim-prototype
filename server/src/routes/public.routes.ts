import express from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { uploadResume, getResumeUrl } from '../middleware/upload.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { DEMO_COMPANY_ID, DEMO_COMPANY_SLUG, DEMO_COMPANY_NAME } from '../middleware/demo.middleware.js';
import { createNotification } from '../lib/notification.service.js';
import { CLOCK_TOKEN_SECRET } from '../lib/secrets.js';
import { clockLimiter, applicationLimiter } from '../middleware/rate-limit.middleware.js';
import { saveClockPhoto, decodePhoto } from '../lib/clock-photo.service.js';
import { verifyTurnstile } from '../lib/turnstile.js';
import { applicationReceivedMail, sendMail } from '../lib/mail.service.js';
import jwt from 'jsonwebtoken';

import { recordAttendanceAudit, snapshot, employeeActor } from '../lib/attendance-audit.service.js';

const router = express.Router();

// bcrypt hash of a value nothing can match, used to spend the same time on a
// failed lookup as on a real password check.
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

/**
 * A clock-app device token. Proves "this device belongs to employee X" without
 * making the employee retype their password to read their own status. Deliberate
 * scope: it is signed with a key derived for this purpose only, so it can never
 * satisfy the company-user middleware, and it authorises reads of one employee's
 * own record and nothing else. Clocking in or out still requires the password.
 */
interface ClockTokenPayload {
  employeeId: string;
  companyId: string;
  kind: 'clock';
}

function issueClockToken(employeeId: string, companyId: string): string {
  return jwt.sign({ employeeId, companyId, kind: 'clock' } satisfies ClockTokenPayload, CLOCK_TOKEN_SECRET, {
    expiresIn: '30d',
  });
}

function readClockToken(req: express.Request): ClockTokenPayload | null {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, CLOCK_TOKEN_SECRET) as ClockTokenPayload;
    return decoded?.kind === 'clock' && decoded.employeeId ? decoded : null;
  } catch {
    return null;
  }
}

// Helper function to format date as YYYY-MM-DD to avoid timezone issues
// Use UTC methods since dates are stored as UTC in PostgreSQL DATE column
function formatDateAsString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Helper to slugify company name for URL
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Helper to find company by slug or ID
async function findCompanyBySlugOrId(identifier: string) {
  // Try to find by ID first (if it looks like a CUID)
  // CUIDs are typically 25 characters long and start with 'c'
  const isLikelyId = identifier.length === 25 && identifier.startsWith('c');
  
  if (isLikelyId) {
    const companyById = await prisma.company.findUnique({
      where: {
        id: identifier,
      },
    });
    if (companyById) return companyById;
  }
  
  // Try to find by slug
  const companyBySlug = await prisma.company.findFirst({
    where: { slug: identifier },
  });
  
  return companyBySlug;
}

// Get company by slug or ID
router.get('/companies/:companySlug', async (req, res, next) => {
  try {
    const company = await findCompanyBySlugOrId(req.params.companySlug);

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    res.json({
      id: company.id,
      name: company.name,
      slug: company.slug,
      logo: company.logo || null,
      industry: company.industry,
      address: company.address,
      email: company.email,
      phone: company.phone,
      // Clock-app configuration. Safe to serve unauthenticated: it says how the
      // kiosk should behave, not who works here. kioskPin is deliberately
      // reduced to a boolean — the value itself never leaves the server.
      kioskMode: company.kioskMode,
      kioskPhotoRequired: company.kioskPhotoRequired,
      kioskPinSet: Boolean(company.kioskPin),
    });
  } catch (error) {
    next(error);
  }
});

// Get all open jobs for a company
router.get('/companies/:companySlug/jobs', async (req, res, next) => {
  try {
    const company = await findCompanyBySlugOrId(req.params.companySlug);

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    const jobs = await prisma.job.findMany({
      where: {
        companyId: company.id,
        status: 'OPEN',
      },
      include: {
        _count: {
          select: {
            applicants: true,
          },
        },
      },
      orderBy: {
        postedDate: 'desc',
      },
    });

    res.json(jobs.map((job: any) => ({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      type: job.type,
      status: job.status,
      description: job.description,
      requirements: job.requirements || [],
      postedDate: job.postedDate.toISOString(),
      applicantCount: job._count.applicants,
    })));
  } catch (error) {
    next(error);
  }
});

// Get a specific job (public)
router.get('/jobs/:id', async (req, res, next) => {
  try {
    const jobId = req.params.id;
    
    if (!jobId) {
      return res.status(400).json({ message: 'Job ID is required' });
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        company: true,
        _count: {
          select: {
            applicants: true,
          },
        },
      },
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    // Only show OPEN jobs publicly
    if (job.status !== 'OPEN') {
      return res.status(404).json({ message: 'Job not found' });
    }

    // Ensure all fields are properly formatted
    const jobResponse = {
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      type: job.type,
      status: job.status,
      description: job.description || '',
      requirements: job.requirements || [],
      postedDate: job.postedDate.toISOString(),
      applicantCount: job._count.applicants,
      company: {
        id: job.company.id,
        name: job.company.name,
        slug: (job.company as any).slug, // Type assertion - slug exists in DB
      },
    };

    res.json(jobResponse);
  } catch (error) {
    console.error('Error fetching public job:', error);
    next(error);
  }
});

// Verify a single employee's clock-app credentials and return just enough to
// greet them by name.
//
// This replaces a GET that returned the company's entire active roster — name,
// email and position for every employee — to any anonymous caller who could
// guess the company slug. The clock app never displayed that list; it only
// needed to resolve one email, so it downloaded a whole company's staff
// directory to look up one row.
//
// POST rather than GET so the email is not written into a URL, query string,
// browser history or access log.
router.post('/employees/verify', clockLimiter, async (req, res, next) => {
  try {
    const { companySlug, employeeEmail, password } = z.object({
      companySlug: z.string(),
      employeeEmail: z.string().email(),
      password: z.string().min(1, 'Password is required'),
    }).parse(req.body);

    const company = await findCompanyBySlugOrId(companySlug);

    const employee = company
      ? await prisma.employee.findFirst({
          where: {
            email: employeeEmail,
            companyId: company.id,
            status: 'ACTIVE',
          },
          select: { id: true, name: true, position: true, password: true },
        })
      : null;

    // One indistinguishable answer for "no such company", "no such employee" and
    // "wrong password", so this cannot be used to enumerate who works where.
    // The dummy compare keeps the timing of a missing employee roughly in line
    // with a real one.
    if (!employee) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isPasswordValid = await bcrypt.compare(password, employee.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    res.json({
      id: employee.id,
      name: employee.name,
      position: employee.position,
      clockToken: issueClockToken(employee.id, company!.id),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Public attendance check-in
router.post('/attendance/check-in', clockLimiter, async (req, res, next) => {
  try {
    const { companySlug, employeeEmail, password, photo } = z.object({
      companySlug: z.string(),
      employeeEmail: z.string().email(),
      password: z.string().min(1, 'Password is required'),
      /** Base64 data URL captured by the kiosk camera, when enabled. */
      photo: z.string().max(1_000_000).optional(),
    }).parse(req.body);

    const company = await findCompanyBySlugOrId(companySlug);
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    // A company that turned photo capture on gets it enforced here rather
    // than in the browser: the kiosk is a page anyone on the network can
    // open, so a client-side check is a suggestion, not a control.
    if (company.kioskPhotoRequired && !photo) {
      return res.status(400).json({
        message: 'A photo is required to clock in at this company.',
        code: 'PHOTO_REQUIRED',
      });
    }

    // Validate the format before anything is written. Storing the file is
    // allowed to fail quietly later — a full disk should not stop someone
    // clocking in — but a payload that is not an image at all is a broken
    // client or a probe, and letting it through would make the requirement
    // above bypassable by sending any bytes at all.
    if (photo) {
      try {
        decodePhoto(photo);
      } catch (photoError: any) {
        return res.status(400).json({
          message: photoError?.message ?? 'Invalid photo',
          code: 'PHOTO_INVALID',
        });
      }
    }

    const employee = await prisma.employee.findFirst({
      where: {
        email: employeeEmail,
        companyId: company.id,
        status: 'ACTIVE',
      },
    });

    if (!employee) {
      return res.status(404).json({ 
        message: 'Employee not found. Please check your email and company name.' 
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, employee.password);
    if (!isPasswordValid) {
      return res.status(401).json({ 
        message: 'Invalid password. Please check your credentials.' 
      });
    }

    // Get today's date - use UTC to avoid timezone shifts when storing in PostgreSQL DATE
    // PostgreSQL DATE type stores only the date, so we need to ensure consistent date regardless of server timezone
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth(); // 0-indexed
    const day = now.getUTCDate();
    // Create date at UTC midnight to ensure consistent storage in PostgreSQL DATE column
    const today = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));

    let record = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
    });

    if (record && record.checkIn) {
      return res.status(400).json({ message: 'Already checked in today' });
    }

    const auditBefore = snapshot(record);

    if (record) {
      record = await prisma.attendanceRecord.update({
        where: { id: record.id },
        data: {
          checkIn: new Date(),
          status: 'PRESENT',
        },
      });
    } else {
      record = await prisma.attendanceRecord.create({
        data: {
          employeeId: employee.id,
          date: today,
          checkIn: new Date(),
          status: 'PRESENT',
        },
      });
    }

    await recordAttendanceAudit({
      companyId: company.id,
      employeeId: employee.id,
      employeeName: employee.name,
      attendanceId: record.id,
      date: record.date,
      action: 'CHECK_IN',
      actor: employeeActor(employee),
      before: auditBefore,
      after: snapshot(record),
    });

    // Saved after the attendance write, not before: a failed capture must
    // not stop someone clocking in, and the photo is evidence about a
    // record that by then definitely exists.
    if (photo) {
      try {
        await saveClockPhoto({
          companyId: company.id,
          employeeId: employee.id,
          attendanceId: record.id,
          kind: 'CHECK_IN',
          dataUrl: photo,
        });
      } catch (photoError) {
        console.error('[Clock] Failed to store capture', photoError);
      }
    }

    res.status(201).json({
      id: record.id,
      employeeId: record.employeeId,
      employeeName: employee.name,
      date: formatDateAsString(record.date), // Return as YYYY-MM-DD string
      checkIn: record.checkIn?.toISOString(),
      checkOut: record.checkOut?.toISOString(),
      status: record.status,
      hours: record.hours,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Public attendance check-out
router.post('/attendance/check-out', clockLimiter, async (req, res, next) => {
  try {
    const { companySlug, employeeEmail, password, photo } = z.object({
      companySlug: z.string(),
      employeeEmail: z.string().email(),
      password: z.string().min(1, 'Password is required'),
      /** Base64 data URL captured by the kiosk camera, when enabled. */
      photo: z.string().max(1_000_000).optional(),
    }).parse(req.body);

    const company = await findCompanyBySlugOrId(companySlug);
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    // A company that turned photo capture on gets it enforced here rather
    // than in the browser: the kiosk is a page anyone on the network can
    // open, so a client-side check is a suggestion, not a control.
    if (company.kioskPhotoRequired && !photo) {
      return res.status(400).json({
        message: 'A photo is required to clock in at this company.',
        code: 'PHOTO_REQUIRED',
      });
    }

    // Validate the format before anything is written. Storing the file is
    // allowed to fail quietly later — a full disk should not stop someone
    // clocking in — but a payload that is not an image at all is a broken
    // client or a probe, and letting it through would make the requirement
    // above bypassable by sending any bytes at all.
    if (photo) {
      try {
        decodePhoto(photo);
      } catch (photoError: any) {
        return res.status(400).json({
          message: photoError?.message ?? 'Invalid photo',
          code: 'PHOTO_INVALID',
        });
      }
    }

    const employee = await prisma.employee.findFirst({
      where: {
        email: employeeEmail,
        companyId: company.id,
        status: 'ACTIVE',
      },
    });

    if (!employee) {
      return res.status(404).json({ 
        message: 'Employee not found. Please check your email and company name.' 
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, employee.password);
    if (!isPasswordValid) {
      return res.status(401).json({ 
        message: 'Invalid password. Please check your credentials.' 
      });
    }

    // Get today's date - use UTC to avoid timezone shifts when storing in PostgreSQL DATE
    // PostgreSQL DATE type stores only the date, so we need to ensure consistent date regardless of server timezone
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth(); // 0-indexed
    const day = now.getUTCDate();
    // Create date at UTC midnight to ensure consistent storage in PostgreSQL DATE column
    const today = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));

    const record = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
    });

    if (!record || !record.checkIn) {
      return res.status(400).json({ message: 'Must check in before checking out' });
    }

    if (record.checkOut) {
      return res.status(400).json({ message: 'Already checked out today' });
    }

    const auditBefore = snapshot(record);

    const checkOutTime = new Date();
    const hours = (checkOutTime.getTime() - record.checkIn.getTime()) / (1000 * 60 * 60);

    const updated = await prisma.attendanceRecord.update({
      where: { id: record.id },
      data: {
        checkOut: checkOutTime,
        hours: Math.round(hours * 100) / 100,
      },
    });

    await recordAttendanceAudit({
      companyId: company.id,
      employeeId: employee.id,
      employeeName: employee.name,
      attendanceId: updated.id,
      date: updated.date,
      action: 'CHECK_OUT',
      actor: employeeActor(employee),
      before: auditBefore,
      after: snapshot(updated),
    });

    // Saved after the attendance write, not before: a failed capture must
    // not stop someone clocking in, and the photo is evidence about a
    // record that by then definitely exists.
    if (photo) {
      try {
        await saveClockPhoto({
          companyId: company.id,
          employeeId: employee.id,
          attendanceId: record.id,
          kind: 'CHECK_OUT',
          dataUrl: photo,
        });
      } catch (photoError) {
        console.error('[Clock] Failed to store capture', photoError);
      }
    }

    res.json({
      id: updated.id,
      employeeId: updated.employeeId,
      employeeName: employee.name,
      date: formatDateAsString(updated.date), // Return as YYYY-MM-DD string
      checkIn: updated.checkIn?.toISOString(),
      checkOut: updated.checkOut?.toISOString(),
      status: updated.status,
      hours: updated.hours,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Get today's attendance record for the clock app.
//
// Previously this took companySlug + employeeEmail as query parameters and
// required no credential at all, so anyone who knew (or guessed) an employee's
// address could see whether that person was at work and when they arrived, and
// tell from the 404 whether they worked there at all. It now identifies the
// employee from the clock token issued by /employees/verify, and the email no
// longer travels in a URL.
router.get('/attendance/today', async (req, res, next) => {
  try {
    const clock = readClockToken(req);
    if (!clock) {
      return res.status(401).json({ message: 'Clock app not set up on this device' });
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: clock.employeeId,
        companyId: clock.companyId,
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Get today's date - use UTC to avoid timezone shifts when storing in PostgreSQL DATE
    // PostgreSQL DATE type stores only the date, so we need to ensure consistent date regardless of server timezone
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth(); // 0-indexed
    const day = now.getUTCDate();
    // Create date at UTC midnight to ensure consistent storage in PostgreSQL DATE column
    const today = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));

    const record = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!record) {
      return res.json(null);
    }

    res.json({
      id: record.id,
      employeeId: record.employeeId,
      employeeName: record.employee.name,
      employee: record.employee,  // id + name only; see the select above
      date: formatDateAsString(record.date), // Return as YYYY-MM-DD string
      checkIn: record.checkIn?.toISOString(),
      checkOut: record.checkOut?.toISOString(),
      status: record.status,
      hours: record.hours,
    });
  } catch (error) {
    next(error);
  }
});

// Submit application (with file upload support)
router.post('/jobs/:id/apply', applicationLimiter, uploadResume.single('resume'), async (req, res, next) => {
  try {
    const applicationSchema = z.object({
      name: z.string().min(2),
      email: z.string().email(),
      phone: z.string().optional(),
      coverLetter: z.string().optional(),
      resumeUrl: z.string().url().optional(), // For external URLs (legacy support)
      turnstileToken: z.string().optional(),
    });

    // Parse form data (multer adds file to req.file)
    const formData = {
      name: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
      coverLetter: req.body.coverLetter,
      resumeUrl: req.body.resumeUrl,
      turnstileToken: req.body.turnstileToken,
    };

    const data = applicationSchema.parse(formData);

    // Verify the Turnstile token
    const isValidTurnstile = await verifyTurnstile(data.turnstileToken);
    if (!isValidTurnstile) {
      return res.status(403).json({ 
        message: 'Robot verification failed. Please try again.' 
      });
    }

    // Verify job exists and is open
    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    if (job.status !== 'OPEN') {
      return res.status(400).json({ message: 'This job is no longer accepting applications' });
    }

    // Prevent duplicate applications for the same job by email
    const existingApplicant = await prisma.applicant.findFirst({
      where: {
        jobId: job.id,
        email: data.email,
      },
      select: { id: true },
    });

    if (existingApplicant) {
      return res.status(409).json({ message: 'You have already applied for this position.' });
    }

    // Determine resume value: uploaded file > URL > null
    let resumeValue: string | null = null;
    if (req.file) {
      // File was uploaded, use file URL
      resumeValue = getResumeUrl(req.file.filename);
    } else if (data.resumeUrl) {
      // External URL provided (legacy support)
      resumeValue = data.resumeUrl;
    }

    // Create application
    const applicant = await prisma.applicant.create({
      data: {
        jobId: job.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        coverLetter: data.coverLetter,
        resume: resumeValue,
        status: 'PENDING',
      },
    });

    // Notify company about the new applicant (non-blocking)
    void createNotification({
      companyId: job.companyId,
      type: 'NEW_APPLICANT',
      title: `New applicant for ${job.title}`,
      description: `${data.name} applied`,
      data: {
        applicantId: applicant.id,
        jobId: job.id,
        jobTitle: job.title,
        applicantName: data.name,
      },
    });

    // Acknowledge the application. Applicants previously heard nothing at all
    // — not on submission, and not when their status changed.
    const applyCompany = await prisma.company.findUnique({
      where: { id: job.companyId },
      select: { name: true },
    });
    void sendMail(
      applicationReceivedMail(
        data.email,
        data.name,
        job.title,
        applyCompany?.name ?? 'the company'
      )
    );

    res.status(201).json({
      id: applicant.id,
      message: 'Application submitted successfully',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});


// ---------------------------------------------------------------------------
// Employee self-service
// ---------------------------------------------------------------------------

/**
 * The employee's own recent attendance.
 *
 * Authorised by the clock token, which names exactly one employee, so there is
 * no id in the request that could be pointed at a colleague. Employees could
 * previously see only whether they were clocked in today, with no way to check
 * what the company had recorded against them for the rest of the month.
 */
router.get('/attendance/history', async (req, res, next) => {
  try {
    const clock = readClockToken(req);
    if (!clock) {
      return res.status(401).json({ message: 'Clock app not set up on this device' });
    }

    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 90);
    const from = new Date();
    from.setUTCHours(0, 0, 0, 0);
    from.setUTCDate(from.getUTCDate() - days);

    const employee = await prisma.employee.findFirst({
      where: { id: clock.employeeId, companyId: clock.companyId },
      select: { id: true, name: true, position: true },
    });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const records = await prisma.attendanceRecord.findMany({
      where: { employeeId: employee.id, date: { gte: from } },
      orderBy: { date: 'desc' },
      select: { id: true, date: true, checkIn: true, checkOut: true, status: true, hours: true },
    });

    res.json({ employee, days, records });
  } catch (error) {
    next(error);
  }
});

/**
 * The employee's own payslips.
 *
 * Finalised runs only. A draft is a work in progress that the payroll clerk may
 * still recalculate, and showing someone a figure that later changes is worse
 * than showing them nothing.
 */
router.get('/payslips', async (req, res, next) => {
  try {
    const clock = readClockToken(req);
    if (!clock) {
      return res.status(401).json({ message: 'Clock app not set up on this device' });
    }

    const payslips = await prisma.payslip.findMany({
      where: {
        employeeId: clock.employeeId,
        payrollRun: { companyId: clock.companyId, status: 'FINALISED' },
      },
      orderBy: [{ payrollRun: { year: 'desc' } }, { payrollRun: { month: 'desc' } }],
      take: 24,
      select: {
        id: true,
        employeeName: true,
        position: true,
        baseSalary: true,
        expectedDays: true,
        workedDays: true,
        absentDays: true,
        grossPay: true,
        incomeTax: true,
        socialInsurance: true,
        unemploymentInsurance: true,
        medicalInsurance: true,
        totalDeductions: true,
        netPay: true,
        payrollRun: { select: { year: true, month: true, currency: true } },
      },
    });

    res.json({ payslips });
  } catch (error) {
    next(error);
  }
});

export { router as publicRoutes };

