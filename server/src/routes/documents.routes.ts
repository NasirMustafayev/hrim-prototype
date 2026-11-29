import express from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { requirePermission, denyDemoWrites } from '../middleware/permissions.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { uploadDocument, getDocumentPath, deleteFile } from '../middleware/upload.middleware.js';

const router = express.Router();

const CATEGORIES = ['CONTRACT', 'ID', 'CERTIFICATE', 'MEDICAL', 'OTHER'] as const;

/**
 * Reading a document is as sensitive as writing one — these are contracts, ID
 * scans and medical certificates — so the whole router sits behind the same
 * permission rather than gating only the writes.
 */
router.use(requirePermission('manageEmployees'));

/** List an employee's documents. */
router.get('/employees/:employeeId', async (req: AuthRequest, res, next) => {
  try {
    const employee = await prisma.employee.findFirst({
      where: { id: req.params.employeeId, companyId: req.companyId },
      select: { id: true, name: true },
    });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const documents = await prisma.employeeDocument.findMany({
      where: { employeeId: employee.id, companyId: req.companyId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        category: true,
        originalName: true,
        mimeType: true,
        size: true,
        uploadedByName: true,
        createdAt: true,
      },
    });

    res.json({ employee, documents });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/employees/:employeeId',
  requirePermission('manageEmployees'),
  denyDemoWrites,
  uploadDocument.single('file'),
  async (req: AuthRequest, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

      const schema = z.object({
        name: z.string().min(1).max(200),
        category: z.enum(CATEGORIES).default('OTHER'),
      });
      const data = schema.parse(req.body);

      const employee = await prisma.employee.findFirst({
        where: { id: req.params.employeeId, companyId: req.companyId },
        select: { id: true },
      });
      if (!employee) {
        // The file is already on disk by the time multer hands over, so a
        // rejected upload has to clean up after itself.
        deleteFile(getDocumentPath(req.file.filename));
        return res.status(404).json({ message: 'Employee not found' });
      }

      const document = await prisma.employeeDocument.create({
        data: {
          companyId: req.companyId!,
          employeeId: employee.id,
          name: data.name,
          category: data.category,
          storedName: req.file.filename,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
          uploadedById: req.userId ?? null,
          uploadedByName: req.userName ?? null,
        },
        select: {
          id: true,
          name: true,
          category: true,
          originalName: true,
          mimeType: true,
          size: true,
          uploadedByName: true,
          createdAt: true,
        },
      });

      res.status(201).json(document);
    } catch (error) {
      if (req.file) deleteFile(getDocumentPath(req.file.filename));
      if (error instanceof z.ZodError) {
        return res
          .status(400)
          .json({ message: 'Validation error', errors: error.flatten().fieldErrors });
      }
      next(error);
    }
  }
);

/** Download. Resolved through the company, so the id alone is not enough. */
router.get('/:id/download', async (req: AuthRequest, res, next) => {
  try {
    const document = await prisma.employeeDocument.findFirst({
      where: { id: req.params.id, companyId: req.companyId },
      select: { storedName: true, originalName: true, mimeType: true },
    });
    if (!document) return res.status(404).json({ message: 'Document not found' });

    const filePath = getDocumentPath(document.storedName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found' });
    }

    res.setHeader('Content-Type', document.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${document.originalName.replace(/"/g, '')}"`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(path.resolve(filePath));
  } catch (error) {
    next(error);
  }
});

router.delete(
  '/:id',
  requirePermission('manageEmployees'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const document = await prisma.employeeDocument.findFirst({
        where: { id: req.params.id, companyId: req.companyId },
        select: { id: true, storedName: true },
      });
      if (!document) return res.status(404).json({ message: 'Document not found' });

      await prisma.employeeDocument.delete({ where: { id: document.id } });
      deleteFile(getDocumentPath(document.storedName));

      res.json({ message: 'Document deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export { router as documentsRoutes };
