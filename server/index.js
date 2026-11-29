import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import {
  ROOT_DIR,
  UPLOADS_DIR,
  db,
  initDb,
  runTransaction,
  seedSampleData,
  clearTransactionsOnly,
  clearAllData,
  hashPin,
  verifyPin,
  generateSessionToken,
} from './db.js';

initDb();

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const SESSION_COOKIE_NAME = 'inzutrack_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

app.set('trust proxy', 1);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));

function parseCookies(req) {
  const header = req.headers.cookie;
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function setSessionCookie(req, res, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const row = db
    .prepare(`
      SELECT
        s.id, s.name, s.role, s.color, s.is_admin, s.has_custom_pin,
        sess.expires_at
      FROM sessions sess
      JOIN siblings s ON s.id = sess.sibling_id
      WHERE sess.token = ?
    `)
    .get(token);

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: Number(row.id),
    name: row.name,
    role: row.role,
    color: row.color,
    is_admin: Number(row.is_admin || 0),
    has_custom_pin: Number(row.has_custom_pin || 0),
  };
}

function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  req.user = user;
  next();
}

app.use('/uploads', requireAuth, express.static(UPLOADS_DIR));

const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : '.bin';
    const base = path
      .basename(file.originalname || 'receipt', ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .slice(0, 40)
      .replace(/^-+|-+$/g, '') || 'receipt';
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${base}-${unique}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return cb(new Error('Only JPG, PNG, WEBP, or PDF files up to 10MB are allowed.'));
    }
    cb(null, true);
  },
});

function toInt(val, fallback = null) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? Math.round(num) : fallback;
}

