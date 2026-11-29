import express from 'express';
import path from 'path';
import fs from 'fs';
import { getLogoPath, getResumePath, getResumeUrl } from '../middleware/upload.middleware.js';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { loadPermissions } from '../middleware/permissions.middleware.js';
import { PrismaClient } from '@prisma/client';
import { getClockPhotoPath } from '../lib/clock-photo.service.js';

const prisma = new PrismaClient();

const router = express.Router();

// Serve logo files
router.get('/logos/:filename', (req, res, next) => {
  try {
    const filename = req.params.filename;
    // Security: prevent directory traversal
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({ message: 'Invalid filename' });
    }

    const filePath = getLogoPath(filename);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Set appropriate content type based on file extension
    const ext = path.extname(filename).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    };
    
    const contentType = contentTypeMap[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year (logos are permanent)
    
    res.sendFile(path.resolve(filePath));
  } catch (error) {
    next(error);
  }
});

/**
 * Serve an applicant resume.
 *
 * Authentication alone was the only check here, so any signed-in user at any
 * company could read any resume whose filename they could guess — and the
 * names are the applicant's own name plus a timestamp. The file is now resolved
 * through the applicant that references it, and the applicant through the job,
 * so it is only served to someone in the company that received the application.
 */
router.get('/resumes/:filename', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    const filename = req.params.filename;
    // Security: prevent directory traversal
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({ message: 'Invalid filename' });
    }

    const applicant = await prisma.applicant.findFirst({
      where: {
        resume: getResumeUrl(filename),
        job: { companyId: req.companyId },
      },
      select: { id: true },
    });

    // Same answer whether the file belongs to another company or does not
    // exist, so this cannot be used to probe for filenames.
    if (!applicant) {
      return res.status(404).json({ message: 'File not found' });
    }

    const filePath = getResumePath(filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Set appropriate content type based on file extension
    const ext = path.extname(filename).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.txt': 'text/plain',
    };
    
    const contentType = contentTypeMap[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-cache'); // Don't cache resumes
    
    res.sendFile(path.resolve(filePath));
  } catch (error) {
    next(error);
  }
});


/**
 * Serve a clock-in photo.
 *
 * These are photographs of staff, so the check is stricter than for other
 * uploads: the row is looked up by stored name *and* company, and the caller
 * must be someone allowed to edit attendance records. A colleague who can merely
 * view the attendance page cannot pull up everyone's photographs.
 */
router.get(
  '/clock-photos/:filename',
  authenticateToken,
  loadPermissions,
  async (req: AuthRequest, res, next) => {
    try {
      const filename = req.params.filename;
      if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return res.status(400).json({ message: 'Invalid filename' });
      }

      if (!req.permissions?.fields.attendance.editRecords) {
        return res
          .status(403)
          .json({ message: 'You do not have permission to view clock-in photos' });
      }

      const photo = await prisma.clockPhoto.findFirst({
        where: { storedName: filename, companyId: req.companyId },
        select: { mimeType: true },
      });
      if (!photo) return res.status(404).json({ message: 'File not found' });

      const filePath = getClockPhotoPath(filename);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ message: 'File not found' });
      }

      res.setHeader('Content-Type', photo.mimeType);
      // Never cached by a shared proxy: this is personal data.
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(path.resolve(filePath));
    } catch (error) {
      next(error);
    }
  }
);

export { router as filesRoutes };

