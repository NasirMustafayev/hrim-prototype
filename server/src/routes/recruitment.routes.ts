import express from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { requirePermission, denyDemoWrites } from '../middleware/permissions.middleware.js';
import { deleteFile, getResumePath } from '../middleware/upload.middleware.js';
import path from 'path';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { applicantStatusMail, sendMail } from '../lib/mail.service.js';
import { getCompanyLimits } from '../lib/plan.js';

const router = express.Router();

const jobSchema = z.object({
  title: z.string().min(2),
  department: z.string(),
  location: z.string(),
  type: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT']),
  status: z.enum(['OPEN', 'CLOSED', 'DRAFT']).optional(),
  description: z.string(),
  requirements: z.array(z.string()).optional(),
});

// Get all jobs
router.get('/jobs', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const status = req.query.status as string;
    const search = req.query.search as string;

    const where: any = {
      companyId: req.companyId,
    };

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { department: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
      ];
    }

    const jobs = await prisma.job.findMany({
      where,
      include: {
        _count: {
          select: {
            applicants: true,
          },
        },
      },
      orderBy: { postedDate: 'desc' },
    });

    const jobsWithCount = jobs.map((job: any) => ({
      ...job,
      applicantCount: job._count.applicants,
    }));

    res.json(jobsWithCount);
  } catch (error) {
    next(error);
  }
});

// Get job by ID
router.get('/jobs/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const job = await prisma.job.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
      include: {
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

    // Ensure all fields are present in response
    const jobResponse = {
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
    };

    res.json(jobResponse);
  } catch (error) {
    next(error);
  }
});

