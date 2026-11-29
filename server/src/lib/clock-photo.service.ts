import fs from 'fs';
import path from 'path';
import { randomBytes } from 'node:crypto';
import { PrismaClient, ClockPhotoKind } from '@prisma/client';

const prisma = new PrismaClient();

const photosDir = path.join(process.cwd(), 'uploads', 'clock-photos');
if (!fs.existsSync(photosDir)) fs.mkdirSync(photosDir, { recursive: true });

/**
 * A shared kiosk sends its capture as a data URL in the JSON body rather than a
 * multipart upload: the browser has the frame as a canvas, and one request is
 * simpler to make atomic with the clock-in it belongs to. The size cap keeps it
 * comfortably inside the 1 MB body limit — 640×480 JPEG at q0.7 is around 50 KB,
 * so anything approaching this is either a mistake or an attempt to fill the
 * disk.
 */
const MAX_DECODED_BYTES = 512 * 1024;

const ALLOWED = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

export interface DecodedPhoto {
  buffer: Buffer;
  mimeType: string;
  extension: string;
}

export class PhotoError extends Error {
  statusCode = 400;
}

/** Parse and validate a `data:image/...;base64,...` URL. */
export function decodePhoto(dataUrl: string): DecodedPhoto {
  const match = /^data:([a-z/+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) throw new PhotoError('Photo must be a base64 data URL');

  const [, mimeType, payload] = match;
  const extension = ALLOWED.get(mimeType.toLowerCase());
  if (!extension) throw new PhotoError('Photo must be a JPEG, PNG or WebP image');

  const buffer = Buffer.from(payload, 'base64');
  if (buffer.length === 0) throw new PhotoError('Photo is empty');
  if (buffer.length > MAX_DECODED_BYTES) {
    throw new PhotoError('Photo is too large — capture at a lower resolution');
  }

  return { buffer, mimeType: mimeType.toLowerCase(), extension };
}

/**
 * Write a capture to disk and record it.
 *
 * The stored name is random rather than derived from the employee, so someone
 * who can reach the file route cannot enumerate a colleague's photos by
 * guessing. Access is still checked against the company on the way out.
 */
export async function saveClockPhoto(params: {
  companyId: string;
  employeeId: string;
  attendanceId: string | null;
  kind: ClockPhotoKind;
  dataUrl: string;
}) {
  const { buffer, mimeType, extension } = decodePhoto(params.dataUrl);

  const storedName = `${Date.now()}-${randomBytes(12).toString('hex')}${extension}`;
  await fs.promises.writeFile(path.join(photosDir, storedName), buffer);

  return prisma.clockPhoto.create({
    data: {
      companyId: params.companyId,
      employeeId: params.employeeId,
      attendanceId: params.attendanceId,
      kind: params.kind,
      storedName,
      mimeType,
      size: buffer.length,
    },
  });
}

export function getClockPhotoPath(storedName: string): string {
  return path.join(photosDir, storedName);
}

export function getClockPhotoUrl(storedName: string): string {
  return `/files/clock-photos/${storedName}`;
}

/**
 * Delete captures older than the retention window.
 *
 * Photographs of staff are the most sensitive thing this system stores and their
 * usefulness is measured in weeks — they exist to settle "was that really me
 * clocking in", which nobody asks about a year later. Keeping them indefinitely
 * is a liability with no matching benefit.
 */
export async function purgeOldClockPhotos(retentionDays: number): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
  const stale = await prisma.clockPhoto.findMany({
    where: { capturedAt: { lt: cutoff } },
    select: { id: true, storedName: true },
  });

  for (const photo of stale) {
    try {
      await fs.promises.unlink(getClockPhotoPath(photo.storedName));
    } catch (error: any) {
      // A file already gone is the desired end state, not a failure.
      if (error?.code !== 'ENOENT') {
        console.error('[ClockPhoto] Failed to delete file', photo.storedName, error);
      }
    }
  }

  if (stale.length) {
    await prisma.clockPhoto.deleteMany({ where: { id: { in: stale.map((p) => p.id) } } });
  }
  return stale.length;
}
