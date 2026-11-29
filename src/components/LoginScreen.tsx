import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, Lock, Smartphone } from 'lucide-react';
import { api } from '../lib/api';
import type { AuthProfile, AuthProfilesResponse, AuthUser } from '../types';

interface LoginScreenProps {
  onSignedIn: (user: AuthUser) => void;
  onOpenInstallGuide: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onSignedIn,
  onOpenInstallGuide,
}) => {
  const [info, setInfo] = useState<AuthProfilesResponse | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getAuthProfiles()
      .then((res) => {
        if (!active) return;
        setInfo(res);
        setSelectedId(res.siblings[0]?.id ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach server.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) {
      setError('Please select your sibling profile.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login(selectedId, pin);
      onSignedIn(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const siblings: AuthProfile[] = info?.siblings || [];
  const hasDefaultPins = siblings.some((s) => Number(s.has_custom_pin) === 0);

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="bg-white rounded-3xl border border-[#E7E5E0] shadow-lg p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0F5132] text-white flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-extrabold text-[#1C1917] tracking-tight">InzuTrack</div>
              <div className="text-xs text-[#78716C] truncate">
                {info?.project_name || 'Family Rental Transformation Tracker'}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-[#78716C]">Loading sibling profiles...</div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                  1. Who is signing in?
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {siblings.map((s) => {
                    const active = selectedId === s.id;
                    return (
                      <button
                        type="button"
                        key={s.id}
                        onClick={() => {
                          setSelectedId(s.id);
                          setError(null);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#0F5132] bg-emerald-50/70 ring-2 ring-[#0F5132]/20'
                            : 'border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="font-bold text-xs sm:text-sm text-[#1C1917] truncate">
                            {s.name}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#78716C] truncate">{s.role}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                  2. Enter your PIN
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Enter 4+ digit PIN"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E7E5E0] bg-white text-base font-semibold tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                    required
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3D26] disabled:opacity-50 shadow-sm cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {submitting ? 'Signing in...' : 'Sign In (Stay Logged In 30 Days)'}
              </button>
            </form>
          )}

          {hasDefaultPins && (
            <div className="p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#E7E5E0] text-[11px] text-[#57534E] leading-relaxed">
              <strong className="text-[#1C1917]">Starter PINs:</strong>{' '}
              {siblings
                .map((s, idx) => `${s.name}: ${String(idx + 1).repeat(4)}`)
                .join(' · ')}
              <div className="mt-1 text-[#78716C]">
                Change your private PIN anytime under <em>Reports &amp; Settings</em>.
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenInstallGuide}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-white border border-[#E7E5E0] text-xs font-semibold text-[#1C1917] hover:bg-[#F3F1EC] shadow-2xs cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#0F5132]" />
          Install on iPhone or Android Home Screen
        </button>
      </div>
    </div>
  );
};
