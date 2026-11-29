import {
  clearStoredSessionToken,
  getStoredSessionToken,
  isSupabaseMode,
  setStoredSessionToken,
  supabase,
  uploadReceiptToSupabase,
} from './supabase';
import type {
  AuthProfilesResponse,
  AuthUser,
  Contribution,
  DashboardData,
  Expense,
  Phase,
  PhaseTask,
  ProjectSettings,
  RentalUnit,
  Sibling,
} from '../types';

export class UnauthorizedError extends Error {
  constructor(message = 'Session expired. Please sign in again.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', ...init });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // ignore non-json error bodies
    }
    if (res.status === 401) {
      throw new UnauthorizedError(msg);
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

async function rpc<T>(fn: string, params: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error('Supabase client not initialized.');
  const { data, error } = await supabase.rpc(fn, params);
  if (error) {
    if (error.message && error.message.includes('UNAUTHORIZED')) {
      clearStoredSessionToken();
      throw new UnauthorizedError();
    }
    throw new Error(error.message || 'Database request failed.');
  }
  return data as T;
}

function requireToken(): string {
  const token = getStoredSessionToken();
  if (!token) {
    throw new UnauthorizedError();
  }
  return token;
}

function formDataToObject(fd: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  fd.forEach((value, key) => {
    if (typeof value === 'string') {
      obj[key] = value;
    }
  });
  return obj;
}

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerBrowserDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  getAuthProfiles: async () => {
    if (isSupabaseMode) {
      return rpc<AuthProfilesResponse>('inzutrack_get_profiles');
    }
    return request<AuthProfilesResponse>('/api/auth/profiles');
  },

  getAuthMe: async () => {
    if (isSupabaseMode) {
      const token = getStoredSessionToken();
      if (!token) return { authenticated: false, user: null };
      const res = await rpc<{ authenticated: boolean; user: AuthUser | null }>('inzutrack_me', {
        p_token: token,
      });
      if (!res.authenticated) {
        clearStoredSessionToken();
      }
      return res;
    }
    return request<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/me');
  },

  login: async (siblingId: number, pin: string) => {
    if (isSupabaseMode) {
      const res = await rpc<{ ok: boolean; token: string; user: AuthUser }>('inzutrack_login', {
        p_sibling_id: siblingId,
        p_pin: pin,
      });
      setStoredSessionToken(res.token);
      return { ok: true, user: res.user };
    }
    return request<{ ok: boolean; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siblingId, pin }),
    });
  },

  logout: async () => {
    if (isSupabaseMode) {
      const token = getStoredSessionToken();
      clearStoredSessionToken();
      if (token) {
        await rpc<{ ok: boolean }>('inzutrack_logout', { p_token: token }).catch(() => {});
      }
      return { ok: true };
    }
    return request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  changePin: async (payload: { targetSiblingId?: number; currentPin?: string; newPin: string }) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean; targetSiblingId: number }>('inzutrack_change_pin', {
        p_token: requireToken(),
        p_target_sibling_id: payload.targetSiblingId ?? null,
        p_current_pin: payload.currentPin ?? null,
        p_new_pin: payload.newPin,
      });
    }
    return request<{ ok: boolean; targetSiblingId: number }>('/api/auth/change-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  getDashboard: async () => {
    if (isSupabaseMode) {
      return rpc<DashboardData>('inzutrack_get_dashboard', { p_token: requireToken() });
    }
    return request<DashboardData>('/api/dashboard');
  },

  getSettings: async () => {
    if (isSupabaseMode) {
      return rpc<{ settings: ProjectSettings; siblings: Sibling[] }>('inzutrack_get_settings', {
        p_token: requireToken(),
      });
    }
    return request<{ settings: ProjectSettings; siblings: Sibling[] }>('/api/settings');
  },

  updateSettings: async (payload: { settings: Partial<ProjectSettings>; siblings: Partial<Sibling>[] }) => {
    if (isSupabaseMode) {
      return rpc<{ settings: ProjectSettings; siblings: Sibling[] }>('inzutrack_save_settings', {
        p_token: requireToken(),
        p_settings: payload.settings,
        p_siblings: payload.siblings,
      });
    }
    return request<{ settings: ProjectSettings; siblings: Sibling[] }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  getContributions: async (params?: Record<string, string>) => {
    if (isSupabaseMode) {
      return rpc<Contribution[]>('inzutrack_list_contributions', { p_token: requireToken() });
    }
    const qs = params ? new URLSearchParams(params).toString() : '';
    return request<Contribution[]>(`/api/contributions${qs ? `?${qs}` : ''}`);
  },

  createContribution: async (formData: FormData) => {
    if (isSupabaseMode) {
      const payload = formDataToObject(formData);
      const file = formData.get('receipt');
      if (file instanceof File && file.size > 0) {
        payload.receipt_path = await uploadReceiptToSupabase(file);
      }
      return rpc<Contribution>('inzutrack_save_contribution', {
        p_token: requireToken(),
        p_payload: payload,
      });
    }
    return request<Contribution>('/api/contributions', { method: 'POST', body: formData });
  },

  updateContribution: async (id: number, formData: FormData) => {
    if (isSupabaseMode) {
      const payload = formDataToObject(formData);
      payload.id = String(id);
      const file = formData.get('receipt');
      if (file instanceof File && file.size > 0) {
        payload.receipt_path = await uploadReceiptToSupabase(file);
      }
      return rpc<Contribution>('inzutrack_save_contribution', {
        p_token: requireToken(),
        p_payload: payload,
      });
    }
    return request<Contribution>(`/api/contributions/${id}`, { method: 'PUT', body: formData });
  },

  verifyContribution: async (
    id: number,
    payload: { status: 'verified' | 'pending'; verifiedBySiblingId: number | null }
  ) => {
    if (isSupabaseMode) {
      return rpc<Contribution>('inzutrack_verify_contribution', {
        p_token: requireToken(),
        p_id: id,
        p_status: payload.status,
      });
    }
    return request<Contribution>(`/api/contributions/${id}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteContribution: async (id: number) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean }>('inzutrack_delete_contribution', {
        p_token: requireToken(),
        p_id: id,
      });
    }
    return request<{ ok: boolean }>(`/api/contributions/${id}`, { method: 'DELETE' });
  },

  getExpenses: async (params?: Record<string, string>) => {
    if (isSupabaseMode) {
      return rpc<Expense[]>('inzutrack_list_expenses', { p_token: requireToken() });
    }
    const qs = params ? new URLSearchParams(params).toString() : '';
    return request<Expense[]>(`/api/expenses${qs ? `?${qs}` : ''}`);
  },

  createExpense: async (formData: FormData) => {
    if (isSupabaseMode) {
      const payload = formDataToObject(formData);
      const file = formData.get('receipt');
      if (file instanceof File && file.size > 0) {
        payload.receipt_path = await uploadReceiptToSupabase(file);
      }
      return rpc<Expense>('inzutrack_save_expense', {
        p_token: requireToken(),
        p_payload: payload,
      });
    }
    return request<Expense>('/api/expenses', { method: 'POST', body: formData });
  },

  updateExpense: async (id: number, formData: FormData) => {
    if (isSupabaseMode) {
      const payload = formDataToObject(formData);
      payload.id = String(id);
      const file = formData.get('receipt');
      if (file instanceof File && file.size > 0) {
        payload.receipt_path = await uploadReceiptToSupabase(file);
      }
      return rpc<Expense>('inzutrack_save_expense', {
        p_token: requireToken(),
        p_payload: payload,
      });
    }
    return request<Expense>(`/api/expenses/${id}`, { method: 'PUT', body: formData });
  },

  verifyExpense: async (
    id: number,
    payload: { status: 'verified' | 'pending'; verifiedBySiblingId: number | null }
  ) => {
    if (isSupabaseMode) {
      return rpc<Expense>('inzutrack_verify_expense', {
        p_token: requireToken(),
        p_id: id,
        p_status: payload.status,
      });
    }
    return request<Expense>(`/api/expenses/${id}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteExpense: async (id: number) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean }>('inzutrack_delete_expense', {
        p_token: requireToken(),
        p_id: id,
      });
    }
    return request<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' });
  },

  getPhases: async () => {
    if (isSupabaseMode) {
      return rpc<Phase[]>('inzutrack_list_phases', { p_token: requireToken() });
    }
    return request<Phase[]>('/api/phases');
  },

  createPhase: async (payload: Partial<Phase>) => {
    if (isSupabaseMode) {
      return rpc<Phase>('inzutrack_save_phase', { p_token: requireToken(), p_payload: payload });
    }
    return request<Phase>('/api/phases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  updatePhase: async (id: number, payload: Partial<Phase>) => {
    if (isSupabaseMode) {
      return rpc<Phase>('inzutrack_save_phase', {
        p_token: requireToken(),
        p_payload: { ...payload, id },
      });
    }
    return request<Phase>(`/api/phases/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deletePhase: async (id: number) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean }>('inzutrack_delete_phase', { p_token: requireToken(), p_id: id });
    }
    return request<{ ok: boolean }>(`/api/phases/${id}`, { method: 'DELETE' });
  },

  createTask: async (payload: Partial<PhaseTask>) => {
    if (isSupabaseMode) {
      return rpc<PhaseTask>('inzutrack_save_task', { p_token: requireToken(), p_payload: payload });
    }
    return request<PhaseTask>('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  updateTask: async (id: number, payload: Partial<PhaseTask>) => {
    if (isSupabaseMode) {
      return rpc<PhaseTask>('inzutrack_save_task', {
        p_token: requireToken(),
        p_payload: { ...payload, id },
      });
    }
    return request<PhaseTask>(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  toggleTask: async (id: number) => {
    if (isSupabaseMode) {
      return rpc<PhaseTask>('inzutrack_toggle_task', { p_token: requireToken(), p_id: id });
    }
    return request<PhaseTask>(`/api/tasks/${id}/toggle`, { method: 'PATCH' });
  },

  deleteTask: async (id: number) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean }>('inzutrack_delete_task', { p_token: requireToken(), p_id: id });
    }
    return request<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' });
  },

  getUnits: async () => {
    if (isSupabaseMode) {
      return rpc<RentalUnit[]>('inzutrack_list_units', { p_token: requireToken() });
    }
    return request<RentalUnit[]>('/api/units');
  },

  createUnit: async (payload: Partial<RentalUnit>) => {
    if (isSupabaseMode) {
      return rpc<RentalUnit>('inzutrack_save_unit', { p_token: requireToken(), p_payload: payload });
    }
    return request<RentalUnit>('/api/units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  updateUnit: async (id: number, payload: Partial<RentalUnit>) => {
    if (isSupabaseMode) {
      return rpc<RentalUnit>('inzutrack_save_unit', {
        p_token: requireToken(),
        p_payload: { ...payload, id },
      });
    }
    return request<RentalUnit>(`/api/units/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteUnit: async (id: number) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean }>('inzutrack_delete_unit', { p_token: requireToken(), p_id: id });
    }
    return request<{ ok: boolean }>(`/api/units/${id}`, { method: 'DELETE' });
  },

  importBackup: async (data: unknown) => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean }>('inzutrack_import_backup', {
        p_token: requireToken(),
        p_backup: data,
      });
    }
    return request<{ ok: boolean }>('/api/import/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  resetData: async (mode: 'clear_transactions' | 'load_sample') => {
    if (isSupabaseMode) {
      return rpc<{ ok: boolean; mode: string }>('inzutrack_reset_data', {
        p_token: requireToken(),
        p_mode: mode,
      });
    }
    return request<{ ok: boolean; mode: string }>('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
  },

  downloadCsv: async (type: 'contributions' | 'expenses') => {
    if (!isSupabaseMode) {
      window.location.href = `/api/export/csv?type=${type}`;
      return;
    }

    if (type === 'contributions') {
      const rows = await rpc<Contribution[]>('inzutrack_list_contributions', {
        p_token: requireToken(),
      });
      const headers = [
        'ID',
        'Date',
        'Sibling',
        'Amount (RWF)',
        'Payment Method',
        'Reference Code',
        'Status',
        'Verified By',
        'Notes',
      ];
      const lines = [headers.map(csvCell).join(',')];
      for (const r of rows) {
        lines.push(
          [
            r.id,
            r.contribution_date,
            r.sibling_name || '',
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
      triggerBrowserDownload(
        'inzutrack-contributions.csv',
        '\uFEFF' + lines.join('\r\n'),
        'text/csv;charset=utf-8;'
      );
      return;
    }

    const rows = await rpc<Expense[]>('inzutrack_list_expenses', { p_token: requireToken() });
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
    triggerBrowserDownload(
      'inzutrack-expenses.csv',
      '\uFEFF' + lines.join('\r\n'),
      'text/csv;charset=utf-8;'
    );
  },

  downloadBackup: async () => {
    if (!isSupabaseMode) {
      window.location.href = '/api/export/backup';
      return;
    }
    const data = await rpc<unknown>('inzutrack_export_backup', { p_token: requireToken() });
    triggerBrowserDownload(
      'inzutrack-backup.json',
      JSON.stringify(data, null, 2),
      'application/json;charset=utf-8;'
    );
  },
};
