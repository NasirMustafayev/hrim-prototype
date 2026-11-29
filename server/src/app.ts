// Must come first: every other module may read process.env at import time.
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { authRoutes } from './routes/auth.routes.js';
import { employeesRoutes } from './routes/employees.routes.js';
import { recruitmentRoutes } from './routes/recruitment.routes.js';
import { attendanceRoutes } from './routes/attendance.routes.js';
import { organizationRoutes } from './routes/organization.routes.js';
import { publicRoutes } from './routes/public.routes.js';
import { filesRoutes } from './routes/files.routes.js';
import { errorHandler, requestId } from './middleware/errorHandler.js';
import { rolesRoutes } from './routes/roles.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { notificationsRoutes } from './routes/notifications.routes.js';
import { leaveRoutes } from './routes/leave.routes.js';
import { payrollRoutes } from './routes/payroll.routes.js';
import { documentsRoutes } from './routes/documents.routes.js';
import { upgradeRoutes } from './routes/upgrade.routes.js';
import { authenticateToken } from './middleware/auth.middleware.js';
import { loadPermissions } from './middleware/permissions.middleware.js';
import { apiLimiter, adminLoginLimiter } from './middleware/rate-limit.middleware.js';

const app = express();

// One proxy hop in front of the app (Railway, Render). Required for req.ip — and so
// for rate limiting — to reflect the real client rather than the proxy.
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 8080;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get local network IP address
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const localIP = getLocalIP();

// CORS configuration - allow localhost and local network IP
// Render injects RENDER_EXTERNAL_URL (the service's public address), so a deploy
// there works without FRONTEND_URL being set by hand.
const frontendUrl = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL;
const derivedOrigins: string[] = [];
if (frontendUrl) {
  try {
    const url = new URL(frontendUrl);
    derivedOrigins.push(url.origin);
    // Add https/http variants if not already
    if (url.protocol === 'http:') {
      derivedOrigins.push(frontendUrl.replace('http://', 'https://'));
    } else if (url.protocol === 'https:') {
      derivedOrigins.push(frontendUrl.replace('https://', 'http://'));
    }
  } catch {
    // ignore parse errors
  }
}

const allowedOrigins = [
  ...derivedOrigins,
  `http://${localIP}:8000`,
  `http://${localIP}:3000`,
  `http://${localIP}:5173`,
  'http://localhost:8000',
  'http://localhost:3000',
  'http://localhost:5173',
];

// In development, allow requests from local network
const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // Check if origin is in allowed list
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      // In development, allow local network IPs (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
      const isLocalNetwork = /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(origin) ||
                               /^https?:\/\/localhost/.test(origin) ||
                               /^https?:\/\/127\.0\.0\.1/.test(origin);
      
      if (process.env.NODE_ENV !== 'production' && isLocalNetwork) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    }
  },
  credentials: true,
};

// Security headers. The frontend is served from this same process, so the CSP
// has to cover the app itself as well as the API.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Vite inlines a small bootstrap script and the UI library sets inline
        // styles, so both need unsafe-inline. Turnstile loads
        // their widgets from their own origins.
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://challenges.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        // Logos and clock photos are served from this origin; data: covers the
        // base64 avatars and the camera capture preview.
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        frameSrc: ['https://challenges.cloudflare.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // The clock app is opened as a standalone page and loads its own images;
    // COEP would block them for no benefit here.
    crossOriginEmbedderPolicy: false,
  })
);

// Middleware
// Before anything that can fail, so every log line and every error response
// carries the same id.
app.use(requestId);
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Backstop limit for the whole API. Tighter limits are applied per route.
app.use('/api', apiLimiter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'HRim API is running' });
});

// File serving routes (public for logos, protected for resumes handled in route)
app.use('/api/files', filesRoutes);

// Public routes (no authentication required)
app.use('/api/public', publicRoutes);

// Auth router: mixes public (login, register, demo-login) and protected routes,
// so it authenticates per-route rather than at the mount point.
app.use('/api/auth', authRoutes);

// Owner admin portal: its own password and its own token, unrelated to company
// user sessions.
app.use('/api/admin/login', adminLoginLimiter);
app.use('/api/admin', adminRoutes);

// Fully protected routers. Authentication and permission loading happen once
// here, so no individual route can be added later without them.
const protectedApi = [authenticateToken, loadPermissions];
app.use('/api/employees', protectedApi, employeesRoutes);
app.use('/api/recruitment', protectedApi, recruitmentRoutes);
app.use('/api/attendance', protectedApi, attendanceRoutes);
app.use('/api/organization', protectedApi, organizationRoutes);
app.use('/api/roles', protectedApi, rolesRoutes);
app.use('/api/notifications', protectedApi, notificationsRoutes);
app.use('/api/leave', protectedApi, leaveRoutes);
app.use('/api/payroll', protectedApi, payrollRoutes);
app.use('/api/documents', protectedApi, documentsRoutes);
app.use('/api/upgrade', protectedApi, upgradeRoutes);

// Serve frontend build (single-service deployment)
// Frontend build lives at /app/dist (built from repo root)
const frontendDir = path.resolve(__dirname, '..', '..', 'dist');
app.use(express.static(frontendDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// Error handling middleware (must be last)
app.use(errorHandler);

/**
 * Exported without a listening socket so tests can drive it with supertest.
 * index.ts is the only thing that binds a port.
 */
export { app, PORT, localIP };
