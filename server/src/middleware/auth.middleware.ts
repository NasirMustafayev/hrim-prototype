import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../lib/secrets.js';
import type { RolePermissions } from './permissions.middleware.js';

export interface AuthRequest extends Request {
  userId?: string;
  companyId?: string;
  userRole?: string;
  /** Display name of the signed-in user, populated by loadPermissions. */
  userName?: string;
  isDemo?: boolean;
  /** Effective permissions, populated by loadPermissions. */
  permissions?: RolePermissions;
  /** Token generation claim, checked against the user row by loadPermissions. */
  tokenVersion?: number;
}

export const authenticateToken = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      userId: string;
      companyId: string;
      role: string;
      isDemo?: boolean;
      tokenVersion?: number;
    };

    // A company-user session token always carries a userId. Refuse anything else
    // so no other token shape can ever be replayed here to inherit its companyId.
    if (!decoded?.userId || !decoded?.companyId) {
      return res.status(403).json({ message: 'Invalid or expired token' });
    }

    req.userId = decoded.userId;
    req.companyId = decoded.companyId;
    req.userRole = decoded.role;
    req.isDemo = decoded.isDemo;
    // Tokens signed before token versioning existed carry no claim; treat them
    // as generation 0, which is what every existing user row holds.
    req.tokenVersion = decoded.tokenVersion ?? 0;

    next();
  } catch (error) {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};

