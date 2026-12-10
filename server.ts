import express from "express";
import path from "path";
import mysql from "mysql2/promise";
import dotenv from "dotenv";
import fs from "fs";
import crypto from "crypto";
import { getApps, initializeApp, cert } from "firebase-admin";
import { getAuth } from "firebase-admin/auth";
import nodemailer from "nodemailer";
import { GoogleGenAI } from "@google/genai";
import { fileURLToPath } from "url";

// App root: the directory this file lives in. Passenger-style runners don't
// guarantee cwd == app root, so paths are anchored here instead of process.cwd().
const APP_ROOT = path.dirname(fileURLToPath(import.meta.url));

// Load .env from the working directory AND from the app root.
dotenv.config({ override: true });
try {
  dotenv.config({ override: true, path: path.join(APP_ROOT, ".env") });
} catch {
  // import.meta.url unavailable (bundled as CJS) — cwd load already attempted
}

try {
  // Prefer the FIREBASE_SERVICE_ACCOUNT env var (raw JSON) so the private key
  // never has to live in the repo; fall back to the local file for dev.
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
    ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
    : JSON.parse(
        fs.readFileSync(path.join(APP_ROOT, "serviceAccountKey.json"), "utf-8")
      );
  if (!getApps().length) {
    initializeApp({
      credential: cert(serviceAccount)
    });
    console.log("Firebase Admin Initialized");
  }
} catch (e) {
  console.log("Firebase Admin could not be initialized:", e);
}

const IS_VERCEL = Boolean(process.env.VERCEL);
// Ensure uploads directory exists (use /tmp/uploads on Vercel's read-only filesystem)
const BUNDLED_UPLOADS_DIR = path.join(APP_ROOT, "uploads");
const UPLOADS_DIR = IS_VERCEL ? path.join("/tmp", "uploads") : BUNDLED_UPLOADS_DIR;
try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
} catch (e) {
  console.warn("Could not initialize uploads directory:", e);
}

