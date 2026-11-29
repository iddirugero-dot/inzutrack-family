import { useCallback, useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { Layout, type NavTab } from './components/Layout';
import { LoginScreen } from './components/LoginScreen';
import { InstallAppModal, type BeforeInstallPromptEvent } from './components/InstallAppModal';
import { ContributionModal } from './components/ContributionModal';
import { ExpenseModal } from './components/ExpenseModal';
import { ReceiptViewerModal } from './components/ReceiptViewerModal';
import { DashboardPage } from './pages/DashboardPage';
import { ContributionsPage } from './pages/ContributionsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { BuildPlanPage } from './pages/BuildPlanPage';
import { RentalUnitsPage } from './pages/RentalUnitsPage';
import { ReportsSettingsPage } from './pages/ReportsSettingsPage';
import { api, UnauthorizedError } from './lib/api';
import type { AuthUser, Contribution, DashboardData, Expense, RentalUnit } from './types';

export function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [pinBannerDismissed, setPinBannerDismissed] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [units, setUnits] = useState<RentalUnit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // PWA Install Prompt
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Modals
  const [contribModalOpen, setContribModalOpen] = useState(false);
  const [contribInitialSiblingId, setContribInitialSiblingId] = useState<number | null>(null);
  const [editingContrib, setEditingContrib] = useState<Contribution | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [receiptViewer, setReceiptViewer] = useState<{ path: string; title: string } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const res = await api.getAuthMe();
      setCurrentUser(res.authenticated ? res.user : null);
    } catch {
      setCurrentUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [dash, unitsList] = await Promise.all([api.getDashboard(), api.getUnits()]);
      setDashboard(dash);
      setUnits(unitsList);
      setError(null);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setCurrentUser(null);
        setDashboard(null);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to connect to InzuTrack server.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      loadData();
    }
  }, [currentUser, loadData, refreshKey]);

  const handleRefresh = () => {
    setRefreshKey((k) => k + 1);
  };

  const handleSignOut = async () => {
    try {
      await api.logout();
    } finally {
      setCurrentUser(null);
      setDashboard(null);
      setActiveTab('dashboard');
    }
  };

  const openAddContribution = (siblingId?: number) => {
    setEditingContrib(null);
    setContribInitialSiblingId(siblingId ?? currentUser?.id ?? null);
    setContribModalOpen(true);
  };

  const openEditContribution = (c: Contribution) => {
    setEditingContrib(c);
    setContribInitialSiblingId(c.sibling_id);
    setContribModalOpen(true);
  };

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  };

  const openEditExpense = (e: Expense) => {
    setEditingExpense(e);
    setExpenseModalOpen(true);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] text-sm text-[#57534E]">
        Checking session...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          onSignedIn={(user) => {
            setCurrentUser(user);
            setPinBannerDismissed(false);
          }}
          onOpenInstallGuide={() => setInstallModalOpen(true)}
        />
        <InstallAppModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
          deferredPrompt={deferredInstallPrompt}
          onPromptUsed={() => setDeferredInstallPrompt(null)}
        />
      </>
    );
  }

  if (loading && !dashboard) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] text-sm text-[#57534E]">
        Loading InzuTrack project workspace...
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8F7F4] p-6 text-center">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-6 max-w-md space-y-3 shadow-sm">
          <h1 className="text-lg font-bold text-[#1C1917]">Cannot reach InzuTrack API</h1>
          <p className="text-xs text-[#78716C]">{error}</p>
          <button
            onClick={loadData}
            className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;

  return (
    <>
      <Layout
        activeTab={activeTab}
        onTabChange={setActiveTab}
        settings={dashboard.settings}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onOpenInstallGuide={() => setInstallModalOpen(true)}
        pendingCount={dashboard.summary.pendingVerificationCount}
        onOpenAddContribution={() => openAddContribution()}
        onOpenAddExpense={openAddExpense}
      >
        {currentUser.has_custom_pin === 0 && !pinBannerDismissed && (
          <div className="no-print mb-5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-amber-950">
              <KeyRound className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                You&apos;re using the default starter PIN. Set a private PIN so only you can sign into{' '}
                <strong>{currentUser.name}</strong>.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('reports-settings')}
                className="px-3 py-1.5 rounded-lg bg-amber-800 text-white text-xs font-semibold hover:bg-amber-900 cursor-pointer"
              >
                Set Private PIN
              </button>
              <button
                onClick={() => setPinBannerDismissed(true)}
                className="p-1 rounded-lg text-amber-800 hover:bg-amber-100 cursor-pointer"
                aria-label="Dismiss reminder"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardPage
            data={dashboard}
            actingSiblingId={currentUser.id}
            onRefresh={handleRefresh}
            onNavigate={setActiveTab}
            onViewReceipt={(path, title) => setReceiptViewer({ path, title })}
            onQuickAddForSibling={(sibId) => openAddContribution(sibId)}
          />
        )}

        {activeTab === 'contributions' && (
          <ContributionsPage
            siblings={dashboard.siblings}
            actingSiblingId={currentUser.id}
            refreshKey={refreshKey}
            onRefresh={handleRefresh}
            onAddContribution={(sibId) => openAddContribution(sibId)}
            onEditContribution={openEditContribution}
            onViewReceipt={(path, title) => setReceiptViewer({ path, title })}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesPage
            siblings={dashboard.siblings}
            phases={dashboard.phases}
            units={units}
            actingSiblingId={currentUser.id}
            refreshKey={refreshKey}
            onRefresh={handleRefresh}
            onEditExpense={openEditExpense}
            onViewReceipt={(path, title) => setReceiptViewer({ path, title })}
          />
        )}

        {activeTab === 'build-plan' && (
          <BuildPlanPage
            totalTargetBudget={dashboard.settings.total_target_budget}
            siblings={dashboard.siblings}
            refreshKey={refreshKey}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === 'rental-units' && (
          <RentalUnitsPage
            totalTargetBudget={dashboard.settings.total_target_budget}
            siblings={dashboard.siblings}
            refreshKey={refreshKey}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === 'reports-settings' && (
          <ReportsSettingsPage
            dashboard={dashboard}
            currentUser={currentUser}
            onRefresh={handleRefresh}
            onPinUpdated={() => {
              checkAuth();
              handleRefresh();
            }}
          />
        )}
      </Layout>

      <ContributionModal
        open={contribModalOpen}
        onClose={() => setContribModalOpen(false)}
        onSaved={handleRefresh}
        siblings={dashboard.siblings}
        actingSiblingId={currentUser.id}
        initialSiblingId={contribInitialSiblingId}
        editingContribution={editingContrib}
      />

      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        onSaved={handleRefresh}
        siblings={dashboard.siblings}
        phases={dashboard.phases}
        units={units}
        actingSiblingId={currentUser.id}
        editingExpense={editingExpense}
      />

      <ReceiptViewerModal
        receiptPath={receiptViewer?.path ?? null}
        title={receiptViewer?.title}
        onClose={() => setReceiptViewer(null)}
      />

      <InstallAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        deferredPrompt={deferredInstallPrompt}
        onPromptUsed={() => setDeferredInstallPrompt(null)}
      />
    </>
  );
}

export default App;
