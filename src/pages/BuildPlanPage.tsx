import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Edit3,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatRwf, PHASE_STATUS_META } from '../lib/format';
import type { Phase, PhaseStatus, SiblingSummary } from '../types';

interface BuildPlanPageProps {
  totalTargetBudget: number;
  siblings: SiblingSummary[];
  refreshKey: number;
  onRefresh: () => void;
}

export const BuildPlanPage: React.FC<BuildPlanPageProps> = ({
  totalTargetBudget,
  siblings,
  refreshKey,
  onRefresh,
}) => {
  const [phases, setPhases] = useState<Phase[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [newTaskTitle, setNewTaskTitle] = useState<Record<number, string>>({});
  const [newTaskAssignee, setNewTaskAssignee] = useState<Record<number, string>>({});
  const [newTaskDue, setNewTaskDue] = useState<Record<number, string>>({});

  // Add/Edit Phase Modal
  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [editingPhase, setEditingPhase] = useState<Phase | null>(null);
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pBudget, setPBudget] = useState('');
  const [pStatus, setPStatus] = useState<PhaseStatus>('not_started');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getPhases()
      .then((res) => {
        if (!active) return;
        setPhases(res);
        setExpanded((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const init: Record<number, boolean> = {};
          res.forEach((p) => {
            if (p.status === 'in_progress') init[p.id] = true;
          });
          return init;
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const totalAllocated = phases.reduce((acc, p) => acc + Number(p.allocated_budget || 0), 0);
  const totalSpent = phases.reduce((acc, p) => acc + Number(p.spent || 0), 0);
  const totalTasks = phases.reduce((acc, p) => acc + Number(p.taskCount || 0), 0);
  const doneTasks = phases.reduce((acc, p) => acc + Number(p.completedTaskCount || 0), 0);
  const allocationDiff = totalAllocated - totalTargetBudget;

  const openAddPhase = () => {
    setEditingPhase(null);
    setPName('');
    setPDesc('');
    setPBudget('2500000');
    setPStatus('not_started');
    setPhaseModalOpen(true);
  };

  const openEditPhase = (p: Phase) => {
    setEditingPhase(p);
    setPName(p.name);
    setPDesc(p.description || '');
    setPBudget(String(p.allocated_budget));
    setPStatus(p.status);
    setPhaseModalOpen(true);
  };

  const savePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: pName.trim(),
      description: pDesc.trim(),
      allocated_budget: Math.max(0, Math.round(Number(pBudget || 0))),
      status: pStatus,
    };
    if (editingPhase) {
      await api.updatePhase(editingPhase.id, payload);
    } else {
      await api.createPhase(payload);
    }
    setPhaseModalOpen(false);
    onRefresh();
  };

  const handleStatusChange = async (p: Phase, nextStatus: PhaseStatus) => {
    await api.updatePhase(p.id, { status: nextStatus });
    onRefresh();
  };

  const handleDeletePhase = async (p: Phase) => {
    if (!window.confirm(`Delete phase "${p.name}" and its tasks? Existing expenses will remain as Unassigned.`)) {
      return;
    }
    await api.deletePhase(p.id);
    onRefresh();
  };

  const handleToggleTask = async (taskId: number) => {
    await api.toggleTask(taskId);
    onRefresh();
  };

  const handleAddTask = async (e: React.FormEvent, phaseId: number) => {
    e.preventDefault();
    const title = (newTaskTitle[phaseId] || '').trim();
    if (!title) return;
    await api.createTask({
      phase_id: phaseId,
      title,
      assignee_sibling_id: newTaskAssignee[phaseId] ? Number(newTaskAssignee[phaseId]) : null,
      due_date: newTaskDue[phaseId] || '',
    });
    setNewTaskTitle((prev) => ({ ...prev, [phaseId]: '' }));
    setNewTaskDue((prev) => ({ ...prev, [phaseId]: '' }));
    onRefresh();
  };

  const handleDeleteTask = async (taskId: number) => {
    await api.deleteTask(taskId);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Top Summary & Allocation Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">Construction Budget Allocation</h2>
              <p className="text-xs text-[#78716C] tabular-nums">
                Allocated across {phases.length} phases: <strong>{formatRwf(totalAllocated)}</strong> vs Target{' '}
                <strong>{formatRwf(totalTargetBudget)}</strong>
              </p>
            </div>
            <button
              onClick={openAddPhase}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Phase
            </button>
          </div>

          <div className="mt-3 w-full h-2.5 rounded-full bg-[#F3F1EC] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                totalSpent > totalAllocated ? 'bg-red-600' : 'bg-[#0F5132]'
              }`}
              style={{
                width: `${totalAllocated > 0 ? Math.min(100, (totalSpent / totalAllocated) * 100) : 0}%`,
              }}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] tabular-nums">
            <span>Spent so far: <strong>{formatRwf(totalSpent)}</strong></span>
            <span>Remaining across phases: <strong>{formatRwf(totalAllocated - totalSpent)}</strong></span>
          </div>

          {allocationDiff !== 0 && (
            <div className="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span className="tabular-nums">
                Phase budgets are {allocationDiff > 0 ? `${formatRwf(allocationDiff)} above` : `${formatRwf(Math.abs(allocationDiff))} below`} your {formatRwf(totalTargetBudget)} project target.
              </span>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="text-xs font-semibold text-[#78716C]">Overall Milestones</div>
            <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
              {doneTasks} / {totalTasks} done
            </div>
            <div className="mt-2 w-full h-2.5 rounded-full bg-[#F3F1EC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#7C3AED]"
                style={{ width: `${totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0}%` }}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-[#78716C]">
            Expand any construction phase below to check off tasks, assign siblings, or update budgets.
          </p>
        </div>
      </div>

      {/* Phase Cards */}
      {loading ? (
        <div className="p-8 text-center text-sm text-[#78716C]">Loading construction phases...</div>
      ) : (
        <div className="space-y-3">
          {phases.map((p, idx) => {
            const isOpen = !!expanded[p.id];
            const overBudget = p.spent > p.allocated_budget && p.allocated_budget > 0;
            const pct = Math.min(100, p.utilizationPct || 0);
            const statusMeta = PHASE_STATUS_META[p.status];

            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xs overflow-hidden"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        onClick={() => setExpanded((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                        className="mt-0.5 p-1.5 rounded-lg border border-[#E7E5E0] text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer shrink-0"
                        aria-label="Toggle phase checklist"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#78716C] tabular-nums">
                            Phase {idx + 1}
                          </span>
                          <h3 className="font-bold text-sm sm:text-base text-[#1C1917]">
                            {p.name}
                          </h3>
                          <span className="text-xs text-[#78716C] tabular-nums">
                            ({p.completedTaskCount}/{p.taskCount} tasks)
                          </span>
                        </div>
                        {p.description && (
                          <p className="text-xs text-[#78716C] mt-1">{p.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="text-right mr-1 tabular-nums">
                        <div className={`text-sm font-bold ${overBudget ? 'text-red-700' : 'text-[#1C1917]'}`}>
                          {formatRwf(p.spent)}{' '}
                          <span className="text-xs font-normal text-[#78716C]">
                            / {formatRwf(p.allocated_budget)}
                          </span>
                        </div>
                        <div className={`text-[11px] font-medium ${overBudget ? 'text-red-600' : 'text-[#78716C]'}`}>
                          {overBudget
                            ? `Over by ${formatRwf(p.spent - p.allocated_budget)}`
                            : `${formatRwf(p.remaining)} remaining`}
                        </div>
                      </div>

                      <select
                        value={p.status}
                        onChange={(e) => handleStatusChange(p, e.target.value as PhaseStatus)}
                        className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${statusMeta.className}`}
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>

                      <button
                        onClick={() => openEditPhase(p)}
                        className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                        title="Edit phase"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeletePhase(p)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete phase"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 w-full h-2 rounded-full bg-[#F3F1EC] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        overBudget
                          ? 'bg-red-600'
                          : p.status === 'completed'
                            ? 'bg-[#0F5132]'
                            : 'bg-[#D97706]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-[#E7E5E0] bg-[#FAF9F6] p-4 sm:p-5 space-y-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                      Phase Checklist &amp; Milestones
                    </div>

                    {(!p.tasks || p.tasks.length === 0) ? (
                      <p className="text-xs text-[#78716C]">No tasks yet for this phase.</p>
                    ) : (
                      <div className="space-y-2">
                        {p.tasks.map((t) => {
                          const done = Number(t.is_completed) === 1;
                          return (
                            <div
                              key={t.id}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-[#E7E5E0]"
                            >
                              <button
                                onClick={() => handleToggleTask(t.id)}
                                className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                              >
                                {done ? (
                                  <CheckSquare className="w-4 h-4 text-[#0F5132] shrink-0" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#78716C] shrink-0" />
                                )}
                                <span
                                  className={`text-xs sm:text-sm ${
                                    done ? 'line-through text-[#78716C]' : 'font-medium text-[#1C1917]'
                                  }`}
                                >
                                  {t.title}
                                </span>
                              </button>

                              <div className="flex items-center gap-2 shrink-0">
                                {t.assignee_name && (
                                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F3F1EC] text-[11px] font-medium text-[#57534E]">
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: t.assignee_color || '#0F5132' }}
                                    />
                                    {t.assignee_name}
                                  </span>
                                )}
                                {t.due_date && (
                                  <span className="text-[11px] text-[#78716C] tabular-nums">
                                    {formatDate(t.due_date)}
                                  </span>
                                )}
                                <button
                                  onClick={() => handleDeleteTask(t.id)}
                                  className="p-1 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Delete task"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleAddTask(e, p.id)}
                      className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                    >
                      <input
                        type="text"
                        value={newTaskTitle[p.id] || ''}
                        onChange={(e) =>
                          setNewTaskTitle((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="Add a milestone or site task..."
                        className="flex-1 rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]/20"
                      />
                      <select
                        value={newTaskAssignee[p.id] || ''}
                        onChange={(e) =>
                          setNewTaskAssignee((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="rounded-xl border border-[#E7E5E0] bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {siblings.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={newTaskDue[p.id] || ''}
                        onChange={(e) =>
                          setNewTaskDue((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="rounded-xl border border-[#E7E5E0] bg-white px-2.5 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] cursor-pointer"
                      >
                        Add Task
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Phase Modal */}
      {phaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
              <h3 className="font-bold text-base text-[#1C1917]">
                {editingPhase ? 'Edit Construction Phase' : 'Add Construction Phase'}
              </h3>
              <button
                onClick={() => setPhaseModalOpen(false)}
                className="p-1 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={savePhase} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  Phase Name
                </label>
                <input
                  type="text"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  Allocated Budget (RWF)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50000"
                  value={pBudget}
                  onChange={(e) => setPBudget(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  Status
                </label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as PhaseStatus)}
                  className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
                >
                  <option value="not_started">Not Started</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  Scope / Description
                </label>
                <textarea
                  rows={2}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPhaseModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E7E5E0] text-sm font-medium text-[#57534E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3D26] cursor-pointer"
                >
                  Save Phase
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