function toFloat(val, fallback = 1) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function nullableId(val) {
  if (val === undefined || val === null || val === '' || val === 'null') return null;
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function csvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getDashboardPayload() {
  const settings = db.prepare('SELECT * FROM project_settings WHERE id = 1').get();
  const siblingsRaw = db
    .prepare('SELECT id, name, role, color, phone, committed_amount, sort_order, is_admin, has_custom_pin FROM siblings ORDER BY sort_order ASC, id ASC')
    .all();
  const phasesRaw = db.prepare('SELECT * FROM phases ORDER BY sort_order ASC, id ASC').all();
  const unitsRaw = db.prepare('SELECT * FROM rental_units ORDER BY id ASC').all();
  const tasksRaw = db.prepare('SELECT * FROM tasks ORDER BY phase_id ASC, sort_order ASC, id ASC').all();

  const contribAgg = db
    .prepare(`
      SELECT
        sibling_id,
        COALESCE(SUM(amount), 0) AS total_contributed,
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_contributed,
        COALESCE(SUM(CASE WHEN status != 'verified' THEN amount ELSE 0 END), 0) AS pending_contributed,
        COUNT(*) AS entry_count
      FROM contributions
      GROUP BY sibling_id
    `)
    .all();

  const contribMap = new Map(contribAgg.map((r) => [Number(r.sibling_id), r]));

  const totalCommitted = siblingsRaw.reduce((acc, s) => acc + Number(s.committed_amount || 0), 0);
  const projectedMonthlyRent = unitsRaw.reduce((acc, u) => acc + Number(u.expected_monthly_rent || 0), 0);

  const siblings = siblingsRaw.map((s) => {
    const agg = contribMap.get(Number(s.id));
    const contributed = Number(agg?.total_contributed || 0);
    const verifiedContributed = Number(agg?.verified_contributed || 0);
    const pendingContributed = Number(agg?.pending_contributed || 0);
    const committed = Number(s.committed_amount || 0);
    const remaining = Math.max(0, committed - contributed);
    const pct = committed > 0 ? Math.min(100, Math.round((contributed / committed) * 1000) / 10) : 0;
    const sharePct = totalCommitted > 0 ? (committed / totalCommitted) * 100 : 25;
    const projectedMonthlyShare = Math.round((projectedMonthlyRent * sharePct) / 100);
    return {
      ...s,
      contributed,
      verifiedContributed,
      pendingContributed,
      remaining,
      pct,
      sharePct: Math.round(sharePct * 10) / 10,
      projectedMonthlyShare,
      entryCount: Number(agg?.entry_count || 0),
    };
  });

  const expenseTotals = db
    .prepare(`
      SELECT
        COALESCE(SUM(total_amount), 0) AS total_spent,
        COALESCE(SUM(CASE WHEN status = 'verified' THEN total_amount ELSE 0 END), 0) AS verified_spent,
        COALESCE(SUM(CASE WHEN status != 'verified' THEN total_amount ELSE 0 END), 0) AS pending_spent
      FROM expenses
    `)
    .get();

  const contribTotals = db
    .prepare(`
      SELECT
        COALESCE(SUM(amount), 0) AS total_contributed,
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_contributed,
        COALESCE(SUM(CASE WHEN status != 'verified' THEN amount ELSE 0 END), 0) AS pending_contributed
      FROM contributions
    `)
    .get();

  const phaseAgg = db
    .prepare(`
      SELECT
        phase_id,
        COALESCE(SUM(total_amount), 0) AS spent
      FROM expenses
      WHERE phase_id IS NOT NULL
      GROUP BY phase_id
    `)
    .all();
  const phaseSpentMap = new Map(phaseAgg.map((r) => [Number(r.phase_id), Number(r.spent || 0)]));

  const phases = phasesRaw.map((p) => {
    const spent = phaseSpentMap.get(Number(p.id)) || 0;
    const phaseTasks = tasksRaw.filter((t) => Number(t.phase_id) === Number(p.id));
    const completedTaskCount = phaseTasks.filter((t) => Number(t.is_completed) === 1).length;
    const allocated = Number(p.allocated_budget || 0);
    const utilizationPct = allocated > 0 ? Math.round((spent / allocated) * 1000) / 10 : 0;
    return {
      ...p,
      spent,
      remaining: allocated - spent,
      taskCount: phaseTasks.length,
      completedTaskCount,
      utilizationPct,
    };
  });

  const monthlyContrib = db
    .prepare(`
      SELECT substr(contribution_date, 1, 7) AS month, COALESCE(SUM(amount), 0) AS total
      FROM contributions
      WHERE length(contribution_date) >= 7
      GROUP BY substr(contribution_date, 1, 7)
    `)
    .all();

  const monthlyExpense = db
    .prepare(`
      SELECT substr(expense_date, 1, 7) AS month, COALESCE(SUM(total_amount), 0) AS total
      FROM expenses
      WHERE length(expense_date) >= 7
      GROUP BY substr(expense_date, 1, 7)
    `)
    .all();

  const monthSet = new Set([
    ...monthlyContrib.map((m) => m.month),
    ...monthlyExpense.map((m) => m.month),
  ]);
  const mcMap = new Map(monthlyContrib.map((m) => [m.month, Number(m.total || 0)]));
  const meMap = new Map(monthlyExpense.map((m) => [m.month, Number(m.total || 0)]));
  const monthlySeries = Array.from(monthSet)
    .sort()
    .map((month) => ({
      month,
      contributed: mcMap.get(month) || 0,
      spent: meMap.get(month) || 0,
    }));

  const pendingContributions = db
    .prepare(`
      SELECT c.*, s.name AS sibling_name, s.color AS sibling_color
      FROM contributions c
      JOIN siblings s ON s.id = c.sibling_id
      WHERE c.status != 'verified'
      ORDER BY c.contribution_date DESC, c.id DESC
    `)
    .all();

  const pendingExpenses = db
    .prepare(`
      SELECT e.*, p.name AS phase_name, s.name AS paid_by_name, s.color AS paid_by_color
      FROM expenses e
      LEFT JOIN phases p ON p.id = e.phase_id
      LEFT JOIN siblings s ON s.id = e.paid_by_sibling_id
      WHERE e.status != 'verified'
      ORDER BY e.expense_date DESC, e.id DESC
    `)
    .all();

  const recentContribs = db
    .prepare(`
      SELECT
        c.id,
        'contribution' AS kind,
        c.amount AS amount,
        c.contribution_date AS activity_date,
        c.payment_method AS subtitle,
        s.name AS title,
        s.color AS badge_color,
        c.status AS status,
        c.created_at AS created_at
      FROM contributions c
      JOIN siblings s ON s.id = c.sibling_id
      ORDER BY c.contribution_date DESC, c.id DESC
      LIMIT 8
    `)
    .all();

  const recentExpenses = db
    .prepare(`
      SELECT
        e.id,
        'expense' AS kind,
        e.total_amount AS amount,
        e.expense_date AS activity_date,
        COALESCE(e.supplier_name, e.expense_type) AS subtitle,
        e.title AS title,
        COALESCE(s.color, '#C2410C') AS badge_color,
        e.status AS status,
        e.created_at AS created_at
      FROM expenses e
      LEFT JOIN siblings s ON s.id = e.paid_by_sibling_id
      ORDER BY e.expense_date DESC, e.id DESC
      LIMIT 8
    `)
    .all();

  const recentActivity = [...recentContribs, ...recentExpenses]
    .sort((a, b) => {
      const dateCmp = String(b.activity_date).localeCompare(String(a.activity_date));
      if (dateCmp !== 0) return dateCmp;
      return String(b.created_at).localeCompare(String(a.created_at));
    })
    .slice(0, 12);

  const totalTarget = Number(settings?.total_target_budget || 50000000);
  const totalContributed = Number(contribTotals?.total_contributed || 0);
  const verifiedContributed = Number(contribTotals?.verified_contributed || 0);
  const pendingContributed = Number(contribTotals?.pending_contributed || 0);
  const totalSpent = Number(expenseTotals?.total_spent || 0);
  const verifiedSpent = Number(expenseTotals?.verified_spent || 0);
  const pendingSpent = Number(expenseTotals?.pending_spent || 0);
  const tasksTotal = tasksRaw.length;
  const tasksCompleted = tasksRaw.filter((t) => Number(t.is_completed) === 1).length;
  const projectedAnnualRent = projectedMonthlyRent * 12;
  const paybackYears =
    projectedAnnualRent > 0 ? Math.round((totalTarget / projectedAnnualRent) * 10) / 10 : null;

  return {
    settings,
    summary: {
      totalTarget,
      totalCommitted,
      totalContributed,
      verifiedContributed,
      pendingContributed,
      totalSpent,
      verifiedSpent,
      pendingSpent,
      cashAvailable: totalContributed - totalSpent,
      remainingToContribute: Math.max(0, totalCommitted - totalContributed),
      budgetRemaining: totalTarget - totalSpent,
      tasksCompleted,
      tasksTotal,
      pendingVerificationCount: pendingContributions.length + pendingExpenses.length,
      projectedMonthlyRent,
      projectedAnnualRent,
      paybackYears,
    },
    siblings,
    phases,
    monthlySeries,
    pendingQueue: {
      contributions: pendingContributions,
      expenses: pendingExpenses,
    },
    recentActivity,
  };
}

// Public Health & Auth Endpoints
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/profiles', (_req, res) => {
  const settings = db
    .prepare('SELECT project_name, location, is_sample_data FROM project_settings WHERE id = 1')
    .get();
  const siblings = db
    .prepare('SELECT id, name, role, color, has_custom_pin FROM siblings ORDER BY sort_order ASC, id ASC')
    .all();
  res.json({
    project_name: settings?.project_name || 'InzuTrack',
    location: settings?.location || '',
    is_sample_data: Number(settings?.is_sample_data ?? 1),
    siblings,
  });
});

app.get('/api/auth/me', (req, res) => {
  const user = getSessionUser(req);
  if (!user) {
    return res.json({ authenticated: false, user: null });
  }
  res.json({ authenticated: true, user });
});

