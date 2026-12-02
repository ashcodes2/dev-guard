import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  Check,
  CheckCircle,
  GitBranch,
  Play,
  ShieldCheck,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { agentApi, incidentsApi, remediationsApi } from '../api/client';
import type { AgentRun, Incident } from '../types/project';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

const RUN_TONE: Record<string, 'neutral' | 'healthy' | 'degraded' | 'critical' | 'paused'> = {
  planning: 'neutral',
  running: 'degraded',
  awaiting_approval: 'degraded',
  completed: 'healthy',
  unsuccessful: 'critical',
  failed: 'critical',
};

const RUN_LABEL: Record<string, string> = {
  planning: 'Planning',
  running: 'Running',
  awaiting_approval: 'Awaiting approval',
  completed: 'Completed',
  unsuccessful: 'Unsuccessful',
  failed: 'Failed',
};

export function AgentActivityPage() {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState('');
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState('');

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [runList, incList] = await Promise.all([
        agentApi.listRuns(),
        incidentsApi.list(),
      ]);
      setRuns(runList);
      setIncidents(incList);
      setSelectedIncidentId((prev) => prev || incList[0]?.id || '');

      const targetId =
        selectedRun && runList.some((r) => r.id === selectedRun.id)
          ? selectedRun.id
          : runList[0]?.id;

      if (targetId) {
        const detail = await agentApi.getRun(targetId);
        setSelectedRun(detail);
      } else {
        setSelectedRun(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load agent activity.');
    } finally {
      setLoading(false);
    }
  }, [selectedRun?.id]);

  useEffect(() => {
    loadRuns();
  }, []);

  async function handleSelectRun(runId: string) {
    setError('');
    try {
      const detail = await agentApi.getRun(runId);
      setSelectedRun(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load agent run details.');
    }
  }

  async function handleStartWorkflow() {
    if (!selectedIncidentId) return;
    setStarting(true);
    setError('');
    try {
      const created = await agentApi.startWorkflow(selectedIncidentId);
      const detail = await agentApi.getRun(created.id);
      setSelectedRun(detail);
      await loadRuns();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start agent workflow.');
    } finally {
      setStarting(false);
    }
  }

  async function handleApproveAndExecute() {
    if (!selectedRun) return;
    setActing(true);
    setError('');
    try {
      await agentApi.approveAndExecute(selectedRun.id);
      const detail = await agentApi.getRun(selectedRun.id);
      setSelectedRun(detail);
      await loadRuns();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve and execute remediation.');
    } finally {
      setActing(false);
    }
  }

  async function handleRejectPlan() {
    if (!selectedRun?.remediation_plan_id) return;
    setActing(true);
    setError('');
    try {
      await remediationsApi.reject(selectedRun.remediation_plan_id, 'Rejected in Agent Activity');
      const detail = await agentApi.getRun(selectedRun.id);
      setSelectedRun(detail);
      await loadRuns();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject remediation plan.');
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-5 text-white">Agent Activity</h1>
          <p className="body-6 mt-1 text-[#9B9B9B]">
            Supervised multi step workflow for investigation, planning, human approval, and verification.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadRuns} disabled={loading}>
          <ArrowClockwise size={14} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Start Workflow Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#272727] bg-[#181818] p-4 sm:flex-row sm:items-center">
        <select
          id="agent-incident-select"
          name="agent-incident-select"
          aria-label="Select incident for agent workflow"
          value={selectedIncidentId}
          onChange={(e) => setSelectedIncidentId(e.target.value)}
          disabled={incidents.length === 0 || starting}
          className="min-w-0 w-full flex-1 rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {incidents.length === 0 ? (
            <option value="">No incidents available</option>
          ) : (
            incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.title} ({inc.status})
              </option>
            ))
          )}
        </select>

        <Button
          variant="primary"
          disabled={!selectedIncidentId || starting}
          onClick={handleStartWorkflow}
        >
          <Play size={16} weight="fill" />
          <span>{starting ? 'Running workflow...' : 'Start agent workflow'}</span>
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#5C1F24] bg-[#2B1215] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <WarningCircle size={20} className="mt-0.5 shrink-0 text-[#FCA5A5]" />
            <div>
              <p className="title-4 text-white">Agent workflow error</p>
              <p className="caption-2 mt-1 text-[#FCA5A5]">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setError('')}>
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* Task History & Run Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section aria-label="Agent task history" className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="title-3 text-white">Task history</h2>
            <span className="font-mono caption-4 text-[#9B9B9B]">{runs.length} runs</span>
          </div>

          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-24 rounded-2xl border border-[#272727] bg-[#181818]" />
              ))}
            </div>
          ) : runs.length === 0 ? (
            <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 text-center space-y-2">
              <GitBranch size={22} className="mx-auto text-[#9B9B9B]" />
              <p className="title-4 text-white">No agent runs yet</p>
              <p className="caption-2 text-[#9B9B9B]">
                Select an incident above to run the supervised investigation and remediation planner.
              </p>
            </div>
          ) : (
            runs.map((run) => {
              const isSelected = run.id === selectedRun?.id;
              return (
                <article
                  key={run.id}
                  onClick={() => handleSelectRun(run.id)}
                  className={`rounded-2xl border p-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    isSelected
                      ? 'border-[#313131] bg-[#1F1F1F]'
                      : 'border-[#272727] bg-[#181818] hover:bg-[#1F1F1F]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="title-4 text-white">{run.incident_title || 'Agent run'}</h3>
                    <Badge tone={RUN_TONE[run.status] ?? 'neutral'}>
                      {RUN_LABEL[run.status] ?? run.status}
                    </Badge>
                  </div>
                  {run.reasoning_summary ? (
                    <p className="caption-2 mt-2 line-clamp-2 text-[#9B9B9B]">
                      {run.reasoning_summary}
                    </p>
                  ) : null}
                  <div className="mt-3 flex items-center justify-between font-mono caption-5 text-[#9B9B9B]">
                    <span>Retries: {run.retry_count}/{run.max_retries}</span>
                    <span>{new Date(run.created_at).toLocaleString()}</span>
                  </div>
                </article>
              );
            })
          )}
        </section>

        <section
          aria-label="Agent run details"
          className="lg:col-span-7 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6"
        >
          {!selectedRun ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center space-y-2">
              <ShieldCheck size={24} className="text-[#9B9B9B]" />
              <p className="title-3 text-white">Select an agent run</p>
              <p className="caption-2 max-w-sm text-[#9B9B9B]">
                Inspect task planning steps, reasoning summaries, approvals, and verification results.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="title-1 text-white">{selectedRun.incident_title}</h2>
                  <p className="font-mono caption-5 mt-1 text-[#9B9B9B]">
                    Run ID: {selectedRun.id} · Retries: {selectedRun.retry_count}/{selectedRun.max_retries}
                  </p>
                </div>
                <Badge tone={RUN_TONE[selectedRun.status] ?? 'neutral'}>
                  {RUN_LABEL[selectedRun.status] ?? selectedRun.status}
                </Badge>
              </div>

              {selectedRun.reasoning_summary ? (
                <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-1">
                  <p className="caption-3 text-[#9B9B9B]">Reasoning summary</p>
                  <p className="body-6 text-white">{selectedRun.reasoning_summary}</p>
                </div>
              ) : null}

              {selectedRun.error_message ? (
                <div className="rounded-xl border border-[#5C1F24] bg-[#2B1215] p-4 space-y-1">
                  <p className="caption-3 text-[#FCA5A5]">Failure reason</p>
                  <p className="caption-2 text-white">{selectedRun.error_message}</p>
                </div>
              ) : null}

              {/* Task Plan & Step Progress */}
              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-3">
                <p className="caption-3 text-white">Task plan progress</p>
                <div className="space-y-2">
                  {(selectedRun.task_plan || []).map((task, idx) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#272727] bg-[#181818] p-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono caption-4 flex h-5 w-5 items-center justify-center rounded border border-[#313131] bg-[#1F1F1F] text-white">
                          {idx + 1}
                        </span>
                        <span className="body-6 text-white">{task.title}</span>
                      </div>
                      <Badge tone={RUN_TONE[task.status] ?? 'neutral'}>
                        {RUN_LABEL[task.status] ?? task.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>

              {/* Human Approval Gate */}
              {selectedRun.status === 'awaiting_approval' && selectedRun.remediationPlan ? (
                <div className="rounded-xl border border-[#4A3817] bg-[#261D0D] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="title-4 text-white">Human approval required</p>
                    <Badge tone="degraded">{selectedRun.remediationPlan.action_type}</Badge>
                  </div>
                  <p className="caption-2 text-[#FCD34D]">
                    {selectedRun.remediationPlan.title}: {selectedRun.remediationPlan.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button variant="primary" disabled={acting} onClick={handleApproveAndExecute}>
                      <Check size={16} weight="bold" />
                      <span>{acting ? 'Executing...' : 'Approve and execute'}</span>
                    </Button>
                    <Button variant="danger" disabled={acting} onClick={handleRejectPlan}>
                      <X size={16} weight="bold" />
                      <span>Reject plan</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Final Verification Result */}
              {selectedRun.verifications && selectedRun.verifications.length > 0 ? (
                <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle size={16} className="text-white" />
                      <p className="caption-3 text-white">Final verification result</p>
                    </div>
                    <Badge tone={selectedRun.verifications[0].recovered ? 'healthy' : 'critical'}>
                      {selectedRun.verifications[0].recovered ? 'Recovered' : 'Verification failed'}
                    </Badge>
                  </div>
                  <p className="font-mono caption-5 text-[#9B9B9B]">
                    Before: {selectedRun.verifications[0].before_status} (HTTP{' '}
                    {selectedRun.verifications[0].before_status_code ?? 'N/A'}) · After:{' '}
                    {selectedRun.verifications[0].after_status} (HTTP{' '}
                    {selectedRun.verifications[0].after_status_code ?? 'ERR'})
                  </p>
                  {selectedRun.verifications[0].rollback_recommendation ? (
                    <p className="caption-2 text-[#FCA5A5]">
                      {selectedRun.verifications[0].rollback_recommendation}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Execution Step Log */}
              {selectedRun.steps && selectedRun.steps.length > 0 ? (
                <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-2">
                  <p className="caption-3 text-white">Step execution log</p>
                  <div className="space-y-2">
                    {selectedRun.steps.map((step) => (
                      <div
                        key={step.id}
                        className="rounded-lg border border-[#272727] bg-[#181818] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono caption-3 text-white">
                            {step.step_name} (attempt {step.attempt})
                          </span>
                          <Badge tone={RUN_TONE[step.status] ?? 'neutral'}>{step.status}</Badge>
                        </div>
                        {step.output_summary ? (
                          <p className="caption-2 text-[#9B9B9B]">{step.output_summary}</p>
                        ) : null}
                        {step.error_message ? (
                          <p className="caption-2 text-[#FCA5A5]">{step.error_message}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
