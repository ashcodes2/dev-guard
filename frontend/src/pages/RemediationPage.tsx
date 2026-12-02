import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  Check,
  ClockCounterClockwise,
  Play,
  ShieldCheck,
  Sparkle,
  WarningCircle,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { investigationsApi, remediationsApi } from '../api/client';
import type {
  AiInvestigation,
  RemediationPlan,
  RemediationVerification,
} from '../types/project';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

const STATUS_TONE: Record<string, 'neutral' | 'healthy' | 'degraded' | 'critical' | 'paused'> = {
  pending_approval: 'degraded',
  approved: 'healthy',
  rejected: 'paused',
  executing: 'degraded',
  executed: 'healthy',
  unsuccessful: 'critical',
  failed: 'critical',
};

const STATUS_LABEL: Record<string, string> = {
  pending_approval: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
  executing: 'Executing',
  executed: 'Executed',
  unsuccessful: 'Unsuccessful',
  failed: 'Failed',
};

const ACTION_LABEL: Record<string, string> = {
  http_health_probe: 'HTTP health probe',
  reset_failure_counter: 'Reset failure counter',
  pause_monitoring: 'Pause monitoring',
  resume_monitoring: 'Resume monitoring',
  manual_runbook: 'Manual runbook',
};

export function RemediationPage() {
  const [plans, setPlans] = useState<RemediationPlan[]>([]);
  const [verifications, setVerifications] = useState<RemediationVerification[]>([]);
  const [investigations, setInvestigations] = useState<AiInvestigation[]>([]);
  const [selectedInvestigationId, setSelectedInvestigationId] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<RemediationPlan | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [rejectReason, setRejectReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState('');

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [planList, invList, verList] = await Promise.all([
        remediationsApi.list(statusFilter),
        investigationsApi.list(),
        remediationsApi.getVerifications(),
      ]);
      setPlans(planList);
      setInvestigations(invList);
      setVerifications(verList);
      setSelectedInvestigationId((prev) => prev || invList[0]?.id || '');

      const targetId =
        selectedPlan && planList.some((p) => p.id === selectedPlan.id)
          ? selectedPlan.id
          : planList[0]?.id;

      if (targetId) {
        const detail = await remediationsApi.getById(targetId);
        setSelectedPlan(detail);
      } else {
        setSelectedPlan(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load remediation plans.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, selectedPlan?.id]);

  useEffect(() => {
    loadPlans();
  }, [statusFilter]);

  async function handleSelectPlan(planId: string) {
    setError('');
    try {
      const detail = await remediationsApi.getById(planId);
      setSelectedPlan(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load plan details.');
    }
  }

  async function handleGenerate() {
    if (!selectedInvestigationId) return;
    setGenerating(true);
    setError('');
    try {
      const created = await remediationsApi.generate(selectedInvestigationId);
      const detail = await remediationsApi.getById(created.id);
      setSelectedPlan(detail);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate remediation plan.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleApprove() {
    if (!selectedPlan) return;
    setActing(true);
    setError('');
    try {
      await remediationsApi.approve(selectedPlan.id);
      const detail = await remediationsApi.getById(selectedPlan.id);
      setSelectedPlan(detail);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setActing(false);
    }
  }

  async function handleReject() {
    if (!selectedPlan) return;
    setActing(true);
    setError('');
    try {
      await remediationsApi.reject(selectedPlan.id, rejectReason);
      setRejectReason('');
      const detail = await remediationsApi.getById(selectedPlan.id);
      setSelectedPlan(detail);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setActing(false);
    }
  }

  async function handleExecute() {
    if (!selectedPlan) return;
    setActing(true);
    setError('');
    try {
      await remediationsApi.execute(selectedPlan.id);
      const detail = await remediationsApi.getById(selectedPlan.id);
      setSelectedPlan(detail);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed.');
      if (selectedPlan) {
        const detail = await remediationsApi.getById(selectedPlan.id).catch(() => null);
        if (detail) setSelectedPlan(detail);
      }
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-5 text-white">Remediation</h1>
          <p className="body-6 mt-1 text-[#9B9B9B]">
            Review AI proposed recovery plans, approve safe actions, and inspect execution logs.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadPlans} disabled={loading}>
          <ArrowClockwise size={14} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Generate Plan Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#272727] bg-[#181818] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1">
          <select
            id="remediation-investigation-select"
            name="remediation-investigation-select"
            aria-label="Select investigation"
            value={selectedInvestigationId}
            onChange={(e) => setSelectedInvestigationId(e.target.value)}
            disabled={investigations.length === 0 || generating}
            className="min-w-0 w-full flex-1 rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            {investigations.length === 0 ? (
              <option value="">No AI investigations available</option>
            ) : (
              investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.incident_title} ({inv.severity})
                </option>
              ))
            )}
          </select>

          <Button
            variant="primary"
            disabled={!selectedInvestigationId || generating}
            onClick={handleGenerate}
          >
            <Sparkle size={16} weight="fill" />
            <span>{generating ? 'Generating...' : 'Generate plan'}</span>
          </Button>
        </div>

        <select
          id="remediation-status-filter"
          name="remediation-status-filter"
          aria-label="Filter remediation plans by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <option value="all">All statuses</option>
          <option value="pending_approval">Pending approval</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="executed">Executed</option>
          <option value="unsuccessful">Unsuccessful</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#5C1F24] bg-[#2B1215] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <WarningCircle size={20} className="mt-0.5 shrink-0 text-[#FCA5A5]" />
            <div>
              <p className="title-4 text-white">Remediation error</p>
              <p className="caption-2 mt-1 text-[#FCA5A5]">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setError('')}>
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* Plans & Approval/Audit Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section aria-label="Remediation queue" className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-24 rounded-2xl border border-[#272727] bg-[#181818]" />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 text-center space-y-2">
              <Wrench size={22} className="mx-auto text-[#9B9B9B]" />
              <p className="title-4 text-white">No remediation plans</p>
              <p className="caption-2 text-[#9B9B9B]">
                Generate a plan from an AI investigation to review and approve safe recovery actions.
              </p>
            </div>
          ) : (
            plans.map((plan) => {
              const isSelected = plan.id === selectedPlan?.id;
              return (
                <article
                  key={plan.id}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`rounded-2xl border p-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    isSelected
                      ? 'border-[#313131] bg-[#1F1F1F]'
                      : 'border-[#272727] bg-[#181818] hover:bg-[#1F1F1F]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="title-4 text-white">{plan.title}</h2>
                    <Badge tone={STATUS_TONE[plan.status] ?? 'neutral'}>
                      {STATUS_LABEL[plan.status] ?? plan.status}
                    </Badge>
                  </div>
                  <p className="caption-2 mt-2 line-clamp-2 text-[#9B9B9B]">{plan.summary}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="neutral">{ACTION_LABEL[plan.action_type] ?? plan.action_type}</Badge>
                    <span className="font-mono caption-5 text-[#9B9B9B]">
                      Risk: {plan.risk_level}
                    </span>
                  </div>
                </article>
              );
            })
          )}
        </section>

        <section
          aria-label="Plan review and audit log"
          className="lg:col-span-7 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6"
        >
          {!selectedPlan ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center space-y-2">
              <ShieldCheck size={24} className="text-[#9B9B9B]" />
              <p className="title-3 text-white">Select a remediation plan</p>
              <p className="caption-2 max-w-sm text-[#9B9B9B]">
                Explicit approval is required before any safe action can be executed.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="title-1 text-white">{selectedPlan.title}</h2>
                  <p className="font-mono caption-5 mt-1 text-[#9B9B9B]">
                    Action: {ACTION_LABEL[selectedPlan.action_type] ?? selectedPlan.action_type} · Risk:{' '}
                    {selectedPlan.risk_level}
                  </p>
                </div>
                <Badge tone={STATUS_TONE[selectedPlan.status] ?? 'neutral'}>
                  {STATUS_LABEL[selectedPlan.status] ?? selectedPlan.status}
                </Badge>
              </div>

              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-1">
                <p className="caption-3 text-[#9B9B9B]">Summary</p>
                <p className="body-6 text-white">{selectedPlan.summary}</p>
              </div>

              {/* Proposed Steps */}
              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-3">
                <p className="caption-3 text-white">Proposed steps</p>
                {Array.isArray(selectedPlan.steps) && selectedPlan.steps.length > 0 ? (
                  <ol className="space-y-2">
                    {selectedPlan.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-3 body-6 text-[#E5E5E5]">
                        <span className="font-mono caption-4 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#313131] bg-[#181818] text-white">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="caption-2 text-[#9B9B9B]">No steps provided.</p>
                )}
              </div>

              {/* Approval / Execution Controls */}
              {selectedPlan.status === 'pending_approval' ? (
                <div className="rounded-xl border border-[#272727] bg-[#131209] p-4 space-y-3">
                  <p className="caption-3 text-white">Approval required</p>
                  <input
                    id="remediation-reject-reason"
                    name="remediation-reject-reason"
                    type="text"
                    aria-label="Rejection reason"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Optional rejection reason"
                    className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="primary" disabled={acting} onClick={handleApprove}>
                      <Check size={16} weight="bold" />
                      <span>{acting ? 'Processing...' : 'Approve plan'}</span>
                    </Button>
                    <Button variant="danger" disabled={acting} onClick={handleReject}>
                      <X size={16} weight="bold" />
                      <span>Reject plan</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              {selectedPlan.status === 'approved' ? (
                <div className="flex flex-col gap-3 rounded-xl border border-[#1B4332] bg-[#0D221A] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="title-4 text-white">Ready for safe execution</p>
                    <p className="caption-5 text-[#6EE7B7]">
                      Approved by {selectedPlan.approved_by}
                    </p>
                  </div>
                  <Button variant="primary" disabled={acting} onClick={handleExecute}>
                    <Play size={16} weight="fill" />
                    <span>{acting ? 'Executing...' : 'Execute safe action'}</span>
                  </Button>
                </div>
              ) : null}

              {selectedPlan.execution_output ? (
                <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-1">
                  <p className="caption-3 text-[#9B9B9B]">Execution output</p>
                  <p className="font-mono caption-2 text-white">{selectedPlan.execution_output}</p>
                </div>
              ) : null}

              {/* Audit Log */}
              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <ClockCounterClockwise size={16} className="text-white" />
                  <p className="caption-3 text-white">Audit log</p>
                </div>
                {selectedPlan.auditLogs && selectedPlan.auditLogs.length > 0 ? (
                  <div className="space-y-2">
                    {selectedPlan.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col gap-1 rounded-lg border border-[#272727] bg-[#181818] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <span className="font-mono caption-3 text-white">{log.event_type}</span>
                          <p className="caption-2 text-[#9B9B9B]">{log.details}</p>
                        </div>
                        <div className="font-mono caption-5 text-[#9B9B9B]">
                          {log.actor} · {new Date(log.created_at).toLocaleTimeString()}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="caption-2 text-[#9B9B9B]">No audit events recorded.</p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Verification History Section */}
      <section
        aria-label="Verification history"
        className="rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="title-2 text-white">Verification history</h2>
            <p className="caption-2 mt-1 text-[#9B9B9B]">
              Before and after service health checks, execution results, and recovery status.
            </p>
          </div>
          <span className="font-mono caption-4 text-[#9B9B9B]">
            {verifications.length} checks
          </span>
        </div>

        {verifications.length === 0 ? (
          <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-2">
            <ShieldCheck size={22} className="mx-auto text-[#9B9B9B]" />
            <p className="title-4 text-white">No verification records yet</p>
            <p className="caption-2 text-[#9B9B9B]">
              Executing an approved plan automatically rechecks the service and records recovery results here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {verifications.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="title-4 text-white">
                        {item.plan_title || 'Remediation verification'}
                      </span>
                      <Badge tone={item.recovered ? 'healthy' : 'critical'}>
                        {item.recovered ? 'Recovered' : 'Verification failed'}
                      </Badge>
                      {item.service_name ? (
                        <Badge tone="neutral">{item.service_name}</Badge>
                      ) : null}
                    </div>
                    <p className="font-mono caption-5 mt-1 text-[#9B9B9B]">
                      Verified {new Date(item.verified_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#272727] bg-[#181818] p-3 space-y-1">
                    <span className="caption-4 text-[#9B9B9B]">Before remediation</span>
                    <p className="font-mono caption-2 text-white">
                      Status: {item.before_status} · HTTP {item.before_status_code ?? 'N/A'} ·{' '}
                      {item.before_response_time_ms ?? 0} ms
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#272727] bg-[#181818] p-3 space-y-1">
                    <span className="caption-4 text-[#9B9B9B]">After remediation</span>
                    <p className="font-mono caption-2 text-white">
                      Status: {item.after_status} · HTTP {item.after_status_code ?? 'ERR'} ·{' '}
                      {item.after_response_time_ms ?? 0} ms
                    </p>
                  </div>
                </div>

                {item.execution_output ? (
                  <p className="font-mono caption-5 text-[#E5E5E5]">
                    Execution: {item.execution_output}
                  </p>
                ) : null}

                {item.rollback_recommendation ? (
                  <div className="rounded-lg border border-[#5C1F24] bg-[#2B1215] p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="caption-3 text-[#FCA5A5]">
                        Rollback and manual recovery recommendation
                      </span>
                      <span className="font-mono caption-5 text-[#FCA5A5]">
                        {item.ai_used ? 'NVIDIA AI' : 'Fallback policy'}
                      </span>
                    </div>
                    <p className="caption-2 text-white">{item.rollback_recommendation}</p>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