// Allowed raster-image extensions for uploads. SVG is intentionally excluded
// (it can carry <script> and is served same-origin → stored XSS).
const IMAGE_EXT_ALLOWLIST = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
// Maximum decoded upload size (bytes).
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function processBase64Image(base64Str: any): any {
  if (!base64Str || typeof base64Str !== 'string' || !base64Str.startsWith('data:image/')) {
    return base64Str;
  }
  try {
    const matches = base64Str.match(/^data:image\/([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return base64Str;
    }
    let ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
    if (ext === 'svg+xml') {
      console.warn("[uploads] Rejected SVG upload (stored-XSS risk)");
      return null;
    }
    if (!IMAGE_EXT_ALLOWLIST.has(ext)) {
      console.warn(`[uploads] Rejected upload of disallowed type .${ext}`);
      return null;
    }
    const fileData = matches[2];
    // Reject oversized uploads (~4/3 expansion for base64).
    if (fileData.length * 3 / 4 > MAX_UPLOAD_BYTES) {
      console.warn("[uploads] Rejected oversized image upload (> 5 MB)");
      return null;
    }
    const filename = `${crypto.randomUUID()}.${ext}`;
    const filepath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(filepath, fileData, 'base64');
    return `/uploads/${filename}`;
  } catch (e) {
    console.error("Error processing base64 image", e);
    return base64Str;
  }
}

// ---------------------------------------------------------------------------
// Orphan-image cleanup: keep the uploads directory in sync with the database.
// Every image is stored as /uploads/<uuid>.<ext>; whenever a row is replaced
// or permanently removed, the referenced files are deleted from disk.
// ---------------------------------------------------------------------------
function collectUploadFiles(value: any, found: Set<string>): void {
  if (value === null || value === undefined) return;
  if (typeof value === "string") {
    if (value.trim().startsWith("[")) {
      try { collectUploadFiles(JSON.parse(value), found); return; } catch { /* plain string */ }
    }
    const re = /\/uploads\/([A-Za-z0-9._-]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(value)) !== null) found.add(m[1]);
  } else if (Array.isArray(value)) {
    value.forEach(v => collectUploadFiles(v, found));
  } else if (typeof value === "object") {
    Object.values(value).forEach(v => collectUploadFiles(v, found));
  }
}

/** Delete the /uploads files referenced by the given DB values. Returns count deleted. */
function deleteUploadFiles(...values: any[]): number {
  const files = new Set<string>();
  values.forEach(v => collectUploadFiles(v, files));
  let deleted = 0;
  for (const name of files) {
    const full = path.join(UPLOADS_DIR, name);
    // Never delete anything outside the uploads directory
    if (path.dirname(full) !== UPLOADS_DIR) continue;
    try {
      if (fs.existsSync(full)) {
        fs.unlinkSync(full);
        deleted++;
      }
    } catch (e) {
      console.warn(`[uploads] Failed to delete ${name}:`, e);
    }
  }
  if (deleted > 0) console.log(`[uploads] Deleted ${deleted} orphaned image file(s)`);
  return deleted;
}

/**
 * Snapshot helper: fetch the image-holding columns of `table` rows matching
 * `whereSql`. Returns the values flattened; tolerates missing columns.
 */
async function snapshotUploadValues(
  pool: mysql.Pool,
  table: string,
  whereSql: string,
  params: any[],
  columns: string[]
): Promise<any[]> {
  try {
    const [rows]: any = await pool.query(
      `SELECT ${columns.join(", ")} FROM ${table} WHERE ${whereSql}`,
      params
    );
    const out: any[] = [];
    for (const row of rows) for (const c of columns) out.push(row[c]);
    return out;
  } catch {
    return []; // table or column not present for this entity type
  }
}

/** Delete upload files that existed in `before` but no longer appear in `after`. */
function deleteReplacedUploads(before: any[], after: any[]): void {
  const beforeFiles = new Set<string>();
  before.forEach(v => collectUploadFiles(v, beforeFiles));
  const afterFiles = new Set<string>();
  after.forEach(v => collectUploadFiles(v, afterFiles));
  const removed = [...beforeFiles].filter(f => !afterFiles.has(f));
  if (removed.length > 0) deleteUploadFiles(...removed.map(f => `/uploads/${f}`));
}

/** Every caregiver-owned table/column that can hold /uploads image references. */
const CAREGIVER_IMAGE_COLUMNS: Record<string, string[]> = {
  md_caregiver_individual_profiles: ["profile_photo", "document_medical_license", "document_identity_evidence"],
  md_caregiver_business_profiles: ["logo"],
  md_caregiver_diagnostic_profiles: ["banner_photo"],
  md_caregiver_hospital_profiles: ["banner_photo"],
  md_caregiver_drugstore_profiles: ["banner_photo"],
  md_caregiver_ambulance_profiles: ["banner_photo"],
  md_caregiver_mortuary_profiles: ["banner_photo"],
  md_caregiver_vehicles: ["vehicle_image"],
};

export async function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));
  // CORS: comma-separated list of allowed origins (e.g. https://modaaktar.in). Unset = allow any.
  const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    // SECURITY: only reflect origins on the explicit allowlist. An unset
    // CORS_ORIGINS means same-origin only — never reflect arbitrary origins,
    // and never send credentialed CORS headers for unknown origins.
    if (origin && ALLOWED_ORIGINS.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Auth-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  // Serve uploaded files with hardening headers so a malicious upload can
  // never execute script on this origin (no SVG/HTML content sniffing).
  app.use('/uploads', (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox");
    next();
  });
  app.use('/uploads', express.static(UPLOADS_DIR));
  if (BUNDLED_UPLOADS_DIR !== UPLOADS_DIR && fs.existsSync(BUNDLED_UPLOADS_DIR)) {
    app.use('/uploads', express.static(BUNDLED_UPLOADS_DIR));
  }

  // MySQL Connection Pool (Lazy initialization)
  let pool: mysql.Pool | null = null;

  function getPool() {
    if (!pool) {
      if (!process.env.MYSQL_HOST || !process.env.MYSQL_USER || process.env.MYSQL_PASSWORD === undefined || !process.env.MYSQL_DATABASE) {
        console.warn("MySQL environment variables are not fully configured. Database features may fail.");
        return null;
      }
      pool = mysql.createPool({
        host: process.env.MYSQL_HOST,
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        port: parseInt(process.env.MYSQL_PORT || "3306"),
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0
      });
    }
    return pool;
  }

  // Signed token helpers (HMAC-SHA256 over base64url(JSON payload)).
  // SECURITY: in production an unset ADMIN_SESSION_SECRET would let anyone
  // forge admin tokens (the fallback secret is public), so refuse to run.
  const ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'mdaaktar-dev-secret-change-me';
  if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_SESSION_SECRET) {
    throw new Error("Refusing to start: ADMIN_SESSION_SECRET must be set in production (used to sign admin session tokens).");
  }

  const signToken = (payload: Record<string, any>, ttlMs: number): string => {
    const body = JSON.stringify({ ...payload, exp: Date.now() + ttlMs });
    const payloadB64 = Buffer.from(body, 'utf-8').toString('base64url');
    const hmac = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payloadB64).digest('base64url');
    return `${payloadB64}.${hmac}`;
  };

  const verifyToken = (token: string | undefined | null): Record<string, any> | null => {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [payloadB64, hmac] = token.split('.');
    if (!payloadB64 || !hmac) return null;
    const expected = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payloadB64).digest('base64url');
    const hmacBuf = Buffer.from(hmac, 'utf-8');
    const expectedBuf = Buffer.from(expected, 'utf-8');
    if (hmacBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(hmacBuf, expectedBuf)) return null;
    try {
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
      if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
      return payload;
    } catch {
      return null;
    }
  };

  // Admin auth middleware: accepts signed token from 'admin_session' cookie or Authorization: Bearer
  const requireAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice('Bearer '.length).trim();
    }
    if (!token && req.headers.cookie) {
      for (const cookie of String(req.headers.cookie).split(';')) {
        const eqIdx = cookie.indexOf('=');
        if (eqIdx === -1) continue;
        const name = cookie.slice(0, eqIdx).trim();
        if (name === 'admin_session') {
          token = cookie.slice(eqIdx + 1).trim();
          break;
        }
      }
    }
    const payload = verifyToken(token);
    if (!payload || payload.role !== 'admin') {
      return res.status(401).json({ status: 'error', message: 'Unauthorized' });
    }
    (req as any).admin = payload;
    next();
  };

  // --- STAFF / ROLE PERMISSIONS ---
  // Permission keys grouped by area of the admin panel. A role stores a JSON
  // array of these keys; '*' grants everything (Super Admin). Admins with no
  // role (role_id NULL) are treated as Super Admins.
  const PERMISSION_CATALOG: Record<string, string[]> = {
    'Dashboard': ['dashboard.view'],
    'Beneficiaries': ['beneficiaries.view', 'beneficiaries.manage'],
    'Caregivers': ['caregivers.view', 'caregivers.verify', 'caregivers.manage'],
    'Notifications': ['notifications.view', 'notifications.manage'],
    'Contact Analytics': ['contact_analytics.view'],
    'Ratings': ['ratings.moderate'],
    'App Config': ['app_config.manage'],
    'Settings': ['settings.manage'],
    'Staff': ['staff.view', 'staff.manage'],
    'Roles & Permissions': ['roles.manage'],
  };

  // Resolve an admin email to its account, role and effective permission list.
  const loadAdminAccess = async (email: string) => {
    const pool = getPool();
    if (!pool) return null;
    const [rows]: any = await pool.query(
      `SELECT a.id, a.email, a.name, a.role_id, a.is_active, r.name AS role_name, r.permissions AS role_permissions
       FROM md_admins a LEFT JOIN md_roles r ON r.id = a.role_id
       WHERE a.email = ? LIMIT 1`,
      [email]
    );
    if (!rows?.length) return null;
    const admin = rows[0];
    let permissions: string[] | '*';
    if (!admin.role_id || admin.role_name === 'Super Admin') {
      permissions = '*';
    } else {
      let parsed: any = [];
      try { parsed = JSON.parse(admin.role_permissions || '[]'); } catch (e) { parsed = []; }
      permissions = Array.isArray(parsed) ? parsed.map(String) : [];
    }
    return { admin, permissions };
  };

  const adminHasPerm = (permissions: string[] | '*', perm: string): boolean => {
    if (permissions === '*') return true;
    return permissions.includes(perm) || permissions.includes('*');
  };

  // Wrap requireAdmin with a permission check for staff-scoped endpoints.
  const requirePerm = (perm: string) => [
    requireAdmin,
    async (req: express.Request, res: express.Response, next: express.NextFunction) => {
      try {
        const email = (req as any).admin?.email;
        if (!email) return res.status(401).json({ status: 'error', message: 'Unauthorized' });
        const access = await loadAdminAccess(email);
        if (!access || !access.admin.is_active) return res.status(401).json({ status: 'error', message: 'Unauthorized' });
        if (!adminHasPerm(access.permissions, perm)) {
          return res.status(403).json({ status: 'error', message: 'You do not have permission to perform this action' });
        }
        (req as any).adminAccess = access;
        next();
      } catch (error: any) {
        res.status(500).json({ status: 'error', message: error.message });
      }
    }
  ];

  // --- SECURITY HELPERS -----------------------------------------------------
  // Simple in-memory rate limiter (per server process). Good enough to stop
  // credential stuffing / OTP brute force; swap for a store-backed limiter if
  // the app ever runs multiple instances.
  const rateLimit = (opts: { windowMs: number; max: number }) => {
    const hits = new Map<string, { count: number; reset: number }>();
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const key = req.ip || req.socket?.remoteAddress || 'unknown';
      const now = Date.now();
      let entry = hits.get(key);
      if (!entry || entry.reset < now) {
        entry = { count: 0, reset: now + opts.windowMs };
        hits.set(key, entry);
      }
      entry.count++;
      if (entry.count > opts.max) {
        return res.status(429).json({ status: 'error', message: 'Too many requests. Please try again later.' });
      }
      next();
    };
  };

  // Extract a beneficiary/caregiver user token (30-day auth_token) from a
  // request: JSON body, Authorization: Bearer, or X-Auth-Token header.
  const getUserToken = (req: express.Request): Record<string, any> | null => {
    let token: string | undefined = (req.body && typeof req.body === 'object') ? req.body.auth_token : undefined;
    const authHeader = req.headers.authorization;
    if (!token && authHeader && authHeader.startsWith('Bearer ')) token = authHeader.slice('Bearer '.length).trim();
    if (!token && req.headers['x-auth-token']) token = String(req.headers['x-auth-token']);
    const payload = verifyToken(token);
    if (!payload || !payload.uid || !payload.ut) return null;
    return payload;
  };

  // True when the request carries a valid admin session (cookie or Bearer).
  const isAdminRequest = (req: express.Request): boolean => {
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.slice('Bearer '.length).trim();
    if (!token && req.headers.cookie) {
      for (const cookie of String(req.headers.cookie).split(';')) {
        const eqIdx = cookie.indexOf('=');
        if (eqIdx === -1) continue;
        if (cookie.slice(0, eqIdx).trim() === 'admin_session') {
          token = cookie.slice(eqIdx + 1).trim();
          break;
        }
      }
    }
    const payload = verifyToken(token);
    return !!payload && payload.role === 'admin';
  };

  // Allow either an admin session or the record owner (auth_token.uid === :id).
  const requireSelfOrAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (isAdminRequest(req)) return next();
    const user = getUserToken(req);
    const id = Number(req.params.id);
    if (user && Number.isFinite(id) && Number(user.uid) === id) return next();
    return res.status(401).json({ status: 'error', message: 'Unauthorized' });
  };

  // In-memory OTP verification attempt tracker: max 5 wrong entries per OTP,
  // reset when a new OTP is issued. Stops 6-digit brute force.
  const otpAttempts = new Map<string, number>();
  const OTP_MAX_ATTEMPTS = 5;

  // Fields that must never leave the server
  const SENSITIVE_FIELDS = ['password_hash', 'reset_otp', 'reset_otp_expires'];
  const stripSensitive = (row: any): any => {
    if (!row || typeof row !== 'object') return row;
    const copy = { ...row };
    for (const field of SENSITIVE_FIELDS) delete copy[field];
    return copy;
  };

  const AUTH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Diagnostic endpoint to check DB connection
  app.get("/api/db-test", requireAdmin, async (req, res) => {
    try {
      const mysqlPool = getPool();
      if (!mysqlPool) return res.status(400).json({ status: "error", message: "MySQL Env Vars not configured" });
      
      const [rows] = await mysqlPool.query("SELECT 1 as connected");
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Admin Login using MySQL
  app.post("/api/admin/login", rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), async (req, res) => {
    const { email, password } = req.body;
    
    try {
      const mysqlPool = getPool();
      if (!mysqlPool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [rows]: any = await mysqlPool.query(
        "SELECT id, email, password, name, is_active FROM md_admins WHERE email = ? LIMIT 1",
        [email]
      );

      if (rows.length === 0) {
        return res.status(401).json({ success: false, message: "Invalid credentials" });
      }

      const admin = rows[0];
      if (admin.is_active === 0) {
        return res.status(403).json({ success: false, message: "Your account has been deactivated. Contact your administrator." });
      }
      let passwordMatches = false;

      if (admin.password && String(admin.password).includes(':')) {
        // Hashed password: verify with scrypt
        passwordMatches = await verifyPassword(String(password), String(admin.password));
      } else if (admin.password) {
        // Legacy plaintext row: compare, then upgrade to hashed on first login
        passwordMatches = String(admin.password) === String(password);
        if (passwordMatches) {
          try {
            await mysqlPool.query("UPDATE md_admins SET password = ? WHERE id = ?", [await hashPassword(String(password)), admin.id]);
          } catch (e) {
            console.error("Failed to upgrade legacy admin password:", e);
          }
        }
      }

      if (!passwordMatches) {
        return res.status(401).json({ success: false, message: "Invalid credentials" });
      }

      // Issue signed session token (12h), as httpOnly cookie and in the JSON body
      const token = signToken({ role: 'admin', email: admin.email, id: admin.id, name: admin.name }, 12 * 60 * 60 * 1000);
      res.cookie('admin_session', token, {
        httpOnly: true,
        // SameSite=None lets the cookie travel cross-origin once the API and
        // the static site are served from different hosts.
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 12 * 60 * 60 * 1000,
        path: '/'
      });
      res.json({ success: true, user: { id: admin.id, email: admin.email, name: admin.name }, token });
    } catch (error: any) {
      console.error("Auth Error:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Admin Dashboard Statistics
  // Logout: clear the admin session cookie
  app.post("/api/admin/logout", (req, res) => {
    res.cookie('admin_session', '', { httpOnly: true, sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 0, path: '/' });
    res.json({ success: true });
  });

  app.get("/api/admin/dashboard-stats", requireAdmin, async (req, res) => {
    try {
      const mysqlPool = getPool();
      if (!mysqlPool) return res.status(500).json({ status: "error", message: "Database not configured" });

      // 1. Network Reach (Unique Districts from active caregivers)
      const [districts]: any = await mysqlPool.query(`
        SELECT COUNT(DISTINCT district) as count 
        FROM md_caregiver_locations cl
        JOIN md_caregivers c ON cl.caregiver_id = c.id
        WHERE c.is_active = 1 AND cl.district IS NOT NULL AND cl.district != ''
      `);

      // 2. Total Beneficiaries (Active/Inactive)
      const [beneficiaries]: any = await mysqlPool.query(`
        SELECT 
          COUNT(CASE WHEN is_active = 1 AND is_deleted = 0 THEN 1 END) as active,
          COUNT(CASE WHEN is_active = 0 AND is_deleted = 0 THEN 1 END) as inactive,
          COUNT(CASE WHEN is_verified = 1 AND is_deleted = 0 THEN 1 END) as verified,
          COUNT(CASE WHEN last_seen > NOW() - INTERVAL 5 MINUTE AND is_deleted = 0 THEN 1 END) as online
        FROM md_beneficiaries
      `);

      // 3. Caregiver Types Stats (Active/Inactive)
      const [caregiverTypes]: any = await mysqlPool.query(`
        SELECT 
          ct.name,
          ct.id,
          ct.icon,
          COUNT(CASE WHEN c.is_active = 1 AND c.is_deleted = 0 THEN 1 END) as active,
          COUNT(CASE WHEN c.is_active = 0 AND c.is_deleted = 0 THEN 1 END) as inactive,
          COUNT(CASE WHEN c.is_verified = 1 AND c.is_deleted = 0 THEN 1 END) as verified,
          COUNT(CASE WHEN c.last_seen > NOW() - INTERVAL 5 MINUTE AND c.is_deleted = 0 THEN 1 END) as online
        FROM md_caregiver_types ct
        LEFT JOIN md_caregivers c ON ct.id = c.caregiver_type_id
        GROUP BY ct.id, ct.name, ct.icon
      `);

      // 4. Pending Caregivers
      const [pending]: any = await mysqlPool.query(`
        SELECT COUNT(*) as count FROM md_caregivers WHERE is_verified = 0 AND is_deleted = 0
      `);

      res.json({
        status: "success",
        data: {
          activeDistricts: districts[0]?.count || 0,
          pendingCaregivers: pending[0]?.count || 0,
          beneficiaries: {
            active: beneficiaries[0]?.active || 0,
            inactive: beneficiaries[0]?.inactive || 0,
            verified: beneficiaries[0]?.verified || 0,
            online: beneficiaries[0]?.online || 0,
            total: (beneficiaries[0]?.active || 0) + (beneficiaries[0]?.inactive || 0)
          },
          caregiverTypes: caregiverTypes.map((t: any) => ({
            id: t.id,
            name: t.name,
            icon: t.icon,
            active: t.active || 0,
            inactive: t.inactive || 0,
            verified: t.verified || 0,
            online: t.online || 0,
            total: (t.active || 0) + (t.inactive || 0)
          }))
        }
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });
  
  // Notification Endpoints
  app.get("/api/notifications", async (req, res) => {
    const { targetType, userId } = req.query;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
  
      // Fetch active notifications
      let query = "SELECT * FROM md_notifications WHERE is_active = 1 AND is_deleted = 0 AND (expires_at IS NULL OR expires_at > NOW())";
      const params = [];
      
      const parts = ["target_type = 'all'"];
      if (targetType) {
        parts.push("target_type = ?");
        params.push(targetType);
      }
      
      if (userId) {
        parts.push("(target_type = 'individual' AND user_id = ?)");
        params.push(userId);
      }
      
      query += ` AND (${parts.join(" OR ")})`;
      
      query += " ORDER BY created_at DESC LIMIT 20";
      const [rows]: any = await pool.query(query, params);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/admin/notifications", requireAdmin, async (req, res) => {
    const trashed = req.query.trashed === 'true';
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(
        "SELECT * FROM md_notifications WHERE is_deleted = ? ORDER BY created_at DESC LIMIT 50",
        [trashed ? 1 : 0]
      );
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // --- STAFF MANAGEMENT ---
  // Insert an admin-targeted in-app notification (surfaces in the header bell).
  const notifyAdmins = async (pool: any, title: string, message: string, type: string = 'info') => {
    try {
      await pool.query(
        "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
        [title, message, type, 'admin']
      );
    } catch (e) {}
  };

  const genTempPassword = (): string => {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    const rnd = new Uint32Array(10);
    crypto.randomFillSync(rnd);
    for (let i = 0; i < 10; i++) out += chars.charAt(rnd[i] % chars.length);
    return out + '!7';
  };

  // Current admin: identity, effective permissions and staff profile.
  app.get("/api/admin/me", requireAdmin, async (req, res) => {
    try {
      const email = (req as any).admin?.email;
      const access = await loadAdminAccess(String(email || ''));
      if (!access) return res.status(404).json({ status: "error", message: "Admin not found" });
      const pool = getPool();
      let profile: any = null;
      if (pool) {
        const [prows]: any = await pool.query("SELECT * FROM md_staff_profiles WHERE admin_id = ? LIMIT 1", [access.admin.id]);
        profile = prows?.[0] || null;
      }
      res.json({
        status: "success",
        data: {
          id: access.admin.id,
          email: access.admin.email,
          name: access.admin.name,
          role: access.admin.role_name || (access.permissions === '*' ? 'Super Admin' : null),
          roleId: access.admin.role_id || null,
          permissions: access.permissions,
          permissionCatalog: PERMISSION_CATALOG,
          profile,
        }
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Logged-in admin updates their own profile (available to every admin).
  app.put("/api/admin/me/profile", requireAdmin, async (req, res) => {
    const { name, phone, designation, department, address, photo, joined_on } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const email = (req as any).admin?.email;
      const access = await loadAdminAccess(String(email || ''));
      if (!access) return res.status(404).json({ status: "error", message: "Admin not found" });
      const adminId = access.admin.id;

      if (name !== undefined && String(name).trim()) {
        await pool.query("UPDATE md_admins SET name = ? WHERE id = ?", [String(name).trim(), adminId]);
      }

      const hasProfileFields = phone !== undefined || designation !== undefined || department !== undefined || address !== undefined || photo !== undefined || joined_on !== undefined;
      if (hasProfileFields) {
        const [prows]: any = await pool.query("SELECT id FROM md_staff_profiles WHERE admin_id = ? LIMIT 1", [adminId]);
        if (prows.length) {
          await pool.query(
            `UPDATE md_staff_profiles SET
               phone = COALESCE(?, phone), designation = COALESCE(?, designation),
               department = COALESCE(?, department), address = COALESCE(?, address),
               photo = COALESCE(?, photo), joined_on = COALESCE(?, joined_on)
             WHERE admin_id = ?`,
            [phone ?? null, designation ?? null, department ?? null, address ?? null, photo ?? null, joined_on ?? null, adminId]
          );
        } else {
          await pool.query(
            "INSERT INTO md_staff_profiles (admin_id, phone, designation, department, address, photo, joined_on) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [adminId, phone || null, designation || null, department || null, address || null, photo || null, joined_on || null]
          );
        }
      }
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Logged-in admin changes their own password (requires the current one).
  app.post("/api/admin/me/change-password", requireAdmin, async (req, res) => {
    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password) return res.status(400).json({ status: "error", message: "Current and new password are required" });
    if (String(new_password).length < 6) return res.status(400).json({ status: "error", message: "New password must be at least 6 characters" });
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const email = (req as any).admin?.email;
      const [rows]: any = await pool.query("SELECT id, password FROM md_admins WHERE email = ? LIMIT 1", [String(email || '')]);
      if (!rows.length) return res.status(404).json({ status: "error", message: "Admin not found" });
      const admin = rows[0];

      let currentMatches = false;
      if (admin.password && String(admin.password).includes(':')) {
        currentMatches = await verifyPassword(String(current_password), String(admin.password));
      } else if (admin.password) {
        currentMatches = String(admin.password) === String(current_password);
      }
      if (!currentMatches) return res.status(400).json({ status: "error", message: "Your current password is incorrect" });
      if (String(current_password) === String(new_password)) {
        return res.status(400).json({ status: "error", message: "The new password must be different from the current one" });
      }

      await pool.query("UPDATE md_admins SET password = ? WHERE id = ?", [await hashPassword(String(new_password)), admin.id]);
      notifyAdmins(pool, 'Password Changed', `Your password was changed. If this wasn't you, contact your administrator immediately.`, 'alert');
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // List staff (admins + role + profile), roles and the permission catalog.
  app.get("/api/admin/staff", ...requirePerm('staff.view'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(
        `SELECT a.id, a.email, a.name, a.role_id, a.is_active,
                r.name AS role_name,
                p.phone, p.designation, p.department, p.address, p.photo, p.joined_on
         FROM md_admins a
         LEFT JOIN md_roles r ON r.id = a.role_id
         LEFT JOIN md_staff_profiles p ON p.admin_id = a.id
         ORDER BY a.id ASC`
      );
      const [roles]: any = await pool.query("SELECT id, name FROM md_roles ORDER BY name ASC");
      res.json({ status: "success", data: rows, roles, permissionCatalog: PERMISSION_CATALOG });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Create a staff account, email the invite and notify admins in-app.
  app.post("/api/admin/staff", ...requirePerm('staff.manage'), async (req, res) => {
    const { name, email, password, role_id, phone, designation, department, address, photo, joined_on } = req.body;
    if (!name || !email || !password) return res.status(400).json({ status: "error", message: "Name, email and password are required" });
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const normalizedEmail = String(email).trim().toLowerCase();
      const [dupe]: any = await pool.query("SELECT id FROM md_admins WHERE email = ? LIMIT 1", [normalizedEmail]);
      if (dupe.length > 0) return res.status(409).json({ status: "error", message: "An account with this email already exists" });
      let roleId: number | null = role_id ? Number(role_id) : null;
      if (roleId) {
        const [roleRows]: any = await pool.query("SELECT name FROM md_roles WHERE id = ? LIMIT 1", [roleId]);
        if (!roleRows.length) roleId = null;
      }
      const [result]: any = await pool.query(
        "INSERT INTO md_admins (email, password, name, role_id, is_active) VALUES (?, ?, ?, ?, 1)",
        [normalizedEmail, await hashPassword(String(password)), String(name).trim(), roleId]
      );
      const staffId = result.insertId;
      if (phone || designation || department || address || photo || joined_on) {
        await pool.query(
          "INSERT INTO md_staff_profiles (admin_id, phone, designation, department, address, photo, joined_on) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [staffId, phone || null, designation || null, department || null, address || null, photo || null, joined_on || null]
        );
      }
      const [roleNameRows]: any = roleId ? await pool.query("SELECT name FROM md_roles WHERE id = ?", [roleId]) : [[]];
      const roleName = roleNameRows?.[0]?.name || 'Staff';
      sendTemplatedEmail(pool, 'staff_invitation', normalizedEmail, {
        name: String(name).trim(), email: normalizedEmail, password: String(password), role: roleName,
      });
      notifyAdmins(pool, 'Staff Added', `${name} (${normalizedEmail}) was added as ${roleName}.`);
      res.json({ status: "success", data: { id: staffId } });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Update a staff account (role change / activation) and their profile.
  app.put("/api/admin/staff/:id", ...requirePerm('staff.manage'), async (req, res) => {
    const { id } = req.params;
    const { name, email, role_id, is_active, phone, designation, department, address, photo, joined_on } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [existing]: any = await pool.query("SELECT id, email, name, role_id, is_active FROM md_admins WHERE id = ? LIMIT 1", [id]);
      if (!existing.length) return res.status(404).json({ status: "error", message: "Staff member not found" });
      const before = existing[0];

      if ((is_active === 0 || is_active === false) && before.email === (req as any).admin?.email) {
        return res.status(400).json({ status: "error", message: "You cannot deactivate your own account" });
      }

      let roleId = before.role_id;
      if (role_id !== undefined) {
        roleId = role_id ? Number(role_id) : null;
        if (roleId) {
          const [roleRows]: any = await pool.query("SELECT name FROM md_roles WHERE id = ? LIMIT 1", [roleId]);
          if (!roleRows.length) roleId = before.role_id;
        }
      }

      const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : before.email;
      if (nextEmail !== before.email) {
        const [dupe]: any = await pool.query("SELECT id FROM md_admins WHERE email = ? AND id != ? LIMIT 1", [nextEmail, id]);
        if (dupe.length > 0) return res.status(409).json({ status: "error", message: "An account with this email already exists" });
      }

      await pool.query(
        "UPDATE md_admins SET name = ?, email = ?, role_id = ?, is_active = ? WHERE id = ?",
        [
          name !== undefined ? String(name).trim() : before.name,
          nextEmail,
          roleId,
          is_active !== undefined ? (is_active ? 1 : 0) : before.is_active,
          id
        ]
      );

      const profileFields = { phone, designation, department, address, photo, joined_on };
      if (Object.values(profileFields).some((v) => v !== undefined)) {
        const [prows]: any = await pool.query("SELECT id FROM md_staff_profiles WHERE admin_id = ? LIMIT 1", [id]);
        if (prows.length) {
          await pool.query(
            `UPDATE md_staff_profiles SET
               phone = COALESCE(?, phone), designation = COALESCE(?, designation),
               department = COALESCE(?, department), address = COALESCE(?, address),
               photo = COALESCE(?, photo), joined_on = COALESCE(?, joined_on)
             WHERE admin_id = ?`,
            [phone ?? null, designation ?? null, department ?? null, address ?? null, photo ?? null, joined_on ?? null, id]
          );
        } else {
          await pool.query(
            "INSERT INTO md_staff_profiles (admin_id, phone, designation, department, address, photo, joined_on) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [id, phone || null, designation || null, department || null, address || null, photo || null, joined_on || null]
          );
        }
      }

      // Event emails + in-app notifications
      if (roleId !== before.role_id) {
        const [roleNameRows]: any = roleId ? await pool.query("SELECT name FROM md_roles WHERE id = ?", [roleId]) : [[]];
        const newRole = roleNameRows?.[0]?.name || 'Super Admin';
        sendTemplatedEmail(pool, 'staff_role_updated', nextEmail, { name: before.name || nextEmail, role: newRole });
        notifyAdmins(pool, 'Staff Role Updated', `${before.name || nextEmail}'s role changed to ${newRole}.`);
      }
      if (is_active !== undefined && Boolean(is_active) !== Boolean(before.is_active)) {
        if (!is_active) {
          sendTemplatedEmail(pool, 'staff_deactivated', nextEmail, { name: before.name || nextEmail });
          notifyAdmins(pool, 'Staff Deactivated', `${before.name || nextEmail} (${nextEmail}) has been deactivated.`, 'alert');
        } else {
          notifyAdmins(pool, 'Staff Activated', `${before.name || nextEmail} (${nextEmail}) has been reactivated.`);
        }
      }

      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Reset a staff member's password and email the new temporary password.
  app.post("/api/admin/staff/:id/reset-password", ...requirePerm('staff.manage'), async (req, res) => {
    const { id } = req.params;
    const password = req.body?.password || genTempPassword();
    if (String(password).length < 6) return res.status(400).json({ status: "error", message: "Password must be at least 6 characters" });
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT id, email, name FROM md_admins WHERE id = ? LIMIT 1", [id]);
      if (!rows.length) return res.status(404).json({ status: "error", message: "Staff member not found" });
      const staff = rows[0];
      await pool.query("UPDATE md_admins SET password = ? WHERE id = ?", [await hashPassword(String(password)), id]);
      sendTemplatedEmail(pool, 'staff_password_reset', staff.email, { name: staff.name || staff.email, email: staff.email, password: String(password) });
      notifyAdmins(pool, 'Staff Password Reset', `Password was reset for ${staff.name || staff.email}.`);
      res.json({ status: "success", data: { emailed: Boolean(String(staff.email || '').trim()) } });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Remove a staff account permanently.
  app.delete("/api/admin/staff/:id", ...requirePerm('staff.manage'), async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT id, email, name FROM md_admins WHERE id = ? LIMIT 1", [id]);
      if (!rows.length) return res.status(404).json({ status: "error", message: "Staff member not found" });
      const staff = rows[0];
      if (staff.email === (req as any).admin?.email) {
        return res.status(400).json({ status: "error", message: "You cannot delete your own account" });
      }
      await pool.query("DELETE FROM md_staff_profiles WHERE admin_id = ?", [id]);
      await pool.query("DELETE FROM md_admins WHERE id = ?", [id]);
      notifyAdmins(pool, 'Staff Removed', `${staff.name || staff.email} was removed from the admin panel.`);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // --- ROLES & PERMISSIONS ---
  const validatePermissions = (input: any): string[] | null => {
    if (!Array.isArray(input)) return null;
    const valid = new Set(Object.values(PERMISSION_CATALOG).flat());
    const out: string[] = [];
    for (const p of input.map(String)) {
      if (p === '*' || valid.has(p)) out.push(p);
    }
    return out;
  };

  app.get("/api/admin/roles", ...requirePerm('staff.view'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(
        `SELECT r.*, (SELECT COUNT(*) FROM md_admins a WHERE a.role_id = r.id) AS staff_count
         FROM md_roles r ORDER BY r.id ASC`
      );
      res.json({ status: "success", data: rows, permissionCatalog: PERMISSION_CATALOG });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/admin/roles", ...requirePerm('roles.manage'), async (req, res) => {
    const { name, description, permissions } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ status: "error", message: "Role name is required" });
    const perms = validatePermissions(permissions);
    if (perms === null) return res.status(400).json({ status: "error", message: "Permissions must be an array" });
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [dupe]: any = await pool.query("SELECT id FROM md_roles WHERE name = ? LIMIT 1", [String(name).trim()]);
      if (dupe.length > 0) return res.status(409).json({ status: "error", message: "A role with this name already exists" });
      const [result]: any = await pool.query(
        "INSERT INTO md_roles (name, description, permissions) VALUES (?, ?, ?)",
        [String(name).trim(), description || null, JSON.stringify(perms)]
      );
      notifyAdmins(pool, 'Role Created', `Role "${String(name).trim()}" was created.`);
      res.json({ status: "success", data: { id: result.insertId } });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.put("/api/admin/roles/:id", ...requirePerm('roles.manage'), async (req, res) => {
    const { id } = req.params;
    const { name, description, permissions } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT * FROM md_roles WHERE id = ? LIMIT 1", [id]);
      if (!rows.length) return res.status(404).json({ status: "error", message: "Role not found" });
      const role = rows[0];
      const isSuperAdminRole = role.name === 'Super Admin';

      let perms = role.permissions;
      if (permissions !== undefined) {
        if (isSuperAdminRole) {
          return res.status(400).json({ status: "error", message: "The Super Admin role always keeps full access" });
        }
        const validated = validatePermissions(permissions);
        if (validated === null) return res.status(400).json({ status: "error", message: "Permissions must be an array" });
        perms = JSON.stringify(validated);
      }

      let nextName = role.name;
      if (name !== undefined) {
        if (isSuperAdminRole && String(name).trim() !== role.name) {
          return res.status(400).json({ status: "error", message: "The Super Admin role cannot be renamed" });
        }
        nextName = String(name).trim();
        if (!nextName) return res.status(400).json({ status: "error", message: "Role name is required" });
        const [dupe]: any = await pool.query("SELECT id FROM md_roles WHERE name = ? AND id != ? LIMIT 1", [nextName, id]);
        if (dupe.length > 0) return res.status(409).json({ status: "error", message: "A role with this name already exists" });
      }

      await pool.query(
        "UPDATE md_roles SET name = ?, description = ?, permissions = ? WHERE id = ?",
        [nextName, description !== undefined ? description : role.description, perms, id]
      );
      if (perms !== role.permissions) {
        notifyAdmins(pool, 'Role Updated', `Permissions for role "${nextName}" were updated.`);
      }
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/admin/roles/:id", ...requirePerm('roles.manage'), async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT name FROM md_roles WHERE id = ? LIMIT 1", [id]);
      if (!rows.length) return res.status(404).json({ status: "error", message: "Role not found" });
      if (rows[0].name === 'Super Admin') {
        return res.status(400).json({ status: "error", message: "The Super Admin role cannot be deleted" });
      }
      const [inUse]: any = await pool.query("SELECT COUNT(*) as count FROM md_admins WHERE role_id = ?", [id]);
      if (inUse[0].count > 0) {
        return res.status(409).json({ status: "error", message: `This role is assigned to ${inUse[0].count} staff member(s). Reassign them first.` });
      }
      await pool.query("DELETE FROM md_roles WHERE id = ?", [id]);
      notifyAdmins(pool, 'Role Deleted', `Role "${rows[0].name}" was deleted.`);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/admin/notifications", requireAdmin, async (req, res) => {
    const { title, message, type, targetType, userId, expiresAt } = req.body;
    if (!title || !message) return res.status(400).json({ status: "error", message: "Missing required fields" });
    
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      await pool.query(
        "INSERT INTO md_notifications (title, message, type, target_type, user_id, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
        [title, message, type || 'info', targetType || 'all', targetType === 'individual' ? (userId ?? null) : null, expiresAt || null]
      );
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/admin/notifications/:id/toggle", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { isActive } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_notifications SET is_active = ? WHERE id = ?", [isActive ? 1 : 0, id]);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/admin/notifications/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const permanent = req.query.permanent === 'true';
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      if (permanent) {
        await pool.query("DELETE FROM md_notifications WHERE id = ?", [id]);
      } else {
        await pool.query("UPDATE md_notifications SET is_deleted = 1, deleted_at = NOW() WHERE id = ?", [id]);
      }
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/admin/notifications/:id/restore", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_notifications SET is_deleted = 0, deleted_at = NULL WHERE id = ?", [id]);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Heartbeat to track online status
  app.post("/api/heartbeat", async (req, res) => {
    const { userId, userType } = req.body;
    if (!userId || !userType) return res.status(400).json({ status: "error", message: "Missing params" });
    
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      const tableName = userType === 'BENEFICIARY' ? 'md_beneficiaries' : 'md_caregivers';
      await pool.query(`UPDATE ${tableName} SET last_seen = NOW() WHERE id = ?`, [userId]);
      
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Password hashing helpers (scrypt)
  // Async scrypt: the sync variants blocked the event loop on every login
  // attempt, stalling the whole API under concurrent load.
  const hashPassword = (password: string): Promise<string> => {
    const salt = crypto.randomBytes(16).toString('hex');
    return new Promise((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, derived) => {
        if (err) reject(err);
        else resolve(`${salt}:${(derived as Buffer).toString('hex')}`);
      });
    });
  };

  const verifyPassword = (password: string, stored: string): Promise<boolean> => {
    if (!stored || !stored.includes(':')) return Promise.resolve(false);
    const [salt, keyHex] = stored.split(':');
    return new Promise((resolve) => {
      crypto.scrypt(password, salt, 64, (err, derived) => {
        if (err) return resolve(false);
        const keyBuf = Buffer.from(keyHex, 'hex');
        const derivedBuf = derived as Buffer;
        resolve(derivedBuf.length === keyBuf.length && crypto.timingSafeEqual(derivedBuf, keyBuf));
      });
    });
  };

  const buildAuthResponse = async (pool: mysql.Pool, userType: 'BENEFICIARY' | 'CAREGIVER', row: any) => {
    const auth_token = signToken({ uid: row.id, ut: userType }, AUTH_TOKEN_TTL_MS);
    if (userType === 'BENEFICIARY') {
      await pool.query("UPDATE md_beneficiaries SET last_seen = NOW() WHERE id = ?", [row.id]);
      const isFinished = !!(row.first_name && row.last_name && row.pincode && row.city && row.address);
      return {
        status: "success",
        userType: "BENEFICIARY",
        userId: row.id,
        isProfileFinished: isFinished,
        auth_token,
        data: { ...stripSensitive(row), auth_token }
      };
    }

    const id = row.id;
    await pool.query("UPDATE md_caregivers SET last_seen = NOW() WHERE id = ?", [id]);
    const [ctRows]: any = await pool.query("SELECT name FROM md_caregiver_types WHERE id = ?", [row.caregiver_type_id]);
    const [ip]: any = await pool.query("SELECT * FROM md_caregiver_individual_profiles WHERE caregiver_id = ?", [id]);
    const [bp]: any = await pool.query("SELECT * FROM md_caregiver_business_profiles WHERE caregiver_id = ?", [id]);
    const [dp]: any = await pool.query("SELECT * FROM md_caregiver_diagnostic_profiles WHERE caregiver_id = ?", [id]);
    const [hp]: any = await pool.query("SELECT * FROM md_caregiver_hospital_profiles WHERE caregiver_id = ?", [id]);
    const [dsp]: any = await pool.query("SELECT * FROM md_caregiver_drugstore_profiles WHERE caregiver_id = ?", [id]);
    const [ap]: any = await pool.query("SELECT * FROM md_caregiver_ambulance_profiles WHERE caregiver_id = ?", [id]);
    const [mp]: any = await pool.query("SELECT * FROM md_caregiver_mortuary_profiles WHERE caregiver_id = ?", [id]);
    const [spec]: any = await pool.query("SELECT speciality_id FROM md_caregiver_specialities WHERE caregiver_id = ?", [id]);
    const [qual]: any = await pool.query("SELECT * FROM md_caregiver_qualifications WHERE caregiver_id = ?", [id]);
    const [avail]: any = await pool.query("SELECT * FROM md_caregiver_availability WHERE caregiver_id = ?", [id]);
    const [locs]: any = await pool.query("SELECT * FROM md_caregiver_locations WHERE caregiver_id = ? ORDER BY sort_order ASC", [id]);

    const profile = ip[0] || dp[0] || hp[0] || dsp[0] || ap[0] || mp[0] || bp[0] || {};
    const typeName = ctRows[0]?.name || '';
    const hasName = !!(profile.first_name || profile.business_name);
    const hasLocation = !!(profile.pincode || locs.length > 0);
    const isFinished = !!(hasName && hasLocation && row.caregiver_type_id && (ip[0] ? (qual.length > 0 || avail.length > 0) : true));

    return {
      status: "success",
      userType: "CAREGIVER",
      userId: id,
      isProfileFinished: isFinished,
      auth_token,
      data: {
        ...stripSensitive(row),
        auth_token,
        type_name: typeName,
        profile,
        specialities: spec.map((s: any) => s.speciality_id),
        availability: avail,
        locations: locs
      }
    };
  };

  // User Login for Caregivers and Beneficiaries (OTP / identifier)
  app.post("/api/auth/login", async (req, res) => {
    const { mobile, identifier, id_token } = req.body;
    const lookup = String(identifier || mobile || '').trim();
    const cleanDigits = lookup.replace(/\D/g, '').slice(-10);
    const pool = getPool();
    if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

    // SECURITY: this endpoint used to return a full session token for any
    // mobile number with NO credential check. The caller must now present a
    // Firebase phone-auth ID token proving ownership of the number.
    if (!id_token || typeof id_token !== 'string') {
      return res.status(401).json({ status: "error", message: "Phone verification is required to sign in." });
    }
    let verifiedDigits = '';
    try {
      const decoded = await getAuth().verifyIdToken(id_token);
      verifiedDigits = String(decoded.phone_number || '').replace(/\D/g, '').slice(-10);
    } catch (e) {
      return res.status(401).json({ status: "error", message: "Phone verification failed. Please sign in again." });
    }
    if (!verifiedDigits) {
      return res.status(401).json({ status: "error", message: "Phone verification failed. Please sign in again." });
    }
    // The requested account must belong to the phone number Firebase verified.
    if (cleanDigits && cleanDigits !== verifiedDigits) {
      return res.status(403).json({ status: "error", message: "Verified phone number does not match this account." });
    }
    const accountDigits = verifiedDigits;

    try {
      const [bRows]: any = await pool.query(
        "SELECT * FROM md_beneficiaries WHERE (mobile = ? OR whatsapp = ?) AND is_deleted = 0 LIMIT 1",
        [accountDigits, accountDigits]
      );
      if (bRows.length > 0) {
        return res.json(await buildAuthResponse(pool, 'BENEFICIARY', bRows[0]));
      }

      const [cRows]: any = await pool.query(
        `SELECT c.* FROM md_caregivers c
         LEFT JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
         LEFT JOIN md_caregiver_business_profiles bp ON c.id = bp.caregiver_id
         WHERE c.is_deleted = 0 AND (c.mobile = ? OR ip.whatsapp = ?)
         LIMIT 1`,
        [accountDigits, accountDigits]
      );
      if (cRows.length > 0) {
        return res.json(await buildAuthResponse(pool, 'CAREGIVER', cRows[0]));
      }

      return res.status(404).json({ status: "error", message: "User not found. Please register." });
    } catch (error: any) {
      console.error("Auth Error:", error);
      res.status(500).json({ status: "error", message: "Sign-in failed. Please try again." });
    }
  });

  // Alternative Login with Mobile / WhatsApp / Email + Password
  app.post("/api/auth/login-password", rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }), async (req, res) => {
    const { identifier, password } = req.body;
    const lookup = String(identifier || '').trim();
    const cleanDigits = lookup.replace(/\D/g, '').slice(-10);
    if (!lookup || !password) {
      return res.status(400).json({ status: "error", message: "Please enter your mobile/email and password." });
    }

    const pool = getPool();
    if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

    try {
      const [bRows]: any = await pool.query(
        "SELECT * FROM md_beneficiaries WHERE (mobile = ? OR whatsapp = ? OR LOWER(email) = LOWER(?)) AND is_deleted = 0 LIMIT 1",
        [cleanDigits || lookup, cleanDigits || lookup, lookup]
      );
      if (bRows.length > 0) {
        const user = bRows[0];
        if (!user.password_hash) {
          return res.status(401).json({ status: "error", message: "No password is set for this account yet. Please sign in with OTP or use Forgot Password to set one." });
        }
        if (!(await verifyPassword(password, user.password_hash))) {
          return res.status(401).json({ status: "error", message: "Incorrect password. Please try again or use Forgot Password." });
        }
        return res.json(await buildAuthResponse(pool, 'BENEFICIARY', user));
      }

      const [cRows]: any = await pool.query(
        `SELECT c.* FROM md_caregivers c
         LEFT JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
         LEFT JOIN md_caregiver_business_profiles bp ON c.id = bp.caregiver_id
         WHERE c.is_deleted = 0 AND (c.mobile = ? OR ip.whatsapp = ? OR LOWER(ip.email) = LOWER(?) OR LOWER(bp.email) = LOWER(?))
         LIMIT 1`,
        [cleanDigits || lookup, cleanDigits || lookup, lookup, lookup]
      );
      if (cRows.length > 0) {
        const caregiver = cRows[0];
        if (!caregiver.password_hash) {
          return res.status(401).json({ status: "error", message: "No password is set for this account yet. Please sign in with OTP or use Forgot Password to set one." });
        }
        if (!(await verifyPassword(password, caregiver.password_hash))) {
          return res.status(401).json({ status: "error", message: "Incorrect password. Please try again or use Forgot Password." });
        }
        return res.json(await buildAuthResponse(pool, 'CAREGIVER', caregiver));
      }

      return res.status(404).json({ status: "error", message: "No account found with that mobile, WhatsApp, or email." });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Set or Update Password for logged-in / newly registered user
  app.post("/api/auth/set-password", async (req, res) => {
    const { userId, userType, password, auth_token } = req.body;
    if (!userId || !userType || !password || String(password).length < 6) {
      return res.status(400).json({ status: "error", message: "Password must be at least 6 characters." });
    }
    // Require a signed auth token matching this exact user/type (prevents account takeover)
    const tokenPayload = verifyToken(auth_token);
    if (!tokenPayload || tokenPayload.uid !== Number(userId) || tokenPayload.ut !== userType) {
      return res.status(401).json({ status: "error", message: "Unauthorized" });
    }
    const pool = getPool();
    if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
    try {
      const tableName = userType === 'BENEFICIARY' ? 'md_beneficiaries' : 'md_caregivers';
      const hashed = await hashPassword(String(password));
      await pool.query(`UPDATE ${tableName} SET password_hash = ? WHERE id = ?`, [hashed, userId]);
      res.json({ status: "success", message: "Password saved." });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Forgot Password - send 6-digit code via Email (if SMTP configured) or Test Mode
  app.post("/api/auth/forgot-password", rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), async (req, res) => {
    const { identifier } = req.body;
    const lookup = String(identifier || '').trim();
    const cleanDigits = lookup.replace(/\D/g, '').slice(-10);
    if (!lookup) return res.status(400).json({ status: "error", message: "Enter your registered mobile, WhatsApp, or email." });

    const pool = getPool();
    if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

    try {
      const [orgRows]: any = await pool.query("SELECT test_mode, org_name FROM md_org_settings LIMIT 1");
      const orgName = orgRows[0]?.org_name || 'MoDaaktar';
      const isTestMode = process.env.NODE_ENV !== 'production' && Boolean(orgRows[0]?.test_mode);

      let targetTable: 'md_beneficiaries' | 'md_caregivers' | null = null;
      let targetId: number | null = null;
      let targetEmail: string | null = null;
      let targetMobile: string | null = null;

      const [bRows]: any = await pool.query(
        "SELECT id, email, mobile FROM md_beneficiaries WHERE (mobile = ? OR whatsapp = ? OR LOWER(email) = LOWER(?)) AND is_deleted = 0 LIMIT 1",
        [cleanDigits || lookup, cleanDigits || lookup, lookup]
      );
      if (bRows.length > 0) {
        targetTable = 'md_beneficiaries';
        targetId = bRows[0].id;
        targetEmail = bRows[0].email;
        targetMobile = bRows[0].mobile;
      } else {
        const [cRows]: any = await pool.query(
          `SELECT c.id, c.mobile, COALESCE(ip.email, bp.email) as email
           FROM md_caregivers c
           LEFT JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
           LEFT JOIN md_caregiver_business_profiles bp ON c.id = bp.caregiver_id
           WHERE c.is_deleted = 0 AND (c.mobile = ? OR ip.whatsapp = ? OR LOWER(ip.email) = LOWER(?) OR LOWER(bp.email) = LOWER(?))
           LIMIT 1`,
          [cleanDigits || lookup, cleanDigits || lookup, lookup, lookup]
        );
        if (cRows.length > 0) {
          targetTable = 'md_caregivers';
          targetId = cRows[0].id;
          targetEmail = cRows[0].email;
          targetMobile = cRows[0].mobile;
        }
      }

      if (!targetTable || !targetId) {
        // Uniform response: never reveal whether an account exists.
        return res.json({
          status: "success",
          channel: 'email',
          maskedTarget: null,
          testMode: isTestMode,
          message: isTestMode
            ? "Test mode active: use verification code 111111."
            : "If an account exists for that mobile, WhatsApp, or email, a reset code has been sent."
        });
      }

      // SECURITY: crypto-secure OTP; the fixed test-mode code is never honored
      // in production, even if test_mode is accidentally left on.
      const code = isTestMode ? '111111' : String(crypto.randomInt(100000, 1000000));
      const expires = Date.now() + 15 * 60 * 1000;
      await pool.query(`UPDATE ${targetTable} SET reset_otp = ?, reset_otp_expires = ? WHERE id = ?`, [code, expires, targetId]);
      otpAttempts.delete(`${targetTable}:${targetId}`);

      let emailSent = false;
      if (targetEmail && !isTestMode) {
        try {
          const [smtpRows]: any = await pool.query("SELECT * FROM md_smtp_settings LIMIT 1");
          const smtp = smtpRows[0];
          if (smtp?.host && smtp?.username) {
            const transporter = nodemailer.createTransport({
              host: smtp.host,
              port: Number(smtp.port) || 587,
              secure: Number(smtp.port) === 465 || smtp.encryption === 'SSL',
              auth: { user: smtp.username, pass: smtp.password }
            });
            await transporter.sendMail({
              from: smtp.from_email ? `"${smtp.from_name || orgName}" <${smtp.from_email}>` : smtp.username,
              to: targetEmail,
              subject: `${orgName} Password Reset Code`,
              html: `<p>Your ${orgName} password reset code is <strong>${code}</strong>. It expires in 15 minutes.</p>`
            });
            emailSent = true;
          }
        } catch (mailErr) {
          console.warn("Forgot-password email send failed:", mailErr);
        }
      }

      // SECURITY: identical response shape for hit and miss — the message
      // must not reveal whether the account exists or leak the email.
      res.json({
        status: "success",
        channel: 'email',
        maskedTarget: null,
        testMode: isTestMode,
        message: isTestMode
          ? "Test mode active: use verification code 111111."
          : "If an account exists for that mobile, WhatsApp, or email, a reset code has been sent."
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Reset Password with 6-digit code
  app.post("/api/auth/reset-password", rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), async (req, res) => {
    const { identifier, code, newPassword } = req.body;
    const lookup = String(identifier || '').trim();
    const cleanDigits = lookup.replace(/\D/g, '').slice(-10);
    if (!lookup || !code || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ status: "error", message: "Please provide the 6-digit code and a new password (at least 6 characters)." });
    }

    const pool = getPool();
    if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

    try {
      const [orgRows]: any = await pool.query("SELECT test_mode FROM md_org_settings LIMIT 1");
      const isTestMode = process.env.NODE_ENV !== 'production' && Boolean(orgRows[0]?.test_mode);

      let tableName: 'md_beneficiaries' | 'md_caregivers' | null = null;
      let row: any = null;

      const [bRows]: any = await pool.query(
        "SELECT id, reset_otp, reset_otp_expires FROM md_beneficiaries WHERE (mobile = ? OR whatsapp = ? OR LOWER(email) = LOWER(?)) AND is_deleted = 0 LIMIT 1",
        [cleanDigits || lookup, cleanDigits || lookup, lookup]
      );
      if (bRows.length > 0) {
        tableName = 'md_beneficiaries';
        row = bRows[0];
      } else {
        const [cRows]: any = await pool.query(
          `SELECT c.id, c.reset_otp, c.reset_otp_expires
           FROM md_caregivers c
           LEFT JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
           LEFT JOIN md_caregiver_business_profiles bp ON c.id = bp.caregiver_id
           WHERE c.is_deleted = 0 AND (c.mobile = ? OR ip.whatsapp = ? OR LOWER(ip.email) = LOWER(?) OR LOWER(bp.email) = LOWER(?))
           LIMIT 1`,
          [cleanDigits || lookup, cleanDigits || lookup, lookup, lookup]
        );
        if (cRows.length > 0) {
          tableName = 'md_caregivers';
          row = cRows[0];
        }
      }

      if (!tableName || !row) {
        // Uniform message: do not reveal whether the account exists.
        return res.status(400).json({ status: "error", message: "Invalid or expired verification code." });
      }

      // Brute-force guard: a handful of wrong codes invalidates the OTP.
      const attemptKey = `${tableName}:${row.id}`;
      const attempts = otpAttempts.get(attemptKey) || 0;
      const validTestCode = isTestMode && String(code).trim() === '111111';
      const validStoredCode = row.reset_otp && String(row.reset_otp) === String(code).trim() && Number(row.reset_otp_expires || 0) > Date.now();
      if (!validTestCode && !validStoredCode) {
        if (attempts + 1 >= OTP_MAX_ATTEMPTS) {
          otpAttempts.delete(attemptKey);
          await pool.query(`UPDATE ${tableName} SET reset_otp = NULL, reset_otp_expires = NULL WHERE id = ?`, [row.id]);
          return res.status(429).json({ status: "error", message: "Too many incorrect codes. Please request a new verification code." });
        }
        otpAttempts.set(attemptKey, attempts + 1);
        return res.status(400).json({ status: "error", message: "Invalid or expired verification code." });
      }
      otpAttempts.delete(attemptKey);

      const hashed = await hashPassword(String(newPassword));
      await pool.query(
        `UPDATE ${tableName} SET password_hash = ?, reset_otp = NULL, reset_otp_expires = NULL WHERE id = ?`,
        [hashed, row.id]
      );
      res.json({ status: "success", message: "Password updated! You can now sign in." });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Ensure tables and columns exist
  const syncTables = async () => {
    try {
      const pool = getPool();
      if (!pool) return;

      // Populate default caregiver types - remove Pharmacist
      const requiredTypes = ['Diagnostic Center', 'Hospital / Nursing Home / Clinic', 'Drug Store', 'Ambulance', 'Mortuary Van', 'Individual Caregiver'];
      
      const tables = [
        { name: "md_salutations", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), description TEXT)` },
        { name: "md_blood_groups", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), description TEXT)` },
        { name: "md_caregiver_types", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), description TEXT, icon VARCHAR(255))` },
        { name: "md_qualifications", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), is_active TINYINT(1) DEFAULT 1, sort_order INT DEFAULT 0, description TEXT)` },
        { name: "md_diagnostic_types", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), is_active TINYINT(1) DEFAULT 1, sort_order INT DEFAULT 0, description TEXT)` },
        { name: "md_speciality_types", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), is_active TINYINT(1) DEFAULT 1, sort_order INT DEFAULT 0, description TEXT)` },
        { name: "md_facility_types", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), is_active TINYINT(1) DEFAULT 1, sort_order INT DEFAULT 0, description TEXT)` },
        { name: "md_specialities", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), speciality_type_id INT, is_active TINYINT(1) DEFAULT 1, sort_order INT DEFAULT 0)` },
        { name: "md_diagnostic_services", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), diagnostic_type_id INT, is_active TINYINT(1) DEFAULT 1, sort_order INT DEFAULT 0)` },
        { name: "md_beneficiaries", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, salutation_id INT, first_name VARCHAR(100), last_name VARCHAR(100), gender VARCHAR(20), mobile VARCHAR(20) UNIQUE, whatsapp VARCHAR(20), email VARCHAR(255), dob DATE, blood_group_id INT, pincode VARCHAR(10), address TEXT, city VARCHAR(100), district VARCHAR(100), state VARCHAR(100), latitude DECIMAL(10, 8), longitude DECIMAL(11, 8), profile_photo LONGTEXT, is_mobile_verified TINYINT(1) DEFAULT 0, is_verified TINYINT(1) DEFAULT 0, is_active TINYINT(1) DEFAULT 1, is_deleted TINYINT(1) DEFAULT 0, deleted_at TIMESTAMP NULL, last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)` },
        { name: "md_pincodes", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, pincode VARCHAR(10) UNIQUE, city VARCHAR(100), district VARCHAR(100), state VARCHAR(100))` },
        { name: "md_org_settings", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, org_name VARCHAR(255), address TEXT, support_number VARCHAR(20), email VARCHAR(255), website VARCHAR(255), admin_logo LONGTEXT, login_logo LONGTEXT, mobile_logo LONGTEXT, splash_asset LONGTEXT, test_mode TINYINT(1) DEFAULT 0)` },
        { name: "md_hospital_facilities", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), facility_type_id INT, description TEXT)` },
        { name: "md_smtp_settings", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, host VARCHAR(255), port INT, username VARCHAR(255), password VARCHAR(255), encryption VARCHAR(50), from_name VARCHAR(255), from_email VARCHAR(255))` },
        { name: "md_backups", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, filename VARCHAR(255), size VARCHAR(50), type VARCHAR(20), status VARCHAR(20) DEFAULT 'success', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_admins", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(255) UNIQUE, password VARCHAR(255), name VARCHAR(255), role_id INT NULL, is_active TINYINT(1) DEFAULT 1)` },
        { name: "md_roles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) UNIQUE, description TEXT, permissions LONGTEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)` },
        { name: "md_staff_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, admin_id INT UNIQUE, phone VARCHAR(30), designation VARCHAR(120), department VARCHAR(120), address TEXT, photo LONGTEXT, joined_on DATE NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)` },
        { name: "md_caregivers", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, mobile VARCHAR(20) UNIQUE, caregiver_type_id INT, is_active TINYINT(1) DEFAULT 1, is_verified TINYINT(1) DEFAULT 0, is_deleted TINYINT(1) DEFAULT 0, deleted_at TIMESTAMP NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_individual_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, salutation_id INT, first_name VARCHAR(100), last_name VARCHAR(100), email VARCHAR(255), whatsapp VARCHAR(20), date_of_birth DATE, gender VARCHAR(20), blood_group_id INT, pincode VARCHAR(10), address TEXT, city VARCHAR(100), district VARCHAR(100), state VARCHAR(100), experience_years VARCHAR(100), profession VARCHAR(255), registration_number VARCHAR(100), profile_photo LONGTEXT)` },
        { name: "md_caregiver_business_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, business_name VARCHAR(255), email VARCHAR(255), pincode VARCHAR(10), address TEXT, city VARCHAR(100), district VARCHAR(100), state VARCHAR(100), license_number VARCHAR(100), logo LONGTEXT)` },
        { name: "md_caregiver_diagnostic_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, business_name VARCHAR(255), registration_number VARCHAR(100), registering_authority VARCHAR(100), gst_number VARCHAR(100), national_accreditation TEXT, global_accreditation TEXT, iso_standards TEXT, banner_photo LONGTEXT)` },
        { name: "md_caregiver_hospital_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, business_name VARCHAR(255), registration_number VARCHAR(100), registering_authority VARCHAR(100), gst_number VARCHAR(100), national_accreditation TEXT, global_accreditation TEXT, iso_standards TEXT, banner_photo LONGTEXT)` },
        { name: "md_caregiver_drugstore_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, business_name VARCHAR(255), registration_number VARCHAR(100), registering_authority VARCHAR(100), gst_number VARCHAR(100), national_accreditation TEXT, global_accreditation TEXT, iso_standards TEXT, banner_photo LONGTEXT)` },
        { name: "md_caregiver_ambulance_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, business_name VARCHAR(255), registration_number VARCHAR(100), registering_authority VARCHAR(100), gst_number VARCHAR(100), national_accreditation TEXT, global_accreditation TEXT, iso_standards TEXT, banner_photo LONGTEXT)` },
        { name: "md_caregiver_mortuary_profiles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT UNIQUE, business_name VARCHAR(255), registration_number VARCHAR(100), registering_authority VARCHAR(100), gst_number VARCHAR(100), national_accreditation TEXT, global_accreditation TEXT, iso_standards TEXT, banner_photo LONGTEXT)` },
        { name: "md_caregiver_hospital_facilities", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, facility_id INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_hospital_associated_doctors", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, hospital_id INT, doctor_id INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_vehicles", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, vehicle_number VARCHAR(100), contact_number VARCHAR(100), vehicle_image LONGTEXT, city VARCHAR(100), type VARCHAR(100), model VARCHAR(100), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_diagnostic_services", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, diagnostic_service_id INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_specialities", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, speciality_id INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_qualifications", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, qualification_id INT, year_of_passing INT, institute_name VARCHAR(255), registration_number VARCHAR(100), registration_authority VARCHAR(100), other TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_availability", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, location_id INT, weekdays VARCHAR(255), time_slots TEXT, is_24_7 TINYINT(1) DEFAULT 0, special_attraction TEXT, booking_phone VARCHAR(20), booking_whatsapp VARCHAR(20), booking_form_url TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_locations", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT, pincode VARCHAR(10), address TEXT, city VARCHAR(100), district VARCHAR(100), state VARCHAR(100), latitude DECIMAL(10, 8), longitude DECIMAL(11, 8), sort_order INT DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_ratings", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT NOT NULL, beneficiary_id INT NOT NULL, rating TINYINT NOT NULL, review TEXT, is_approved TINYINT(1) DEFAULT 0, approved_at TIMESTAMP NULL, approved_by INT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE KEY uniq_caregiver_beneficiary (caregiver_id, beneficiary_id))` },
        { name: "md_bookings", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT NOT NULL, beneficiary_id INT, beneficiary_name VARCHAR(150), beneficiary_mobile VARCHAR(20), booking_day VARCHAR(30), booking_date DATE NULL, time_slot VARCHAR(60), notes TEXT, status VARCHAR(30) DEFAULT 'pending', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)` },
        { name: "md_caregiver_contact_events", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, caregiver_id INT NOT NULL, beneficiary_id INT NULL, location_id INT NULL, booking_id INT NULL, event_type VARCHAR(30) NOT NULL, phone_number VARCHAR(25) NULL, ip_address VARCHAR(45) NULL, device_info TEXT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_ce_caregiver (caregiver_id), INDEX idx_ce_type (event_type), INDEX idx_ce_created (created_at))` },
        { name: "md_notifications", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(255) NOT NULL, message TEXT NOT NULL, type ENUM('info', 'alert', 'promotion', 'system') DEFAULT 'info', target_type ENUM('all', 'beneficiary', 'caregiver', 'admin', 'individual') DEFAULT 'all', user_id INT NULL, is_active TINYINT(1) DEFAULT 1, is_deleted TINYINT(1) DEFAULT 0, deleted_at TIMESTAMP NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, expires_at TIMESTAMP NULL)` },
        { name: "md_email_templates", schema: `(id INT AUTO_INCREMENT PRIMARY KEY, template_key VARCHAR(100) UNIQUE, subject VARCHAR(255), body_html TEXT, is_active TINYINT(1) DEFAULT 1, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)` }
      ];

      for (const table of tables) {
        await pool.query(`CREATE TABLE IF NOT EXISTS ${table.name} ${table.schema}`);
        
        // Ensure standard columns
        const [columns]: any = await pool.query(`SHOW COLUMNS FROM ${table.name}`);
        const columnNames = columns.map((c: any) => c.Field);

        // migration: last_seen
        if ((table.name === 'md_beneficiaries' || table.name === 'md_caregivers') && !columnNames.includes('last_seen')) {
          console.log(`[DB] Adding last_seen to ${table.name}`);
          await pool.query(`ALTER TABLE ${table.name} ADD COLUMN last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`);
        }

        if (table.name === 'md_hospital_facilities' && !columnNames.includes('facility_type_id')) {
          await pool.query(`ALTER TABLE md_hospital_facilities ADD COLUMN facility_type_id INT AFTER name`);
        }

        if (table.name === 'md_beneficiaries') {
          if (!columnNames.includes('is_verified')) {
            await pool.query(`ALTER TABLE md_beneficiaries ADD COLUMN is_verified TINYINT(1) DEFAULT 0 AFTER is_mobile_verified`);
          }
          if (!columnNames.includes('whatsapp')) {
            await pool.query(`ALTER TABLE md_beneficiaries ADD COLUMN whatsapp VARCHAR(20) AFTER mobile`);
          }
        }
        
        if (table.name === 'md_notifications') {
          if (!columnNames.includes('user_id')) {
            console.log(`[DB] Adding user_id to md_notifications`);
            await pool.query(`ALTER TABLE md_notifications ADD COLUMN user_id INT NULL`);
          }
          if (!columnNames.includes('is_deleted')) {
            await pool.query(`ALTER TABLE md_notifications ADD COLUMN is_deleted TINYINT(1) DEFAULT 0`);
          }
          if (!columnNames.includes('deleted_at')) {
            await pool.query(`ALTER TABLE md_notifications ADD COLUMN deleted_at TIMESTAMP NULL`);
          }
          // Update enum is harder in MySQL without full recreate or modify, but we can try to modify it
          // In some environments, ALTER TABLE MODIFY might work.
          await pool.query(`ALTER TABLE md_notifications MODIFY COLUMN target_type ENUM('all', 'beneficiary', 'caregiver', 'admin', 'individual') DEFAULT 'all'`);
        }
        
        // migration: md_caregiver_vehicles
        if (table.name === 'md_caregiver_vehicles' && !columnNames.includes('contact_number')) {
          await pool.query(`ALTER TABLE md_caregiver_vehicles ADD COLUMN contact_number VARCHAR(100)`);
        }
        if (table.name === 'md_caregiver_vehicles' && !columnNames.includes('vehicle_image')) {
          await pool.query(`ALTER TABLE md_caregiver_vehicles ADD COLUMN vehicle_image LONGTEXT`);
        }
        if (table.name === 'md_caregiver_vehicles' && !columnNames.includes('city')) {
          await pool.query(`ALTER TABLE md_caregiver_vehicles ADD COLUMN city VARCHAR(100)`);
        }

        // migration: md_caregiver_availability — booking condition text per location
        if (table.name === 'md_caregiver_availability' && !columnNames.includes('booking_condition')) {
          console.log(`[DB] Adding booking_condition to md_caregiver_availability`);
          await pool.query(`ALTER TABLE md_caregiver_availability ADD COLUMN booking_condition TEXT AFTER special_attraction`);
        }

        // migration: md_caregiver_contact_events — IP + device logging
        if (table.name === 'md_caregiver_contact_events') {
          if (!columnNames.includes('ip_address')) {
            console.log(`[DB] Adding ip_address to md_caregiver_contact_events`);
            await pool.query(`ALTER TABLE md_caregiver_contact_events ADD COLUMN ip_address VARCHAR(45) NULL AFTER phone_number`);
          }
          if (!columnNames.includes('device_info')) {
            await pool.query(`ALTER TABLE md_caregiver_contact_events ADD COLUMN device_info TEXT NULL AFTER ip_address`);
          }
        }

        // migration: md_caregiver_ratings — admin edit/approval workflow
        if (table.name === 'md_caregiver_ratings') {
          if (!columnNames.includes('is_approved')) {
            console.log(`[DB] Adding is_approved to md_caregiver_ratings`);
            await pool.query(`ALTER TABLE md_caregiver_ratings ADD COLUMN is_approved TINYINT(1) DEFAULT 0 AFTER review`);
          }
          if (!columnNames.includes('approved_at')) {
            await pool.query(`ALTER TABLE md_caregiver_ratings ADD COLUMN approved_at TIMESTAMP NULL AFTER is_approved`);
          }
          if (!columnNames.includes('approved_by')) {
            await pool.query(`ALTER TABLE md_caregiver_ratings ADD COLUMN approved_by INT NULL AFTER approved_at`);
          }
        }

        // migration: md_bookings — concrete booking date + cancellation timestamp
        if (table.name === 'md_bookings') {
          if (!columnNames.includes('booking_date')) {
            console.log(`[DB] Adding booking_date to md_bookings`);
            await pool.query(`ALTER TABLE md_bookings ADD COLUMN booking_date DATE NULL AFTER booking_day`);
          }
          if (!columnNames.includes('cancelled_at')) {
            console.log(`[DB] Adding cancelled_at to md_bookings`);
            await pool.query(`ALTER TABLE md_bookings ADD COLUMN cancelled_at TIMESTAMP NULL`);
          }
        }

        // migration: icon for caregiver types
        if (table.name === 'md_caregiver_types') {
          if (!columnNames.includes('icon')) {
            console.log(`[DB] Adding icon to md_caregiver_types`);
            await pool.query(`ALTER TABLE md_caregiver_types ADD COLUMN icon VARCHAR(255)`);
          }
          if (!columnNames.includes('bg_image')) {
            console.log(`[DB] Adding bg_image to md_caregiver_types`);
            await pool.query(`ALTER TABLE md_caregiver_types ADD COLUMN bg_image LONGTEXT NULL`);
          }
          if (!columnNames.includes('icon_image')) {
            console.log(`[DB] Adding icon_image to md_caregiver_types`);
            await pool.query(`ALTER TABLE md_caregiver_types ADD COLUMN icon_image LONGTEXT NULL`);
          }
        }

        // migration: search keywords for speciality/diagnostic taxonomies
        if (['md_speciality_types', 'md_specialities', 'md_diagnostic_types', 'md_diagnostic_services'].includes(table.name)) {
          if (!columnNames.includes('keywords')) {
            console.log(`[DB] Adding keywords to ${table.name}`);
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN keywords TEXT NULL`);
          }
        }

        // Fix column types for all photo/logo columns across all tables
        const photoColumns = ['profile_photo', 'logo', 'admin_logo', 'login_logo', 'mobile_logo', 'splash_asset'];
        for (const col of columns) {
          if (photoColumns.includes(col.Field) && (col.Type.toLowerCase().includes('varchar') || (col.Type.toLowerCase().includes('text') && !col.Type.toLowerCase().includes('longtext')))) {
            console.log(`[DB] Upgrading ${table.name}.${col.Field} to LONGTEXT`);
            await pool.query(`ALTER TABLE ${table.name} MODIFY COLUMN ${col.Field} LONGTEXT`);
          }
        }

        // Special migration for md_beneficiaries and md_caregivers soft delete
        if (table.name === 'md_beneficiaries' || table.name === 'md_caregivers') {
          if (!columnNames.includes('is_deleted')) {
            console.log(`[DB] Adding is_deleted to ${table.name}`);
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN is_deleted TINYINT(1) DEFAULT 0`);
            await pool.query(`UPDATE ${table.name} SET is_deleted = 0 WHERE is_deleted IS NULL`);
          }
          if (!columnNames.includes('deleted_at')) {
            console.log(`[DB] Adding deleted_at to ${table.name}`);
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN deleted_at TIMESTAMP NULL`);
          }
          if (!columnNames.includes('password_hash')) {
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN password_hash VARCHAR(255) NULL`);
          }
          if (!columnNames.includes('reset_otp')) {
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN reset_otp VARCHAR(10) NULL`);
          }
          if (!columnNames.includes('reset_otp_expires')) {
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN reset_otp_expires BIGINT NULL`);
          }
        }
        
        if (!columnNames.includes('is_active') && !table.name.includes('profiles') && table.name !== 'md_admins' && table.name !== 'md_backups' && table.name !== 'md_smtp_settings') {
          await pool.query(`ALTER TABLE ${table.name} ADD COLUMN is_active TINYINT(1) DEFAULT 1`);
        }
        if (table.name === 'md_admins') {
          if (!columnNames.includes('role_id')) {
            await pool.query(`ALTER TABLE md_admins ADD COLUMN role_id INT NULL`);
          }
          if (!columnNames.includes('is_active')) {
            await pool.query(`ALTER TABLE md_admins ADD COLUMN is_active TINYINT(1) DEFAULT 1`);
          }
        }

        if (table.name === 'md_roles') {
          if (!columnNames.includes('description')) {
            await pool.query(`ALTER TABLE md_roles ADD COLUMN description TEXT`);
          }
          if (!columnNames.includes('permissions')) {
            await pool.query(`ALTER TABLE md_roles ADD COLUMN permissions LONGTEXT`);
          }
        }

        if (table.name === 'md_org_settings') {
          if (!columnNames.includes('test_mode')) {
            await pool.query(`ALTER TABLE md_org_settings ADD COLUMN test_mode TINYINT(1) DEFAULT 0`);
          }
          if (!columnNames.includes('enable_smart_ai')) {
            await pool.query(`ALTER TABLE md_org_settings ADD COLUMN enable_smart_ai TINYINT(1) DEFAULT 0`);
          }
          if (!columnNames.includes('gemini_api_keys')) {
            await pool.query(`ALTER TABLE md_org_settings ADD COLUMN gemini_api_keys LONGTEXT`);
          }
          
          // Branding Columns
          const brandingCols = [
            'brand_color', 'accent_color', 'success_color', 'error_color', 
            'warning_color', 'info_color', 'heading_text_color', 'body_text_color',
            'heading_font', 'body_font', 'preloader_icon',
            'mobile_logo_or', 'login_logo_or'
          ];
          for (const bCol of brandingCols) {
            if (!columnNames.includes(bCol)) {
              await pool.query(`ALTER TABLE md_org_settings ADD COLUMN ${bCol} LONGTEXT`);
            }
          }
        }
        
        // Add description column to simple tables if missing
        const simpleTables = ['md_salutations', 'md_blood_groups', 'md_caregiver_types', 'md_qualifications', 'md_diagnostic_types', 'md_speciality_types', 'md_facility_types', 'md_hospital_facilities', 'md_specialities', 'md_diagnostic_services'];
        if (simpleTables.includes(table.name)) {
          if (!columnNames.includes('description') && !['md_specialities', 'md_diagnostic_services', 'md_hospital_facilities'].includes(table.name)) {
            console.log(`[DB] Adding description to ${table.name}`);
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN description TEXT`);
          }
          if (!columnNames.includes('is_deleted')) {
            console.log(`[DB] Adding soft delete columns to ${table.name}`);
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN is_deleted TINYINT(1) DEFAULT 0`);
            await pool.query(`ALTER TABLE ${table.name} ADD COLUMN deleted_at TIMESTAMP NULL`);
            await pool.query(`UPDATE ${table.name} SET is_deleted = 0 WHERE is_deleted IS NULL`);
          }
        }
        if (!columnNames.includes('sort_order') && !['md_beneficiaries', 'md_pincodes', 'md_admins', 'md_roles', 'md_staff_profiles', 'md_caregivers', 'md_caregiver_individual_profiles', 'md_caregiver_business_profiles', 'md_backups', 'md_smtp_settings', 'md_email_templates'].includes(table.name)) {
          await pool.query(`ALTER TABLE ${table.name} ADD COLUMN sort_order INT DEFAULT 0`);
        }
        
        if (table.name === 'md_caregiver_individual_profiles') {
          const expCol = columns.find((c: any) => c.Field === 'experience_years');
          if (expCol && expCol.Type.toLowerCase().includes('int')) {
            console.log(`[DB] Upgrading md_caregiver_individual_profiles.experience_years to VARCHAR(100)`);
            await pool.query(`ALTER TABLE md_caregiver_individual_profiles MODIFY COLUMN experience_years VARCHAR(100)`);
          }
          
          const expectedColumns = [
            { name: 'salutation_id', type: 'INT' },
            { name: 'first_name', type: 'VARCHAR(100)' },
            { name: 'last_name', type: 'VARCHAR(100)' },
            { name: 'email', type: 'VARCHAR(255)' },
            { name: 'whatsapp', type: 'VARCHAR(20)' },
            { name: 'date_of_birth', type: 'DATE' },
            { name: 'gender', type: 'VARCHAR(20)' },
            { name: 'blood_group_id', type: 'INT' },
            { name: 'pincode', type: 'VARCHAR(10)' },
            { name: 'address', type: 'TEXT' },
            { name: 'city', type: 'VARCHAR(100)' },
            { name: 'district', type: 'VARCHAR(100)' },
            { name: 'state', type: 'VARCHAR(100)' },
            { name: 'experience_years', type: 'VARCHAR(100)' },
            { name: 'profession', type: 'VARCHAR(255)' },
            { name: 'registration_number', type: 'VARCHAR(100)' },
            { name: 'profile_photo', type: 'LONGTEXT' },
            { name: 'document_medical_license', type: 'LONGTEXT' },
            { name: 'document_identity_evidence', type: 'LONGTEXT' }
          ];
          for (const col of expectedColumns) {
            if (!columnNames.includes(col.name)) {
              await pool.query(`ALTER TABLE md_caregiver_individual_profiles ADD COLUMN ${col.name} ${col.type}`);
            }
          }
        }
        
        if (table.name === 'md_caregiver_availability') {
          const expectedAvail = [
            { name: 'location_id', type: 'INT' },
            { name: 'weekdays', type: 'VARCHAR(255)' },
            { name: 'time_slots', type: 'TEXT' },
            { name: 'is_24_7', type: 'TINYINT(1) DEFAULT 0' },
            { name: 'special_attraction', type: 'TEXT' },
            { name: 'booking_phone', type: 'VARCHAR(20)' },
            { name: 'booking_whatsapp', type: 'VARCHAR(20)' },
            { name: 'booking_form_url', type: 'TEXT' }
          ];
          for (const col of expectedAvail) {
            if (!columnNames.includes(col.name)) {
              await pool.query(`ALTER TABLE md_caregiver_availability ADD COLUMN ${col.name} ${col.type}`);
            }
          }
        }

        if (table.name === 'md_caregiver_locations') {
          const expectedLoc = [
            { name: 'pincode', type: 'VARCHAR(10)' },
            { name: 'address', type: 'TEXT' },
            { name: 'city', type: 'VARCHAR(100)' },
            { name: 'district', type: 'VARCHAR(100)' },
            { name: 'state', type: 'VARCHAR(100)' },
            { name: 'latitude', type: 'DECIMAL(10, 8)' },
            { name: 'longitude', type: 'DECIMAL(11, 8)' },
            { name: 'sort_order', type: 'INT DEFAULT 0' }
          ];
          for (const col of expectedLoc) {
            if (!columnNames.includes(col.name)) {
              await pool.query(`ALTER TABLE md_caregiver_locations ADD COLUMN ${col.name} ${col.type}`);
            }
          }
        }
        
        if (!columnNames.includes('updated_at')) {
          await pool.query(`ALTER TABLE ${table.name} ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`);
        }
        
        if (table.name === 'md_beneficiaries') {
          if (!columnNames.includes('latitude')) {
            await pool.query(`ALTER TABLE md_beneficiaries ADD COLUMN latitude DECIMAL(10, 8)`);
          }
          if (!columnNames.includes('longitude')) {
            await pool.query(`ALTER TABLE md_beneficiaries ADD COLUMN longitude DECIMAL(11, 8)`);
          }
          const profilePhotoCol = columns.find((c: any) => c.Field === 'profile_photo');
          if (profilePhotoCol && profilePhotoCol.Type.includes('varchar')) {
            await pool.query(`ALTER TABLE md_beneficiaries MODIFY COLUMN profile_photo LONGTEXT`);
          }
          const beneficiaryFields = [
            'salutation_id', 'first_name', 'last_name', 'gender', 'dob', 'blood_group_id', 
            'pincode', 'address', 'city', 'district', 'state', 'profile_photo'
          ];
          for (const field of beneficiaryFields) {
            if (!columnNames.includes(field)) {
              let def = 'VARCHAR(255)';
              if (field.endsWith('_id')) def = 'INT';
              if (field === 'dob') def = 'DATE';
              if (field === 'address') def = 'TEXT';
              await pool.query(`ALTER TABLE md_beneficiaries ADD COLUMN ${field} ${def}`);
            }
          }
        }
        
        if (table.name === 'md_beneficiaries' || table.name === 'md_org_settings') {
          const imageFields = ['profile_photo', 'admin_logo', 'login_logo', 'mobile_logo', 'splash_asset'];
          for (const field of imageFields) {
             if (columnNames.includes(field)) {
               await pool.query(`ALTER TABLE ${table.name} MODIFY COLUMN ${field} LONGTEXT`);
             }
          }
        }

        // Final uniqueness enforcement
        if (table.name === 'md_caregivers') {
          try { await pool.query(`ALTER TABLE md_caregivers ADD UNIQUE (mobile)`); } catch(e) {}
        }
        const profileTablesList = [
          'md_caregiver_individual_profiles', 'md_caregiver_business_profiles', 
          'md_caregiver_diagnostic_profiles', 'md_caregiver_hospital_profiles', 
          'md_caregiver_drugstore_profiles', 'md_caregiver_ambulance_profiles', 
          'md_caregiver_mortuary_profiles'
        ];
        if (profileTablesList.includes(table.name)) {
          try { await pool.query(`ALTER TABLE ${table.name} ADD UNIQUE (caregiver_id)`); } catch(e) {}
        }
      }

      // Comprehensive Odisha Pincodes Update
      await pool.query("TRUNCATE TABLE md_pincodes");
      const pincodeData = [
        ['751001', 'Bhubaneswar GPO', 'Khordha', 'Odisha'],
        ['751002', 'Old Town', 'Khordha', 'Odisha'],
        ['751003', 'Unit-4', 'Khordha', 'Odisha'],
        ['751004', 'Unit-9', 'Khordha', 'Odisha'],
        ['751005', 'Nandankanan', 'Khordha', 'Odisha'],
        ['751006', 'Nayapalli', 'Khordha', 'Odisha'],
        ['751007', 'Jayadev Vihar', 'Khordha', 'Odisha'],
        ['751008', 'Aerodrome Area', 'Khordha', 'Odisha'],
        ['751009', 'Unit-6', 'Khordha', 'Odisha'],
        ['751010', 'Saheed Nagar', 'Khordha', 'Odisha'],
        ['751011', 'Laxmisagar', 'Khordha', 'Odisha'],
        ['751012', 'Rasulgarh', 'Khordha', 'Odisha'],
        ['751013', 'Mancheshwar', 'Khordha', 'Odisha'],
        ['751014', 'VSS Nagar', 'Khordha', 'Odisha'],
        ['751015', 'IRC Village', 'Khordha', 'Odisha'],
        ['751016', 'Bhimpur', 'Khordha', 'Odisha'],
        ['751017', 'Khandagiri', 'Khordha', 'Odisha'],
        ['751018', 'Ghatikia', 'Khordha', 'Odisha'],
        ['751019', 'Dumuduma', 'Khordha', 'Odisha'],
        ['751020', 'Jagamara', 'Khordha', 'Odisha'],
        ['751021', 'Kapila Prasad', 'Khordha', 'Odisha'],
        ['751022', 'Pokhariput', 'Khordha', 'Odisha'],
        ['751023', 'Sundarpada', 'Khordha', 'Odisha'],
        ['751024', 'Patia', 'Khordha', 'Odisha'],
        ['751025', 'KIIT University', 'Khordha', 'Odisha'],
        ['751030', 'Jatani', 'Khordha', 'Odisha'],
        ['752055', 'Khordha Town', 'Khordha', 'Odisha'],
        ['752057', 'Khordha District Court', 'Khordha', 'Odisha'],
        ['753001', 'Cuttack GPO', 'Cuttack', 'Odisha'],
        ['753002', 'Buxi Bazar', 'Cuttack', 'Odisha'],
        ['753003', 'Chandi Road', 'Cuttack', 'Odisha'],
        ['753004', 'College Square', 'Cuttack', 'Odisha'],
        ['753007', 'Chauliaganj', 'Cuttack', 'Odisha'],
        ['753008', 'Gandarpur', 'Cuttack', 'Odisha'],
        ['753009', 'Jagatsinghpur Road', 'Cuttack', 'Odisha'],
        ['753010', 'Jobra', 'Cuttack', 'Odisha'],
        ['753011', 'Mangalabag', 'Cuttack', 'Odisha'],
        ['753012', 'Nayabazar', 'Cuttack', 'Odisha'],
        ['753013', 'Omp Square', 'Cuttack', 'Odisha'],
        ['753014', 'Ranihat', 'Cuttack', 'Odisha'],
        ['753015', 'Sikharpur', 'Cuttack', 'Odisha'],
        ['754001', 'Athagarh', 'Cuttack', 'Odisha'],
        ['754005', 'Banki', 'Cuttack', 'Odisha'],
        ['754103', 'Jagatsinghpur', 'Jagatsinghpur', 'Odisha'],
        ['754112', 'Paradip', 'Jagatsinghpur', 'Odisha'],
        ['754211', 'Kendrapara', 'Kendrapara', 'Odisha'],
        ['754245', 'Pattamundai', 'Kendrapara', 'Odisha'],
        ['755001', 'Jajpur Town', 'Jajpur', 'Odisha'],
        ['755019', 'Jajpur Road', 'Jajpur', 'Odisha'],
        ['756001', 'Balasore HO', 'Balasore', 'Odisha'],
        ['756003', 'Azimabad', 'Balasore', 'Odisha'],
        ['756100', 'Bhadrak Town', 'Bhadrak', 'Odisha'],
        ['756181', 'Dhamra', 'Bhadrak', 'Odisha'],
        ['757001', 'Baripada HO', 'Mayurbhanj', 'Odisha'],
        ['757041', 'Rairangpur', 'Mayurbhanj', 'Odisha'],
        ['758001', 'Keonjhar HO', 'Kendujhar', 'Odisha'],
        ['758035', 'Joda', 'Kendujhar', 'Odisha'],
        ['758038', 'Barbil', 'Kendujhar', 'Odisha'],
        ['759001', 'Dhenkanal HO', 'Dhenkanal', 'Odisha'],
        ['759122', 'Angul HO', 'Angul', 'Odisha'],
        ['759145', 'Talcher', 'Angul', 'Odisha'],
        ['752001', 'Puri HO', 'Puri', 'Odisha'],
        ['752002', 'Puri Sea Beach', 'Puri', 'Odisha'],
        ['752110', 'Konark', 'Puri', 'Odisha'],
        ['752069', 'Nayagarh HO', 'Nayagarh', 'Odisha'],
        ['760001', 'Berhampur HO', 'Ganjam', 'Odisha'],
        ['760004', 'Silk City', 'Ganjam', 'Odisha'],
        ['761001', 'Aska', 'Ganjam', 'Odisha'],
        ['761020', 'Chhatrapur', 'Ganjam', 'Odisha'],
        ['761126', 'Bhanjanagar', 'Ganjam', 'Odisha'],
        ['761200', 'Paralakhemundi', 'Gajapati', 'Odisha'],
        ['762001', 'Phulbani HO', 'Kandhamal', 'Odisha'],
        ['762014', 'Boudh HO', 'Boudh', 'Odisha'],
        ['763001', 'Jeypore HO', 'Koraput', 'Odisha'],
        ['764020', 'Koraput HO', 'Koraput', 'Odisha'],
        ['764045', 'Malkangiri HO', 'Malkangiri', 'Odisha'],
        ['764059', 'Nabarangpur HO', 'Nabarangpur', 'Odisha'],
        ['765001', 'Rayagada HO', 'Rayagada', 'Odisha'],
        ['765013', 'Gunupur', 'Rayagada', 'Odisha'],
        ['766001', 'Bhawanipatna HO', 'Kalahandi', 'Odisha'],
        ['766105', 'Nuapada HO', 'Nuapada', 'Odisha'],
        ['767001', 'Balangir HO', 'Balangir', 'Odisha'],
        ['767033', 'Titlagarh', 'Balangir', 'Odisha'],
        ['767017', 'Sonepur HO', 'Subarnapur', 'Odisha'],
        ['768001', 'Sambalpur HO', 'Sambalpur', 'Odisha'],
        ['768004', 'Burla', 'Sambalpur', 'Odisha'],
        ['768006', 'Hirakud', 'Sambalpur', 'Odisha'],
        ['768028', 'Bargarh HO', 'Bargarh', 'Odisha'],
        ['768108', 'Deogarh HO', 'Deogarh', 'Odisha'],
        ['768201', 'Jharsuguda HO', 'Jharsuguda', 'Odisha'],
        ['768211', 'Brajarajnagar', 'Jharsuguda', 'Odisha'],
        ['768216', 'Belpahar', 'Jharsuguda', 'Odisha'],
        ['770001', 'Sundargarh HO', 'Sundargarh', 'Odisha'],
        ['769001', 'Rourkela HO', 'Sundargarh', 'Odisha'],
        ['769004', 'Rourkela Sec-4', 'Sundargarh', 'Odisha'],
        ['769012', 'Rourkela Sec-12', 'Sundargarh', 'Odisha']
      ];

      for (const [pincode, city, district, state] of pincodeData) {
        await pool.query(
          "INSERT INTO md_pincodes (pincode, city, district, state) VALUES (?, ?, ?, ?)",
          [pincode, city, district, state]
        );
      }

      // Populate default salutations if empty
      const [salutationCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_salutations");
      if (salutationCheck[0].count === 0) {
        await pool.query(`INSERT INTO md_salutations (name) VALUES ('Mr.'), ('Ms.'), ('Mrs.'), ('Dr.'), ('Prof.')`);
      }

      // Populate default blood groups if empty
      const [bloodGroupCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_blood_groups");
      if (bloodGroupCheck[0].count === 0) {
        await pool.query(`INSERT INTO md_blood_groups (name) VALUES ('A+'), ('A-'), ('B+'), ('B-'), ('O+'), ('O-'), ('AB+'), ('AB-')`);
      }

      // Populate sample beneficiaries if empty
      const [beneficiaryCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_beneficiaries");
      if (beneficiaryCheck[0].count === 0) {
        await pool.query(`INSERT INTO md_beneficiaries 
          (salutation_id, first_name, last_name, gender, mobile, email, dob, blood_group_id, pincode, address, city, district, state, latitude, longitude, is_mobile_verified, is_active) 
          VALUES 
          (1, 'Sujit', 'Kumar', 'Male', '9999999991', 'sujit@example.com', '1990-05-15', 1, '751001', 'Jayadev Vihar', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2961, 85.8245, 1, 1),
          (2, 'Ananya', 'Dash', 'Female', '9999999992', 'ananya@example.com', '1992-08-20', 5, '751001', 'Saheed Nagar', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2851, 85.8450, 1, 1),
          (1, 'Amit', 'Mohanty', 'Male', '9999999993', 'amit@example.com', '1985-12-10', 3, '751001', 'Patia', 'Bhubaneswar', 'Khordha', 'Odisha', 20.3588, 85.8333, 1, 1),
          (4, 'Rashmi', 'Ranjan', 'Male', '9999999994', 'rashmi@example.com', '1978-03-25', 1, '751001', 'Old Town', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2450, 85.8340, 1, 1),
          (2, 'Priya', 'Satpathy', 'Female', '9999999995', 'priya@example.com', '1995-11-02', 2, '751001', 'Nayapalli', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2980, 85.8150, 1, 1),
          (1, 'Rajesh', 'Panda', 'Male', '9999999996', 'rajesh@example.com', '1988-07-14', 5, '751001', 'VSS Nagar', 'Bhubaneswar', 'Khordha', 'Odisha', 20.3010, 85.8550, 1, 1),
          (3, 'Sunita', 'Behera', 'Female', '9999999997', 'sunita@example.com', '1982-01-30', 4, '751001', 'Unit 4', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2680, 85.8320, 1, 1),
          (4, 'Deepak', 'Sahoo', 'Male', '9999999998', 'deepak@example.com', '1991-09-05', 6, '751001', 'Khandagiri', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2600, 85.7800, 1, 1),
          (1, 'Manas', 'Rout', 'Male', '9999999999', 'manas@example.com', '1987-04-18', 1, '751001', 'Baramunda', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2780, 85.8050, 1, 1),
          (2, 'Sonal', 'Mishra', 'Female', '9999999900', 'sonal@example.com', '1993-06-22', 3, '751001', 'IRC Village', 'Bhubaneswar', 'Khordha', 'Odisha', 20.3150, 85.8120, 1, 1)`);
      }

      // Populate default org settings if empty
      const [orgCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_org_settings");
      if (orgCheck[0].count === 0) {
        await pool.query(`INSERT INTO md_org_settings (org_name, address, support_number, email, website) VALUES 
          ('Mo Daaktar', 'Bhubaneswar, Odisha', '+91 9999999999', 'support@modaaktar.com', 'https://modaaktar.com')`);
      }

      // Populate sample individual caregivers if empty
      const [caregiverCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_caregivers");
      if (caregiverCheck[0].count === 0) {
        // Individual 1: Nurse
        const [c1]: any = await pool.query("INSERT INTO md_caregivers (mobile, caregiver_type_id, is_active, is_verified) VALUES ('9876543210', 2, 1, 1)");
        const cid1 = c1.insertId;
        await pool.query(`INSERT INTO md_caregiver_individual_profiles (caregiver_id, first_name, last_name, email, date_of_birth, gender, city, state, experience_years, profession) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [cid1, 'Rajesh', 'Khanna', 'rajesh@example.com', '1985-06-15', 'Male', 'Bhubaneswar', 'Odisha', 12, 'Nurse']);
        await pool.query(`INSERT INTO md_caregiver_locations (caregiver_id, pincode, city, district, state, latitude, longitude) VALUES (?, '751001', 'Bhubaneswar', 'Khordha', 'Odisha', 20.2961, 85.8245)`, [cid1]);
        await pool.query(`INSERT INTO md_caregiver_availability (caregiver_id, weekdays, is_24_7, special_attraction) VALUES (?, 'Mon,Tue,Wed,Thu,Fri', 0, 'Expert in post-surgical care')`, [cid1]);

        // Individual 2: Physiotherapist 
        const [c2]: any = await pool.query("INSERT INTO md_caregivers (mobile, caregiver_type_id, is_active, is_verified) VALUES ('9876543211', 3, 1, 1)");
        const cid2 = c2.insertId;
        await pool.query(`INSERT INTO md_caregiver_individual_profiles (caregiver_id, first_name, last_name, email, date_of_birth, gender, city, state, experience_years, profession) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [cid2, 'Meera', 'Bai', 'meera@example.com', '1990-12-01', 'Female', 'Cuttack', 'Odisha', 8, 'Physiotherapist']);
        await pool.query(`INSERT INTO md_caregiver_locations (caregiver_id, pincode, city, district, state, latitude, longitude) VALUES (?, '753001', 'Cuttack', 'Cuttack', 'Odisha', 20.4625, 85.8830)`, [cid2]);
        await pool.query(`INSERT INTO md_caregiver_availability (caregiver_id, weekdays, is_24_7, special_attraction) VALUES (?, 'Mon,Wed,Fri', 1, 'Neuro-rehab specialist')`, [cid2]);
      }
      
      // Populate default admin. SECURITY: never seed a known password —
      // either the operator sets ADMIN_INITIAL_PASSWORD or we generate a
      // random one and print it once to the server log.
      const seedAdmin = async (email: string, name: string) => {
        const initial = process.env.ADMIN_INITIAL_PASSWORD || crypto.randomBytes(14).toString('base64url');
        console.log(`[seed] Admin account created — email: ${email}  password: ${initial}  (change it after first login)`);
        await pool.query("INSERT INTO md_admins (email, password, name) VALUES (?, ?, ?)", [email, await hashPassword(initial), name]);
      };
      const [adminCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_admins");
      if (adminCheck[0].count === 0) {
        await seedAdmin('admin@modaaktar.com', 'Super Admin');
        await seedAdmin('kumarsujit24@gmail.com', 'Sujit Kumar');
      } else {
        // Ensure kumarsujit24@gmail.com exists — but only with a fresh random
        // password, never the old hardcoded one.
        const [userCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_admins WHERE email = ?", ['kumarsujit24@gmail.com']);
        if (userCheck[0].count === 0) {
          await seedAdmin('kumarsujit24@gmail.com', 'Sujit Kumar');
        }
      }

      // Populate default roles. Seeded admins keep role_id NULL, which the
      // permission layer treats as Super Admin ('*').
      const [roleCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_roles");
      if (roleCheck[0].count === 0) {
        await pool.query(
          `INSERT INTO md_roles (name, description, permissions) VALUES (?, ?, ?)`,
          ['Super Admin', 'Full access to every module in the admin panel.', JSON.stringify(['*'])]
        );
        await pool.query(
          `INSERT INTO md_roles (name, description, permissions) VALUES (?, ?, ?)`,
          ['Staff', 'Day-to-day operations: view beneficiaries and caregivers, manage notifications.', JSON.stringify(['dashboard.view', 'beneficiaries.view', 'caregivers.view', 'notifications.view', 'notifications.manage'])]
        );
      }

      // Populate default caregiver types - already defined at top of syncTables
      
      // Populate default hospital facilities
      const [facilityCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_hospital_facilities");
      if (facilityCheck[0].count === 0) {
        // First ensure facility types
        const [ftCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_facility_types");
        if (ftCheck[0].count === 0) {
          await pool.query(`INSERT INTO md_facility_types (name) VALUES ('Emergency & Critical Care'), ('Clinical Departments'), ('Diagnostic & Support'), ('General Amenities')`);
        }

        const facilities = [
          { name: 'ICU', type: 1 }, { name: 'NICU', type: 1 }, { name: 'PICU', type: 1 }, { name: 'Operation Theater', type: 1 }, { name: 'Emergency / Trauma', type: 1 },
          { name: 'Pharmacy', type: 3 }, { name: 'Laboratory', type: 3 }, { name: 'Radiology', type: 3 }, { name: 'Blood Bank', type: 3 }, { name: 'Ambulance', type: 3 },
          { name: 'Dialysis', type: 2 }, { name: 'Physiotherapy', type: 2 }, { name: 'Outpatient (OPD)', type: 2 }, { name: 'Inpatient (IPD)', type: 2 },
          { name: 'Cafeteria', type: 4 }, { name: 'Parking', type: 4 }, { name: 'WiFi', type: 4 }, { name: 'CCTV Security', type: 4 }
        ];
        for (const f of facilities) {
          await pool.query("INSERT INTO md_hospital_facilities (name, facility_type_id) VALUES (?, ?)", [f.name, f.type]);
        }
      }

      // Populate default specialities if empty
      const [specCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_specialities");
      if (specCheck[0].count === 0) {
        const specs = [
          'General Medicine', 'Pediatrics', 'Obstetrics & Gynecology', 
          'Cardiology', 'Neurology', 'Orthopedics', 'Dermatology', 
          'Ophthalmology', 'ENT', 'Oncology', 'Urology', 'Gastroenterology'
        ];
        for (const name of specs) {
          await pool.query("INSERT INTO md_specialities (name, speciality_type_id) VALUES (?, ?)", [name, 1]);
        }
      }
      
      // Cleanup unwanted types and related data
      const unwantedTypes = ['Pharmacist', 'Doctor', 'Nurse', 'Physiotherapist'];
      for (const typeName of unwantedTypes) {
        const [typeRow]: any = await pool.query("SELECT id FROM md_caregiver_types WHERE name = ?", [typeName]);
        if (typeRow.length > 0) {
          const typeId = typeRow[0].id;
          const [caregivers]: any = await pool.query("SELECT id FROM md_caregivers WHERE caregiver_type_id = ?", [typeId]);
          for (const c of caregivers) {
            await pool.query("DELETE FROM md_caregiver_individual_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_business_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_diagnostic_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_hospital_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_drugstore_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_ambulance_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_mortuary_profiles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_diagnostic_services WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_specialities WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_qualifications WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_availability WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_locations WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregiver_hospital_facilities WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_hospital_associated_doctors WHERE hospital_id = ? OR doctor_id = ?", [c.id, c.id]);
            await pool.query("DELETE FROM md_caregiver_vehicles WHERE caregiver_id = ?", [c.id]);
            await pool.query("DELETE FROM md_caregivers WHERE id = ?", [c.id]);
          }
          await pool.query("DELETE FROM md_caregiver_types WHERE id = ?", [typeId]);
        }
      }

      /* 
      // User requested to never create caregiver categories automatically
      for (const typeName of requiredTypes) {
        const [exists]: any = await pool.query("SELECT id FROM md_caregiver_types WHERE name = ?", [typeName]);
        if (exists.length === 0) {
          await pool.query("INSERT INTO md_caregiver_types (name) VALUES (?)", [typeName]);
        }
      }
      */

      // Populate default qualifications
      const requiredQuals = ['D.Pharm', 'B.Pharm'];
      const unwantedQuals = ['MBBS', 'MD', 'B.Sc Nursing', 'GNM', 'BPT'];
      for (const qualName of unwantedQuals) {
        await pool.query("DELETE FROM md_qualifications WHERE name = ?", [qualName]);
      }
      for (const qualName of requiredQuals) {
        const [exists]: any = await pool.query("SELECT id FROM md_qualifications WHERE name = ?", [qualName]);
        if (exists.length === 0) {
          await pool.query("INSERT INTO md_qualifications (name) VALUES (?)", [qualName]);
        }
      }

      // Merge duplicate legacy 'Radiology' type into 'Radiology & Medical Imaging'
      const [radFull]: any = await pool.query("SELECT id FROM md_diagnostic_types WHERE name = 'Radiology & Medical Imaging' AND is_deleted = 0 LIMIT 1");
      const [radDup]: any = await pool.query("SELECT id FROM md_diagnostic_types WHERE name = 'Radiology' AND is_deleted = 0 LIMIT 1");
      if (radFull.length > 0 && radDup.length > 0) {
        await pool.query("UPDATE md_diagnostic_services SET diagnostic_type_id = ? WHERE diagnostic_type_id = ?", [radFull[0].id, radDup[0].id]);
        await pool.query("UPDATE md_diagnostic_types SET is_deleted = 1, deleted_at = NOW() WHERE id = ?", [radDup[0].id]);
      }

      // Populate default diagnostic types (idempotent; never re-creates soft-deleted types)
      const requiredDiagTypes = [
        { name: 'Pathology', sort: 10 },
        { name: 'Radiology & Medical Imaging', sort: 20 },
        { name: 'Cardiology', sort: 30 },
        { name: 'Neurology', sort: 40 },
        { name: 'Physiological & Organ-Specific Diagnostics', sort: 50 },
        { name: 'Advanced Molecular & Genetic Diagnostics', sort: 60 },
        { name: 'Microbiology & Infection Diagnostics', sort: 70 },
        { name: 'Immunology & Serology', sort: 80 },
        { name: 'Endocrine & Hormonal Diagnostics', sort: 90 },
        { name: 'Gastrointestinal & Liver Diagnostics', sort: 100 },
        { name: 'Renal & Urological Diagnostics', sort: 110 },
        { name: 'Toxicology & Substance Testing', sort: 120 }
      ];
      for (const dt of requiredDiagTypes) {
        const [exists]: any = await pool.query("SELECT id FROM md_diagnostic_types WHERE name = ?", [dt.name]);
        if (exists.length === 0) {
          await pool.query("INSERT INTO md_diagnostic_types (name, sort_order) VALUES (?, ?)", [dt.name, dt.sort]);
        }
      }

      // Populate default diagnostic services grouped under their diagnostic types
      const requiredDiagServices = [
        { type: 'Radiology & Medical Imaging', names: ['MRI Scan', 'CT Scan', 'X-Ray', 'Ultrasound (Sonography)', 'Mammography', 'PET-CT Scan', 'DEXA Bone Densitometry', 'Color Doppler Study', 'CT Angiography', 'MR Angiography', 'Fluoroscopy', 'Hysterosalpingography (HSG)', 'Barium Swallow Study'] },
        { type: 'Pathology', names: ['Blood Test', 'Biopsy', 'Complete Blood Count (CBC)', 'Urine Routine & Microscopy', 'Stool Routine Examination', 'Blood Culture', 'Histopathology', 'Cytology', 'Pap Smear', 'Coagulation Profile (PT/INR/APTT)', 'Bone Marrow Examination', 'ESR & CRP'] },
        { type: 'Cardiology', names: ['ECG', 'Echo', 'Treadmill Stress Test (TMT)', 'Holter Monitoring (24-48 hrs)', 'Ambulatory Blood Pressure Monitoring', 'Echocardiography with Doppler'] },
        { type: 'Neurology', names: ['EEG', 'Nerve Conduction Study (NCS)', 'Electromyography (EMG)', 'Visual Evoked Potential (VEP)', 'Brainstem Auditory Evoked Response (BAER)', 'Polysomnography (Sleep Study)', 'Video EEG Telemetry'] },
        { type: 'Physiological & Organ-Specific Diagnostics', names: ['Pulmonary Function Test (PFT)', 'Spirometry', 'Audiometry', 'Tympanometry', 'Vision & Refraction Test', 'Uroflowmetry'] },
        { type: 'Advanced Molecular & Genetic Diagnostics', names: ['RT-PCR (Viral Panel)', 'Genetic Karyotyping', 'BRCA 1/2 Mutation Analysis', 'NIPT (Non-Invasive Prenatal Testing)', 'Whole Exome Sequencing', 'Tumor Marker Panel', 'Newborn Screening'] },
        { type: 'Microbiology & Infection Diagnostics', names: ['Culture & Sensitivity (Urine/Blood/Wound)', 'Widal Test', 'Dengue NS1 & IgG/IgM', 'Malaria Parasite Detection', 'Tuberculosis GeneXpert (CBNAAT)', 'AFB Smear & Culture', 'HIV 1/2 Screening (Rapid/ELISA)', 'Hepatitis B & C Screening', 'Fungal Culture', 'Mantoux Test'] },
        { type: 'Immunology & Serology', names: ['RA Factor & Anti-CCP', 'ANA Panel', 'Allergy Panel (Specific IgE)', 'Antiphospholipid Antibody Panel', 'HLA Typing', 'Immunoglobulin Profile (IgG/IgA/IgM/IgE)'] },
        { type: 'Endocrine & Hormonal Diagnostics', names: ['Thyroid Profile (T3/T4/TSH)', 'HbA1c', 'Fasting Insulin & HOMA-IR', 'Serum Cortisol (Morning)', 'Fertility Panel (LH/FSH/Prolactin)', 'Testosterone Panel', 'Vitamin D (25-OH)', 'Vitamin B12'] },
        { type: 'Gastrointestinal & Liver Diagnostics', names: ['Liver Function Test (LFT)', 'Upper GI Endoscopy', 'Colonoscopy', 'H. Pylori Urea Breath Test', 'FibroScan (Liver Elastography)', 'Stool Occult Blood', 'ERCP', 'Serum Amylase & Lipase'] },
        { type: 'Renal & Urological Diagnostics', names: ['Kidney Function Test (KFT/RFT)', 'Serum Electrolytes', '24-Hour Urine Protein', 'PSA (Prostate Specific Antigen)', 'Renal Doppler', 'Cystoscopy'] },
        { type: 'Toxicology & Substance Testing', names: ['Drug of Abuse Panel (Urine)', 'Blood Alcohol Level', 'Heavy Metal Screening (Lead/Mercury/Arsenic)', 'Therapeutic Drug Monitoring', 'Nicotine (Cotinine) Test'] }
      ];
      for (const ds of requiredDiagServices) {
        const [type]: any = await pool.query("SELECT id FROM md_diagnostic_types WHERE name = ? AND is_deleted = 0 LIMIT 1", [ds.type]);
        if (type.length > 0) {
          for (const svcName of ds.names) {
            const [exists]: any = await pool.query("SELECT id FROM md_diagnostic_services WHERE name = ?", [svcName]);
            if (exists.length === 0) {
              await pool.query("INSERT INTO md_diagnostic_services (name, diagnostic_type_id) VALUES (?, ?)", [svcName, type[0].id]);
            }
          }
        }
      }
      
      // Populate default SMTP settings if empty
      const [smtpCheck]: any = await pool.query("SELECT COUNT(*) as count FROM md_smtp_settings");
      if (smtpCheck[0].count === 0) {
        await pool.query(`INSERT INTO md_smtp_settings (host, port, username, password, encryption, from_name, from_email) VALUES 
          ('smtp.gmail.com', 587, 'modaaktar@gmail.com', '', 'TLS', 'Mo Daaktar', 'no-reply@modaaktar.com')`);
      }

      // Update default icons for caregiver types if null
      await pool.query("UPDATE md_caregiver_types SET icon = 'Stethoscope' WHERE (name LIKE '%Nurse%' OR name LIKE '%Physio%' OR name LIKE '%Attendant%') AND icon IS NULL");
      await pool.query("UPDATE md_caregiver_types SET icon = 'Hospital' WHERE (name LIKE '%Hospital%' OR name LIKE '%Clinic%') AND icon IS NULL");
      await pool.query("UPDATE md_caregiver_types SET icon = 'Truck' WHERE (name LIKE '%Ambulance%' OR name LIKE '%Mortuary%')");
      await pool.query("UPDATE md_caregiver_types SET icon = 'Microscope' WHERE (name LIKE '%Diagnostic%' OR name LIKE '%Pathology%') AND icon IS NULL");
      await pool.query("UPDATE md_caregiver_types SET icon = 'Pill' WHERE (name LIKE '%Pharmacy%' OR name LIKE '%Drug Store%') AND icon IS NULL");
      await pool.query("UPDATE md_caregiver_types SET icon = 'UserCircle' WHERE (name LIKE '%Individual%' OR name LIKE '%POC%') AND icon IS NULL");

      console.log("Management tables synced successfully");

      // Randomly update locations for beneficiaries and caregivers from pincode database
      try {
        const [beneficiaries]: any = await pool.query("SELECT id FROM md_beneficiaries");
        const [caregivers]: any = await pool.query("SELECT id FROM md_caregivers");
        const [pincodes]: any = await pool.query("SELECT * FROM md_pincodes");

        if (pincodes.length > 0) {
          console.log(`[DB] Randomizing locations and verifying ${beneficiaries.length} beneficiaries and ${caregivers.length} caregivers...`);
          
          const [beneficiaryLocTable]: any = await pool.query("SHOW TABLES LIKE 'md_beneficiary_locations'");
          if (beneficiaryLocTable.length > 0) {
            for (const beneficiary of beneficiaries) {
              // Verify beneficiary
              await pool.query("UPDATE md_beneficiaries SET is_verified = 1, is_active = 1 WHERE id = ?", [beneficiary.id]);

              const [locCheck]: any = await pool.query("SELECT id FROM md_beneficiary_locations WHERE beneficiary_id = ? LIMIT 1", [beneficiary.id]);
              if (locCheck.length === 0) {
                const randomPincode = pincodes[Math.floor(Math.random() * pincodes.length)];
                await pool.query(
                  "INSERT INTO md_beneficiary_locations (beneficiary_id, pincode, city, district, state, address, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?)",
                  [beneficiary.id, randomPincode.pincode, randomPincode.city, randomPincode.district, randomPincode.state, randomPincode.office_name || randomPincode.city, 1]
                );
              }
            }
          }

          for (const caregiver of caregivers) {
            // Verify caregiver
            await pool.query("UPDATE md_caregivers SET is_verified = 1, is_active = 1 WHERE id = ?", [caregiver.id]);

            const [locCheck]: any = await pool.query("SELECT id FROM md_caregiver_locations WHERE caregiver_id = ? LIMIT 1", [caregiver.id]);
            if (locCheck.length === 0) {
              const randomPincode = pincodes[Math.floor(Math.random() * pincodes.length)];
              await pool.query(
                "INSERT INTO md_caregiver_locations (caregiver_id, pincode, address, city, district, state, latitude, longitude, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [caregiver.id, randomPincode.pincode, randomPincode.office_name || randomPincode.city, randomPincode.city, randomPincode.district, randomPincode.state, 20.27 + (Math.random() - 0.5) * 0.1, 85.84 + (Math.random() - 0.5) * 0.1, 0]
              );
            }
          }
          console.log("✅ Location randomization and verification complete");
        }
      } catch (err) {
        console.error("Error randomizing locations:", err);
      }
    } catch (error) {
      console.error("Error syncing management tables:", error);
    }
  };

  // Sync tables on startup if pool ready
  try {
    const pool = getPool();
    if (pool) {
      const [rows]: any = await pool.query("SELECT 1 as connected");
      if (rows.length > 0) {
        console.log("✅ Database Handshake Successful");
        await syncTables();
      }
    }
  } catch (error: any) {
    console.error("❌ Database Connection Failed:", error.message);
  }

  // Generic Entity CRUD Helper for simple tables (id, name, is_active, sort_order)
  const createEntityRoutes = (entityName: string, tableName: string) => {
    app.get(`/api/${entityName}`, async (req, res) => {
      try {
        const pool = getPool();
        const trashed = req.query.trashed === "true";
        const includeInactive = req.query.includeInactive === "true";
        // Trashed/inactive views expose soft-deleted admin data — admin only.
        if ((trashed || includeInactive) && !isAdminRequest(req)) {
          return res.status(401).json({ status: "error", message: "Unauthorized" });
        }
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
        // Order by sort_order first, then name
        const [rows]: any = await pool.query(
          `SELECT * FROM ${tableName} WHERE is_deleted = ?${(!trashed && !includeInactive) ? " AND is_active = 1" : ""} ORDER BY sort_order ASC, name ASC`,
          [trashed ? 1 : 0]
        );
        res.json({ status: "success", data: rows });
      } catch (error: any) {
        res.status(500).json({ status: "error", message: error.message });
      }
    });

    app.post(`/api/${entityName}`, requireAdmin, async (req, res) => {
      const { name, description, icon, bg_image, icon_image, keywords } = req.body;
      console.log(`POST /api/${entityName} - Name: ${name}`);
      try {
        const pool = getPool();
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
        // Get max sort_order
        const [maxRow]: any = await pool.query(`SELECT MAX(sort_order) as maxOrder FROM ${tableName}`);
        const nextOrder = (maxRow[0]?.maxOrder || 0) + 10;
        
        const cols = ["name", "is_active", "sort_order"];
        const params = [name, 1, nextOrder];
        const placeholders = ["?", "?", "?"];
        
        if (description !== undefined) {
          cols.push("description");
          params.push(description);
          placeholders.push("?");
        }
        if (icon !== undefined) {
          cols.push("icon");
          params.push(icon);
          placeholders.push("?");
        }
        if (bg_image !== undefined) {
          cols.push("bg_image");
          params.push(bg_image ? processBase64Image(bg_image) : null);
          placeholders.push("?");
        }
        if (icon_image !== undefined) {
          cols.push("icon_image");
          params.push(icon_image ? processBase64Image(icon_image) : null);
          placeholders.push("?");
        }
        if (keywords !== undefined) {
          cols.push("keywords");
          params.push(keywords);
          placeholders.push("?");
        }
        
        const query = `INSERT INTO ${tableName} (${cols.join(", ")}) VALUES (${placeholders.join(", ")})`;
        const [result]: any = await pool.query(query, params);
        
        console.log(`Successfully created ${entityName} with ID: ${result.insertId}`);
        res.json({ status: "success", id: result.insertId });
      } catch (error: any) {
        console.error(`Error in POST /api/${entityName}:`, error);
        res.status(500).json({ status: "error", message: error.message });
      }
    });

    app.put(`/api/${entityName}/:id`, requireAdmin, async (req, res) => {
      const { id } = req.params;
      const { name, is_active, sort_order, description, icon, bg_image, icon_image, keywords } = req.body;
      try {
        const pool = getPool();
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
        
        let query = `UPDATE ${tableName} SET `;
        const params = [];
        const updates = [];
        
        if (name !== undefined) { updates.push("name = ?"); params.push(name); }
        if (is_active !== undefined) { updates.push("is_active = ?"); params.push(is_active); }
        if (sort_order !== undefined) { updates.push("sort_order = ?"); params.push(sort_order); }
        if (description !== undefined) { updates.push("description = ?"); params.push(description); }
        if (icon !== undefined) { updates.push("icon = ?"); params.push(icon); }
        if (bg_image !== undefined) { updates.push("bg_image = ?"); params.push(bg_image ? processBase64Image(bg_image) : null); }
        if (icon_image !== undefined) { updates.push("icon_image = ?"); params.push(icon_image ? processBase64Image(icon_image) : null); }
        if (keywords !== undefined) { updates.push("keywords = ?"); params.push(keywords); }

        if (updates.length === 0) return res.json({ status: "success", message: "No fields to update" });

        query += updates.join(", ") + " WHERE id = ?";
        params.push(id);

        // Image replacement cleanup: remember the old files, drop them if replaced
        const oldUploads = await snapshotUploadValues(pool, tableName, "id = ?", [id], ["bg_image", "icon_image"]);

        await pool.query(query, params);

        deleteReplacedUploads(oldUploads, [bg_image, icon_image]);

        res.json({ status: "success" });
      } catch (error: any) {
        res.status(500).json({ status: "error", message: error.message });
      }
    });

    app.delete(`/api/${entityName}/:id`, requireAdmin, async (req, res) => {
      const { id } = req.params;
      const force = req.query.force === "true";
      try {
        const pool = getPool();
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
        if (pool) {
          if (force) {
            // Permanent removal: purge attached image files too
            const imgs = await snapshotUploadValues(pool, tableName, "id = ?", [id], ["bg_image", "icon_image"]);
            await pool.query(`DELETE FROM ${tableName} WHERE id = ?`, [id]);
            deleteUploadFiles(...imgs);
          } else {
            await pool.query(`UPDATE ${tableName} SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
          }
        }
        res.json({ status: "success" });
      } catch (error: any) {
        res.status(500).json({ status: "error", message: error.message });
      }
    });

    app.put(`/api/${entityName}/:id/restore`, requireAdmin, async (req, res) => {
      const { id } = req.params;
      try {
        const pool = getPool();
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
        await pool.query(`UPDATE ${tableName} SET is_deleted = 0, deleted_at = NULL WHERE id = ?`, [id]);
        res.json({ status: "success" });
      } catch (error: any) {
        res.status(500).json({ status: "error", message: error.message });
      }
    });

    // Bulk Import endpoint (name-based master data import)
    app.post(`/api/${entityName}/bulk`, requireAdmin, async (req, res) => {
      const { items } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ status: "error", message: "Invalid payload: items (array) is required" });
      }
      try {
        const pool = getPool();
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

        // Only some master tables have a description column
        const [descCol]: any = await pool.query(`SHOW COLUMNS FROM ${tableName} LIKE 'description'`);
        const hasDescription = descCol.length > 0;

        const [maxRow]: any = await pool.query(`SELECT MAX(sort_order) as maxOrder FROM ${tableName}`);
        let currentOrder = (maxRow[0]?.maxOrder || 0);

        const connection = await pool.getConnection();
        await connection.beginTransaction();
        try {
          let inserted = 0;
          for (const entry of items) {
            const name = typeof entry === "string" ? entry : entry?.name;
            const description = typeof entry === "object" && entry !== null ? entry?.description : undefined;
            if (!name || typeof name !== "string" || !name.trim()) continue;
            currentOrder += 10;
            if (hasDescription) {
              await connection.query(
                `INSERT INTO ${tableName} (name, description, is_active, sort_order) VALUES (?, ?, 1, ?)`,
                [name.trim(), description || null, currentOrder]
              );
            } else {
              await connection.query(
                `INSERT INTO ${tableName} (name, is_active, sort_order) VALUES (?, 1, ?)`,
                [name.trim(), currentOrder]
              );
            }
            inserted++;
          }
          await connection.commit();
          res.json({ status: "success", count: inserted });
        } catch (err: any) {
          await connection.rollback();
          throw err;
        } finally {
          connection.release();
        }
      } catch (error: any) {
        res.status(500).json({ status: "error", message: error.message });
      }
    });

    // Bulk Reorder endpoint
    app.post(`/api/${entityName}/reorder`, requireAdmin, async (req, res) => {
      const { orders } = req.body; // Array of {id, sort_order}
      try {
        const pool = getPool();
        if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
        
        const connection = await pool.getConnection();
        try {
          await connection.beginTransaction();
          for (const item of orders) {
            await connection.query(`UPDATE ${tableName} SET sort_order = ? WHERE id = ?`, [item.sort_order, item.id]);
          }
          await connection.commit();
          res.json({ status: "success" });
        } catch (err) {
          await connection.rollback();
          throw err;
        } finally {
          connection.release();
        }
      } catch (error: any) {
        res.status(500).json({ status: "error", message: error.message });
      }
    });
  };

  createEntityRoutes("salutations", "md_salutations");
  createEntityRoutes("blood-groups", "md_blood_groups");
  createEntityRoutes("caregiver-types", "md_caregiver_types");
  createEntityRoutes("qualifications", "md_qualifications");
  createEntityRoutes("diagnostic-types", "md_diagnostic_types");
  createEntityRoutes("speciality-types", "md_speciality_types");
  createEntityRoutes("hospital-facilities", "md_hospital_facilities");


  // Specialities (Relational Table)
  app.get("/api/specialities", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const includeInactive = req.query.includeInactive === "true";
      const trashed = req.query.trashed === "true";
      // Trashed/inactive views expose soft-deleted admin data — admin only.
      if ((trashed || includeInactive) && !isAdminRequest(req)) {
        return res.status(401).json({ status: "error", message: "Unauthorized" });
      }
      const [rows]: any = await pool.query(`
        SELECT s.*, t.name as type_name 
        FROM md_specialities s
        LEFT JOIN md_speciality_types t ON s.speciality_type_id = t.id
        WHERE s.is_deleted = ?
          ${(!trashed && !includeInactive) ? "AND s.is_active = 1 AND (t.id IS NULL OR (t.is_deleted = 0 AND t.is_active = 1))" : ""}
        ORDER BY s.sort_order ASC, s.name ASC
      `, [trashed ? 1 : 0]);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/specialities", requireAdmin, async (req, res) => {
    const { name, type_id, keywords } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [maxRow]: any = await pool.query(`SELECT MAX(sort_order) as maxOrder FROM md_specialities`);
      const nextOrder = (maxRow[0]?.maxOrder || 0) + 10;
      const [result]: any = await pool.query(
        `INSERT INTO md_specialities (name, speciality_type_id, is_active, sort_order, keywords) VALUES (?, ?, 1, ?, ?)`,
        [name, type_id, nextOrder, keywords ?? null]
      );
      res.json({ status: "success", id: result.insertId });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/specialities/bulk", requireAdmin, async (req, res) => {
    const { items, type_id } = req.body;
    if (!Array.isArray(items) || !type_id) {
      return res.status(400).json({ status: "error", message: "Invalid payload: items (array) and type_id are required" });
    }

    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [maxRow]: any = await pool.query(`SELECT MAX(sort_order) as maxOrder FROM md_specialities`);
      let currentOrder = (maxRow[0]?.maxOrder || 0);

      // We'll use a transaction for bulk inserts
      const connection = await pool.getConnection();
      await connection.beginTransaction();

      try {
        for (const name of items) {
          if (!name || typeof name !== 'string') continue;
          currentOrder += 10;
          await connection.query(
            `INSERT INTO md_specialities (name, speciality_type_id, is_active, sort_order) VALUES (?, ?, 1, ?)`,
            [name.trim(), type_id, currentOrder]
          );
        }
        await connection.commit();
        res.json({ status: "success", count: items.length });
      } catch (err: any) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.put("/api/specialities/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { name, type_id, is_active, sort_order, keywords } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      let query = `UPDATE md_specialities SET `;
      const params = [];
      const updates = [];
      
      if (name !== undefined) { updates.push("name = ?"); params.push(name); }
      if (type_id !== undefined) { updates.push("speciality_type_id = ?"); params.push(type_id); }
      if (is_active !== undefined) { updates.push("is_active = ?"); params.push(is_active); }
      if (sort_order !== undefined) { updates.push("sort_order = ?"); params.push(sort_order); }
      if (keywords !== undefined) { updates.push("keywords = ?"); params.push(keywords); }

      if (updates.length === 0) return res.json({ status: "success" });
      query += updates.join(", ") + " WHERE id = ?";
      params.push(id);

      await pool.query(query, params);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/specialities/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query(`DELETE FROM md_specialities WHERE id = ?`, [id]);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/specialities/reorder", requireAdmin, async (req, res) => {
    const { orders } = req.body;
    try {
      const pool = getPool();
      const connection = await pool!.getConnection();
      try {
        await connection.beginTransaction();
        for (const item of orders) {
          await connection.query(`UPDATE md_specialities SET sort_order = ? WHERE id = ?`, [item.sort_order, item.id]);
        }
        await connection.commit();
        res.json({ status: "success" });
      } catch (err) { await connection.rollback(); throw err; } finally { connection.release(); }
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  // Diagnostic Services (Relational Table)
  app.get("/api/diagnostic-services", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const includeInactive = req.query.includeInactive === "true";
      const trashed = req.query.trashed === "true";
      // Trashed/inactive views expose soft-deleted admin data — admin only.
      if ((trashed || includeInactive) && !isAdminRequest(req)) {
        return res.status(401).json({ status: "error", message: "Unauthorized" });
      }
      const [rows]: any = await pool.query(`
        SELECT s.*, t.name as type_name 
        FROM md_diagnostic_services s
        LEFT JOIN md_diagnostic_types t ON s.diagnostic_type_id = t.id
        WHERE s.is_deleted = ?
          ${(!trashed && !includeInactive) ? "AND s.is_active = 1 AND (t.id IS NULL OR (t.is_deleted = 0 AND t.is_active = 1))" : ""}
        ORDER BY s.sort_order ASC, s.name ASC
      `, [trashed ? 1 : 0]);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/diagnostic-services", requireAdmin, async (req, res) => {
    const { name, type_id, keywords } = req.body;
    console.log(`POST /api/diagnostic-services - Name: ${name}, TypeID: ${type_id}`);
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [maxRow]: any = await pool.query(`SELECT MAX(sort_order) as maxOrder FROM md_diagnostic_services`);
      const nextOrder = (maxRow[0]?.maxOrder || 0) + 10;
      const [result]: any = await pool.query(
        `INSERT INTO md_diagnostic_services (name, diagnostic_type_id, is_active, sort_order, keywords) VALUES (?, ?, 1, ?, ?)`,
        [name, type_id, nextOrder, keywords ?? null]
      );
      console.log(`Successfully created diagnostic service with ID: ${result.insertId}`);
      res.json({ status: "success", id: result.insertId });
    } catch (error: any) {
      console.error(`Error in POST /api/diagnostic-services:`, error);
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/diagnostic-services/bulk", requireAdmin, async (req, res) => {
    const { items, type_id } = req.body;
    if (!Array.isArray(items) || !type_id) {
      return res.status(400).json({ status: "error", message: "Invalid payload: items (array) and type_id are required" });
    }

    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [maxRow]: any = await pool.query(`SELECT MAX(sort_order) as maxOrder FROM md_diagnostic_services`);
      let currentOrder = (maxRow[0]?.maxOrder || 0);

      const connection = await pool.getConnection();
      await connection.beginTransaction();

      try {
        for (const name of items) {
          if (!name || typeof name !== 'string') continue;
          currentOrder += 10;
          await connection.query(
            `INSERT INTO md_diagnostic_services (name, diagnostic_type_id, is_active, sort_order) VALUES (?, ?, 1, ?)`,
            [name.trim(), type_id, currentOrder]
          );
        }
        await connection.commit();
        res.json({ status: "success", count: items.length });
      } catch (err: any) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.put("/api/diagnostic-services/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { name, type_id, is_active, sort_order, keywords } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      let query = `UPDATE md_diagnostic_services SET `;
      const params = [];
      const updates = [];
      
      if (name !== undefined) { updates.push("name = ?"); params.push(name); }
      if (type_id !== undefined) { updates.push("diagnostic_type_id = ?"); params.push(type_id); }
      if (is_active !== undefined) { updates.push("is_active = ?"); params.push(is_active); }
      if (sort_order !== undefined) { updates.push("sort_order = ?"); params.push(sort_order); }
      if (keywords !== undefined) { updates.push("keywords = ?"); params.push(keywords); }
      
      if (updates.length === 0) return res.json({ status: "success" });
      query += updates.join(", ") + " WHERE id = ?";
      params.push(id);
      
      await pool.query(query, params);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/diagnostic-services/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query(`DELETE FROM md_diagnostic_services WHERE id = ?`, [id]);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Reorder for services
  app.post("/api/diagnostic-services/reorder", requireAdmin, async (req, res) => {
    const { orders } = req.body;
    try {
      const pool = getPool();
      const connection = await pool!.getConnection();
      try {
        await connection.beginTransaction();
        for (const item of orders) {
          await connection.query(`UPDATE md_diagnostic_services SET sort_order = ? WHERE id = ?`, [item.sort_order, item.id]);
        }
        await connection.commit();
        res.json({ status: "success" });
      } catch (err) { await connection.rollback(); throw err; }
      finally { connection.release(); }
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  // Beneficiaries CRUD
  app.get("/api/beneficiaries", requireAdmin, async (req, res) => {
    const showTrashed = req.query.trashed === 'true';
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(`
        SELECT b.*, s.name as salutation_name, bg.name as blood_group_name 
        FROM md_beneficiaries b
        LEFT JOIN md_salutations s ON b.salutation_id = s.id
        LEFT JOIN md_blood_groups bg ON b.blood_group_id = bg.id
        WHERE b.is_deleted = ?
        ORDER BY b.id DESC
      `, [showTrashed ? 1 : 0]);
      res.json({ status: "success", data: rows.map(stripSensitive) });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/beneficiaries/mobile/:mobile", requireAdmin, async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT * FROM md_beneficiaries WHERE mobile = ?", [req.params.mobile]);
      if (rows.length > 0) {
        res.json({ status: "success", data: stripSensitive(rows[0]) });
      } else {
        res.status(404).json({ status: "error", message: "Beneficiary not found" });
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // --- BENEFICIARY VERIFICATION ---
  app.put("/api/beneficiaries/:id/verify", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { is_verified } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_beneficiaries SET is_verified = ? WHERE id = ?", [is_verified, id]);
      
      try {
        const [rows]: any = await pool.query("SELECT first_name, last_name FROM md_beneficiaries WHERE id = ?", [id]);
        const name = `${rows[0]?.first_name || ''} ${rows[0]?.last_name || ''}`.trim() || id;
        const status = is_verified ? 'Verified' : 'Unverified';
        
        // Admin Notification
        await pool.query(
          "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
          ['Beneficiary Verification', `Beneficiary '${name}' state changed to: ${status}`, 'info', 'admin']
        );

        // User Notification
        await pool.query(
          "INSERT INTO md_notifications (title, message, type, target_type, user_id, created_at) VALUES (?, ?, ?, ?, ?, NOW())",
          ['Registration Verified', `Your identity has been ${status.toLowerCase()} by our administration.`, is_verified ? 'info' : 'alert', 'individual', id]
        );
      } catch (e) {}

      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/beneficiaries/:id", requireSelfOrAdmin, async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT * FROM md_beneficiaries WHERE id = ?", [req.params.id]);
      if (rows.length > 0) {
        res.json({ status: "success", data: stripSensitive(rows[0]) });
      } else {
        res.status(404).json({ status: "error", message: "Beneficiary not found" });
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  const EMAIL_TEMPLATE_DEFAULTS: Record<string, { name: string; subject: string; body: string; description: string }> = {
    welcome_mail: {
      name: 'Beneficiary Welcome Mail',
      subject: 'Welcome to [OrgName] - Let\'s get started!',
      body: 'Hi {{name}},\n\nWelcome to [OrgName]. Your patient/beneficiary account has been created successfully.\n\nYou can now sign in with your mobile number via OTP and book verified doctors, clinics, and diagnostic services near you.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new beneficiaries upon website registration.'
    },
    caregiver_welcome_mail: {
      name: 'Caregiver Registration Mail',
      subject: 'Welcome to [OrgName] - Registration Received!',
      body: 'Hello {{name}},\n\nThank you for registering as a {{type}} on [OrgName]. Our team is reviewing your profile and documents.\n\nOnce verified, your profile will be visible to patients in your area. You can sign in anytime using your registered mobile number via OTP.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new caregivers/facilities upon website registration.'
    },
    verified_mail: {
      name: 'Caregiver Verified Mail',
      subject: 'Profile Verified - [OrgName]',
      body: 'Hello {{name}},\n\nYour profile has been successfully verified by our administration team. You are now a trusted provider in our network.\n\nKeep providing excellent care!\n\nBest,\n[OrgName] Verification Team',
      description: 'Sent when a caregiver is approved by admin.'
    },
    booking_confirmation: {
      name: 'Booking Confirmation',
      subject: 'Appointment Confirmed - [OrgName]',
      body: 'Hi {{name}},\n\nYour appointment with {{provider}} on {{date}} ({{slot}}) is confirmed.\n\nThank you for choosing [OrgName].\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to patients when an appointment booking is confirmed.'
    },
    password_reset: {
      name: 'Password Reset',
      subject: 'Reset Your Password',
      body: 'Hello {{name}},\n\nYou requested a password reset. Click the link below to set a new password:\n\n{{reset_link}}\n\nIf you didn\'t request this, please ignore this email.',
      description: 'Standard security mail for password recovery.'
    },
    staff_invitation: {
      name: 'Staff Invitation',
      subject: 'You have been added to [OrgName] - Admin Panel',
      body: 'Hello {{name}},\n\nAn account has been created for you on the [OrgName] admin panel.\n\nRole: {{role}}\nEmail: {{email}}\nTemporary password: {{password}}\n\nPlease sign in and change your password from your staff profile.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to new staff members when an admin creates their account.'
    },
    staff_password_reset: {
      name: 'Staff Password Reset',
      subject: 'Your Admin Panel Password Was Reset',
      body: 'Hello {{name}},\n\nYour admin panel password has been reset by an administrator.\n\nEmail: {{email}}\nTemporary password: {{password}}\n\nIf you did not expect this, contact your administrator immediately.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to staff when an admin resets their password.'
    },
    staff_role_updated: {
      name: 'Staff Role Updated',
      subject: 'Your Role Has Been Updated - [OrgName]',
      body: 'Hello {{name}},\n\nYour role on the [OrgName] admin panel has been updated to: {{role}}.\n\nYour access has changed accordingly. Sign in to review your new permissions.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to staff when their role or permissions change.'
    },
    staff_deactivated: {
      name: 'Staff Deactivated',
      subject: 'Your Admin Panel Access Has Been Deactivated',
      body: 'Hello {{name}},\n\nYour access to the [OrgName] admin panel has been deactivated by an administrator.\n\nIf you believe this is a mistake, please contact your administrator.\n\nRegards,\nTeam [OrgName]',
      description: 'Sent to staff when their account is deactivated.'
    }
  };

  async function sendTemplatedEmail(
    pool: any,
    templateKey: string,
    recipientEmail: string | null | undefined,
    vars: Record<string, string> = {}
  ): Promise<boolean> {
    const to = String(recipientEmail || '').trim();
    if (!to) return false;
    try {
      const [smtpRows]: any = await pool.query("SELECT * FROM md_smtp_settings LIMIT 1");
      const smtp = smtpRows?.[0];
      if (!smtp?.host || !smtp?.username) return false;

      const [orgRows]: any = await pool.query("SELECT org_name FROM md_org_settings LIMIT 1");
      const orgName = orgRows?.[0]?.org_name || 'MoDaaktar';

      const [tplRows]: any = await pool.query(
        "SELECT subject, body_html FROM md_email_templates WHERE template_key = ? AND is_active = 1 LIMIT 1",
        [templateKey]
      );
      const def = EMAIL_TEMPLATE_DEFAULTS[templateKey] || EMAIL_TEMPLATE_DEFAULTS.welcome_mail;
      let subject = String(tplRows?.[0]?.subject || def?.subject || 'Welcome');
      let body = String(tplRows?.[0]?.body_html || def?.body || '');

      const allVars: Record<string, string> = {
        OrgName: orgName,
        org: orgName,
        ...vars,
      };
      for (const [k, v] of Object.entries(allVars)) {
        const safeVal = String(v ?? '');
        subject = subject.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), safeVal).replace(new RegExp(`\\[${k}\\]`, 'g'), safeVal);
        body = body.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), safeVal).replace(new RegExp(`\\[${k}\\]`, 'g'), safeVal);
      }

      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: Number(smtp.port) || 587,
        secure: Number(smtp.port) === 465 || smtp.encryption === 'SSL',
        auth: { user: smtp.username, pass: smtp.password },
      });

      await transporter.sendMail({
        from: smtp.from_email ? `"${smtp.from_name || orgName}" <${smtp.from_email}>` : smtp.username,
        to,
        subject,
        html: body.replace(/\n/g, '<br/>'),
      });
      return true;
    } catch (err) {
      console.warn(`[Email] Failed to send ${templateKey} to ${to}:`, err);
      return false;
    }
  }

  app.post("/api/beneficiaries", rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }), async (req, res) => {
    let { 
      salutation_id, first_name, last_name, gender, mobile, whatsapp, email, 
      dob, blood_group_id, pincode, address, city, district, state, 
      profile_photo, is_active, source 
    } = req.body;
    try {
      if (profile_photo) profile_photo = processBase64Image(profile_photo);
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      // Handle empty numeric fields
      const sid = salutation_id === "" || salutation_id === null ? null : salutation_id;
      const bgid = blood_group_id === "" || blood_group_id === null ? null : blood_group_id;

      const [result]: any = await pool.query(
        `INSERT INTO md_beneficiaries 
        (salutation_id, first_name, last_name, gender, mobile, whatsapp, email, dob, blood_group_id, pincode, address, city, district, state, profile_photo, is_mobile_verified, is_active) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`, 
        [sid, first_name, last_name, gender, mobile, whatsapp || null, email, dob, bgid, pincode, address, city, district, state, profile_photo, is_active ?? 1]
      );
      
      try {
        const [orgRows]: any = await pool.query("SELECT org_name FROM md_org_settings LIMIT 1");
        const orgName = orgRows[0]?.org_name || 'Our Healthcare Network';
        
        // Admin Notification
        await pool.query(
          "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
          ['New Beneficiary', `A beneficiary named '${first_name} ${last_name}' registered.`, 'info', 'admin']
        );

        // User Welcome Notification
        await pool.query(
          "INSERT INTO md_notifications (title, message, type, target_type, user_id, created_at) VALUES (?, ?, ?, ?, ?, NOW())",
          ['Welcome!', `Hi ${first_name}, welcome to ${orgName}. Your healthcare journey starts here.`, 'info', 'individual', result.insertId]
        );
      } catch (e) {
        console.error("Failed to insert notification", e);
      }

      if (source === 'website' && email) {
        void sendTemplatedEmail(pool, 'welcome_mail', email, {
          name: `${first_name || ''} ${last_name || ''}`.trim() || 'User',
        });
      }

      res.json({ status: "success", id: result.insertId });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.put("/api/beneficiaries/:id", requireSelfOrAdmin, async (req, res) => {
    const { id } = req.params;
    const body = req.body;
    if (body.profile_photo) body.profile_photo = processBase64Image(body.profile_photo);
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      const fields = [];
      const values = [];
      
      const allowedFields = [
        'salutation_id', 'first_name', 'last_name', 'gender', 'mobile', 'whatsapp', 'email', 
        'dob', 'blood_group_id', 'pincode', 'address', 'city', 'district', 'state',
        'profile_photo', 'is_active', 'is_mobile_verified'
      ];
      // SECURITY: verification/activation flags and the login mobile number
      // are admin-managed — a self-editing user cannot change them.
      if (!isAdminRequest(req)) {
        for (const privileged of ['is_active', 'is_mobile_verified', 'mobile'] as const) {
          const idx = allowedFields.indexOf(privileged);
          if (idx !== -1) allowedFields.splice(idx, 1);
        }
      }

      const numericFields = ['salutation_id', 'blood_group_id', 'is_active', 'is_mobile_verified'];

      for (const field of allowedFields) {
        if (body[field] !== undefined) {
          fields.push(`${field} = ?`);
          let val = body[field];
          if (numericFields.includes(field) && (val === "" || val === null)) {
            val = null;
          }
          values.push(val);
        }
      }

      if (fields.length === 0) return res.json({ status: "success", message: "No fields to update" });

      // Remember the current photo so a replaced/removed one can be purged
      const oldUploads = await snapshotUploadValues(pool, "md_beneficiaries", "id = ?", [id], ["profile_photo"]);
      // Notify Admin if verified user changes profile
      try {
        const [existingRows]: any = await pool.query("SELECT is_verified, first_name, last_name FROM md_beneficiaries WHERE id = ?", [id]);
        if (existingRows.length > 0 && existingRows[0].is_verified) {
          const name = `${existingRows[0].first_name} ${existingRows[0].last_name}`;
          await pool.query(
            "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
            ['Verified Profile Updated', `Beneficiary '${name}' (Verified) has updated their profile details.`, 'info', 'admin']
          );
        }
      } catch (e) {}

      fields.push("updated_at = NOW()");
      values.push(id);

      await pool.query(
        `UPDATE md_beneficiaries SET ${fields.join(", ")} WHERE id = ?`,
        values
      );

      // Purge the previous photo if it was replaced or removed
      deleteReplacedUploads(oldUploads, [body.profile_photo]);

      res.json({ status: "success", message: "Profile updated" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/beneficiaries/:id", requireSelfOrAdmin, async (req, res) => {
    const { id } = req.params;
    console.log(`[API] SOFT DELETE request received for beneficiary id: ${id}`);
    try {
      const pool = getPool();
      if (!pool) {
        console.error("[API] Database pool not available for soft delete");
        return res.status(500).json({ status: "error", message: "Database not configured" });
      }
      
      const query = `UPDATE md_beneficiaries SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`;
      console.log(`[API] Executing query: ${query} with id: ${id}`);
      
      const [result]: any = await pool.query(query, [id]);
      console.log(`[API] Query result for id ${id}:`, result);
      
      if (result.affectedRows > 0) {
        res.json({ status: "success", message: "Beneficiary moved to trash" });
      } else {
        console.warn(`[API] No beneficiary found with id ${id} to soft delete`);
        res.status(404).json({ status: "error", message: "No such record found" });
      }
    } catch (error: any) {
      console.error(`[API] Soft delete beneficiary error for id ${id}:`, error);
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/beneficiaries/:id/restore", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [result]: any = await pool.query(`UPDATE md_beneficiaries SET is_deleted = 0, deleted_at = NULL WHERE id = ?`, [id]);
      if (result.affectedRows > 0) {
        res.json({ status: "success", message: "Beneficiary record restored" });
      } else {
        res.status(404).json({ status: "error", message: "Record not found" });
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/beneficiaries/:id/permanent", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      // Here usually we check if the user is a superadmin. Assuming admin panel sends a token that implies admin status.
      const imgs = await snapshotUploadValues(pool, "md_beneficiaries", "id = ?", [id], ["profile_photo"]);
      const [result]: any = await pool.query(`DELETE FROM md_beneficiaries WHERE id = ?`, [id]);
      if (result.affectedRows > 0) {
        deleteUploadFiles(...imgs);
        res.json({ status: "success", message: "Beneficiary record permanently purged" });
      } else {
        res.status(404).json({ status: "error", message: "Record not found" });
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // --- CAREGIVERS MODULE ---

  app.get("/api/hospital-facilities", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows] = await pool.query("SELECT * FROM md_hospital_facilities ORDER BY sort_order ASC, name ASC");
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/facility-types", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows] = await pool.query("SELECT * FROM md_facility_types WHERE is_deleted = 0 ORDER BY sort_order ASC, name ASC");
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/associatable-doctors", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      // Only Individual Caregivers whose profession is Doctor are associatable to hospitals
      const [rows] = await pool.query(`
        SELECT
          c.id,
          sal.name as salutation_name,
          ip.first_name,
          ip.last_name,
          ip.profile_photo,
          ip.profession,
          ct.name as type_name,
          GROUP_CONCAT(DISTINCT s.name SEPARATOR ', ') AS specializations
        FROM md_caregivers c
        JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
        JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
        LEFT JOIN md_salutations sal ON ip.salutation_id = sal.id
        LEFT JOIN md_caregiver_specialities cs ON cs.caregiver_id = c.id
        LEFT JOIN md_specialities s ON cs.speciality_id = s.id
        WHERE ct.name = 'Individual Caregiver'
          AND c.is_active = 1
          AND c.is_deleted = 0
          AND LOWER(TRIM(COALESCE(ip.profession, ''))) = 'doctor'
        GROUP BY c.id, sal.name, ip.first_name, ip.last_name, ip.profile_photo, ip.profession, ct.name
        ORDER BY ip.first_name ASC
      `);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });
  
  // Shared helpers for public directory responses
  const parseJsonOrCsv = (raw: any): any[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return [];
  };

  // Tolerant time-slot parsing: JSON array of {start,end} objects, JSON array of
  // "09:00-18:00" strings, a single plain "09:00-18:00" string, or CSV of slots.
  const parseTimeSlotsTolerant = (raw: any): any[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string') return [];
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch { /* fall through */ }
    }
    return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  };

  // Human-readable schedule classification for cards; never exposes times
  // ("24/7", "Weekdays", "Only Weekends", "Weekly Once", "Weekly N Days").
  const buildAvailabilitySummary = (avails: any[]): string => {
    if (avails.some((a: any) => a.is_24_7)) return '24/7';
    const daySet = new Set(
      avails.flatMap((a: any) => parseJsonOrCsv(a.weekdays).map((d: any) => String(d).trim().slice(0, 3).toLowerCase()).filter(Boolean))
    );
    const n = daySet.size;
    if (n === 0) return 'By Appointment';
    const has = (d: string) => daySet.has(d);
    const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri'];
    if (n === 5 && weekdays.every(has)) return 'Weekdays';
    if (n === 2 && has('sat') && has('sun')) return 'Only Weekends';
    if (n === 1) return 'Weekly Once';
    if (n === 7) return 'Open All Week';
    return `Weekly ${n} Days`;
  };

  // Map of caregiver_id -> avg rating / count (admin-approved ratings only)
  const buildRatingMap = async (pool: any): Promise<Map<number, { avg_rating: number; rating_count: number }>> => {
    const [ratingRows]: any = await pool.query(
      "SELECT caregiver_id, ROUND(AVG(rating), 1) as avg_rating, COUNT(*) as rating_count FROM md_caregiver_ratings WHERE is_approved = 1 GROUP BY caregiver_id"
    );
    const ratingMap = new Map<number, { avg_rating: number; rating_count: number }>();
    ratingRows.forEach((rr: any) => {
      ratingMap.set(Number(rr.caregiver_id), {
        avg_rating: Number(rr.avg_rating || 0),
        rating_count: Number(rr.rating_count || 0)
      });
    });
    return ratingMap;
  };

  // Map of caregiver_id -> availability rows
  const buildAvailabilityMap = async (pool: any): Promise<Map<number, any[]>> => {
    const [availRows]: any = await pool.query(
      "SELECT caregiver_id, weekdays, time_slots, is_24_7 FROM md_caregiver_availability"
    );
    const availMap = new Map<number, any[]>();
    availRows.forEach((ar: any) => {
      const cid = Number(ar.caregiver_id);
      if (!availMap.has(cid)) availMap.set(cid, []);
      availMap.get(cid)!.push(ar);
    });
    return availMap;
  };

  // List Caregivers
  app.get("/api/caregivers", async (req, res) => {
    const { pincode, city, district, address, lat, lng, trashed, includeInactive, dist_lat, dist_lng } = req.query;
    // Distance coordinates: dist_lat/dist_lng (the user's CURRENT location)
    // override lat/lng (the browsed area) for the distance_km calculation only.
    const dLat = parseFloat(((dist_lat ?? lat) as string) || '');
    const dLng = parseFloat(((dist_lng ?? lng) as string) || '');
    const hasDist = Number.isFinite(dLat) && Number.isFinite(dLng);
    const showTrashed = trashed === 'true';
    const allowInactive = includeInactive === 'true';
    // SECURITY: trashed/inactive views expose soft-deleted/deactivated
    // providers with contact details — admin only.
    if ((showTrashed || allowInactive) && !isAdminRequest(req)) {
      return res.status(401).json({ status: "error", message: "Unauthorized" });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      let query = `
        SELECT 
          c.*, 
          ct.name as type_name, ct.icon as type_icon,
          ip.first_name, ip.last_name, ip.email as individual_email, ip.whatsapp, ip.profile_photo, ip.profession, ip.experience_years,
          sal.name as salutation_name,
          bp.business_name, bp.email as business_email, bp.logo as business_logo,
          dp.business_name as diagnostic_business_name, dp.banner_photo as diagnostic_banner,
          hp.business_name as hospital_business_name, hp.banner_photo as hospital_banner,
          dsp.business_name as drugstore_business_name, dsp.banner_photo as drugstore_banner,
          ap.business_name as ambulance_business_name, ap.banner_photo as ambulance_banner,
          mp.business_name as mortuary_business_name, mp.banner_photo as mortuary_banner,
          (SELECT GROUP_CONCAT(DISTINCT s2.name SEPARATOR ', ') FROM md_caregiver_specialities cs2 JOIN md_specialities s2 ON cs2.speciality_id = s2.id WHERE cs2.caregiver_id = c.id) AS specializations,
          (SELECT GROUP_CONCAT(DISTINCT ds2.name SEPARATOR ', ') FROM md_caregiver_diagnostic_services cds2 JOIN md_diagnostic_services ds2 ON cds2.diagnostic_service_id = ds2.id WHERE cds2.caregiver_id = c.id) AS services,
          (SELECT COUNT(*) FROM md_caregiver_locations clc WHERE clc.caregiver_id = c.id) AS location_count
          ${hasDist ? `, MIN(6371 * acos(
            cos(radians(${dLat})) * cos(radians(IFNULL(cl.latitude, ${dLat}))) * 
            cos(radians(IFNULL(cl.longitude, ${dLng})) - radians(${dLng})) + 
            sin(radians(${dLat})) * sin(radians(IFNULL(cl.latitude, ${dLat})))
          )) AS distance_km` : ''}
        FROM md_caregivers c
        JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
        LEFT JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
        LEFT JOIN md_salutations sal ON ip.salutation_id = sal.id
        LEFT JOIN md_caregiver_business_profiles bp ON c.id = bp.caregiver_id
        LEFT JOIN md_caregiver_diagnostic_profiles dp ON c.id = dp.caregiver_id
        LEFT JOIN md_caregiver_hospital_profiles hp ON c.id = hp.caregiver_id
        LEFT JOIN md_caregiver_drugstore_profiles dsp ON c.id = dsp.caregiver_id
        LEFT JOIN md_caregiver_ambulance_profiles ap ON c.id = ap.caregiver_id
        LEFT JOIN md_caregiver_mortuary_profiles mp ON c.id = mp.caregiver_id
      `;
      
      const params: any[] = [showTrashed ? 1 : 0];
      const conditions = ["c.is_deleted = ?"];
      if (!showTrashed && !allowInactive) {
        conditions.push("c.is_active = 1");
        conditions.push("ct.is_active = 1");
        conditions.push("ct.is_deleted = 0");
      }

      if (hasDist || (lat && lng)) {
        query += ` LEFT JOIN md_caregiver_locations cl ON c.id = cl.caregiver_id `;
      }
      if (!(lat && lng)) {
        if (pincode) {
           conditions.push("cl.pincode = ?");
           params.push(pincode);
        } else if (city) {
           conditions.push("LOWER(cl.city) = LOWER(?)");
           params.push(city);
        } else if (district) {
           conditions.push("LOWER(cl.district) = LOWER(?)");
           params.push(district);
        } else if (address) {
           conditions.push("cl.address LIKE ?");
           params.push(`%${address}%`);
        }
        if ((pincode || city || district || address) && !hasDist) {
          query += ` JOIN md_caregiver_locations cl ON c.id = cl.caregiver_id `;
        }
      }
      
      if (conditions.length > 0) {
        query += ` WHERE ${conditions.join(" AND ")} `;
      }

      query += ` GROUP BY c.id `;
      if (lat && lng) {
        query += ` ORDER BY distance_km ASC, c.created_at DESC `;
      } else {
        query += ` ORDER BY c.created_at DESC `;
      }
      
      const [rows]: any = await pool.query(query, params);
      const ratingMap = await buildRatingMap(pool);
      const availMap = await buildAvailabilityMap(pool);

      const formatted = rows.map((r: any) => {
        const clean = stripSensitive(r);
        const ratings = ratingMap.get(Number(r.id)) || { avg_rating: 0, rating_count: 0 };
        const avails = availMap.get(Number(r.id)) || [];
        const availability_summary = buildAvailabilitySummary(avails);
        return {
          ...clean,
          avg_rating: ratings.avg_rating,
          rating_count: ratings.rating_count,
          availability_summary,
          schedules: avails,
          display_name: r.hospital_business_name || r.drugstore_business_name || r.ambulance_business_name || r.mortuary_business_name || r.diagnostic_business_name || r.business_name || `${r.salutation_name || ''} ${r.first_name || ''} ${r.last_name || ''}`.trim(),
          display_email: r.business_email || r.individual_email,
          // Separate picture slots: businesses showcase their banner,
          // individuals their profile photo.
          display_photo: r.profile_photo,
          display_banner: r.hospital_banner || r.drugstore_banner || r.ambulance_banner || r.mortuary_banner || r.diagnostic_banner || r.business_logo,
          display_image: r.profile_photo || r.business_logo || r.hospital_banner || r.drugstore_banner || r.ambulance_banner || r.mortuary_banner || r.diagnostic_banner
        };
      });

      // Optional pagination (used by directory screens; default returns all)
      const limit = parseInt(String((req.query as any).limit || ''), 10);
      const offset = parseInt(String((req.query as any).offset || ''), 10);
      const paged = Number.isFinite(limit) && limit > 0
        ? formatted.slice(Number.isFinite(offset) && offset > 0 ? offset : 0, (Number.isFinite(offset) && offset > 0 ? offset : 0) + limit)
        : formatted;

      res.json({ status: "success", data: paged, total: formatted.length });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/beneficiary/categories-near-me", async (req, res) => {
    const { pincode, city, district, lat, lng } = req.query;

    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      if (!pincode && !city && !district && !(lat && lng)) {
        const [rows]: any = await pool.query(`
          SELECT 
            ct.id, 
            ct.name, 
            ct.icon,
            ct.bg_image,
            ct.icon_image,
            COUNT(DISTINCT c.id) as nearby_count,
            COUNT(DISTINCT c.id) as total_count
          FROM md_caregiver_types ct
          LEFT JOIN md_caregivers c ON ct.id = c.caregiver_type_id AND c.is_active = 1 AND c.is_deleted = 0
          WHERE ct.is_active = 1 AND ct.is_deleted = 0
          GROUP BY ct.id
          ORDER BY ct.sort_order ASC, ct.name ASC
        `);
        return res.json({ status: "success", data: rows });
      }

      if (lat && lng) {
        const latNum = parseFloat(lat as string);
        const lngNum = parseFloat(lng as string);
        const [rows]: any = await pool.query(`
          SELECT 
            ct.id, 
            ct.name, 
            ct.icon,
            ct.bg_image,
            ct.icon_image,
            COUNT(DISTINCT CASE WHEN cl.latitude IS NOT NULL AND cl.longitude IS NOT NULL AND (6371 * acos(
              LEAST(1, GREATEST(-1, cos(radians(?)) * cos(radians(cl.latitude)) *
              cos(radians(cl.longitude) - radians(?)) +
              sin(radians(?)) * sin(radians(cl.latitude))))
            )) <= 50 THEN c.id END) as nearby_count,
            COUNT(DISTINCT c.id) as total_count
          FROM md_caregiver_types ct
          LEFT JOIN md_caregivers c ON ct.id = c.caregiver_type_id AND c.is_active = 1 AND c.is_deleted = 0
          LEFT JOIN md_caregiver_locations cl ON c.id = cl.caregiver_id
          WHERE ct.is_active = 1 AND ct.is_deleted = 0
          GROUP BY ct.id
          ORDER BY ct.sort_order ASC, ct.name ASC
        `, [latNum, lngNum, latNum]);
        return res.json({ status: "success", data: rows });
      }

      let locationCondition = "cl.pincode = ?";
      let param = pincode;
      if (city) {
        locationCondition = "LOWER(cl.city) = LOWER(?)";
        param = city;
      } else if (district) {
        locationCondition = "LOWER(cl.district) = LOWER(?)";
        param = district;
      }

      const [rows]: any = await pool.query(`
        SELECT 
          ct.id, 
          ct.name, 
          ct.icon,
          ct.bg_image,
          ct.icon_image,
          COUNT(DISTINCT CASE WHEN ${locationCondition} THEN c.id END) as nearby_count,
          COUNT(DISTINCT c.id) as total_count
        FROM md_caregiver_types ct
        LEFT JOIN md_caregivers c ON ct.id = c.caregiver_type_id AND c.is_active = 1 AND c.is_deleted = 0
        LEFT JOIN md_caregiver_locations cl ON c.id = cl.caregiver_id
        WHERE ct.is_active = 1 AND ct.is_deleted = 0
        GROUP BY ct.id
        ORDER BY ct.sort_order ASC, ct.name ASC
      `, [param]);

      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Caregiver Star Ratings & Reviews
  // Eligibility: a beneficiary may rate a caregiver only after contacting them —
  // a confirmed booking or a logged phone call / WhatsApp booking event.
  const hasContactedCaregiver = async (pool: any, caregiverId: any, beneficiaryId: any): Promise<boolean> => {
    const [bookings]: any = await pool.query(
      "SELECT COUNT(*) AS n FROM md_bookings WHERE caregiver_id = ? AND beneficiary_id = ? AND status = 'confirmed'",
      [caregiverId, beneficiaryId]
    );
    if (Number(bookings[0]?.n) > 0) return true;
    const [events]: any = await pool.query(
      "SELECT COUNT(*) AS n FROM md_caregiver_contact_events WHERE caregiver_id = ? AND beneficiary_id = ? AND event_type IN ('phone_call', 'whatsapp_chat', 'whatsapp_booking')",
      [caregiverId, beneficiaryId]
    );
    return Number(events[0]?.n) > 0;
  };

  // A caregiver must never be able to rate their own profile. Ownership is
  // detected by matching mobile numbers between the beneficiary and the
  // caregiver account (accounts are mobile-keyed in this system).
  const isOwnProfile = async (pool: any, caregiverId: any, beneficiaryId: any): Promise<boolean> => {
    try {
      const digits = (v: any) => String(v || '').replace(/\D/g, '').slice(-10);
      const [rows]: any = await pool.query(
        `SELECT
           (SELECT mobile FROM md_beneficiaries WHERE id = ?) AS ben_mobile,
           (SELECT mobile FROM md_caregivers WHERE id = ?) AS cg_mobile`,
        [beneficiaryId, caregiverId]
      );
      const ben = digits(rows[0]?.ben_mobile);
      const cg = digits(rows[0]?.cg_mobile);
      return Boolean(ben && cg && ben === cg);
    } catch {
      return false;
    }
  };

  app.get("/api/caregivers/:id/ratings", async (req, res) => {
    const { id } = req.params;
    const { beneficiary_id } = req.query;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      // Only admin-approved ratings are public
      const [summaryRows]: any = await pool.query(
        "SELECT ROUND(AVG(rating), 1) as avg_rating, COUNT(*) as total_ratings FROM md_caregiver_ratings WHERE caregiver_id = ? AND is_approved = 1",
        [id]
      );
      const [reviews]: any = await pool.query(
        `SELECT r.id, r.rating, r.review, r.updated_at, r.beneficiary_id, r.is_approved,
                CONCAT(COALESCE(b.first_name, ''), ' ', COALESCE(b.last_name, '')) as beneficiary_name
         FROM md_caregiver_ratings r
         LEFT JOIN md_beneficiaries b ON r.beneficiary_id = b.id
         WHERE r.caregiver_id = ? AND r.is_approved = 1
         ORDER BY r.updated_at DESC
         LIMIT 25`,
        [id]
      );
      let userRating: any = null;
      let canRate = false;
      let isSelf = false;
      if (beneficiary_id) {
        const [own]: any = await pool.query(
          "SELECT rating, review, is_approved FROM md_caregiver_ratings WHERE caregiver_id = ? AND beneficiary_id = ?",
          [id, beneficiary_id]
        );
        if (own.length > 0) userRating = { rating: own[0].rating, review: own[0].review, is_approved: Number(own[0].is_approved) === 1 };
        const contacted = await hasContactedCaregiver(pool, id, beneficiary_id);
        isSelf = await isOwnProfile(pool, id, beneficiary_id);
        canRate = contacted && !isSelf;
      }

      res.json({
        status: "success",
        data: {
          avg_rating: Number(summaryRows[0]?.avg_rating || 0),
          total_ratings: Number(summaryRows[0]?.total_ratings || 0),
          user_rating: userRating,
          can_rate: canRate,
          is_self: isSelf,
          reviews
        }
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/caregivers/:id/ratings", async (req, res) => {
    const { id } = req.params;
    const { beneficiary_id, rating, review } = req.body;
    const numericRating = Number(rating);
    if (!beneficiary_id || !numericRating || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ status: "error", message: "Beneficiary ID and a 1–5 star rating are required." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      // Only beneficiaries who already called / WhatsApp'd / booked this caregiver may rate
      const eligible = await hasContactedCaregiver(pool, id, beneficiary_id);
      if (!eligible) {
        return res.status(403).json({
          status: "error",
          eligible: false,
          message: "Only users who have called or booked this caregiver can give a rating."
        });
      }

      // Caregivers can never rate their own profile
      if (await isOwnProfile(pool, id, beneficiary_id)) {
        return res.status(403).json({
          status: "error",
          eligible: false,
          message: "You cannot rate your own profile."
        });
      }

      // New / edited ratings always go back to the admin approval queue
      await pool.query(
        `INSERT INTO md_caregiver_ratings (caregiver_id, beneficiary_id, rating, review, is_approved)
         VALUES (?, ?, ?, ?, 0)
         ON DUPLICATE KEY UPDATE rating = VALUES(rating), review = VALUES(review), is_approved = 0, approved_at = NULL, approved_by = NULL`,
        [id, beneficiary_id, numericRating, review || null]
      );

      const [summaryRows]: any = await pool.query(
        "SELECT ROUND(AVG(rating), 1) as avg_rating, COUNT(*) as total_ratings FROM md_caregiver_ratings WHERE caregiver_id = ? AND is_approved = 1",
        [id]
      );
      res.json({
        status: "success",
        data: {
          avg_rating: Number(summaryRows[0]?.avg_rating || 0),
          total_ratings: Number(summaryRows[0]?.total_ratings || 0),
          pending_approval: true
        }
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Schedule Bookings
  app.post("/api/bookings", async (req, res) => {
    const { caregiver_id, beneficiary_id, beneficiary_name, beneficiary_mobile, booking_day, booking_date, time_slot, notes } = req.body;
    if (!caregiver_id || !booking_day || !time_slot) {
      return res.status(400).json({ status: "error", message: "Caregiver, day, and time slot are required." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [result]: any = await pool.query(
        `INSERT INTO md_bookings (caregiver_id, beneficiary_id, beneficiary_name, beneficiary_mobile, booking_day, booking_date, time_slot, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')`,
        [caregiver_id, beneficiary_id || null, beneficiary_name || null, beneficiary_mobile || null, booking_day, booking_date || null, time_slot, notes || null]
      );

      // Return the full booking plus caregiver contact details so the client
      // can render a self-contained confirmation screen.
      const [rows]: any = await pool.query(
        `SELECT b.*, c.mobile AS caregiver_mobile, c.is_verified AS caregiver_verified,
                COALESCE(NULLIF(TRIM(CONCAT(IFNULL(ip.first_name,''),' ',IFNULL(ip.last_name,''))), ''), bp.business_name) AS caregiver_name,
                ip.whatsapp AS caregiver_whatsapp
         FROM md_bookings b
         LEFT JOIN md_caregivers c ON c.id = b.caregiver_id
         LEFT JOIN md_caregiver_individual_profiles ip ON ip.caregiver_id = c.id
         LEFT JOIN md_caregiver_business_profiles bp ON bp.caregiver_id = c.id
         WHERE b.id = ?`,
        [result.insertId]
      );
      res.json({ status: "success", id: result.insertId, data: rows[0] || null, message: "Appointment slot booked." });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Public analytics logging: the profile page and list views report every
  // impression, page view, map click, booking click, WhatsApp send and call dial.
  const clientIp = (req: express.Request): string => {
    const fwd = req.headers['x-forwarded-for'];
    const ip = Array.isArray(fwd) ? fwd[0] : String(fwd || '').split(',')[0].trim();
    return (ip || req.socket?.remoteAddress || '').slice(0, 45) || null;
  };

  const insertEvent = async (pool: any, ev: any, req: express.Request) => {
    await pool.query(
      `INSERT INTO md_caregiver_contact_events (caregiver_id, beneficiary_id, location_id, booking_id, event_type, phone_number, ip_address, device_info)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ev.caregiver_id,
        ev.beneficiary_id ? Number(ev.beneficiary_id) : null,
        ev.location_id ? Number(ev.location_id) : null,
        ev.booking_id ? Number(ev.booking_id) : null,
        ev.event_type,
        ev.phone_number ? String(ev.phone_number).replace(/\D/g, '').slice(0, 25) || null : null,
        clientIp(req),
        String(req.headers['user-agent'] || '').slice(0, 500) || null,
      ]
    );
  };

  const EVENT_TYPES = ['whatsapp_booking', 'whatsapp_chat', 'phone_call', 'page_view', 'map_click', 'booking_click', 'impression'];

  // Batch endpoint — used mainly for list-view card impressions
  app.post("/api/analytics/events", async (req, res) => {
    const events: any[] = Array.isArray(req.body?.events) ? req.body.events : [];
    if (events.length === 0 || events.length > 100) {
      return res.status(400).json({ status: "error", message: "events[] (1-100 items) is required." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      let inserted = 0;
      for (const ev of events) {
        if (!ev?.caregiver_id || !EVENT_TYPES.includes(ev.event_type)) continue;
        await insertEvent(pool, ev, req);
        inserted++;
      }
      res.json({ status: "success", inserted });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/caregivers/:id/contact-event", async (req, res) => {
    const caregiverId = Number(req.params.id);
    const { event_type, location_id, booking_id, beneficiary_id, phone_number } = req.body || {};
    if (!caregiverId || !EVENT_TYPES.includes(event_type)) {
      return res.status(400).json({ status: "error", message: "Valid caregiver id and event_type are required." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await insertEvent(pool, { caregiver_id: caregiverId, event_type, location_id, booking_id, beneficiary_id, phone_number }, req);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Admin-only: contact engagement analytics per caregiver.
  app.get("/api/admin/contact-analytics", requireAdmin, async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [totals]: any = await pool.query(`
        SELECT
          ce.caregiver_id,
          COALESCE(NULLIF(TRIM(CONCAT(IFNULL(s.name,''),' ',IFNULL(ip.first_name,''),' ',IFNULL(ip.last_name,''))), ''), bp.business_name, ct.name) AS caregiver_name,
          ct.name AS caregiver_type,
          c.is_active,
          SUM(ce.event_type = 'impression') AS impressions,
          SUM(ce.event_type = 'page_view') AS page_views,
          SUM(ce.event_type = 'map_click') AS map_clicks,
          SUM(ce.event_type = 'booking_click') AS booking_clicks,
          SUM(ce.event_type = 'whatsapp_booking') AS whatsapp_bookings,
          SUM(ce.event_type = 'whatsapp_chat') AS whatsapp_chats,
          SUM(ce.event_type = 'phone_call') AS phone_calls,
          (SELECT COUNT(*) FROM md_bookings bk WHERE bk.caregiver_id = ce.caregiver_id AND bk.status = 'confirmed') AS booking_requests,
          (SELECT COUNT(DISTINCT bk.beneficiary_id) FROM md_bookings bk WHERE bk.caregiver_id = ce.caregiver_id AND bk.status = 'confirmed' AND bk.beneficiary_id IS NOT NULL) AS users_booked,
          (SELECT COUNT(DISTINCT ce2.beneficiary_id) FROM md_caregiver_contact_events ce2 WHERE ce2.caregiver_id = ce.caregiver_id AND ce2.event_type = 'page_view' AND ce2.beneficiary_id IS NOT NULL) AS users_viewed,
          COUNT(*) AS total_events,
          MIN(ce.created_at) AS first_event_at,
          MAX(ce.created_at) AS last_event_at
        FROM md_caregiver_contact_events ce
        LEFT JOIN md_caregivers c ON c.id = ce.caregiver_id
        LEFT JOIN md_caregiver_types ct ON ct.id = c.caregiver_type_id
        LEFT JOIN md_caregiver_individual_profiles ip ON ip.caregiver_id = ce.caregiver_id
        LEFT JOIN md_salutations s ON s.id = ip.salutation_id
        LEFT JOIN md_caregiver_business_profiles bp ON bp.caregiver_id = ce.caregiver_id
        GROUP BY ce.caregiver_id
        ORDER BY total_events DESC
      `);

      const recentPage = Math.max(1, Number(req.query.recent_page) || 1);
      const recentLimit = Math.min(200, Math.max(1, Number(req.query.recent_limit) || 50));

      // On-demand filters for the Recent Events tab
      const fEvent = typeof req.query.event_type === "string" ? req.query.event_type.trim() : "";
      const fCaregiver = req.query.filter_caregiver_id ? Number(req.query.filter_caregiver_id) : null;
      const fFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
      const fTo = typeof req.query.to === "string" ? req.query.to.trim() : "";
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      if ((fFrom && !dateRe.test(fFrom)) || (fTo && !dateRe.test(fTo))) {
        return res.status(400).json({ status: "error", message: "Filter dates must be YYYY-MM-DD" });
      }

      const recentWhere: string[] = [];
      const recentParams: any[] = [];
      if (fEvent) { recentWhere.push("ce.event_type = ?"); recentParams.push(fEvent); }
      if (fCaregiver !== null && Number.isFinite(fCaregiver) && fCaregiver > 0) { recentWhere.push("ce.caregiver_id = ?"); recentParams.push(fCaregiver); }
      if (fFrom) { recentWhere.push("ce.created_at >= ?"); recentParams.push(`${fFrom} 00:00:00`); }
      if (fTo) { recentWhere.push("ce.created_at <= ?"); recentParams.push(`${fTo} 23:59:59`); }
      const recentWhereSql = recentWhere.length > 0 ? `WHERE ${recentWhere.join(" AND ")}` : "";

      const [recentCount]: any = await pool.query(
        `SELECT COUNT(*) AS n FROM md_caregiver_contact_events ce ${recentWhereSql}`,
        recentParams
      );
      const recentTotal = recentCount[0]?.n || 0;

      const [recent]: any = await pool.query(`
        SELECT ce.id, ce.caregiver_id, ce.event_type, ce.phone_number, ce.ip_address, ce.device_info, ce.created_at, ce.beneficiary_id,
               COALESCE(NULLIF(TRIM(CONCAT(IFNULL(s.name,''),' ',IFNULL(ip.first_name,''),' ',IFNULL(ip.last_name,''))), ''), bp.business_name, ct.name) AS caregiver_name,
               ct.name AS caregiver_type,
               COALESCE(NULLIF(TRIM(CONCAT(IFNULL(ben.first_name,''),' ',IFNULL(ben.last_name,''))), ''), b.beneficiary_name) AS beneficiary_name,
               COALESCE(ben.mobile, b.beneficiary_mobile) AS beneficiary_mobile
        FROM md_caregiver_contact_events ce
        LEFT JOIN md_beneficiaries ben ON ben.id = ce.beneficiary_id
        LEFT JOIN md_caregivers c ON c.id = ce.caregiver_id
        LEFT JOIN md_caregiver_types ct ON ct.id = c.caregiver_type_id
        LEFT JOIN md_caregiver_individual_profiles ip ON ip.caregiver_id = ce.caregiver_id
        LEFT JOIN md_salutations s ON s.id = ip.salutation_id
        LEFT JOIN md_caregiver_business_profiles bp ON bp.caregiver_id = ce.caregiver_id
        LEFT JOIN md_bookings b ON b.id = ce.booking_id
        ${recentWhereSql}
        ORDER BY ce.created_at DESC
        LIMIT ? OFFSET ?
      `, [...recentParams, recentLimit, (recentPage - 1) * recentLimit]);

      const [summary]: any = await pool.query(`
        SELECT
          SUM(event_type = 'impression') AS impressions,
          SUM(event_type = 'page_view') AS page_views,
          SUM(event_type = 'booking_click') AS booking_clicks,
          SUM(event_type = 'map_click') AS map_clicks,
          SUM(event_type = 'whatsapp_booking') AS whatsapp_bookings,
          SUM(event_type = 'whatsapp_chat') AS whatsapp_chats,
          SUM(event_type = 'phone_call') AS phone_calls,
          COUNT(*) AS total_events,
          SUM(created_at >= NOW() - INTERVAL 7 DAY) AS last_7_days
        FROM md_caregiver_contact_events
      `);

      res.json({ status: "success", data: { totals, recent, recent_total: recentTotal, recent_page: recentPage, recent_limit: recentLimit, summary: summary[0] || {} } });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Admin: clean analytics events — globally or per caregiver, with an optional
  // date range (from/to as YYYY-MM-DD, both inclusive, both optional).
  // GET = preview count only, DELETE = perform the deletion.
  const analyticsCleanHandler: express.RequestHandler = async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const caregiverId = req.query.caregiver_id ? Number(req.query.caregiver_id) : null;
      const from = typeof req.query.from === "string" ? req.query.from.trim() : "";
      const to = typeof req.query.to === "string" ? req.query.to.trim() : "";
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;

      if (caregiverId !== null && (!Number.isFinite(caregiverId) || caregiverId <= 0)) {
        return res.status(400).json({ status: "error", message: "Invalid caregiver_id" });
      }
      if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
        return res.status(400).json({ status: "error", message: "Dates must be YYYY-MM-DD" });
      }
      if (from && to && from > to) {
        return res.status(400).json({ status: "error", message: "'From' date must be before 'To' date" });
      }

      const where: string[] = [];
      const params: any[] = [];
      if (caregiverId !== null) { where.push("caregiver_id = ?"); params.push(caregiverId); }
      if (from) { where.push("created_at >= ?"); params.push(`${from} 00:00:00`); }
      if (to) { where.push("created_at <= ?"); params.push(`${to} 23:59:59`); }

      const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

      // Preview count first so the admin sees what is being removed
      const [countRows]: any = await pool.query(
        `SELECT COUNT(*) AS n FROM md_caregiver_contact_events ${whereSql}`,
        params
      );

      if (req.query.preview === "1") {
        return res.json({ status: "success", matched: countRows[0]?.n || 0 });
      }

      const [result]: any = await pool.query(
        `DELETE FROM md_caregiver_contact_events ${whereSql}`,
        params
      );

      res.json({ status: "success", deleted: result.affectedRows || 0, matched: countRows[0]?.n || 0 });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  };
  app.get("/api/admin/analytics", requireAdmin, analyticsCleanHandler);
  app.delete("/api/admin/analytics", requireAdmin, analyticsCleanHandler);

  // Admin: lightweight per-caregiver metric counts for list/card chips.
  app.get("/api/admin/caregiver-metrics", requireAdmin, async (req, res) => {
    try {
      const pool = getPool();
      const [rows]: any = await pool.query(`
        SELECT
          ce.caregiver_id,
          SUM(ce.event_type = 'impression') AS impressions,
          SUM(ce.event_type = 'page_view') AS page_views,
          SUM(ce.event_type = 'booking_click') AS booking_clicks,
          SUM(ce.event_type = 'map_click') AS map_clicks,
          SUM(ce.event_type = 'whatsapp_booking') AS whatsapp_bookings,
          SUM(ce.event_type = 'phone_call') AS phone_calls
        FROM md_caregiver_contact_events ce
        GROUP BY ce.caregiver_id
      `);
      res.json({ status: "success", data: rows || [] });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Admin: rating moderation — list (with eligibility), edit, approve, delete.
  app.get("/api/admin/ratings", requireAdmin, async (req, res) => {
    const { caregiver_id, status } = req.query;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      let query = `
        SELECT r.id, r.caregiver_id, r.beneficiary_id, r.rating, r.review,
               r.is_approved, r.approved_at, r.created_at, r.updated_at,
               CONCAT(COALESCE(b.first_name, ''), ' ', COALESCE(b.last_name, '')) AS beneficiary_name,
               b.mobile AS beneficiary_mobile,
               COALESCE(NULLIF(TRIM(CONCAT(IFNULL(s.name,''),' ',IFNULL(ip.first_name,''),' ',IFNULL(ip.last_name,''))), ''), bp.business_name, ct.name) AS caregiver_name,
               ct.name AS caregiver_type,
               (SELECT COUNT(*) FROM md_bookings bk WHERE bk.caregiver_id = r.caregiver_id AND bk.beneficiary_id = r.beneficiary_id AND bk.status = 'confirmed') AS booking_count,
               (SELECT COUNT(*) FROM md_caregiver_contact_events ce WHERE ce.caregiver_id = r.caregiver_id AND ce.beneficiary_id = r.beneficiary_id AND ce.event_type IN ('phone_call','whatsapp_booking')) AS contact_count
        FROM md_caregiver_ratings r
        LEFT JOIN md_beneficiaries b ON r.beneficiary_id = b.id
        LEFT JOIN md_caregivers c ON c.id = r.caregiver_id
        LEFT JOIN md_caregiver_types ct ON ct.id = c.caregiver_type_id
        LEFT JOIN md_caregiver_individual_profiles ip ON ip.caregiver_id = r.caregiver_id
        LEFT JOIN md_salutations s ON s.id = ip.salutation_id
        LEFT JOIN md_caregiver_business_profiles bp ON bp.caregiver_id = r.caregiver_id`;
      const params: any[] = [];
      const where: string[] = [];
      if (caregiver_id) { where.push("r.caregiver_id = ?"); params.push(caregiver_id); }
      if (status === 'pending') where.push("r.is_approved = 0");
      if (status === 'approved') where.push("r.is_approved = 1");
      if (where.length) query += " WHERE " + where.join(" AND ");
      query += " ORDER BY r.is_approved ASC, r.updated_at DESC LIMIT 500";
      const [rows]: any = await pool.query(query, params);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.put("/api/admin/ratings/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { rating, review, is_approved } = req.body || {};
    const numericRating = rating !== undefined ? Number(rating) : undefined;
    if (numericRating !== undefined && (!numericRating || numericRating < 1 || numericRating > 5)) {
      return res.status(400).json({ status: "error", message: "Rating must be between 1 and 5." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [existing]: any = await pool.query("SELECT * FROM md_caregiver_ratings WHERE id = ?", [id]);
      if (existing.length === 0) return res.status(404).json({ status: "error", message: "Rating not found." });

      const newRating = numericRating !== undefined ? numericRating : existing[0].rating;
      const newReview = review !== undefined ? (review || null) : existing[0].review;
      let approved = existing[0].is_approved;
      let approvedAt = existing[0].approved_at;
      let approvedBy = existing[0].approved_by;
      if (is_approved !== undefined) {
        approved = is_approved ? 1 : 0;
        approvedAt = is_approved ? new Date() : null;
        approvedBy = is_approved ? (req as any).admin?.id || null : null;
      }

      await pool.query(
        "UPDATE md_caregiver_ratings SET rating = ?, review = ?, is_approved = ?, approved_at = ?, approved_by = ? WHERE id = ?",
        [newRating, newReview, approved, approvedAt, approvedBy, id]
      );
      const [rows]: any = await pool.query("SELECT * FROM md_caregiver_ratings WHERE id = ?", [id]);
      res.json({ status: "success", data: rows[0] });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.post("/api/admin/ratings/:id/approval", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { is_approved } = req.body || {};
    if (is_approved === undefined) {
      return res.status(400).json({ status: "error", message: "is_approved (true/false) is required." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query(
        "UPDATE md_caregiver_ratings SET is_approved = ?, approved_at = ?, approved_by = ? WHERE id = ?",
        [is_approved ? 1 : 0, is_approved ? new Date() : null, is_approved ? (req as any).admin?.id || null : null, id]
      );
      const [rows]: any = await pool.query("SELECT * FROM md_caregiver_ratings WHERE id = ?", [id]);
      res.json({ status: "success", data: rows[0] });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/admin/ratings/:id", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("DELETE FROM md_caregiver_ratings WHERE id = ?", [id]);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/bookings", async (req, res) => {
    const { caregiver_id, beneficiary_id, beneficiary_mobile } = req.query;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      // SECURITY: admins see all bookings; a user token scopes the query to
      // that user's own bookings only (query filters cannot widen it).
      let forcedFilter: { column: 'b.beneficiary_id' | 'b.caregiver_id'; value: any } | null = null;
      if (!isAdminRequest(req)) {
        const user = getUserToken(req);
        if (!user) return res.status(401).json({ status: "error", message: "Unauthorized" });
        forcedFilter = user.ut === 'BENEFICIARY'
          ? { column: 'b.beneficiary_id', value: user.uid }
          : { column: 'b.caregiver_id', value: user.uid };
      }

      // Strip country code / spaces so 919867... and 9867... both match.
      const mobileDigits = String(beneficiary_mobile || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');

      let query = `SELECT b.*, c.mobile AS caregiver_mobile, c.is_verified AS caregiver_verified,
                          COALESCE(NULLIF(TRIM(CONCAT(IFNULL(ip.first_name,''),' ',IFNULL(ip.last_name,''))), ''), bp.business_name) AS caregiver_name,
                          ip.whatsapp AS caregiver_whatsapp
                   FROM md_bookings b
                   LEFT JOIN md_caregivers c ON c.id = b.caregiver_id
                   LEFT JOIN md_caregiver_individual_profiles ip ON ip.caregiver_id = c.id
                   LEFT JOIN md_caregiver_business_profiles bp ON bp.caregiver_id = c.id`;
      const params: any[] = [];
      if (forcedFilter) {
        query += ` WHERE ${forcedFilter.column} = ?`;
        params.push(forcedFilter.value);
      } else if (caregiver_id) {
        query += " WHERE b.caregiver_id = ?";
        params.push(caregiver_id);
      } else if (mobileDigits) {
        query += " WHERE REPLACE(REPLACE(b.beneficiary_mobile, ' ', ''), '+91', '') = ?";
        params.push(mobileDigits);
      } else if (beneficiary_id) {
        query += " WHERE b.beneficiary_id = ?";
        params.push(beneficiary_id);
      }
      query += " ORDER BY b.created_at DESC LIMIT 50";
      const [rows]: any = await pool.query(query, params);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Cancel a booking — only allowed by the mobile number that made it.
  app.patch("/api/bookings/:id/cancel", async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [rows]: any = await pool.query("SELECT * FROM md_bookings WHERE id = ?", [id]);
      const booking = rows[0];
      if (!booking) return res.status(404).json({ status: "error", message: "Booking not found." });

      // SECURITY: only an admin or the booking owner (valid user token) may
      // cancel — a bare mobile number is not authentication.
      if (!isAdminRequest(req)) {
        const user = getUserToken(req);
        const ownsAsBeneficiary = user && user.ut === 'BENEFICIARY' && Number(user.uid) === Number(booking.beneficiary_id);
        const ownsAsCaregiver = user && user.ut === 'CAREGIVER' && Number(user.uid) === Number(booking.caregiver_id);
        if (!ownsAsBeneficiary && !ownsAsCaregiver) {
          return res.status(401).json({ status: "error", message: "Sign in with the account that made this booking to cancel it." });
        }
      }
      if (booking.status === 'cancelled') {
        return res.json({ status: "success", message: "Booking was already cancelled." });
      }
      await pool.query("UPDATE md_bookings SET status = 'cancelled', cancelled_at = NOW() WHERE id = ?", [id]);
      res.json({ status: "success", message: "Booking cancelled." });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/search/suggest", async (req, res) => {
    const { q } = req.query;
    if (!q || typeof q !== 'string' || q.length < 2) return res.json({ status: "success", data: [] });

    const query = q.toLowerCase();
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [
        caregiverTypeRows,
        specialityTypeRows,
        specialityRows,
        diagnosticTypeRows,
        diagnosticServiceRows,
        pincodeRows,
        cityRows,
        districtRows,
        addressRows,
        providerRows
      ]: any = await Promise.all([
        pool.query("SELECT name, 'caregiver_type' as type FROM md_caregiver_types WHERE is_active = 1 AND is_deleted = 0 AND name LIKE ? LIMIT 3", [`%${query}%`]),
        pool.query("SELECT name, 'speciality_type' as type FROM md_speciality_types WHERE is_active = 1 AND is_deleted = 0 AND name LIKE ? LIMIT 3", [`%${query}%`]),
        pool.query("SELECT s.name, 'speciality' as type FROM md_specialities s LEFT JOIN md_speciality_types t ON s.speciality_type_id = t.id WHERE s.is_active = 1 AND s.is_deleted = 0 AND (t.id IS NULL OR (t.is_active = 1 AND t.is_deleted = 0)) AND s.name LIKE ? LIMIT 3", [`%${query}%`]),
        pool.query("SELECT name, 'diagnostic_type' as type FROM md_diagnostic_types WHERE is_active = 1 AND is_deleted = 0 AND name LIKE ? LIMIT 3", [`%${query}%`]),
        pool.query("SELECT s.name, 'diagnostic_service' as type FROM md_diagnostic_services s LEFT JOIN md_diagnostic_types t ON s.diagnostic_type_id = t.id WHERE s.is_active = 1 AND s.is_deleted = 0 AND (t.id IS NULL OR (t.is_active = 1 AND t.is_deleted = 0)) AND s.name LIKE ? LIMIT 3", [`%${query}%`]),
        pool.query("SELECT DISTINCT pincode as name, 'pincode' as type FROM md_pincodes WHERE pincode LIKE ? LIMIT 5", [`%${query}%`]),
        pool.query("SELECT DISTINCT city as name, 'city' as type FROM md_pincodes WHERE city LIKE ? LIMIT 5", [`%${query}%`]),
        pool.query("SELECT DISTINCT district as name, 'district' as type FROM md_pincodes WHERE district LIKE ? LIMIT 5", [`%${query}%`]),
        pool.query("SELECT DISTINCT cl.address as name, 'address' as type FROM md_caregiver_locations cl JOIN md_caregivers c ON cl.caregiver_id = c.id JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id WHERE c.is_active = 1 AND c.is_deleted = 0 AND ct.is_active = 1 AND ct.is_deleted = 0 AND cl.address LIKE ? LIMIT 5", [`%${query}%`]),
        pool.query(`
          SELECT name, category, 'provider' as type FROM (
            SELECT CONCAT(IFNULL(ip.first_name, ''), ' ', IFNULL(ip.last_name, '')) as name, ct.name as category, c.id as cid
            FROM md_caregiver_individual_profiles ip
            JOIN md_caregivers c ON ip.caregiver_id = c.id
            JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
            WHERE c.is_active = 1 AND c.is_deleted = 0 AND ct.is_active = 1 AND ct.is_deleted = 0
              AND (CONCAT(IFNULL(ip.first_name, ''), ' ', IFNULL(ip.last_name, '')) LIKE ? OR ip.profession LIKE ?)
            UNION
            SELECT bp.business_name as name, ct.name as category, c.id as cid
            FROM md_caregiver_business_profiles bp
            JOIN md_caregivers c ON bp.caregiver_id = c.id
            JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
            WHERE c.is_active = 1 AND c.is_deleted = 0 AND ct.is_active = 1 AND ct.is_deleted = 0
              AND bp.business_name LIKE ?
          ) combined_names ORDER BY name LIMIT 10
        `, [`%${query}%`, `%${query}%`, `%${query}%`])
      ]);

      // Tag every suggestion with a display group so the UI can render
      // sectioned suggestions (categories / providers / locations).
      const groupOf = (type: string): string => {
        if (type === 'provider') return 'Providers';
        if (['pincode', 'city', 'district', 'address'].includes(type)) return 'Locations';
        return 'Categories & Specialities';
      };
      const suggestions = [
        ...caregiverTypeRows[0],
        ...specialityTypeRows[0],
        ...specialityRows[0],
        ...diagnosticTypeRows[0],
        ...diagnosticServiceRows[0],
        ...pincodeRows[0],
        ...cityRows[0],
        ...districtRows[0],
        ...addressRows[0],
        ...providerRows[0]
      ].map((s: any) => ({ ...s, group: groupOf(String(s.type)) }));

      res.json({ status: "success", data: suggestions });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/search/unified", async (req, res) => {
    const { pincode, city, district, address, category_id, lat, lng, dist_lat, dist_lng } = req.query;
    // Distance coordinates: dist_lat/dist_lng (the user's CURRENT location)
    // override lat/lng (the browsed area) for the distance_km calculation only.
    const dLat = parseFloat(((dist_lat ?? lat) as string) || '');
    const dLng = parseFloat(((dist_lng ?? lng) as string) || '');
    const hasDist = Number.isFinite(dLat) && Number.isFinite(dLng);
    const rawQ = String(req.query.q || "");
    const sortMode = String(req.query.sort || "relevant");

    // --- Intent detection from the raw query -------------------------------
    // "near me" / "nearby" / "around me" → always the user's current location
    const nearMeRe = /\bnear\s*me\b|\bnear\s*by\s*me\b|\baround\s*me\b|\bnearby\b/i;
    // "hospital open 24/7", "24x7", "open 24 hours" → only 24/7 providers
    const open247Re = /\bopen\s*24\s*(?:[\/x×]\s*7|hours?)\b|\b24\s*[\/x×]\s*7\s*(?:hours?)?\b/i;
    const wantsNearMe = nearMeRe.test(rawQ);
    const wants24x7 = open247Re.test(rawQ);

    // Strip intent phrases + generic filler words; remaining words are the
    // actual search terms (OR-matched, ranked by relevance).
    const cleanedQ = rawQ.replace(nearMeRe, " ").replace(open247Re, " ");
    const STOPWORDS = new Set(["a", "an", "the", "in", "at", "for", "of", "me", "my",
      "best", "good", "top", "near", "nearby", "find", "want", "need", "please",
      "specialize", "specialized", "specializing", "open"]);
    const terms = cleanedQ
      .split(/[\s,]+/)
      .map(t => t.trim())
      .filter(t => t.length > 0 && !STOPWORDS.has(t.toLowerCase()));

    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      let query = `
        SELECT 
          c.*, 
          ct.name as type_name, ct.icon as type_icon,
          ip.first_name, ip.last_name, ip.profile_photo, ip.profession, ip.experience_years,
          sal.name as salutation_name,
          bp.business_name, bp.logo as business_logo,
          dp.business_name as diagnostic_business_name, dp.banner_photo as diagnostic_banner,
          hp.business_name as hospital_business_name, hp.banner_photo as hospital_banner,
          dsp.business_name as drugstore_business_name, dsp.banner_photo as drugstore_banner,
          ap.business_name as ambulance_business_name, ap.banner_photo as ambulance_banner,
          mp.business_name as mortuary_business_name, mp.banner_photo as mortuary_banner,
          cl.address as location_address, cl.pincode as location_pincode, cl.city as location_city, cl.district as location_district,
          (SELECT GROUP_CONCAT(DISTINCT s2.name SEPARATOR ', ') FROM md_caregiver_specialities cs2 JOIN md_specialities s2 ON cs2.speciality_id = s2.id WHERE cs2.caregiver_id = c.id) AS specializations,
          (SELECT GROUP_CONCAT(DISTINCT ds2.name SEPARATOR ', ') FROM md_caregiver_diagnostic_services cds2 JOIN md_diagnostic_services ds2 ON cds2.diagnostic_service_id = ds2.id WHERE cds2.caregiver_id = c.id) AS services,
          (SELECT COUNT(*) FROM md_caregiver_locations clc WHERE clc.caregiver_id = c.id) AS location_count
          ${hasDist ? `, MIN(6371 * acos(
            LEAST(1, GREATEST(-1,
              cos(radians(${dLat})) * cos(radians(IFNULL(cl.latitude, ${dLat}))) *
              cos(radians(IFNULL(cl.longitude, ${dLng})) - radians(${dLng})) +
              sin(radians(${dLat})) * sin(radians(IFNULL(cl.latitude, ${dLat}))))
          ))) AS distance_km` : ''}
        FROM md_caregivers c
        JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
        LEFT JOIN md_caregiver_individual_profiles ip ON c.id = ip.caregiver_id
        LEFT JOIN md_salutations sal ON ip.salutation_id = sal.id
        LEFT JOIN md_caregiver_business_profiles bp ON c.id = bp.caregiver_id
        LEFT JOIN md_caregiver_diagnostic_profiles dp ON c.id = dp.caregiver_id
        LEFT JOIN md_caregiver_hospital_profiles hp ON c.id = hp.caregiver_id
        LEFT JOIN md_caregiver_drugstore_profiles dsp ON c.id = dsp.caregiver_id
        LEFT JOIN md_caregiver_ambulance_profiles ap ON c.id = ap.caregiver_id
        LEFT JOIN md_caregiver_mortuary_profiles mp ON c.id = mp.caregiver_id
        LEFT JOIN md_caregiver_specialities cs ON c.id = cs.caregiver_id
        LEFT JOIN md_specialities s ON cs.speciality_id = s.id
        LEFT JOIN md_speciality_types st ON s.speciality_type_id = st.id
        LEFT JOIN md_caregiver_diagnostic_services cds ON c.id = cds.caregiver_id
        LEFT JOIN md_diagnostic_services ds ON cds.diagnostic_service_id = ds.id
        LEFT JOIN md_diagnostic_types dt ON ds.diagnostic_type_id = dt.id
        LEFT JOIN md_caregiver_locations cl ON c.id = cl.caregiver_id
        WHERE c.is_active = 1 AND c.is_deleted = 0 AND ct.is_active = 1 AND ct.is_deleted = 0
      `;
      
      const params: any[] = [];
      const conditions: string[] = [];

      terms.forEach(term => {
        // Search across: caregiver name (individual + all business profiles),
        // caregiver type, profession, specialty types (name + description),
        // specialties, diagnostic types (name + description), diagnostic
        // services, and location fields.
        conditions.push(`(
          ip.first_name LIKE ? OR 
          ip.last_name LIKE ? OR
          bp.business_name LIKE ? OR
          dp.business_name LIKE ? OR
          hp.business_name LIKE ? OR
          dsp.business_name LIKE ? OR
          ap.business_name LIKE ? OR
          mp.business_name LIKE ? OR
          ct.name LIKE ? OR 
          ip.profession LIKE ? OR
          st.name LIKE ? OR
          st.description LIKE ? OR
          s.name LIKE ? OR 
          dt.name LIKE ? OR
          dt.description LIKE ? OR
          ds.name LIKE ? OR 
          cl.pincode LIKE ? OR 
          cl.city LIKE ? OR 
          cl.district LIKE ? OR
          cl.address LIKE ?
        )`);
        const p = `%${term}%`;
        params.push(p, p, p, p, p, p, p, p, p, p, p, p, p, p, p, p, p, p, p, p);
      });

      if (conditions.length > 0) {
        // OR semantics: a row matching any term is a candidate; relevance
        // scoring below ranks rows matching more (and more important) terms
        // higher, so multi-word queries like "apollo hospital" still surface
        // exact matches first.
        query += " AND (" + conditions.join(" OR ") + ")";
      }

      if (category_id) {
        query += " AND c.caregiver_type_id = ?";
        params.push(category_id);
      }

      // Intent: "hospital open 24/7" → only providers with a 24/7 schedule
      if (wants24x7) {
        query += " AND EXISTS (SELECT 1 FROM md_caregiver_availability av247 WHERE av247.caregiver_id = c.id AND av247.is_24_7 = 1)";
      }

      if (pincode) {
        query += " AND cl.pincode = ?";
        params.push(pincode);
      } else if (city) {
        query += " AND LOWER(cl.city) = LOWER(?)";
        params.push(city);
      } else if (district) {
        query += " AND LOWER(cl.district) = LOWER(?)";
        params.push(district);
      } else if (address) {
        query += " AND cl.address LIKE ?";
        params.push(`%${address}%`);
      }

      query += " GROUP BY c.id LIMIT 300";
      
      const [rows]: any = await pool.query(query, params);

      const ratingMap = await buildRatingMap(pool);
      const availMap = await buildAvailabilityMap(pool);

      const formatted = rows.map((r: any) => {
        const ratings = ratingMap.get(Number(r.id)) || { avg_rating: 0, rating_count: 0 };
        const avails = availMap.get(Number(r.id)) || [];
        return {
          ...stripSensitive(r),
          avg_rating: ratings.avg_rating,
          rating_count: ratings.rating_count,
          availability_summary: buildAvailabilitySummary(avails),
          display_name: r.hospital_business_name || r.drugstore_business_name || r.ambulance_business_name || r.mortuary_business_name || r.diagnostic_business_name || r.business_name || `${r.salutation_name || ''} ${r.first_name || ''} ${r.last_name || ''}`.trim(),
          display_photo: r.profile_photo,
          display_banner: r.hospital_banner || r.drugstore_banner || r.ambulance_banner || r.mortuary_banner || r.diagnostic_banner || r.business_logo,
          display_image: r.profile_photo || r.business_logo || r.hospital_banner || r.drugstore_banner || r.ambulance_banner || r.mortuary_banner || r.diagnostic_banner,
          address: r.location_address || r.address
        };
      });

      // --- Relevance scoring + sorting --------------------------------------
      // Default ("Relevant"): blend of nearest distance, verified status and
      // high ratings. Text-match strength is added on top when searching.
      const field = (r: any, ...keys: string[]) =>
        keys.map(k => String(r[k] || "")).join(" ").toLowerCase();
      const hayFor = (r: any) => field(r,
        "display_name", "type_name", "profession", "specializations", "services",
        "location_city", "location_district", "location_address", "location_pincode");
      const distanceOf = (r: any) =>
        r.distance_km !== undefined && r.distance_km !== null && Number.isFinite(Number(r.distance_km))
          ? Number(r.distance_km) : null;

      const baseScore = (r: any) => {
        let s = 0;
        const d = distanceOf(r);
        if (d !== null) s += 6 / (1 + Math.max(0, d)); // closest → up to ~6 pts
        if (Number(r.is_verified) === 1) s += 3;       // verified badge
        s += Number(r.avg_rating || 0) * 1.5;          // ratings 0–5 → 0–7.5
        s += Math.min(Number(r.rating_count || 0), 20) * 0.05;
        return s;
      };

      const textScore = (r: any) => {
        if (terms.length === 0) return 0;
        const hay = hayFor(r);
        let matched = 0;
        for (const t of terms) if (hay.includes(t.toLowerCase())) matched++;
        if (matched === 0) return 0;
        let s = matched * 2;
        if (field(r, "display_name").includes(terms[0].toLowerCase())) s += 2;
        if (field(r, "type_name", "profession", "specializations", "services").includes(terms[0].toLowerCase())) s += 1;
        return s;
      };

      const distNullsLast = (a: any, b: any) => {
        const da = distanceOf(a), db = distanceOf(b);
        if (da === null && db === null) return 0;
        if (da === null) return 1;
        if (db === null) return -1;
        return da - db;
      };

      let sorted = formatted;
      switch (sortMode) {
        case "nearest":
          sorted = [...formatted].sort((a, b) => distNullsLast(a, b) || baseScore(b) - baseScore(a));
          break;
        case "rating_desc":
          sorted = [...formatted].sort((a, b) =>
            (Number(b.avg_rating) || 0) - (Number(a.avg_rating) || 0) ||
            (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0) ||
            distNullsLast(a, b));
          break;
        case "rating_asc":
          sorted = [...formatted].sort((a, b) =>
            (Number(a.avg_rating) || 0) - (Number(b.avg_rating) || 0) ||
            distNullsLast(a, b));
          break;
        case "relevant":
        default:
          sorted = [...formatted].sort((a, b) =>
            (textScore(b) + baseScore(b)) - (textScore(a) + baseScore(a)));
          break;
      }

      res.json({
        status: "success",
        data: sorted,
        meta: { near_me: wantsNearMe, open_247: wants24x7, sort: sortMode }
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });
  
  // Get Detailed Caregiver
  app.get("/api/caregivers/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [caregiverRows]: any = await pool.query(`
        SELECT c.*, ct.name as type_name
        FROM md_caregivers c
        LEFT JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
        WHERE c.id = ?
      `, [id]);
      if (caregiverRows.length === 0) return res.status(404).json({ status: "error", message: "Caregiver not found" });

      const caregiver = stripSensitive(caregiverRows[0]);

      // Fetch Profile
      const [ipRows]: any = await pool.query("SELECT ip.*, sal.name as salutation_name FROM md_caregiver_individual_profiles ip LEFT JOIN md_salutations sal ON ip.salutation_id = sal.id WHERE ip.caregiver_id = ?", [id]);
      const [bpRows]: any = await pool.query("SELECT * FROM md_caregiver_business_profiles WHERE caregiver_id = ?", [id]);
      const [dpRows]: any = await pool.query("SELECT * FROM md_caregiver_diagnostic_profiles WHERE caregiver_id = ?", [id]);
      const [hpRows]: any = await pool.query("SELECT * FROM md_caregiver_hospital_profiles WHERE caregiver_id = ?", [id]);
      const [dspRows]: any = await pool.query("SELECT * FROM md_caregiver_drugstore_profiles WHERE caregiver_id = ?", [id]);
      const [apRows]: any = await pool.query("SELECT * FROM md_caregiver_ambulance_profiles WHERE caregiver_id = ?", [id]);
      const [mpRows]: any = await pool.query("SELECT * FROM md_caregiver_mortuary_profiles WHERE caregiver_id = ?", [id]);
      
      // Fetch Facilities for Hospital
      const [facRows]: any = await pool.query(`
        SELECT cf.*, f.name
        FROM md_caregiver_hospital_facilities cf
        JOIN md_hospital_facilities f ON cf.facility_id = f.id
        WHERE cf.caregiver_id = ?
      `, [id]);

      // Fetch Associated Doctors for Hospital
      const [docRows]: any = await pool.query(`
        SELECT ad.*, sal.name as salutation_name, ip.first_name, ip.last_name, ip.profile_photo, ip.profession, ct.name as type_name,
               (SELECT GROUP_CONCAT(DISTINCT s.name SEPARATOR ', ')
                  FROM md_caregiver_specialities cs
                  JOIN md_specialities s ON cs.speciality_id = s.id
                  WHERE cs.caregiver_id = ad.doctor_id) AS specializations
        FROM md_hospital_associated_doctors ad
        JOIN md_caregiver_individual_profiles ip ON ad.doctor_id = ip.caregiver_id
        JOIN md_caregivers c ON ad.doctor_id = c.id
        JOIN md_caregiver_types ct ON c.caregiver_type_id = ct.id
        LEFT JOIN md_salutations sal ON ip.salutation_id = sal.id
        WHERE ad.hospital_id = ?
      `, [id]);

      // Fetch Vehicles for Ambulance/Mortuary
      const [vehRows]: any = await pool.query("SELECT * FROM md_caregiver_vehicles WHERE caregiver_id = ?", [id]);
      
      // Fetch Specialities
      const [specRows]: any = await pool.query(`
        SELECT cs.*, s.name, s.speciality_type_id, st.name as type_name
        FROM md_caregiver_specialities cs
        JOIN md_specialities s ON cs.speciality_id = s.id
        JOIN md_speciality_types st ON s.speciality_type_id = st.id
        WHERE cs.caregiver_id = ?
      `, [id]);

      // Fetch Diagnostic Services
      const [diagRows]: any = await pool.query(`
        SELECT cds.*, ds.name, ds.diagnostic_type_id, dt.name as type_name
        FROM md_caregiver_diagnostic_services cds
        JOIN md_diagnostic_services ds ON cds.diagnostic_service_id = ds.id
        JOIN md_diagnostic_types dt ON ds.diagnostic_type_id = dt.id
        WHERE cds.caregiver_id = ?
      `, [id]);

      // Fetch Qualifications
      const [qualRows]: any = await pool.query(`
        SELECT cq.*, q.name as qualification_name
        FROM md_caregiver_qualifications cq
        JOIN md_qualifications q ON cq.qualification_id = q.id
        WHERE cq.caregiver_id = ?
      `, [id]);

      // Fetch Availability and Locations
      const [locRows]: any = await pool.query("SELECT * FROM md_caregiver_locations WHERE caregiver_id = ? ORDER BY sort_order ASC, id ASC", [id]);
      const [availRows]: any = await pool.query("SELECT * FROM md_caregiver_availability WHERE caregiver_id = ?", [id]);

      // Map combined results: one entry per (location, availability row) so
      // per-day schedules (several rows sharing one location) all surface.
      const combinedAvailability = locRows.flatMap((loc: any) => {
        const avails = availRows.filter((a: any) => a.location_id === loc.id);
        const rows = avails.length > 0 ? avails : [{} as any];
        return rows.map((avail: any) => ({
          ...loc,
          ...avail,
          id: loc.id, // Ensure location ID is used as primary key in UI
          weekdays: parseJsonOrCsv(avail.weekdays),
          time_slots: parseTimeSlotsTolerant(avail.time_slots)
        }));
      });

      res.json({
        status: "success",
        data: {
          ...caregiver,
          profile: { ...ipRows[0], ...bpRows[0], ...dpRows[0], ...hpRows[0], ...dspRows[0], ...apRows[0], ...mpRows[0] },
          specialities: specRows.map((s: any) => s.speciality_id),
          specialities_detailed: specRows,
          diagnostic_services: diagRows.map((s: any) => s.diagnostic_service_id),
          diagnostic_services_detailed: diagRows,
          facilities: facRows.map((f: any) => f.facility_id),
          facilities_detailed: facRows,
          associated_doctors: docRows.map((d: any) => d.doctor_id),
          associated_doctors_detailed: docRows,
          vehicles: vehRows,
          qualifications: qualRows,
          availability: combinedAvailability,
          locations: locRows
        }
      });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // AJAX field validation for the Caregiver form (on blur)
  // Validates a single field per its type & required-ness, plus DB uniqueness.
  app.post("/api/caregivers/validate-field", async (req, res) => {
    const { field, value, excludeId, caregiverTypeId } = req.body || {};
    const val = String(value ?? '').trim();
    const exclude = Number(excludeId) || 0;

    const VALIDATORS: Record<string, { required: (typeName: string) => boolean; test?: RegExp; message?: string; unique?: { table: string; column: string }[] }> = {
      first_name: { required: (t) => t === 'individual' },
      mobile: {
        required: () => true,
        test: /^\d{10}$/,
        message: 'Enter a valid 10-digit mobile number',
        unique: [{ table: 'md_caregivers', column: 'mobile' }]
      },
      whatsapp: {
        required: () => false,
        test: /^\d{10}$/,
        message: 'Enter a valid 10-digit WhatsApp number'
      },
      email: {
        required: () => false,
        test: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        message: 'Enter a valid email address',
        unique: [
          { table: 'md_caregiver_individual_profiles', column: 'email' },
          { table: 'md_caregiver_business_profiles', column: 'email' }
        ]
      },
      pincode: {
        required: () => false,
        test: /^\d{6}$/,
        message: 'Enter a valid 6-digit pincode'
      },
      business_name: { required: (t) => t !== 'individual' },
      gst_number: {
        required: () => false,
        test: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        message: 'Enter a valid 15-character GSTIN'
      },
      registration_number: {
        required: () => false,
        unique: [
          { table: 'md_caregiver_individual_profiles', column: 'registration_number' },
          { table: 'md_caregiver_business_profiles', column: 'registration_number' }
        ]
      }
    };

    try {
      const rule = VALIDATORS[String(field)];
      if (!rule) return res.json({ status: "success", valid: true, error: null });

      // Resolve caregiver type name for required-ness (individual vs business)
      let typeName = '';
      if (caregiverTypeId) {
        const pool0 = getPool();
        const [tRows]: any = await pool0.query("SELECT name FROM md_caregiver_types WHERE id = ?", [caregiverTypeId]);
        typeName = String(tRows?.[0]?.name || '').toLowerCase();
      }

      // Required check
      if (!val) {
        if (rule.required(typeName)) {
          const label = String(field).replace(/_/g, ' ');
          return res.json({ status: "success", valid: false, error: `${label.charAt(0).toUpperCase() + label.slice(1)} is required` });
        }
        return res.json({ status: "success", valid: true, error: null });
      }

      // Type/format check
      if (rule.test && !rule.test.test(val)) {
        return res.json({ status: "success", valid: false, error: rule.message || 'Invalid value' });
      }

      // Uniqueness check (per profile table, skipping soft-deleted rows and the record being edited)
      if (rule.unique) {
        const pool = getPool();
        for (const u of rule.unique) {
          const params: any[] = [val];
          let sql = `SELECT id FROM ${u.table} WHERE ${u.column} = ?`;
          if (u.table === 'md_caregivers') {
            sql += ' AND is_deleted = 0';
          } else {
            sql += ' AND caregiver_id IN (SELECT id FROM md_caregivers WHERE is_deleted = 0)';
          }
          if (exclude) {
            sql += u.table === 'md_caregivers' ? ' AND id != ?' : ' AND caregiver_id != ?';
            params.push(exclude);
          }
          const [rows]: any = await pool.query(sql + ' LIMIT 1', params);
          if (rows.length > 0) {
            return res.json({ status: "success", valid: false, error: `This ${String(field).replace(/_/g, ' ')} is already registered` });
          }
        }
      }

      return res.json({ status: "success", valid: true, error: null });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Create Caregiver
  app.post("/api/caregivers", rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }), async (req, res) => {
    const { 
      mobile, caregiver_type_id, caregiver_type_name, is_active, profile, specialities, 
      diagnostic_services, qualifications, availability, 
      facilities, associated_doctors, vehicles,
      source, send_welcome_email
    } = req.body;
    if (profile) {
      if (profile.profile_photo) profile.profile_photo = processBase64Image(profile.profile_photo);
      if (profile.profilePhoto) profile.profilePhoto = processBase64Image(profile.profilePhoto);
      if (profile.banner_photo) profile.banner_photo = processBase64Image(profile.banner_photo);
      if (profile.bannerPhoto) profile.bannerPhoto = processBase64Image(profile.bannerPhoto);
      if (profile.medical_license) profile.medical_license = processBase64Image(profile.medical_license);
      if (profile.document_medical_license) profile.document_medical_license = processBase64Image(profile.document_medical_license);
      if (profile.id_evidence) profile.id_evidence = processBase64Image(profile.id_evidence);
      if (profile.document_identity_evidence) profile.document_identity_evidence = processBase64Image(profile.document_identity_evidence);
      if (profile.logo) profile.logo = processBase64Image(profile.logo);
      if (profile.business_logo) profile.business_logo = processBase64Image(profile.business_logo);
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        // 1. Core Record
        const [cResult]: any = await connection.query(
          "INSERT INTO md_caregivers (mobile, caregiver_type_id, is_active, is_verified) VALUES (?, ?, ?, 0)",
          [mobile, caregiver_type_id, is_active !== undefined ? is_active : 1]
        );
        const caregiverId = cResult.insertId;

        // Get type name to handle specific profile storage
        const [typeRows]: any = await connection.query("SELECT name FROM md_caregiver_types WHERE id = ?", [caregiver_type_id]);
        const typeName = typeRows.length > 0 ? typeRows[0].name : '';
        
        try {
          const bizName = profile?.business_name || profile?.businessName || (profile?.first_name ? profile?.first_name + ' ' + (profile?.last_name || '') : '');
          const label = bizName || mobile;
          const [orgRows]: any = await connection.query("SELECT org_name FROM md_org_settings LIMIT 1");
          const orgName = orgRows[0]?.org_name || 'Our Healthcare Network';

          // Admin Notification
          await connection.query(
            "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
            ['New Caregiver Registered', `Caregiver '${label}' (${typeName}) registered.`, 'info', 'admin']
          );

          // User Welcome Notification
          await connection.query(
            "INSERT INTO md_notifications (title, message, type, target_type, user_id, created_at) VALUES (?, ?, ?, ?, ?, NOW())",
            ['Welcome!', `Hi ${bizName || 'there'}, welcome to ${orgName}. Your profile is now live in our network.`, 'info', 'individual', caregiverId]
          );
        } catch(e) {}


        // 2. Profile
        const sp = profile || {};
        
        let profileTable = null;
        if (typeName?.includes('Diagnostic')) profileTable = 'md_caregiver_diagnostic_profiles';
        else if (typeName?.includes('Hospital') || typeName?.includes('Clinic')) profileTable = 'md_caregiver_hospital_profiles';
        else if (typeName?.includes('Drug') || typeName?.includes('Pharmacy')) profileTable = 'md_caregiver_drugstore_profiles';
        else if (typeName?.includes('Ambulance')) profileTable = 'md_caregiver_ambulance_profiles';
        else if (typeName?.includes('Mortuary')) profileTable = 'md_caregiver_mortuary_profiles';

        if (profileTable) {
          await connection.query(
            `INSERT INTO ${profileTable} 
            (caregiver_id, business_name, registration_number, registering_authority, gst_number, national_accreditation, global_accreditation, iso_standards, banner_photo) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              caregiverId,
              sp.business_name || sp.businessName || null,
              sp.registration_number || sp.regNumber || null,
              sp.registering_authority || sp.regAuthority || null,
              sp.gst_number || sp.gstNumber || null,
              sp.national_accreditation || sp.nationalAccreditation || null,
              sp.global_accreditation || sp.globalAccreditation || null,
              sp.iso_standards || sp.isoStandards || null,
              sp.banner_photo || sp.bannerPhoto || null
            ]
          );
        }

        // Always save POC profile in Individual Profiles for many types
        const isIndividualType = true;
        if (isIndividualType) {
          await connection.query(
            `INSERT INTO md_caregiver_individual_profiles 
            (caregiver_id, salutation_id, first_name, last_name, email, whatsapp, date_of_birth, gender, blood_group_id, pincode, address, city, district, state, experience_years, profession, registration_number, profile_photo, document_medical_license, document_identity_evidence) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              caregiverId, 
              sp.salutation_id || null, 
              sp.first_name || sp.name || null, 
              sp.last_name || null, 
              sp.email || null, 
              sp.whatsapp || null,
              sp.date_of_birth || sp.dob || null, 
              sp.gender || null, 
              sp.blood_group_id || null, 
              sp.pincode || null, 
              sp.address || null, 
              sp.city || null, 
              sp.district || null, 
              sp.state || null, 
              sp.experience_years || 0,
              sp.profession || null,
              sp.registration_number || sp.regNumber || null,
              sp.profile_photo || sp.profilePhoto || null,
              sp.document_medical_license || sp.medical_license || null,
              sp.document_identity_evidence || sp.id_evidence || null
            ]
          );
        }

        // 3. Specialities
        if (specialities && Array.isArray(specialities)) {
          for (const specId of specialities) {
            await connection.query("INSERT INTO md_caregiver_specialities (caregiver_id, speciality_id) VALUES (?, ?)", [caregiverId, specId]);
          }
        }

        // 3.1 Diagnostic Services
        if (diagnostic_services && Array.isArray(diagnostic_services)) {
          for (const serviceId of diagnostic_services) {
            await connection.query("INSERT INTO md_caregiver_diagnostic_services (caregiver_id, diagnostic_service_id) VALUES (?, ?)", [caregiverId, serviceId]);
          }
        }

        // 3.2 Facilities
        if (facilities && Array.isArray(facilities)) {
          for (const facId of facilities) {
            await connection.query("INSERT INTO md_caregiver_hospital_facilities (caregiver_id, facility_id) VALUES (?, ?)", [caregiverId, facId]);
          }
        }

        // 3.3 Associated Doctors
        if (associated_doctors && Array.isArray(associated_doctors)) {
          for (const docId of associated_doctors) {
            await connection.query("INSERT INTO md_hospital_associated_doctors (hospital_id, doctor_id) VALUES (?, ?)", [caregiverId, docId]);
          }
        }

        // 3.4 Vehicles
        if (vehicles && Array.isArray(vehicles)) {
          for (const v of vehicles) {
            await connection.query(
              "INSERT INTO md_caregiver_vehicles (caregiver_id, vehicle_number, contact_number, vehicle_image, city, type, model) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [caregiverId, v.vehicle_number || v.registration_number, v.contact_number || null, v.vehicle_image || null, v.city || null, v.type || null, v.model || null]
            );
          }
        }

        // 4. Qualifications
        if (qualifications && Array.isArray(qualifications)) {
          for (const q of qualifications) {
            await connection.query(
              "INSERT INTO md_caregiver_qualifications (caregiver_id, qualification_id, year_of_passing, institute_name, registration_number, registration_authority, other) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [caregiverId, q.qualification_id, q.year_of_passing, q.institute_name, q.registration_number, q.registration_authority, q.other]
            );
          }
        }

        // 5. Availability & Locations
        if (availability && Array.isArray(availability)) {
          const locCache = new Map<string, number>();
          for (let i = 0; i < availability.length; i++) {
            const a = availability[i];
            const weekdays = Array.isArray(a.weekdays) ? a.weekdays.join(',') : (a.weekdays || '');
            const timeSlots = JSON.stringify(a.time_slots || []);

            // Reuse the location row when identical location fields repeat
            // (per-day availability rows share one service location).
            const locKey = JSON.stringify([a.pincode || null, a.address || null, a.city || null, a.district || null, a.state || null, a.latitude ?? null, a.longitude ?? null]);
            let locationId = locCache.get(locKey);
            if (locationId === undefined) {
              const [locResult]: any = await connection.query(
                "INSERT INTO md_caregiver_locations (caregiver_id, pincode, address, city, district, state, latitude, longitude, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [caregiverId, a.pincode || null, a.address || null, a.city || null, a.district || null, a.state || null, a.latitude || null, a.longitude || null, i * 10]
              );
              locationId = locResult.insertId;
              locCache.set(locKey, locationId);
            }

            // Insert Availability
            await connection.query(
              "INSERT INTO md_caregiver_availability (caregiver_id, location_id, weekdays, time_slots, is_24_7, special_attraction, booking_condition, booking_phone, booking_whatsapp, booking_form_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
              [caregiverId, locationId, weekdays, timeSlots, a.is_24_7 || 0, a.special_attraction || null, a.booking_condition || null, a.booking_phone || null, a.booking_whatsapp || null, a.booking_form_url || null]
            );
          }
        }

        await connection.commit();
        if (source === 'website' && send_welcome_email && profile?.email) {
          const cgName = profile.business_name || `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Caregiver';
          void sendTemplatedEmail(pool, 'caregiver_welcome_mail', profile.email, {
            name: cgName,
            type: caregiver_type_name || 'Caregiver',
          });
        }
        res.json({ status: "success", id: caregiverId });
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Update Caregiver
  app.put("/api/caregivers/:id", requireSelfOrAdmin, async (req, res) => {
    const { id } = req.params;
    const { 
      mobile, caregiver_type_id, caregiver_type_name, is_active, profile, specialities, 
      diagnostic_services, qualifications, availability, 
      facilities, associated_doctors, vehicles,
      source, send_welcome_email
    } = req.body;
    if (profile) {
      if (profile.profile_photo) profile.profile_photo = processBase64Image(profile.profile_photo);
      if (profile.profilePhoto) profile.profilePhoto = processBase64Image(profile.profilePhoto);
      if (profile.logo) profile.logo = processBase64Image(profile.logo);
      if (profile.business_logo) profile.business_logo = processBase64Image(profile.business_logo);
      if (profile.banner_photo) profile.banner_photo = processBase64Image(profile.banner_photo);
      if (profile.medical_license) profile.medical_license = processBase64Image(profile.medical_license);
      if (profile.document_medical_license) profile.document_medical_license = processBase64Image(profile.document_medical_license);
      if (profile.id_evidence) profile.id_evidence = processBase64Image(profile.id_evidence);
      if (profile.document_identity_evidence) profile.document_identity_evidence = processBase64Image(profile.document_identity_evidence);
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      // Snapshot every stored image for this caregiver so files replaced or
      // removed by this update can be purged from uploads afterwards.
      const beforeUploads: any[] = [];
      for (const [table, cols] of Object.entries(CAREGIVER_IMAGE_COLUMNS)) {
        beforeUploads.push(...await snapshotUploadValues(pool, table, "caregiver_id = ?", [id], cols));
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        // 1. Update Core (only fields actually present in the request)
        const [existingCore]: any = await connection.query("SELECT is_verified, mobile FROM md_caregivers WHERE id = ?", [id]);
        const wasVerified = existingCore.length > 0 && existingCore[0].is_verified;

        const coreUpdates: string[] = [];
        const coreParams: any[] = [];
        // SECURITY: mobile (login identity), type and activation are
        // admin-managed — a self-editing caregiver cannot change them.
        const adminEditing = isAdminRequest(req);
        if (adminEditing && mobile !== undefined) { coreUpdates.push("mobile = ?"); coreParams.push(mobile); }
        if (adminEditing && caregiver_type_id !== undefined) { coreUpdates.push("caregiver_type_id = ?"); coreParams.push(caregiver_type_id); }
        if (adminEditing && is_active !== undefined) { coreUpdates.push("is_active = ?"); coreParams.push(is_active); }
        if (coreUpdates.length > 0) {
          coreParams.push(id);
          await connection.query(`UPDATE md_caregivers SET ${coreUpdates.join(", ")} WHERE id = ?`, coreParams);
        }

        if (wasVerified) {
          try {
            const label = existingCore[0].mobile || id;
            await connection.query(
              "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
              ['Verified Profile Updated', `Caregiver '${label}' (Verified) has updated their profile details.`, 'info', 'admin']
            );
          } catch (e) {}
        }

        // Get type name to handle specific profile storage
        const [typeRows]: any = await connection.query("SELECT name FROM md_caregiver_types WHERE id = ?", [caregiver_type_id]);
        const typeName = typeRows.length > 0 ? typeRows[0].name : '';

        // 2. Profile
        const sp = profile || {};

        // Shared helper: partial saves must never null out stored data
        const coalesceUpdate = (cols: string[]) => cols.map((c) => `${c} = COALESCE(?, ${c})`).join(', ');

        let profileTable = null;
        if (typeName?.includes('Diagnostic')) profileTable = 'md_caregiver_diagnostic_profiles';
        else if (typeName?.includes('Hospital') || typeName?.includes('Clinic')) profileTable = 'md_caregiver_hospital_profiles';
        else if (typeName?.includes('Drug') || typeName?.includes('Pharmacy')) profileTable = 'md_caregiver_drugstore_profiles';
        else if (typeName?.includes('Ambulance')) profileTable = 'md_caregiver_ambulance_profiles';
        else if (typeName?.includes('Mortuary')) profileTable = 'md_caregiver_mortuary_profiles';

        const bizCols = ['business_name', 'registration_number', 'registering_authority', 'gst_number', 'national_accreditation', 'global_accreditation', 'iso_standards', 'banner_photo'];
        const bizVals = [
          sp.business_name || sp.businessName || null,
          sp.registration_number || sp.regNumber || null,
          sp.registering_authority || sp.regAuthority || null,
          sp.gst_number || sp.gstNumber || null,
          sp.national_accreditation || sp.nationalAccreditation || null,
          sp.global_accreditation || sp.globalAccreditation || null,
          sp.iso_standards || sp.isoStandards || null,
          sp.banner_photo || sp.bannerPhoto || null
        ];

        if (profileTable) {
          await connection.query(
            `INSERT INTO ${profileTable} 
            (caregiver_id, ${bizCols.join(', ')}) 
            VALUES (?, ${bizCols.map(() => '?').join(', ')})
            ON DUPLICATE KEY UPDATE 
            ${coalesceUpdate(bizCols)}`,
            [id, ...bizVals, ...bizVals]
          );
        }

        const individualTypes = ['Diagnostic Center', 'Hospital / Nursing Home / Clinic', 'Drug Store', 'Ambulance', 'Mortuary Van', 'Individual Caregiver'];
        const isIndividualType = true;
        const indCols = ['salutation_id', 'first_name', 'last_name', 'email', 'whatsapp', 'date_of_birth', 'gender', 'blood_group_id', 'pincode', 'address', 'city', 'district', 'state', 'experience_years', 'profession', 'registration_number', 'profile_photo', 'document_medical_license', 'document_identity_evidence'];
        const indVals = [
          sp.salutation_id || null, 
          sp.first_name || sp.name || null, 
          sp.last_name || null, 
          sp.email || null, 
          sp.whatsapp || null,
          sp.date_of_birth || sp.dob || null, 
          sp.gender || null, 
          sp.blood_group_id || null, 
          sp.pincode || null, 
          sp.address || null, 
          sp.city || null, 
          sp.district || null, 
          sp.state || null, 
          sp.experience_years || 0,
          sp.profession || null,
          sp.registration_number || sp.regNumber || null,
          sp.profile_photo || sp.profilePhoto || null,
          sp.document_medical_license || sp.medical_license || sp.medicalLicense || null,
          sp.document_identity_evidence || sp.id_evidence || sp.idEvidence || null
        ];
        if (isIndividualType) {
          await connection.query(
            `INSERT INTO md_caregiver_individual_profiles 
            (caregiver_id, ${indCols.join(', ')}) 
            VALUES (?, ${indCols.map(() => '?').join(', ')})
            ON DUPLICATE KEY UPDATE 
            ${coalesceUpdate(indCols)}`,
            [id, ...indVals, ...indVals]
          );
        }

        // 2.1 Business Profile (POC / branding info, incl. logo)
        const bpCols = ['business_name', 'email', 'pincode', 'address', 'city', 'district', 'state', 'license_number', 'logo'];
        const bpVals = [
          sp.business_name || sp.businessName || null,
          sp.email || null,
          sp.pincode || null,
          sp.address || null,
          sp.city || null,
          sp.district || null,
          sp.state || null,
          sp.license_number || null,
          sp.logo || null
        ];
        await connection.query(
          `INSERT INTO md_caregiver_business_profiles 
          (caregiver_id, ${bpCols.join(', ')}) 
          VALUES (?, ${bpCols.map(() => '?').join(', ')})
          ON DUPLICATE KEY UPDATE 
          ${coalesceUpdate(bpCols)}`,
          [id, ...bpVals, ...bpVals]
        );

        // 3. Specialities
        await connection.query("DELETE FROM md_caregiver_specialities WHERE caregiver_id = ?", [id]);
        if (specialities && Array.isArray(specialities)) {
          for (const specId of specialities) {
            await connection.query("INSERT INTO md_caregiver_specialities (caregiver_id, speciality_id) VALUES (?, ?)", [id, specId]);
          }
        }

        // 3.1 Diagnostic Services
        await connection.query("DELETE FROM md_caregiver_diagnostic_services WHERE caregiver_id = ?", [id]);
        if (diagnostic_services && Array.isArray(diagnostic_services)) {
          for (const serviceId of diagnostic_services) {
            await connection.query("INSERT INTO md_caregiver_diagnostic_services (caregiver_id, diagnostic_service_id) VALUES (?, ?)", [id, serviceId]);
          }
        }

        // 3.2 Facilities
        await connection.query("DELETE FROM md_caregiver_hospital_facilities WHERE caregiver_id = ?", [id]);
        if (facilities && Array.isArray(facilities)) {
          for (const facId of facilities) {
            await connection.query("INSERT INTO md_caregiver_hospital_facilities (caregiver_id, facility_id) VALUES (?, ?)", [id, facId]);
          }
        }

        // 3.3 Associated Doctors
        await connection.query("DELETE FROM md_hospital_associated_doctors WHERE hospital_id = ?", [id]);
        if (associated_doctors && Array.isArray(associated_doctors)) {
          for (const docId of associated_doctors) {
            await connection.query("INSERT INTO md_hospital_associated_doctors (hospital_id, doctor_id) VALUES (?, ?)", [id, docId]);
          }
        }

        // 3.4 Vehicles
        await connection.query("DELETE FROM md_caregiver_vehicles WHERE caregiver_id = ?", [id]);
        if (vehicles && Array.isArray(vehicles)) {
          for (const v of vehicles) {
            await connection.query(
              "INSERT INTO md_caregiver_vehicles (caregiver_id, vehicle_number, contact_number, vehicle_image, city, type, model) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [id, v.vehicle_number || v.registration_number, v.contact_number || null, v.vehicle_image || null, v.city || null, v.type || null, v.model || null]
            );
          }
        }

        // 4. Qualifications
        await connection.query("DELETE FROM md_caregiver_qualifications WHERE caregiver_id = ?", [id]);
        if (qualifications && Array.isArray(qualifications)) {
          for (const q of qualifications) {
            await connection.query(
              "INSERT INTO md_caregiver_qualifications (caregiver_id, qualification_id, year_of_passing, institute_name, registration_number, registration_authority, other) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [id, q.qualification_id, q.year_of_passing, q.institute_name, q.registration_number, q.registration_authority, q.other]
            );
          }
        }

        // 5. Availability & Locations
        await connection.query("DELETE FROM md_caregiver_availability WHERE caregiver_id = ?", [id]);
        await connection.query("DELETE FROM md_caregiver_locations WHERE caregiver_id = ?", [id]);
        if (availability && Array.isArray(availability)) {
          const locCache = new Map<string, number>();
          for (let i = 0; i < availability.length; i++) {
            const a = availability[i];
            const weekdays = Array.isArray(a.weekdays) ? a.weekdays.join(',') : (a.weekdays || '');
            const timeSlots = JSON.stringify(a.time_slots || []);

            // Reuse the location row when identical location fields repeat
            // (per-day availability rows share one service location).
            const locKey = JSON.stringify([a.pincode || null, a.address || null, a.city || null, a.district || null, a.state || null, a.latitude ?? null, a.longitude ?? null]);
            let locationId = locCache.get(locKey);
            if (locationId === undefined) {
              const [locResult]: any = await connection.query(
                "INSERT INTO md_caregiver_locations (caregiver_id, pincode, address, city, district, state, latitude, longitude, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [id, a.pincode || null, a.address || null, a.city || null, a.district || null, a.state || null, a.latitude || null, a.longitude || null, i * 10]
              );
              locationId = locResult.insertId;
              locCache.set(locKey, locationId);
            }

            // Insert Availability
            await connection.query(
              "INSERT INTO md_caregiver_availability (caregiver_id, location_id, weekdays, time_slots, is_24_7, special_attraction, booking_condition, booking_phone, booking_whatsapp, booking_form_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
              [id, locationId, weekdays, timeSlots, a.is_24_7 || 0, a.special_attraction || null, a.booking_condition || null, a.booking_phone || null, a.booking_whatsapp || null, a.booking_form_url || null]
            );
          }
        }

        await connection.commit();

        // After-snapshot: purge upload files that this update removed/replaced
        const afterUploads: any[] = [];
        for (const [table, cols] of Object.entries(CAREGIVER_IMAGE_COLUMNS)) {
          afterUploads.push(...await snapshotUploadValues(pool, table, "caregiver_id = ?", [id], cols));
        }
        deleteReplacedUploads(beforeUploads, afterUploads);

        if (source === 'website' && send_welcome_email && profile?.email) {
          const cgName = profile.business_name || `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Caregiver';
          void sendTemplatedEmail(pool, 'caregiver_welcome_mail', profile.email, {
            name: cgName,
            type: caregiver_type_name || 'Caregiver',
          });
        }

        res.json({ status: "success" });
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Soft Delete Caregiver
  app.delete("/api/caregivers/:id", requireSelfOrAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_caregivers SET is_deleted = 1, deleted_at = NOW() WHERE id = ?", [id]);
      res.json({ status: "success", message: "Caregiver moved to trash" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Restore Caregiver
  app.post("/api/caregivers/:id/restore", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_caregivers SET is_deleted = 0, deleted_at = NULL WHERE id = ?", [id]);
      res.json({ status: "success", message: "Caregiver restored" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Permanent Delete Caregiver
  app.delete("/api/caregivers/:id/permanent", requireAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      // Snapshot every image this caregiver owns, for disk cleanup after the delete
      const orphanUploads: any[] = [];
      for (const [table, cols] of Object.entries(CAREGIVER_IMAGE_COLUMNS)) {
        orphanUploads.push(...await snapshotUploadValues(pool, table, "caregiver_id = ?", [id], cols));
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        
        await connection.query(`DELETE FROM md_caregiver_individual_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_business_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_diagnostic_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_hospital_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_drugstore_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_ambulance_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_mortuary_profiles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_hospital_facilities WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_hospital_associated_doctors WHERE hospital_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_vehicles WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_diagnostic_services WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_specialities WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_qualifications WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_availability WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregiver_locations WHERE caregiver_id = ?`, [id]);
        await connection.query(`DELETE FROM md_caregivers WHERE id = ?`, [id]);
        
        await connection.commit();

        // Row data is gone — now remove the attached image files from disk
        deleteUploadFiles(...orphanUploads);

        res.json({ status: "success", message: "Caregiver permanently deleted" });
      } catch (err: any) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Verify Toggle
  app.put("/api/caregivers/:id/verify", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { is_verified } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_caregivers SET is_verified = ? WHERE id = ?", [is_verified, id]);
      
      try {
        const [rows]: any = await pool.query("SELECT mobile FROM md_caregivers WHERE id = ?", [id]);
        const mobile = rows[0]?.mobile || id;
        const status = is_verified ? 'Verified' : 'Unverified';
        
        // Admin Notification
        await pool.query(
          "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
          ['Verification Change', `Caregiver '${mobile}' state changed to: ${status}`, 'info', 'admin']
        );

        // User Notification
        await pool.query(
          "INSERT INTO md_notifications (title, message, type, target_type, user_id, created_at) VALUES (?, ?, ?, ?, ?, NOW())",
          ['Profile Status Updated', `Your profile verification status has been updated to: ${status}`, is_verified ? 'info' : 'alert', 'individual', id]
        );
      } catch (e) {}

      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Active Toggle
  app.put("/api/caregivers/:id/active", requireAdmin, async (req, res) => {
    const { id } = req.params;
    const { is_active } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query("UPDATE md_caregivers SET is_active = ? WHERE id = ?", [is_active, id]);
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // --- END CAREGIVERS MODULE ---

  app.post("/api/admin/notifications/event", requireAdmin, async (req, res) => {
    const { title, message, type, targetType } = req.body;
    if (!title || !message) return res.status(400).json({ status: "error", message: "Missing required fields" });
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query(
        "INSERT INTO md_notifications (title, message, type, target_type, created_at) VALUES (?, ?, ?, ?, NOW())",
        [title, message, type || 'info', targetType || 'admin']
      );
      res.json({ status: "success" });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Pincode Lookup
  app.get("/api/cities", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows] = await pool.query("SELECT DISTINCT city as name FROM md_pincodes WHERE city IS NOT NULL AND city != '' ORDER BY city ASC");
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/pincodes/:pincode", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(`SELECT * FROM md_pincodes WHERE pincode = ?`, [req.params.pincode]);
      if (rows.length > 0) {
        res.json({ status: "success", data: rows[0] });
      } else {
        res.status(404).json({ status: "error", message: "Pincode not found" });
      }
    } catch (error: any) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Org Settings
  // GET stays public but only returns client-facing columns (never gemini_api_keys)
  const ORG_SETTINGS_PUBLIC_COLUMNS = [
    'id', 'org_name', 'address', 'support_number', 'email', 'website',
    'admin_logo', 'login_logo', 'login_logo_or', 'mobile_logo', 'mobile_logo_or', 'splash_asset', 'test_mode',
    'enable_smart_ai',
    'brand_color', 'accent_color', 'success_color', 'error_color',
    'warning_color', 'info_color', 'heading_text_color', 'body_text_color',
    'heading_font', 'body_font', 'preloader_icon'
  ];

  app.get("/api/org-settings", async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(`SELECT ${ORG_SETTINGS_PUBLIC_COLUMNS.join(", ")} FROM md_org_settings LIMIT 1`);
      res.json({ status: "success", data: rows[0] || {} });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  app.post("/api/org-settings", ...requirePerm('settings.manage'), async (req, res) => {
    const body = req.body;
    if (body.admin_logo) body.admin_logo = processBase64Image(body.admin_logo);
    if (body.login_logo) body.login_logo = processBase64Image(body.login_logo);
    if (body.login_logo_or) body.login_logo_or = processBase64Image(body.login_logo_or);
    if (body.mobile_logo) body.mobile_logo = processBase64Image(body.mobile_logo);
    if (body.mobile_logo_or) body.mobile_logo_or = processBase64Image(body.mobile_logo_or);
    if (body.splash_asset) body.splash_asset = processBase64Image(body.splash_asset);
    if (body.preloader_icon) body.preloader_icon = processBase64Image(body.preloader_icon);
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const ORG_IMAGE_FIELDS = ['admin_logo', 'login_logo', 'login_logo_or', 'mobile_logo', 'mobile_logo_or', 'splash_asset', 'preloader_icon'];
      const oldUploads = await snapshotUploadValues(pool, "md_org_settings", "id = 1", [], ORG_IMAGE_FIELDS);

      const fields = [
        'org_name', 'address', 'support_number', 'email', 'website', 
        'admin_logo', 'login_logo', 'login_logo_or', 'mobile_logo', 'mobile_logo_or', 'splash_asset', 'test_mode',
        'enable_smart_ai', 'gemini_api_keys',
        'brand_color', 'accent_color', 'success_color', 'error_color',
        'warning_color', 'info_color', 'heading_text_color', 'body_text_color',
        'heading_font', 'body_font', 'preloader_icon'
      ];
      
      const updates = [];
      const params = [];
      for (const field of fields) {
        if (body[field] !== undefined) {
          updates.push(`${field} = ?`);
          params.push(body[field]);
        }
      }
      
      if (updates.length > 0) {
        await pool.query(`UPDATE md_org_settings SET ${updates.join(", ")} WHERE id = 1`, params);
      }

      // Purge replaced branding images
      deleteReplacedUploads(oldUploads, ORG_IMAGE_FIELDS.map(f => body[f]));

      res.json({ status: "success" });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  // Email Templates (admin-managed automated emails — uses EMAIL_TEMPLATE_DEFAULTS defined above)

  app.get("/api/email-templates", requireAdmin, async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query("SELECT template_key, subject, body_html FROM md_email_templates WHERE is_active = 1");
      const savedMap = new Map<string, { subject: string; body: string }>();
      for (const r of rows) {
        savedMap.set(String(r.template_key), { subject: r.subject, body: r.body_html });
      }
      const data = Object.entries(EMAIL_TEMPLATE_DEFAULTS).map(([key, def]) => {
        const saved = savedMap.get(key);
        return {
          id: key,
          name: def.name,
          description: def.description,
          subject: saved?.subject ?? def.subject,
          body: saved?.body ?? def.body
        };
      });
      res.json({ status: "success", data });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  app.post("/api/email-templates", requireAdmin, async (req, res) => {
    const { id, subject, body } = req.body || {};
    if (!id || !subject || body === undefined) {
      return res.status(400).json({ status: "error", message: "Missing required fields" });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await pool.query(
        `INSERT INTO md_email_templates (template_key, subject, body_html) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE subject = VALUES(subject), body_html = VALUES(body_html), is_active = 1`,
        [String(id), String(subject), String(body)]
      );
      res.json({ status: "success" });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  // Smart AI assist (server-side Gemini keys — keys never reach the client)
  app.post("/api/ai/assist", requireAdmin, async (req, res) => {
    const { prompt } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ status: "error", message: "Prompt is required." });
    }
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [orgRows]: any = await pool.query("SELECT gemini_api_keys FROM md_org_settings LIMIT 1");
      const rawKeys = orgRows[0]?.gemini_api_keys;
      let keys: string[] = [];
      if (rawKeys) {
        const raw = String(rawKeys).trim();
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            // Admin panel stores keys as [{ key, active, balance }, ...]
            keys = parsed
              .filter((k: any) => !(k && typeof k === 'object' && k.active === false))
              .map((k: any) => (typeof k === 'string' ? k : k?.key))
              .filter((k: any) => typeof k === 'string' && k.trim());
          }
        } catch {
          keys = raw.split(/[\n,]/).map((k: string) => k.trim()).filter(Boolean);
        }
      }

      if (keys.length === 0) {
        return res.status(503).json({ status: "error", message: "AI not configured" });
      }

      const apiKey = keys[Math.floor(Math.random() * keys.length)];
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt.trim()
      });
      const text = response.text || '';
      if (!text.trim()) {
        return res.status(500).json({ status: "error", message: "AI returned an empty response." });
      }
      res.json({ status: "success", text });
    } catch (error: any) {
      console.error("AI assist failed:", error);
      res.status(500).json({ status: "error", message: error?.message || "AI request failed." });
    }
  });

  // SMTP Settings
  app.get("/api/smtp-settings", ...requirePerm('settings.manage'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(`SELECT * FROM md_smtp_settings LIMIT 1`);
      const row: any = rows[0] || {};
      // Never return the SMTP password to the client.
      const { password: _smtpPassword, ...smtpSafe } = row;
      res.json({ status: "success", data: smtpSafe });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  app.post("/api/smtp-settings", ...requirePerm('settings.manage'), async (req, res) => {
    const body = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      const fields = ['host', 'port', 'username', 'password', 'encryption', 'from_name', 'from_email'];
      const updates = [];
      const params = [];
      for (const field of fields) {
        if (body[field] !== undefined) {
          updates.push(`${field} = ?`);
          params.push(body[field]);
        }
      }
      
      if (updates.length > 0) {
        await pool.query(`UPDATE md_smtp_settings SET ${updates.join(", ")} WHERE id = 1`, params);
      }
      res.json({ status: "success" });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  app.post("/api/smtp-settings/test", ...requirePerm('settings.manage'), async (req, res) => {
    const { host, port, username, password, encryption, from_name, from_email, testEmail } = req.body;
    if (!host || !port) {
      return res.status(400).json({ status: "error", message: "SMTP Host and Port are required." });
    }
    try {
      const numericPort = Number(port);
      const isSSL = encryption === 'SSL' || numericPort === 465;
      const transporter = nodemailer.createTransport({
        host,
        port: numericPort,
        secure: isSSL,
        requireTLS: encryption === 'TLS',
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        auth: username ? { user: username, pass: password || '' } : undefined,
      });

      await transporter.verify();

      if (testEmail && String(testEmail).trim()) {
        await transporter.sendMail({
          from: `"${from_name || 'Mo Daaktar'}" <${from_email || username || 'no-reply@modaaktar.com'}>`,
          to: String(testEmail).trim(),
          subject: 'MoDaaktar SMTP Connection Test',
          html: '<p>Your SMTP configuration is working properly.</p>'
        });
        return res.json({ status: "success", message: `Connected and sent test email to ${String(testEmail).trim()}.` });
      }

      res.json({ status: "success", message: `SMTP connection verified (${host}:${numericPort}).` });
    } catch (error: any) {
      res.status(400).json({ status: "error", message: error?.message || "SMTP connection failed." });
    }
  });

  // Backups
  // ---- Database backups -------------------------------------------------
  // Backups are real SQL dumps stored in the md_backups.content column of
  // the remote MySQL database. Rationale: on Vercel serverless the
  // filesystem is ephemeral (/tmp), so durable backup storage must live in
  // the database itself. Locally (XAMPP) the same mechanism is used for
  // parity.

  const escIdent = (v: string) => '`' + String(v).replace(/`/g, '``') + '`';
  const escVal = (v: any): string => {
    if (v === null || v === undefined) return 'NULL';
    if (typeof v === 'number' || typeof v === 'bigint') return String(v);
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (v instanceof Date) return `'${v.toISOString().slice(0, 19).replace('T', ' ')}'`;
    if (Buffer.isBuffer(v)) return `X'${v.toString('hex').toUpperCase()}'`;
    const s = String(v)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t')
      .replace(/\0/g, '\\0')
      .replace(/\x1a/g, '\\Z');
    return `'${s}'`;
  };

  // md_backups.content was added after the original table schema — add it
  // lazily if the deployment predates it.
  const ensureBackupContentColumn = async (mysqlPool: mysql.Pool) => {
    const [cols]: any = await mysqlPool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'md_backups' AND COLUMN_NAME = 'content'`,
      [process.env.MYSQL_DATABASE]
    );
    if (!cols || cols.length === 0) {
      await mysqlPool.query('ALTER TABLE md_backups ADD COLUMN content LONGTEXT NULL');
    }
  };

  // Generate a full SQL dump of every table except md_backups itself
  // (excluding it prevents dumps from recursively containing dumps).
  const generateSqlDump = async (mysqlPool: mysql.Pool): Promise<string> => {
    const [tables]: any = await mysqlPool.query('SHOW TABLES');
    const tableNames: string[] = tables.map((r: any) => Object.values(r)[0]).filter((n: any) => n !== 'md_backups');
    const statements: string[] = [
      '-- MoDaaktar database backup (full SQL dump)',
      `-- Generated: ${new Date().toISOString()}`,
      'SET FOREIGN_KEY_CHECKS=0;',
    ];
    for (const t of tableNames) {
      const [create]: any = await mysqlPool.query(`SHOW CREATE TABLE ${escIdent(t)}`);
      statements.push('', `-- Table: ${t}`, `DROP TABLE IF EXISTS ${escIdent(t)};`, `${create[0]['Create Table']};`);
      const [rows]: any = await mysqlPool.query(`SELECT * FROM ${escIdent(t)}`);
      const BATCH = 50;
      for (let i = 0; i < rows.length; i += BATCH) {
        const batch = rows.slice(i, i + BATCH);
        const cols = Object.keys(batch[0]).map(escIdent).join(', ');
        const values = batch.map((row: any) => `(${Object.values(row).map(escVal).join(', ')})`).join(',\n  ');
        statements.push(`INSERT INTO ${escIdent(t)} (${cols}) VALUES\n  ${values};`);
      }
    }
    statements.push('', 'SET FOREIGN_KEY_CHECKS=1;');
    return statements.join('\n');
  };

  app.get("/api/backups", ...requirePerm('settings.manage'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      const [rows]: any = await pool.query(
        `SELECT id, filename, size, type, status, created_at, (content IS NOT NULL) AS has_content
         FROM md_backups ORDER BY created_at DESC`
      );
      res.json({ status: "success", data: rows });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  app.post("/api/backups/trigger", ...requirePerm('settings.manage'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await ensureBackupContentColumn(pool);

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `backup-${timestamp}.sql`;

      // Real dump: every table except the backups registry itself
      const content = await generateSqlDump(pool);
      const sizeBytes = Buffer.byteLength(content, 'utf8');
      const size = sizeBytes >= 1024 * 1024
        ? (sizeBytes / (1024 * 1024)).toFixed(2) + ' MB'
        : (sizeBytes / 1024).toFixed(1) + ' KB';

      await pool.query(
        "INSERT INTO md_backups (filename, size, type, status, content) VALUES (?, ?, 'manual', 'success', ?)",
        [filename, size, content]
      );

      res.json({ status: "success", message: `Snapshot created (${size}) and stored in the database. Use Download to save a copy.` });
    } catch (error: any) {
      console.error('Backup trigger failed:', error);
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/backups/download/:id", ...requirePerm('settings.manage'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await ensureBackupContentColumn(pool);

      const [rows]: any = await pool.query('SELECT filename, content FROM md_backups WHERE id = ?', [req.params.id]);
      if (!rows || rows.length === 0) return res.status(404).json({ status: "error", message: "Backup not found" });
      if (!rows[0].content) return res.status(400).json({ status: "error", message: "This backup has no stored content (legacy record). Create a new snapshot." });

      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${String(rows[0].filename).replace(/"/g, '')}"`);
      res.send(rows[0].content);
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  app.post("/api/backups/restore/:id", ...requirePerm('settings.manage'), async (req, res) => {
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      await ensureBackupContentColumn(pool);

      const [rows]: any = await pool.query('SELECT filename, content FROM md_backups WHERE id = ?', [req.params.id]);
      if (!rows || rows.length === 0) return res.status(404).json({ status: "error", message: "Backup not found" });
      if (!rows[0].content) return res.status(400).json({ status: "error", message: "This backup has no stored content (legacy record) and cannot be restored. Create a new snapshot first." });

      // Safety net: snapshot the CURRENT state first. DDL statements cannot be
      // rolled back, so if the restore fails halfway the admin can restore
      // this auto-snapshot to recover.
      try {
        const safetyContent = await generateSqlDump(pool);
        const safetyName = `pre-restore-safety-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`;
        const safetyBytes = Buffer.byteLength(safetyContent, 'utf8');
        const safetySize = safetyBytes >= 1024 * 1024
          ? (safetyBytes / (1024 * 1024)).toFixed(2) + ' MB'
          : (safetyBytes / 1024).toFixed(1) + ' KB';
        await pool.query(
          "INSERT INTO md_backups (filename, size, type, status, content) VALUES (?, ?, 'auto', 'success', ?)",
          [safetyName, safetySize, safetyContent]
        );
      } catch (safetyError) {
        console.error('Pre-restore safety snapshot failed — aborting restore:', safetyError);
        return res.status(500).json({ status: "error", message: "Could not create the pre-restore safety snapshot. Restore aborted for your safety. Check database permissions/disk space." });
      }

      // Strip '--' comment lines from each chunk first (a comment line can
      // prefix a real statement, e.g. "-- Table: x\nDROP TABLE ..."), then
      // drop empty chunks.
      const statements = String(rows[0].content)
        .split(';\n')
        .map((s: string) =>
          s.split('\n').filter((line: string) => !line.trim().startsWith('--')).join('\n').trim()
        )
        .filter((s: string) => s.length > 0);

      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.query('SET FOREIGN_KEY_CHECKS=0');
        for (const stmt of statements) {
          await conn.query(stmt);
        }
        await conn.query('SET FOREIGN_KEY_CHECKS=1');
        await conn.commit();
      } catch (restoreError) {
        await conn.rollback();
        throw restoreError;
      } finally {
        conn.release();
      }

      res.json({ status: "success", message: `Database restored from ${rows[0].filename}. All data was replaced with the snapshot.` });
    } catch (error: any) {
      console.error('Restore failed:', error);
      res.status(500).json({ status: "error", message: `Restore failed: ${error.message}` });
    }
  });

  app.post("/api/send-email", requireAdmin, async (req, res) => {
    const { to, subject, body } = req.body;
    try {
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });

      const [smtpRows]: any = await pool.query("SELECT * FROM md_smtp_settings LIMIT 1");
      if (!smtpRows || smtpRows.length === 0) {
        return res.status(400).json({ status: "error", message: "SMTP not configured" });
      }

      const smtp = smtpRows[0];
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: {
          user: smtp.username,
          pass: smtp.password
        }
      });

      await transporter.sendMail({
        from: `"${smtp.from_name}" <${smtp.from_email}>`,
        to,
        subject,
        html: body.replace(/\n/g, '<br/>')
      });

      res.json({ status: "success", message: "Email transmitted successfully" });
    } catch (error: any) {
      console.error("Email sending failed:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.delete("/api/backups/:id", ...requirePerm('settings.manage'), async (req, res) => {
    try {
      const { id } = req.params;
      const pool = getPool();
      if (!pool) return res.status(500).json({ status: "error", message: "Database not configured" });
      
      await pool.query("DELETE FROM md_backups WHERE id = ?", [id]);
      res.json({ status: "success", message: "Backup record purged from registry." });
    } catch (error: any) { res.status(500).json({ status: "error", message: error.message }); }
  });

  // API catch-all: meaningful JSON 404 for unknown API routes
  // (must come after all routes, before the SPA static fallback)
  app.use('/api', (req, res) => {
    res.status(404).json({
      status: 'error',
      error: 'Not Found',
      message: `API route ${req.method} ${req.originalUrl} does not exist. Check the endpoint path and method.`,
    });
  });

  // Central error handler: meaningful JSON 500s for unhandled errors
  app.use((err: any, req: any, res: any, _next: any) => {
    console.error('Unhandled server error:', req?.method, req?.originalUrl, err);
    if (res.headersSent) return _next(err);
    const isProd = process.env.NODE_ENV === 'production';
    res.status(err?.status || 500).json({
      status: 'error',
      error: err?.status === 413 ? 'Payload Too Large' : 'Internal Server Error',
      message: isProd
        ? 'Something went wrong on our side while processing your request. Please try again shortly — if it keeps happening, contact support.'
        : String(err?.message || err),
    });
  });

  return app;
}

async function startServer() {
  const app = await createApp();
  const PORT = parseInt(process.env.PORT || "3000", 10);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Resolve the built frontend (dist/ with index.html) from candidate
    // locations: dev/source runs have it under APP_ROOT; bundled runs on
    // hosts like Hostinger may keep it as a sibling of dist-server/, under
    // the process cwd, or in public_html. Logging the choice makes a
    // missing-frontend deploy diagnosable from the app's stderr log.
    const candidates = [
      path.join(APP_ROOT, 'dist'),
      path.join(APP_ROOT, '..', 'dist'),
      path.join(process.cwd(), 'dist'),
      path.join(process.cwd(), '..', 'dist'),
      path.join(process.cwd(), '..', 'public_html', 'dist'),
    ];
    const distPath = candidates.find((c) => fs.existsSync(path.join(c, 'index.html')))
      ?? path.join(APP_ROOT, '..', 'dist');
    console.log(
      `[static] serving SPA from: ${distPath}`,
      fs.existsSync(path.join(distPath, 'index.html'))
        ? '(index.html found)'
        : '(WARNING: index.html NOT found — pages will 404)'
    );
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

if (!IS_VERCEL) {
  startServer();
}
