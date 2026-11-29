import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = path.join(DATA_DIR, 'tracker.db');

export function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derivedBuf = crypto.scryptSync(String(pin), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function runTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors if transaction already closed
    }
    throw err;
  }
}

export function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS project_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      project_name TEXT NOT NULL DEFAULT 'Family Home to Rental Transformation',
      location TEXT DEFAULT 'Kigali, Rwanda',
      currency TEXT NOT NULL DEFAULT 'RWF',
      total_target_budget INTEGER NOT NULL DEFAULT 50000000,
      start_date TEXT,
      target_completion_date TEXT,
      notes TEXT,
      is_sample_data INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS siblings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT DEFAULT 'Co-Owner',
      color TEXT NOT NULL DEFAULT '#0F5132',
      phone TEXT DEFAULT '',
      committed_amount INTEGER NOT NULL DEFAULT 12500000,
      sort_order INTEGER NOT NULL DEFAULT 0,
      pin_hash TEXT,
      is_admin INTEGER NOT NULL DEFAULT 0,
      has_custom_pin INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      sibling_id INTEGER NOT NULL REFERENCES siblings(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS phases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      allocated_budget INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'not_started',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS rental_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      unit_type TEXT DEFAULT '1-Bedroom',
      status TEXT NOT NULL DEFAULT 'planning',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      expected_monthly_rent INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS contributions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sibling_id INTEGER NOT NULL REFERENCES siblings(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      contribution_date TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      reference_code TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      receipt_path TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      logged_by_sibling_id INTEGER REFERENCES siblings(id) ON DELETE SET NULL,
      verified_by_sibling_id INTEGER REFERENCES siblings(id) ON DELETE SET NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      expense_type TEXT NOT NULL DEFAULT 'material',
      phase_id INTEGER REFERENCES phases(id) ON DELETE SET NULL,
      rental_unit_id INTEGER REFERENCES rental_units(id) ON DELETE SET NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_label TEXT DEFAULT 'pcs',
      unit_price INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      supplier_name TEXT DEFAULT '',
      expense_date TEXT NOT NULL,
      payment_source TEXT NOT NULL DEFAULT 'project_pool',
      paid_by_sibling_id INTEGER REFERENCES siblings(id) ON DELETE SET NULL,
      payment_method TEXT NOT NULL DEFAULT 'MTN MoMo',
      receipt_path TEXT,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      logged_by_sibling_id INTEGER REFERENCES siblings(id) ON DELETE SET NULL,
      verified_by_sibling_id INTEGER REFERENCES siblings(id) ON DELETE SET NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL,
      linked_contribution_id INTEGER REFERENCES contributions(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phase_id INTEGER NOT NULL REFERENCES phases(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_completed INTEGER NOT NULL DEFAULT 0,
      due_date TEXT DEFAULT '',
      assignee_sibling_id INTEGER REFERENCES siblings(id) ON DELETE SET NULL,
      notes TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Idempotent migration for existing databases created prior to PIN auth
  const cols = db.prepare('PRAGMA table_info(siblings)').all();
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('pin_hash')) {
    db.exec('ALTER TABLE siblings ADD COLUMN pin_hash TEXT;');
  }
  if (!colNames.has('is_admin')) {
    db.exec('ALTER TABLE siblings ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;');
  }
  if (!colNames.has('has_custom_pin')) {
    db.exec('ALTER TABLE siblings ADD COLUMN has_custom_pin INTEGER NOT NULL DEFAULT 0;');
  }

  const existingSibs = db
    .prepare('SELECT id, pin_hash, sort_order FROM siblings ORDER BY sort_order ASC, id ASC')
    .all();
  const updateLegacyPin = db.prepare(
    'UPDATE siblings SET pin_hash = ?, is_admin = ?, has_custom_pin = 0 WHERE id = ?'
  );
  existingSibs.forEach((s, idx) => {
    if (!s.pin_hash) {
      const defaultPin = String(idx + 1).repeat(4);
      updateLegacyPin.run(hashPin(defaultPin), idx === 0 ? 1 : 0, s.id);
    }
  });
}

export function clearAllData() {
  db.exec(`
    DELETE FROM sessions;
    DELETE FROM tasks;
    DELETE FROM expenses;
    DELETE FROM contributions;
    DELETE FROM rental_units;
    DELETE FROM phases;
    DELETE FROM siblings;
    DELETE FROM project_settings;
  `);
}

export function seedSampleData() {
  const now = new Date().toISOString();

  runTransaction(() => {
    clearAllData();

    db.prepare(`
      INSERT INTO project_settings (
        id, project_name, location, currency, total_target_budget,
        start_date, target_completion_date, notes, is_sample_data, updated_at
      ) VALUES (1, ?, ?, 'RWF', 50000000, ?, ?, ?, 1, ?)
    `).run(
      'Kigali Family Home → 4 Rental Units',
      'Kicukiro, Kigali',
      '2026-08-01',
      '2027-03-31',
      'Converting the family residence into 4 self-contained rental units funded equally by all 4 siblings (12.5M RWF each).',
      now
    );

    const insertSibling = db.prepare(`
      INSERT INTO siblings (name, role, color, phone, committed_amount, sort_order, pin_hash, is_admin, has_custom_pin)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    const s1 = Number(insertSibling.run('Sibling 1', 'Treasurer', '#0F5132', '+250 788 100 001', 12500000, 1, hashPin('1111'), 1).lastInsertRowid);
    const s2 = Number(insertSibling.run('Sibling 2', 'Site Lead', '#1D4ED8', '+250 788 100 002', 12500000, 2, hashPin('2222'), 0).lastInsertRowid);
    const s3 = Number(insertSibling.run('Sibling 3', 'Procurement', '#B45309', '+250 788 100 003', 12500000, 3, hashPin('3333'), 0).lastInsertRowid);
    const s4 = Number(insertSibling.run('Sibling 4', 'Co-Owner', '#7C3AED', '+250 788 100 004', 12500000, 4, hashPin('4444'), 0).lastInsertRowid);

    const insertPhase = db.prepare(`
      INSERT INTO phases (name, description, allocated_budget, status, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);

    const p1 = Number(insertPhase.run('Design, Permits & Site Prep', 'Architectural drawings, City of Kigali renovation permit, site clearing & temporary utility hookup.', 2500000, 'completed', 1).lastInsertRowid);
    const p2 = Number(insertPhase.run('Demolition & Structural Rework', 'Internal wall removal, structural lintels, columns, and foundation reinforcement for unit splits.', 6500000, 'completed', 2).lastInsertRowid);
    const p3 = Number(insertPhase.run('Masonry, Partitions & Plastering', 'Burnt brick partition walls for the 4 rental units, cement mortar, and wall plastering.', 9500000, 'in_progress', 3).lastInsertRowid);
    const p4 = Number(insertPhase.run('Roofing & Ceiling', 'Iron sheet replacement/repair, timber trusses, gutters, and gypsum/PVC ceilings.', 6000000, 'not_started', 4).lastInsertRowid);
    const p5 = Number(insertPhase.run('Plumbing & Sanitation', 'Separate water meters, kitchen/bathroom piping, septic upgrade, and rainwater tanks.', 6500000, 'in_progress', 5).lastInsertRowid);
    const p6 = Number(insertPhase.run('Electrical & Solar/Backup', '4 separate REG cash-power sub-meters, distribution boards, wiring, and security lighting.', 5500000, 'not_started', 6).lastInsertRowid);
    const p7 = Number(insertPhase.run('Finishing, Tiles, Doors & Paint', 'Floor & bathroom tiles, steel/wood doors, aluminum windows, wardrobes, and interior/exterior paint.', 9500000, 'not_started', 7).lastInsertRowid);
    const p8 = Number(insertPhase.run('Exterior, Compound & Contingency', 'Compound paving, gate repair, perimeter wall touch-up, and 4M RWF contingency reserve.', 4000000, 'not_started', 8).lastInsertRowid);

    const insertUnit = db.prepare(`
      INSERT INTO rental_units (name, unit_type, status, progress_pct, expected_monthly_rent, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const u1 = Number(insertUnit.run('Unit A — Main Wing', '2-Bedroom', 'in_progress', 45, 350000, 'Front wing with living room, 2 bedrooms, kitchen, and private veranda.').lastInsertRowid);
    const u2 = Number(insertUnit.run('Unit B — Garden Suite', '1-Bedroom', 'in_progress', 35, 220000, 'Rear left unit facing the courtyard with separate side entrance.').lastInsertRowid);
    const u3 = Number(insertUnit.run('Unit C — Side Wing', '1-Bedroom', 'planning', 20, 200000, 'Converted east side rooms with dedicated kitchenette and bath.').lastInsertRowid);
    const u4 = Number(insertUnit.run('Unit D — Studio Annex', 'Studio', 'planning', 15, 150000, 'Compact self-contained studio ideal for young professionals.').lastInsertRowid);

    const insertContrib = db.prepare(`
      INSERT INTO contributions (
        sibling_id, amount, contribution_date, payment_method, reference_code,
        notes, receipt_path, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)
    `);

    insertContrib.run(s1, 4500000, '2026-08-05', 'Bank Transfer', 'BK-20260805-881', 'Initial tranche into shared project account', 'verified', s1, s2, '2026-08-06T10:00:00.000Z', '2026-08-05T14:20:00.000Z');
    insertContrib.run(s2, 4000000, '2026-08-07', 'Bank Transfer', 'EQU-20260807-114', 'First installment for demolition & masonry', 'verified', s2, s1, '2026-08-07T16:40:00.000Z', '2026-08-07T11:15:00.000Z');
    insertContrib.run(s3, 3500000, '2026-08-12', 'MTN MoMo', 'MOMO-7749201', 'August contribution tranche', 'verified', s3, s1, '2026-08-12T18:05:00.000Z', '2026-08-12T15:30:00.000Z');
    insertContrib.run(s4, 3000000, '2026-08-18', 'Bank Transfer', 'I&M-20260818-042', 'First family pool contribution', 'verified', s4, s1, '2026-08-19T09:10:00.000Z', '2026-08-18T13:00:00.000Z');
    insertContrib.run(s1, 2500000, '2026-09-20', 'Bank Transfer', 'BK-20260920-419', 'Second tranche for brickwork & plumbing', 'verified', s1, s3, '2026-09-20T17:15:00.000Z', '2026-09-20T12:00:00.000Z');
    insertContrib.run(s2, 2000000, '2026-10-04', 'MTN MoMo', 'MOMO-9931044', 'October contribution for roofing prep & sand', 'verified', s2, s1, '2026-10-04T19:00:00.000Z', '2026-10-04T16:10:00.000Z');
    insertContrib.run(s3, 1800000, '2026-11-18', 'Airtel Money', 'AIR-5582910', 'November transfer — awaiting Treasurer check', 'pending', s3, null, null, '2026-11-18T10:30:00.000Z');

    const insertExpense = db.prepare(`
      INSERT INTO expenses (
        title, expense_type, phase_id, rental_unit_id, quantity, unit_label, unit_price, total_amount,
        supplier_name, expense_date, payment_source, paid_by_sibling_id, payment_method,
        receipt_path, notes, status, logged_by_sibling_id, verified_by_sibling_id, verified_at, created_at, linked_contribution_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL)
    `);

    insertExpense.run('Architectural Floor Plan & Renovation Permit', 'permit', p1, null, 1, 'lump sum', 1850000, 1850000, 'Studio Kigali Architects & City Permit', '2026-08-09', 'project_pool', s1, 'Bank Transfer', 'Approved 4-unit floor plan and municipal permit fees.', 'verified', s1, s2, '2026-08-10T09:00:00.000Z', '2026-08-09T14:00:00.000Z');
    insertExpense.run('Site Clearing & Debris Hauling', 'labor', p1, null, 1, 'lump sum', 420000, 420000, 'Jean Claude Crew', '2026-08-14', 'project_pool', s2, 'MTN MoMo', 'Cleared old shed and removed 4 truckloads of rubble.', 'verified', s2, s1, '2026-08-14T18:00:00.000Z', '2026-08-14T16:30:00.000Z');
    insertExpense.run('Structural Demolition & New Doorway Cutouts', 'labor', p2, null, 12, 'days', 85000, 1020000, 'Master Mason Bosco & Team', '2026-08-26', 'project_pool', s2, 'MTN MoMo', 'Daily crew rate for structural wall modifications.', 'verified', s2, s1, '2026-08-27T11:00:00.000Z', '2026-08-26T17:45:00.000Z');
    insertExpense.run('Steel Rebar 12mm & 10mm Bars', 'material', p2, null, 95, 'pcs', 14500, 1377500, 'Gikondo Steel Hardware', '2026-09-02', 'project_pool', s3, 'Bank Transfer', 'Reinforcement steel for lintels and support columns.', 'verified', s3, s1, '2026-09-03T10:15:00.000Z', '2026-09-02T15:20:00.000Z');
    insertExpense.run('Cimerwa 42.5N Cement (50kg Bags)', 'material', p3, null, 120, 'bags', 12800, 1536000, 'Nyamirambo Building Depot', '2026-09-14', 'project_pool', s3, 'Bank Transfer', 'Delivered to site for partition walls and plastering.', 'verified', s3, s2, '2026-09-14T18:30:00.000Z', '2026-09-14T13:10:00.000Z');
    insertExpense.run('Kiln Burnt Bricks for Partition Walls', 'material', p3, null, 12000, 'pcs', 110, 1320000, 'Ruliba Clays Supplier', '2026-09-22', 'project_pool', s3, 'MTN MoMo', 'Includes delivery to Kicukiro site.', 'verified', s3, s1, '2026-09-23T09:20:00.000Z', '2026-09-22T15:00:00.000Z');
    insertExpense.run('River Sand & Crushed Aggregate', 'transport', p3, null, 6, 'trips', 145000, 870000, 'Nyabarongo Tippers', '2026-10-01', 'project_pool', s2, 'Cash', '4 trips river sand + 2 trips fine plaster sand.', 'verified', s2, s1, '2026-10-02T08:45:00.000Z', '2026-10-01T16:40:00.000Z');
    insertExpense.run('Masonry & Partition Framing Labor (Unit A & B)', 'labor', p3, u1, 18, 'days', 65000, 1170000, 'Fundi Emmanuel Crew', '2026-10-19', 'project_pool', s2, 'MTN MoMo', 'Completed bedroom and kitchen partitions for Unit A and B.', 'verified', s2, s1, '2026-10-20T10:00:00.000Z', '2026-10-19T17:15:00.000Z');
    insertExpense.run('PPR & PVC Plumbing Pipes, Elbows & Valves', 'material', p5, u2, 1, 'lump sum', 940000, 940000, 'Kigali Sanitary & Plumbing Ltd', '2026-11-08', 'project_pool', s3, 'MTN MoMo', 'First-fix hot/cold water lines and waste drainage pipes.', 'verified', s3, s2, '2026-11-09T11:20:00.000Z', '2026-11-08T14:50:00.000Z');
    insertExpense.run('Plumber First-Fix Installation Advance', 'labor', p5, null, 1, 'lump sum', 480000, 480000, 'Plumber Patrick', '2026-11-22', 'project_pool', s2, 'MTN MoMo', '50% advance for rough-in piping across Units A-D.', 'pending', s2, null, null, '2026-11-22T11:00:00.000Z');

    const insertTask = db.prepare(`
      INSERT INTO tasks (phase_id, title, is_completed, due_date, assignee_sibling_id, notes, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertTask.run(p1, 'Finalize 4-unit architectural floor plan', 1, '2026-08-08', s2, 'Signed off by all 4 siblings', 1);
    insertTask.run(p1, 'Obtain renovation building permit', 1, '2026-08-12', s1, 'Permit archived in folder', 2);
    insertTask.run(p2, 'Remove old interior partitions & clear debris', 1, '2026-08-25', s2, '', 1);
    insertTask.run(p2, 'Pour structural lintels and support columns', 1, '2026-09-06', s2, 'Cured for 7 days', 2);
    insertTask.run(p3, 'Build brick partition walls for Unit A & Unit B', 1, '2026-10-15', s2, '', 1);
    insertTask.run(p3, 'Complete partition walls for Unit C & Unit D', 0, '2026-12-05', s2, 'In progress', 2);
    insertTask.run(p3, 'Interior and exterior cement plastering', 0, '2026-12-18', s3, 'Order extra 40 bags of cement', 3);
    insertTask.run(p4, 'Inspect & reinforce timber roof trusses', 0, '2027-01-05', s2, '', 1);
    insertTask.run(p4, 'Install new roofing sheets and gypsum ceilings', 0, '2027-01-18', s3, '', 2);
    insertTask.run(p5, 'Complete rough-in plumbing for all 4 bathrooms', 1, '2026-11-25', s2, '', 1);
    insertTask.run(p5, 'Install 4 separate WASAC water sub-meters', 0, '2027-01-22', s1, '', 2);
    insertTask.run(p6, 'Install 4 separate REG cash-power meters & breakers', 0, '2027-01-30', s4, '', 1);
    insertTask.run(p6, 'Complete wall chasing, conduits & socket wiring', 0, '2027-02-08', s2, '', 2);
    insertTask.run(p7, 'Lay floor tiles & bathroom wall tiles', 0, '2027-02-25', s3, '', 1);
    insertTask.run(p7, 'Fit steel security doors, windows & final paint', 0, '2027-03-15', s4, '', 2);
    insertTask.run(p8, 'Pave parking courtyard & prepare rental leases', 0, '2027-03-28', s1, 'Draft standard 12-month tenancy agreement', 1);
  });
}

export function clearTransactionsOnly() {
  const now = new Date().toISOString();
  runTransaction(() => {
    db.exec(`
      DELETE FROM expenses;
      DELETE FROM contributions;
      UPDATE phases SET status = 'not_started';
      UPDATE tasks SET is_completed = 0;
      UPDATE rental_units SET status = 'planning', progress_pct = 0;
    `);
    db.prepare(`UPDATE project_settings SET is_sample_data = 0, updated_at = ? WHERE id = 1`).run(now);
  });
}

export function initDb() {
  createSchema();
  const row = db.prepare('SELECT COUNT(*) AS count FROM project_settings').get();
  if (!row || Number(row.count) === 0) {
    seedSampleData();
  }
}
