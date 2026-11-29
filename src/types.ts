export interface ProjectSettings {
  id: number;
  project_name: string;
  location: string;
  currency: string;
  total_target_budget: number;
  start_date: string;
  target_completion_date: string;
  notes: string;
  is_sample_data: number;
  updated_at: string;
}

export interface AuthUser {
  id: number;
  name: string;
  role: string;
  color: string;
  is_admin: number;
  has_custom_pin: number;
}

export interface AuthProfile {
  id: number;
  name: string;
  role: string;
  color: string;
  has_custom_pin: number;
}

export interface AuthProfilesResponse {
  project_name: string;
  location: string;
  is_sample_data: number;
  siblings: AuthProfile[];
}

export interface Sibling {
  id: number;
  name: string;
  role: string;
  color: string;
  phone: string;
  committed_amount: number;
  sort_order: number;
  is_admin?: number;
  has_custom_pin?: number;
}

export interface SiblingSummary extends Sibling {
  contributed: number;
  verifiedContributed: number;
  pendingContributed: number;
  remaining: number;
  pct: number;
  sharePct: number;
  projectedMonthlyShare: number;
  entryCount: number;
}

export type PhaseStatus = 'not_started' | 'in_progress' | 'completed';

export interface PhaseTask {
  id: number;
  phase_id: number;
  title: string;
  is_completed: number;
  due_date: string;
  assignee_sibling_id: number | null;
  assignee_name?: string | null;
  assignee_color?: string | null;
  notes: string;
  sort_order: number;
}

export interface Phase {
  id: number;
  name: string;
  description: string;
  allocated_budget: number;
  status: PhaseStatus;
  sort_order: number;
  spent: number;
  remaining: number;
  taskCount: number;
  completedTaskCount: number;
  utilizationPct: number;
  tasks?: PhaseTask[];
}

export type UnitStatus = 'planning' | 'in_progress' | 'ready' | 'rented';

export interface RentalUnit {
  id: number;
  name: string;
  unit_type: string;
  status: UnitStatus;
  progress_pct: number;
  expected_monthly_rent: number;
  notes: string;
  directSpent?: number;
  expenseCount?: number;
}

export type EntryStatus = 'pending' | 'verified';

export interface Contribution {
  id: number;
  sibling_id: number;
  amount: number;
  contribution_date: string;
  payment_method: string;
  reference_code: string;
  notes: string;
  receipt_path: string | null;
  status: EntryStatus;
  logged_by_sibling_id: number | null;
  verified_by_sibling_id: number | null;
  verified_at: string | null;
  created_at: string;
  sibling_name?: string;
  sibling_color?: string;
  logged_by_name?: string | null;
  verified_by_name?: string | null;
}

export type ExpenseType = 'material' | 'labor' | 'equipment' | 'permit' | 'transport' | 'other';
export type PaymentSource = 'project_pool' | 'out_of_pocket';

export interface Expense {
  id: number;
  title: string;
  expense_type: ExpenseType;
  phase_id: number | null;
  rental_unit_id: number | null;
  quantity: number;
  unit_label: string;
  unit_price: number;
  total_amount: number;
  supplier_name: string;
  expense_date: string;
  payment_source: PaymentSource;
  paid_by_sibling_id: number | null;
  payment_method: string;
  receipt_path: string | null;
  notes: string;
  status: EntryStatus;
  logged_by_sibling_id: number | null;
  verified_by_sibling_id: number | null;
  verified_at: string | null;
  created_at: string;
  linked_contribution_id: number | null;
  phase_name?: string | null;
  unit_name?: string | null;
  paid_by_name?: string | null;
  paid_by_color?: string | null;
  logged_by_name?: string | null;
  verified_by_name?: string | null;
}

export interface MonthlySeriesPoint {
  month: string;
  contributed: number;
  spent: number;
}

export interface ActivityItem {
  id: number;
  kind: 'contribution' | 'expense';
  amount: number;
  activity_date: string;
  subtitle: string;
  title: string;
  badge_color: string;
  status: EntryStatus;
  created_at: string;
}

export interface DashboardData {
  settings: ProjectSettings;
  summary: {
    totalTarget: number;
    totalCommitted: number;
    totalContributed: number;
    verifiedContributed: number;
    pendingContributed: number;
    totalSpent: number;
    verifiedSpent: number;
    pendingSpent: number;
    cashAvailable: number;
    remainingToContribute: number;
    budgetRemaining: number;
    tasksCompleted: number;
    tasksTotal: number;
    pendingVerificationCount: number;
    projectedMonthlyRent: number;
    projectedAnnualRent: number;
    paybackYears: number | null;
  };
  siblings: SiblingSummary[];
  phases: Phase[];
  monthlySeries: MonthlySeriesPoint[];
  pendingQueue: {
    contributions: Contribution[];
    expenses: Expense[];
  };
  recentActivity: ActivityItem[];
}