// Create job
router.post('/jobs', requirePermission('manageRecruitment'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const data = jobSchema.parse(req.body);
    const targetStatus = data.status || 'OPEN';

    const company = await prisma.company.findUnique({
      where: { id: req.companyId! },
      select: { planType: true, employeeLimit: true, jobOpeningLimit: true },
    });

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    const { jobOpeningLimit } = getCompanyLimits(company);
    if (targetStatus === 'OPEN' && jobOpeningLimit !== null) {
      const openJobs = await prisma.job.count({
        where: { companyId: req.companyId!, status: 'OPEN' },
      });
      if (openJobs >= jobOpeningLimit) {
        return res.status(403).json({ message: `Job opening limit reached for your plan (${jobOpeningLimit}). Contact support to upgrade.` });
      }
    }

    const job = await prisma.job.create({
      data: {
        ...data,
        companyId: req.companyId!,
        status: targetStatus,
        requirements: data.requirements || [],
      },
      include: {
        _count: {
          select: {
            applicants: true,
          },
        },
      },
    });

    res.status(201).json({
      ...job,
      applicantCount: job._count.applicants,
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

// Update job
router.patch('/jobs/:id', requirePermission('manageRecruitment'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const updateSchema = jobSchema.partial();
    const data = updateSchema.parse(req.body);

    const existing = await prisma.job.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
      include: {
        applicants: {
          select: {
            id: true,
            resume: true,
          },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({ message: 'Job not found' });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.companyId! },
      select: { planType: true, employeeLimit: true, jobOpeningLimit: true },
    });

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    const targetStatus = data.status || existing.status;
    if (targetStatus === 'OPEN' && existing.status !== 'OPEN') {
      const { jobOpeningLimit } = getCompanyLimits(company);
      if (jobOpeningLimit !== null) {
        const openJobs = await prisma.job.count({
          where: {
            companyId: req.companyId!,
            status: 'OPEN',
            NOT: { id: existing.id },
          },
        });
        if (openJobs >= jobOpeningLimit) {
          return res.status(403).json({ message: `Job opening limit reached for your plan (${jobOpeningLimit}). Contact support to upgrade.` });
        }
      }
    }

    // If job status is being changed to CLOSED, delete all resume files
    if (data.status === 'CLOSED' && existing.status !== 'CLOSED') {
      // Delete resume files for all applicants
      for (const applicant of existing.applicants) {
        if (applicant.resume) {
          // Check if resume is a file path (starts with /files/resumes/ or /api/files/resumes/ or just filename)
          let filename: string | null = null;
          if (applicant.resume.startsWith('/files/resumes/')) {
            filename = applicant.resume.replace('/files/resumes/', '');
          } else if (applicant.resume.startsWith('/api/files/resumes/')) {
            // Legacy support
            filename = applicant.resume.replace('/api/files/resumes/', '');
          } else if (!applicant.resume.startsWith('http://') && !applicant.resume.startsWith('https://') && !applicant.resume.startsWith('data:')) {
            // Assume it's a filename if it doesn't look like a URL or base64
            filename = path.basename(applicant.resume);
          }
          
          if (filename) {
            const resumePath = getResumePath(filename);
            try {
              deleteFile(resumePath);
            } catch (error) {
              console.error(`Failed to delete resume file ${filename}:`, error);
            }
          }
        }
      }
    }

    const job = await prisma.job.update({
      where: { id: req.params.id },
      data,
      include: {
        _count: {
          select: {
            applicants: true,
          },
        },
      },
    });

    res.json({
      ...job,
      applicantCount: job._count.applicants,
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

// Delete job
router.delete('/jobs/:id', requirePermission('manageRecruitment'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const job = await prisma.job.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    await prisma.job.delete({
      where: { id: req.params.id },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Get applicants for a job
router.get('/jobs/:jobId/applicants', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const job = await prisma.job.findFirst({
      where: {
        id: req.params.jobId,
        companyId: req.companyId,
      },
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    const applicants = await prisma.applicant.findMany({
      where: {
        jobId: req.params.jobId,
      },
      orderBy: { appliedDate: 'desc' },
    });

    res.json(applicants);
  } catch (error) {
    next(error);
  }
});

// Get applicant by ID
router.get('/jobs/:jobId/applicants/:applicantId', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const job = await prisma.job.findFirst({
      where: {
        id: req.params.jobId,
        companyId: req.companyId,
      },
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    const applicant = await prisma.applicant.findFirst({
      where: {
        id: req.params.applicantId,
        jobId: req.params.jobId,
      },
    });

    if (!applicant) {
      return res.status(404).json({ message: 'Applicant not found' });
    }

    res.json(applicant);
  } catch (error) {
    next(error);
  }
});

// Update applicant status
router.patch('/jobs/:jobId/applicants/:applicantId', requirePermission('manageRecruitment'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const { status, interviewAt, rating } = z.object({
      status: z.enum(['PENDING', 'REVIEWED', 'INTERVIEWED', 'REJECTED', 'HIRED']),
      /** When the interview is booked for, sent with an INTERVIEWED move. */
      interviewAt: z.string().datetime().nullable().optional(),
      rating: z.number().int().min(1).max(5).nullable().optional(),
    }).parse(req.body);

    const job = await prisma.job.findFirst({
      where: {
        id: req.params.jobId,
        companyId: req.companyId,
      },
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    const applicant = await prisma.applicant.findFirst({
      where: {
        id: req.params.applicantId,
        jobId: req.params.jobId,
      },
    });

    if (!applicant) {
      return res.status(404).json({ message: 'Applicant not found' });
    }

    const updated = await prisma.applicant.update({
      where: { id: req.params.applicantId },
      data: {
        status,
        ...(interviewAt !== undefined
          ? { interviewAt: interviewAt ? new Date(interviewAt) : null }
          : {}),
        ...(rating !== undefined ? { rating } : {}),
      },
    });

    // Tell the applicant what happened. Only the decisions that concern them
    // produce a mail — REVIEWED is internal triage — and a failure to send must
    // not undo the status change, so this is fire-and-forget.
    if (status !== applicant.status) {
      const company = await prisma.company.findUnique({
        where: { id: job.companyId },
        select: { name: true },
      });
      const mail = applicantStatusMail(
        applicant.email,
        applicant.name,
        job.title,
        company?.name ?? 'the company',
        status,
        updated.interviewAt
      );
      if (mail) void sendMail(mail);
    }

    // If status is HIRED, automatically create an employee record
    if (status === 'HIRED') {
      try {
        // Check if employee already exists with this email
        const existingEmployee = await prisma.employee.findFirst({
          where: {
            email: applicant.email,
            companyId: job.companyId,
          },
        });

        if (existingEmployee) {
          // Employee already exists, just log it
          console.log(`Employee with email ${applicant.email} already exists`);
        } else {
          // Find or create department with the job's department name
          let department = await prisma.department.findFirst({
            where: {
              name: job.department,
              companyId: job.companyId,
            },
          });

          if (!department) {
            // Create department if it doesn't exist
            department = await prisma.department.create({
              data: {
                name: job.department,
                companyId: job.companyId,
              },
            });
          }

          // Generate a default password (email-based or random)
          // For security, we'll use a random password that the admin can reset
          const defaultPassword = `hrim${Date.now()}${Math.random().toString(36).substring(2, 8)}`;
          const hashedPassword = await bcrypt.hash(defaultPassword, 10);

          // Create employee from applicant data
          await prisma.employee.create({
            data: {
              name: applicant.name,
              email: applicant.email,
              phone: applicant.phone || undefined,
              password: hashedPassword,
              position: job.title, // Use job title as position
              departmentId: department.id,
              companyId: job.companyId,
              hireDate: new Date(), // Use current date as hire date
              status: 'ACTIVE',
            },
          });

          console.log(`Employee created from applicant ${applicant.name} (${applicant.email})`);
        }
      } catch (error: any) {
        // Log error but don't fail the status update
        console.error('Error creating employee from applicant:', error);
        // Note: We don't return error here to allow status update to succeed
      }
    }

    res.json(updated);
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
// Applicant notes
// ---------------------------------------------------------------------------

/**
 * Interview notes on an applicant.
 *
 * Kept as append-only rows with the author's name captured at write time: a
 * hiring decision that is later questioned needs to show who said what, and a
 * note that can be edited afterwards is not much use for that.
 */
router.get(
  '/jobs/:jobId/applicants/:applicantId/notes',
  async (req: AuthRequest, res, next) => {
    try {
      const applicant = await prisma.applicant.findFirst({
        where: {
          id: req.params.applicantId,
          jobId: req.params.jobId,
          job: { companyId: req.companyId },
        },
        select: { id: true },
      });
      if (!applicant) return res.status(404).json({ message: 'Applicant not found' });

      const notes = await prisma.applicantNote.findMany({
        where: { applicantId: applicant.id },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ notes });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/jobs/:jobId/applicants/:applicantId/notes',
  requirePermission('manageRecruitment'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const { body } = z.object({ body: z.string().min(1).max(4000) }).parse(req.body);

      const applicant = await prisma.applicant.findFirst({
        where: {
          id: req.params.applicantId,
          jobId: req.params.jobId,
          job: { companyId: req.companyId },
        },
        select: { id: true },
      });
      if (!applicant) return res.status(404).json({ message: 'Applicant not found' });

      const note = await prisma.applicantNote.create({
        data: {
          applicantId: applicant.id,
          authorId: req.userId ?? null,
          authorName: req.userName ?? 'Unknown user',
          body,
        },
      });
      res.status(201).json(note);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res
          .status(400)
          .json({ message: 'Validation error', errors: error.flatten().fieldErrors });
      }
      next(error);
    }
  }
);

export { router as recruitmentRoutes };