app.post('/api/auth/login', (req, res) => {
  const siblingId = toInt(req.body?.siblingId);
  const pin = String(req.body?.pin ?? '').trim();
  if (!siblingId || !pin) {
    return res.status(400).json({ error: 'Please select a sibling and enter your PIN.' });
  }

  const sib = db.prepare('SELECT * FROM siblings WHERE id = ?').get(siblingId);
  if (!sib || !verifyPin(pin, sib.pin_hash)) {
    return res.status(401).json({ error: 'Incorrect PIN. Please try again.' });
  }

  const token = generateSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();

  // Prune expired sessions and store new 30-day session
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare('INSERT INTO sessions (token, sibling_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    sib.id,
    now.toISOString(),
    expiresAt
  );

  setSessionCookie(req, res, token);
  res.json({
    ok: true,
    user: {
      id: Number(sib.id),
      name: sib.name,
      role: sib.role,
      color: sib.color,
      is_admin: Number(sib.is_admin || 0),
      has_custom_pin: Number(sib.has_custom_pin || 0),
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Protect all remaining /api/* endpoints
app.use('/api', requireAuth);

app.post('/api/auth/change-pin', (req, res) => {
  const { targetSiblingId, currentPin, newPin } = req.body || {};
  const trimmedNewPin = String(newPin ?? '').trim();
  if (trimmedNewPin.length < 4 || trimmedNewPin.length > 12) {
    return res.status(400).json({ error: 'New PIN must be between 4 and 12 characters.' });
  }

  const targetId = targetSiblingId ? Number(targetSiblingId) : req.user.id;
  const isSelf = targetId === req.user.id;

  if (!isSelf && req.user.is_admin !== 1) {
    return res.status(403).json({ error: 'Only the project admin (Treasurer) can reset another sibling PIN.' });
  }

  const target = db.prepare('SELECT * FROM siblings WHERE id = ?').get(targetId);
  if (!target) {
    return res.status(404).json({ error: 'Sibling not found.' });
  }

  if (isSelf && !verifyPin(String(currentPin ?? '').trim(), target.pin_hash)) {
    return res.status(400).json({ error: 'Current PIN is incorrect.' });
  }

  const newHash = hashPin(trimmedNewPin);
  db.prepare('UPDATE siblings SET pin_hash = ?, has_custom_pin = 1 WHERE id = ?').run(newHash, targetId);

  if (!isSelf) {
    db.prepare('DELETE FROM sessions WHERE sibling_id = ?').run(targetId);
  }

  res.json({ ok: true, targetSiblingId: targetId });
});

// Dashboard
app.get('/api/dashboard', (_req, res) => {
  res.json(getDashboardPayload());
});

// Settings & Siblings
app.get('/api/settings', (_req, res) => {
  const settings = db.prepare('SELECT * FROM project_settings WHERE id = 1').get();
  const siblings = db
    .prepare('SELECT id, name, role, color, phone, committed_amount, sort_order, is_admin, has_custom_pin FROM siblings ORDER BY sort_order ASC, id ASC')
    .all();
  res.json({ settings, siblings });
});

app.put('/api/settings', (req, res) => {
  const { settings, siblings } = req.body || {};
  if (!settings) {
    return res.status(400).json({ error: 'Missing settings payload.' });
  }

  const now = new Date().toISOString();

  runTransaction(() => {
    db.prepare(`
      UPDATE project_settings
      SET project_name = ?,
          location = ?,
          currency = ?,
          total_target_budget = ?,
          start_date = ?,
          target_completion_date = ?,
          notes = ?,
          updated_at = ?
      WHERE id = 1
    `).run(
      String(settings.project_name || 'Family Rental Project').trim(),
      String(settings.location || '').trim(),
      String(settings.currency || 'RWF').trim(),
      toInt(settings.total_target_budget, 50000000),
      settings.start_date || '',
      settings.target_completion_date || '',
      settings.notes || '',
      now
    );

    if (Array.isArray(siblings)) {
      const updateSib = db.prepare(`
        UPDATE siblings
        SET name = ?, role = ?, color = ?, phone = ?, committed_amount = ?, sort_order = ?
        WHERE id = ?
      `);
      const insertSib = db.prepare(`
        INSERT INTO siblings (name, role, color, phone, committed_amount, sort_order)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      siblings.forEach((s, idx) => {
        const name = String(s.name || `Sibling ${idx + 1}`).trim();
        const role = String(s.role || 'Co-Owner').trim();
        const color = String(s.color || '#0F5132').trim();
        const phone = String(s.phone || '').trim();
        const committed = Math.max(0, toInt(s.committed_amount, 12500000));
        const sortOrder = toInt(s.sort_order, idx + 1);
        if (s.id) {
          updateSib.run(name, role, color, phone, committed, sortOrder, Number(s.id));
        } else {
          insertSib.run(name, role, color, phone, committed, sortOrder);
        }
      });
    }
  });

  const updatedSettings = db.prepare('SELECT * FROM project_settings WHERE id = 1').get();
  const updatedSiblings = db
    .prepare('SELECT id, name, role, color, phone, committed_amount, sort_order, is_admin, has_custom_pin FROM siblings ORDER BY sort_order ASC, id ASC')
    .all();
  res.json({ settings: updatedSettings, siblings: updatedSiblings });
});

// Contributions
app.get('/api/contributions', (req, res) => {
  const { siblingId, status, method, search } = req.query;
  const clauses = [];
  const params = [];

  if (siblingId && siblingId !== 'all') {
    clauses.push('c.sibling_id = ?');
    params.push(Number(siblingId));
  }
  if (status && status !== 'all') {
    clauses.push('c.status = ?');
    params.push(String(status));
  }
  if (method && method !== 'all') {
    clauses.push('c.payment_method = ?');
    params.push(String(method));
  }
  if (search && String(search).trim() !== '') {
    const q = `%${String(search).trim().toLowerCase()}%`;
    clauses.push('(LOWER(s.name) LIKE ? OR LOWER(COALESCE(c.reference_code, "")) LIKE ? OR LOWER(COALESCE(c.notes, "")) LIKE ?)');
    params.push(q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT
        c.*,
        s.name AS sibling_name,
        s.color AS sibling_color,
        lb.name AS logged_by_name,
        vb.name AS verified_by_name
      FROM contributions c
      JOIN siblings s ON s.id = c.sibling_id
      LEFT JOIN siblings lb ON lb.id = c.logged_by_sibling_id
      LEFT JOIN siblings vb ON vb.id = c.verified_by_sibling_id
      ${where}
      ORDER BY c.contribution_date DESC, c.id DESC
    `)
    .all(...params);

  res.json(rows);
});

app.post('/api/contributions', upload.single('receipt'), (req, res) => {
  const body = req.body || {};
  const siblingId = toInt(body.sibling_id);
  const amount = toInt(body.amount);
  const contributionDate = String(body.contribution_date || '').trim();
  const paymentMethod = String(body.payment_method || 'MTN MoMo').trim();

  if (!siblingId || !amount || amount <= 0 || !contributionDate) {
    return res.status(400).json({ error: 'Sibling, positive amount, and date are required.' });
  }

  const now = new Date().toISOString();
  const status = body.status === 'verified' ? 'verified' : 'pending';
  const loggedById = req.user.id;
  const verifiedById = status === 'verified' ? req.user.id : null;
  const verifiedAt = status === 'verified' ? now : null;
  const receiptPath = req.file ? `/uploads/${req.file.filename}` : null;

  const result = db
    .prepare(`
      INSERT INTO contributions (
        sibling_id, amount, contribution_date, payment_method, reference_code,
        notes, receipt_path, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      siblingId,
      amount,
      contributionDate,
      paymentMethod,
      String(body.reference_code || '').trim(),
      String(body.notes || '').trim(),
      receiptPath,
      status,
      loggedById,
      verifiedById,
      verifiedAt,
      now
    );

  const created = db.prepare('SELECT * FROM contributions WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/contributions/:id', upload.single('receipt'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM contributions WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Contribution not found.' });
  }

  const body = req.body || {};
  const siblingId = toInt(body.sibling_id, existing.sibling_id);
  const amount = toInt(body.amount, existing.amount);
  const contributionDate = String(body.contribution_date || existing.contribution_date).trim();
  const paymentMethod = String(body.payment_method || existing.payment_method).trim();

  if (!siblingId || !amount || amount <= 0 || !contributionDate) {
    return res.status(400).json({ error: 'Sibling, positive amount, and date are required.' });
  }

  const receiptPath = req.file
    ? `/uploads/${req.file.filename}`
    : body.remove_receipt === 'true'
      ? null
      : existing.receipt_path;

  db.prepare(`
    UPDATE contributions
    SET sibling_id = ?,
        amount = ?,
        contribution_date = ?,
        payment_method = ?,
        reference_code = ?,
        notes = ?,
        receipt_path = ?
    WHERE id = ?
  `).run(
    siblingId,
    amount,
    contributionDate,
    paymentMethod,
    String(body.reference_code ?? existing.reference_code ?? '').trim(),
    String(body.notes ?? existing.notes ?? '').trim(),
    receiptPath,
    id
  );

  const updated = db.prepare('SELECT * FROM contributions WHERE id = ?').get(id);
  res.json(updated);
});

app.patch('/api/contributions/:id/verify', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM contributions WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Contribution not found.' });
  }

  const nextStatus = req.body?.status === 'pending' ? 'pending' : 'verified';
  const verifiedById = nextStatus === 'verified' ? req.user.id : null;
  const verifiedAt = nextStatus === 'verified' ? new Date().toISOString() : null;

  db.prepare(`
    UPDATE contributions
    SET status = ?, verified_by_sibling_id = ?, verified_at = ?
    WHERE id = ?
  `).run(nextStatus, verifiedById, verifiedAt, id);

  const updated = db.prepare('SELECT * FROM contributions WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/contributions/:id', (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM contributions WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Contribution not found.' });
  }
  res.json({ ok: true });
});

// Expenses
app.get('/api/expenses', (req, res) => {
  const { phaseId, unitId, type, status, paidBy, search, from, to } = req.query;
  const clauses = [];
  const params = [];

  if (phaseId && phaseId !== 'all') {
    clauses.push('e.phase_id = ?');
    params.push(Number(phaseId));
  }
  if (unitId && unitId !== 'all') {
    if (unitId === 'shared') {
      clauses.push('e.rental_unit_id IS NULL');
    } else {
      clauses.push('e.rental_unit_id = ?');
      params.push(Number(unitId));
    }
  }
  if (type && type !== 'all') {
    clauses.push('e.expense_type = ?');
    params.push(String(type));
  }
  if (status && status !== 'all') {
    clauses.push('e.status = ?');
    params.push(String(status));
  }
  if (paidBy && paidBy !== 'all') {
    clauses.push('e.paid_by_sibling_id = ?');
    params.push(Number(paidBy));
  }
  if (from) {
    clauses.push('e.expense_date >= ?');
    params.push(String(from));
  }
  if (to) {
    clauses.push('e.expense_date <= ?');
    params.push(String(to));
  }
  if (search && String(search).trim() !== '') {
    const q = `%${String(search).trim().toLowerCase()}%`;
    clauses.push('(LOWER(e.title) LIKE ? OR LOWER(COALESCE(e.supplier_name, "")) LIKE ? OR LOWER(COALESCE(e.notes, "")) LIKE ?)');
    params.push(q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT
        e.*,
        p.name AS phase_name,
        u.name AS unit_name,
        pb.name AS paid_by_name,
        pb.color AS paid_by_color,
        lb.name AS logged_by_name,
        vb.name AS verified_by_name
      FROM expenses e
      LEFT JOIN phases p ON p.id = e.phase_id
      LEFT JOIN rental_units u ON u.id = e.rental_unit_id
      LEFT JOIN siblings pb ON pb.id = e.paid_by_sibling_id
      LEFT JOIN siblings lb ON lb.id = e.logged_by_sibling_id
      LEFT JOIN siblings vb ON vb.id = e.verified_by_sibling_id
      ${where}
      ORDER BY e.expense_date DESC, e.id DESC
    `)
    .all(...params);

  res.json(rows);
});

app.post('/api/expenses', upload.single('receipt'), (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const expenseDate = String(body.expense_date || '').trim();
  const quantity = toFloat(body.quantity, 1);
  const unitLabel = String(body.unit_label || 'pcs').trim();
  const unitPrice = toInt(body.unit_price, 0);
  const totalAmount =
    unitLabel === 'lump sum' && body.total_amount
      ? toInt(body.total_amount, Math.round(quantity * unitPrice))
      : Math.round(quantity * unitPrice);

  if (!title || !expenseDate || quantity <= 0 || unitPrice <= 0 || totalAmount <= 0) {
    return res.status(400).json({ error: 'Item title, date, positive quantity, and unit price are required.' });
  }

  const now = new Date().toISOString();
  const paymentSource = body.payment_source === 'out_of_pocket' ? 'out_of_pocket' : 'project_pool';
  const paidBySiblingId = nullableId(body.paid_by_sibling_id);
  const loggedBySiblingId = req.user.id;
  const status = body.status === 'verified' ? 'verified' : 'pending';
  const verifiedById = status === 'verified' ? req.user.id : null;
  const verifiedAt = status === 'verified' ? now : null;
  const receiptPath = req.file ? `/uploads/${req.file.filename}` : null;
  const alsoRecordContribution =
    paymentSource === 'out_of_pocket' &&
    paidBySiblingId !== null &&
    String(body.alsoRecordContribution) === 'true';

  const created = runTransaction(() => {
    let linkedContributionId = null;

    if (alsoRecordContribution) {
      const contribRes = db
        .prepare(`
          INSERT INTO contributions (
            sibling_id, amount, contribution_date, payment_method, reference_code,
            notes, receipt_path, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at
          ) VALUES (?, ?, ?, 'Direct Supplier Payment', ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          paidBySiblingId,
          totalAmount,
          expenseDate,
          `EXP-${Date.now().toString().slice(-6)}`,
          `Auto-logged from out-of-pocket expense: ${title}`,
          receiptPath,
          status,
          loggedBySiblingId,
          verifiedById,
          verifiedAt,
          now
        );
      linkedContributionId = Number(contribRes.lastInsertRowid);
    }

    const expRes = db
      .prepare(`
        INSERT INTO expenses (
          title, expense_type, phase_id, rental_unit_id, quantity, unit_label, unit_price, total_amount,
          supplier_name, expense_date, payment_source, paid_by_sibling_id, payment_method,
          receipt_path, notes, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at, linked_contribution_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        title,
        String(body.expense_type || 'material').trim(),
        nullableId(body.phase_id),
        nullableId(body.rental_unit_id),
        quantity,
        unitLabel,
        unitPrice,
        totalAmount,
        String(body.supplier_name || '').trim(),
        expenseDate,
        paymentSource,
        paidBySiblingId,
        String(body.payment_method || 'MTN MoMo').trim(),
        receiptPath,
        String(body.notes || '').trim(),
        status,
        loggedBySiblingId,
        verifiedById,
        verifiedAt,
        now,
        linkedContributionId
      );

    return db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(expRes.lastInsertRowid));
  });

  res.status(201).json(created);
});

app.put('/api/expenses/:id', upload.single('receipt'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Expense not found.' });
  }

  const body = req.body || {};
  const title = String(body.title || existing.title).trim();
  const expenseDate = String(body.expense_date || existing.expense_date).trim();
  const quantity = toFloat(body.quantity, Number(existing.quantity));
  const unitLabel = String(body.unit_label || existing.unit_label || 'pcs').trim();
  const unitPrice = toInt(body.unit_price, existing.unit_price);
  const totalAmount =
    unitLabel === 'lump sum' && body.total_amount
      ? toInt(body.total_amount, Math.round(quantity * unitPrice))
      : Math.round(quantity * unitPrice);

  if (!title || !expenseDate || quantity <= 0 || unitPrice <= 0 || totalAmount <= 0) {
    return res.status(400).json({ error: 'Item title, date, positive quantity, and unit price are required.' });
  }

  const receiptPath = req.file
    ? `/uploads/${req.file.filename}`
    : body.remove_receipt === 'true'
      ? null
      : existing.receipt_path;

  db.prepare(`
    UPDATE expenses
    SET title = ?,
        expense_type = ?,
        phase_id = ?,
        rental_unit_id = ?,
        quantity = ?,
        unit_label = ?,
        unit_price = ?,
        total_amount = ?,
        supplier_name = ?,
        expense_date = ?,
        payment_source = ?,
        paid_by_sibling_id = ?,
        payment_method = ?,
        receipt_path = ?,
        notes = ?
    WHERE id = ?
  `).run(
    title,
    String(body.expense_type || existing.expense_type).trim(),
    body.phase_id !== undefined ? nullableId(body.phase_id) : existing.phase_id,
    body.rental_unit_id !== undefined ? nullableId(body.rental_unit_id) : existing.rental_unit_id,
    quantity,
    unitLabel,
    unitPrice,
    totalAmount,
    String(body.supplier_name ?? existing.supplier_name ?? '').trim(),
    expenseDate,
    body.payment_source === 'out_of_pocket' ? 'out_of_pocket' : 'project_pool',
    body.paid_by_sibling_id !== undefined ? nullableId(body.paid_by_sibling_id) : existing.paid_by_sibling_id,
    String(body.payment_method || existing.payment_method).trim(),
    receiptPath,
    String(body.notes ?? existing.notes ?? '').trim(),
    id
  );

  const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.json(updated);
});

app.patch('/api/expenses/:id/verify', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Expense not found.' });
  }

  const nextStatus = req.body?.status === 'pending' ? 'pending' : 'verified';
  const verifiedById = nextStatus === 'verified' ? req.user.id : null;
  const verifiedAt = nextStatus === 'verified' ? new Date().toISOString() : null;

  db.prepare(`
    UPDATE expenses
    SET status = ?, verified_by_sibling_id = ?, verified_at = ?
    WHERE id = ?
  `).run(nextStatus, verifiedById, verifiedAt, id);

  const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/expenses/:id', (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Expense not found.' });
  }
  res.json({ ok: true });
});

// Phases
app.get('/api/phases', (_req, res) => {
  const phases = db.prepare('SELECT * FROM phases ORDER BY sort_order ASC, id ASC').all();
  const phaseAgg = db
    .prepare('SELECT phase_id, COALESCE(SUM(total_amount), 0) AS spent FROM expenses WHERE phase_id IS NOT NULL GROUP BY phase_id')
    .all();
  const spentMap = new Map(phaseAgg.map((r) => [Number(r.phase_id), Number(r.spent || 0)]));
  const tasks = db.prepare(`
    SELECT t.*, s.name AS assignee_name, s.color AS assignee_color
    FROM tasks t
    LEFT JOIN siblings s ON s.id = t.assignee_sibling_id
    ORDER BY t.sort_order ASC, t.id ASC
  `).all();

  const result = phases.map((p) => {
    const spent = spentMap.get(Number(p.id)) || 0;
    const phaseTasks = tasks.filter((t) => Number(t.phase_id) === Number(p.id));
    const allocated = Number(p.allocated_budget || 0);
    return {
      ...p,
      spent,
      remaining: allocated - spent,
      utilizationPct: allocated > 0 ? Math.round((spent / allocated) * 1000) / 10 : 0,
      tasks: phaseTasks,
      taskCount: phaseTasks.length,
      completedTaskCount: phaseTasks.filter((t) => Number(t.is_completed) === 1).length,
    };
  });

  res.json(result);
});

app.post('/api/phases', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Phase name is required.' });
  }
  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM phases').get();
  const result = db
    .prepare(`
      INSERT INTO phases (name, description, allocated_budget, status, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(
      name,
      String(body.description || '').trim(),
      Math.max(0, toInt(body.allocated_budget, 0)),
      String(body.status || 'not_started'),
      toInt(body.sort_order, Number(maxSort?.max_sort || 0) + 1)
    );

  const created = db.prepare('SELECT * FROM phases WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/phases/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM phases WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Phase not found.' });
  }
  const body = req.body || {};
  db.prepare(`
    UPDATE phases
    SET name = ?, description = ?, allocated_budget = ?, status = ?, sort_order = ?
    WHERE id = ?
  `).run(
    String(body.name ?? existing.name).trim(),
    String(body.description ?? existing.description ?? '').trim(),
    Math.max(0, toInt(body.allocated_budget, existing.allocated_budget)),
    String(body.status || existing.status),
    toInt(body.sort_order, existing.sort_order),
    id
  );

  const updated = db.prepare('SELECT * FROM phases WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/phases/:id', (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM phases WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Phase not found.' });
  }
  res.json({ ok: true });
});

// Tasks
app.get('/api/tasks', (req, res) => {
  const { phaseId } = req.query;
  const rows = phaseId
    ? db
        .prepare(`
          SELECT t.*, s.name AS assignee_name, s.color AS assignee_color
          FROM tasks t
          LEFT JOIN siblings s ON s.id = t.assignee_sibling_id
          WHERE t.phase_id = ?
          ORDER BY t.sort_order ASC, t.id ASC
        `)
        .all(Number(phaseId))
    : db
        .prepare(`
          SELECT t.*, s.name AS assignee_name, s.color AS assignee_color
          FROM tasks t
          LEFT JOIN siblings s ON s.id = t.assignee_sibling_id
          ORDER BY t.phase_id ASC, t.sort_order ASC, t.id ASC
        `)
        .all();
  res.json(rows);
});

app.post('/api/tasks', (req, res) => {
  const body = req.body || {};
  const phaseId = toInt(body.phase_id);
  const title = String(body.title || '').trim();
  if (!phaseId || !title) {
    return res.status(400).json({ error: 'Phase and task title are required.' });
  }
  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM tasks WHERE phase_id = ?').get(phaseId);
  const result = db
    .prepare(`
      INSERT INTO tasks (phase_id, title, is_completed, due_date, assignee_sibling_id, notes, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      phaseId,
      title,
      body.is_completed ? 1 : 0,
      String(body.due_date || '').trim(),
      nullableId(body.assignee_sibling_id),
      String(body.notes || '').trim(),
      toInt(body.sort_order, Number(maxSort?.max_sort || 0) + 1)
    );

  const created = db
    .prepare(`
      SELECT t.*, s.name AS assignee_name, s.color AS assignee_color
      FROM tasks t
      LEFT JOIN siblings s ON s.id = t.assignee_sibling_id
      WHERE t.id = ?
    `)
    .get(Number(result.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Task not found.' });
  }
  const body = req.body || {};
  db.prepare(`
    UPDATE tasks
    SET title = ?, is_completed = ?, due_date = ?, assignee_sibling_id = ?, notes = ?
    WHERE id = ?
  `).run(
    String(body.title ?? existing.title).trim(),
    body.is_completed !== undefined ? (body.is_completed ? 1 : 0) : existing.is_completed,
    String(body.due_date ?? existing.due_date ?? '').trim(),
    body.assignee_sibling_id !== undefined ? nullableId(body.assignee_sibling_id) : existing.assignee_sibling_id,
    String(body.notes ?? existing.notes ?? '').trim(),
    id
  );
  const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.json(updated);
});

app.patch('/api/tasks/:id/toggle', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Task not found.' });
  }
  const nextVal = Number(existing.is_completed) === 1 ? 0 : 1;
  db.prepare('UPDATE tasks SET is_completed = ? WHERE id = ?').run(nextVal, id);
  const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Task not found.' });
  }
  res.json({ ok: true });
});

// Rental Units
app.get('/api/units', (_req, res) => {
  const units = db.prepare('SELECT * FROM rental_units ORDER BY id ASC').all();
  const unitAgg = db
    .prepare('SELECT rental_unit_id, COALESCE(SUM(total_amount), 0) AS direct_spent, COUNT(*) AS expense_count FROM expenses WHERE rental_unit_id IS NOT NULL GROUP BY rental_unit_id')
    .all();
  const aggMap = new Map(unitAgg.map((r) => [Number(r.rental_unit_id), r]));

  const result = units.map((u) => {
    const agg = aggMap.get(Number(u.id));
    return {
      ...u,
      directSpent: Number(agg?.direct_spent || 0),
      expenseCount: Number(agg?.expense_count || 0),
    };
  });
  res.json(result);
});

app.post('/api/units', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Unit name is required.' });
  }
  const result = db
    .prepare(`
      INSERT INTO rental_units (name, unit_type, status, progress_pct, expected_monthly_rent, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      name,
      String(body.unit_type || '1-Bedroom').trim(),
      String(body.status || 'planning'),
      Math.max(0, Math.min(100, toInt(body.progress_pct, 0))),
      Math.max(0, toInt(body.expected_monthly_rent, 0)),
      String(body.notes || '').trim()
    );
  const created = db.prepare('SELECT * FROM rental_units WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/units/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM rental_units WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Rental unit not found.' });
  }
  const body = req.body || {};
  db.prepare(`
    UPDATE rental_units
    SET name = ?, unit_type = ?, status = ?, progress_pct = ?, expected_monthly_rent = ?, notes = ?
    WHERE id = ?
  `).run(
    String(body.name ?? existing.name).trim(),
    String(body.unit_type ?? existing.unit_type).trim(),
    String(body.status || existing.status),
    Math.max(0, Math.min(100, toInt(body.progress_pct, existing.progress_pct))),
    Math.max(0, toInt(body.expected_monthly_rent, existing.expected_monthly_rent)),
    String(body.notes ?? existing.notes ?? '').trim(),
    id
  );
  const updated = db.prepare('SELECT * FROM rental_units WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/units/:id', (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM rental_units WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Rental unit not found.' });
  }
  res.json({ ok: true });
});

// CSV Exports
app.get('/api/export/csv', (req, res) => {
  const type = req.query.type === 'contributions' ? 'contributions' : 'expenses';

  if (type === 'contributions') {
    const rows = db
      .prepare(`
        SELECT c.*, s.name AS sibling_name, vb.name AS verified_by_name
        FROM contributions c
        JOIN siblings s ON s.id = c.sibling_id
        LEFT JOIN siblings vb ON vb.id = c.verified_by_sibling_id
        ORDER BY c.contribution_date DESC, c.id DESC
      `)
      .all();

    const headers = ['ID', 'Date', 'Sibling', 'Amount (RWF)', 'Payment Method', 'Reference Code', 'Status', 'Verified By', 'Notes'];
    const lines = [headers.map(csvCell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.contribution_date,
          r.sibling_name,
          r.amount,
          r.payment_method,
          r.reference_code || '',
          r.status,
          r.verified_by_name || '',
          r.notes || '',
        ]
          .map(csvCell)
          .join(',')
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inzutrack-contributions.csv"');
    return res.send('\uFEFF' + lines.join('\r\n'));
  }

  const rows = db
    .prepare(`
      SELECT e.*, p.name AS phase_name, u.name AS unit_name, pb.name AS paid_by_name, vb.name AS verified_by_name
      FROM expenses e
      LEFT JOIN phases p ON p.id = e.phase_id
      LEFT JOIN rental_units u ON u.id = e.rental_unit_id
      LEFT JOIN siblings pb ON pb.id = e.paid_by_sibling_id
      LEFT JOIN siblings vb ON vb.id = e.verified_by_sibling_id
      ORDER BY e.expense_date DESC, e.id DESC
    `)
    .all();

  const headers = [
    'ID',
    'Date',
    'Item / Description',
    'Category',
    'Phase',
    'Rental Unit',
    'Quantity',
    'Unit',
    'Unit Price (RWF)',
    'Total Amount (RWF)',
    'Supplier / Fundi',
    'Payment Source',
    'Paid By',
    'Payment Method',
    'Status',
    'Verified By',
    'Notes',
  ];
  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.expense_date,
        r.title,
        r.expense_type,
        r.phase_name || 'Unassigned',
        r.unit_name || 'Shared / Whole House',
        r.quantity,
        r.unit_label || '',
        r.unit_price,
        r.total_amount,
        r.supplier_name || '',
        r.payment_source === 'out_of_pocket' ? 'Out of Pocket' : 'Shared Project Pool',
        r.paid_by_name || '',
        r.payment_method,
        r.status,
        r.verified_by_name || '',
        r.notes || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="inzutrack-expenses.csv"');
  return res.send('\uFEFF' + lines.join('\r\n'));
});

// Full JSON Backup & Restore
app.get('/api/export/backup', (_req, res) => {
  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    project_settings: db.prepare('SELECT * FROM project_settings WHERE id = 1').get(),
    siblings: db.prepare('SELECT * FROM siblings ORDER BY sort_order ASC, id ASC').all(),
    phases: db.prepare('SELECT * FROM phases ORDER BY sort_order ASC, id ASC').all(),
    rental_units: db.prepare('SELECT * FROM rental_units ORDER BY id ASC').all(),
    contributions: db.prepare('SELECT * FROM contributions ORDER BY id ASC').all(),
    expenses: db.prepare('SELECT * FROM expenses ORDER BY id ASC').all(),
    tasks: db.prepare('SELECT * FROM tasks ORDER BY id ASC').all(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="inzutrack-backup.json"');
  res.send(JSON.stringify(backup, null, 2));
});

app.post('/api/import/backup', (req, res) => {
  const data = req.body;
  if (!data || !data.project_settings || !Array.isArray(data.siblings)) {
    return res.status(400).json({ error: 'Invalid backup file structure.' });
  }

  runTransaction(() => {
    clearAllData();

    const ps = data.project_settings;
    db.prepare(`
      INSERT INTO project_settings (
        id, project_name, location, currency, total_target_budget,
        start_date, target_completion_date, notes, is_sample_data, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      ps.project_name || 'Family Rental Project',
      ps.location || '',
      ps.currency || 'RWF',
      toInt(ps.total_target_budget, 50000000),
      ps.start_date || '',
      ps.target_completion_date || '',
      ps.notes || '',
      ps.is_sample_data ? 1 : 0,
      new Date().toISOString()
    );

    const insSib = db.prepare(`INSERT INTO siblings (id, name, role, color, phone, committed_amount, sort_order, pin_hash, is_admin, has_custom_pin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    (data.siblings || []).forEach((s, idx) => {
      const pinHash = s.pin_hash || hashPin(String(idx + 1).repeat(4));
      const isAdmin = s.is_admin !== undefined ? (s.is_admin ? 1 : 0) : (idx === 0 ? 1 : 0);
      const hasCustom = s.pin_hash ? (s.has_custom_pin ? 1 : 0) : 0;
      insSib.run(s.id, s.name, s.role || '', s.color || '#0F5132', s.phone || '', toInt(s.committed_amount, 12500000), toInt(s.sort_order, 0), pinHash, isAdmin, hasCustom);
    });

    const insPhase = db.prepare(`INSERT INTO phases (id, name, description, allocated_budget, status, sort_order) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const p of data.phases || []) {
      insPhase.run(p.id, p.name, p.description || '', toInt(p.allocated_budget, 0), p.status || 'not_started', toInt(p.sort_order, 0));
    }

    const insUnit = db.prepare(`INSERT INTO rental_units (id, name, unit_type, status, progress_pct, expected_monthly_rent, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const u of data.rental_units || []) {
      insUnit.run(u.id, u.name, u.unit_type || '1-Bedroom', u.status || 'planning', toInt(u.progress_pct, 0), toInt(u.expected_monthly_rent, 0), u.notes || '');
    }

    const insContrib = db.prepare(`
      INSERT INTO contributions (
        id, sibling_id, amount, contribution_date, payment_method, reference_code,
        notes, receipt_path, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of data.contributions || []) {
      insContrib.run(
        c.id,
        c.sibling_id,
        toInt(c.amount, 0),
        c.contribution_date,
        c.payment_method || 'MTN MoMo',
        c.reference_code || '',
        c.notes || '',
        c.receipt_path || null,
        c.status || 'pending',
        c.logged_by_sibling_id ?? null,
        c.verified_by_sibling_id ?? null,
        c.verified_at ?? null,
        c.created_at || new Date().toISOString()
      );
    }

    const insExp = db.prepare(`
      INSERT INTO expenses (
        id, title, expense_type, phase_id, rental_unit_id, quantity, unit_label, unit_price, total_amount,
        supplier_name, expense_date, payment_source, paid_by_sibling_id, payment_method,
        receipt_path, notes, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at, linked_contribution_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of data.expenses || []) {
      insExp.run(
        e.id,
        e.title,
        e.expense_type || 'material',
        e.phase_id ?? null,
        e.rental_unit_id ?? null,
        toFloat(e.quantity, 1),
        e.unit_label || 'pcs',
        toInt(e.unit_price, 0),
        toInt(e.total_amount, 0),
        e.supplier_name || '',
        e.expense_date,
        e.payment_source || 'project_pool',
        e.paid_by_sibling_id ?? null,
        e.payment_method || 'MTN MoMo',
        e.receipt_path || null,
        e.notes || '',
        e.status || 'pending',
        e.logged_by_sibling_id ?? null,
        e.verified_by_sibling_id ?? null,
        e.verified_at ?? null,
        e.created_at || new Date().toISOString(),
        e.linked_contribution_id ?? null
      );
    }

    const insTask = db.prepare(`
      INSERT INTO tasks (id, phase_id, title, is_completed, due_date, assignee_sibling_id, notes, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of data.tasks || []) {
      insTask.run(
        t.id,
        t.phase_id,
        t.title,
        t.is_completed ? 1 : 0,
        t.due_date || '',
        t.assignee_sibling_id ?? null,
        t.notes || '',
        toInt(t.sort_order, 0)
      );
    }
  });

  res.json({ ok: true });
});

// Reset
app.post('/api/reset', (req, res) => {
  const mode = req.body?.mode;
  if (mode === 'clear_transactions') {
    clearTransactionsOnly();
    return res.json({ ok: true, mode });
  }
  if (mode === 'load_sample') {
    seedSampleData();
    return res.json({ ok: true, mode });
  }
  return res.status(400).json({ error: "mode must be 'clear_transactions' or 'load_sample'." });
});

// Error handler (including multer file size/type errors)
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ error: err.message || 'Request failed.' });
});

// Production static SPA serving
const distDir = path.join(ROOT_DIR, 'dist');
const distIndex = path.join(distDir, 'index.html');
if (fs.existsSync(distIndex)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(distIndex);
  });
}

app.listen(PORT, () => {
  console.log(`InzuTrack API server listening on http://localhost:${PORT}`);
});
