import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Cpu,
  ListChecks,
  Sparkle,
  WarningCircle,
} from '@phosphor-icons/react';
import { incidentsApi, investigationsApi } from '../api/client';
import type { AiConfigStatus, AiInvestigation, Incident } from '../types/project';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

const SEVERITY_TONE: Record<string, 'neutral' | 'healthy' | 'degraded' | 'critical'> = {
  low: 'neutral',
  medium: 'degraded',
  high: 'critical',
  critical: 'critical',
};

export function InvestigationsPage() {
  const [config, setConfig] = useState<AiConfigStatus | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [investigations, setInvestigations] = useState<AiInvestigation[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [selectedInvestigationId, setSelectedInvestigationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cfg, incList, invList] = await Promise.all([
        investigationsApi.getConfigStatus(),
        incidentsApi.list(),
        investigationsApi.list(),
      ]);
      setConfig(cfg);
      setIncidents(incList);
      setInvestigations(invList);
      setSelectedIncidentId((prev) => prev || incList[0]?.id || '');
      setSelectedInvestigationId((prev) => {
        if (prev && invList.some((item) => item.id === prev)) return prev;
        return invList[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI investigations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRunInvestigation() {
    if (!selectedIncidentId) return;
    setAnalyzing(true);
    setError('');
    try {
      const created = await investigationsApi.analyze(selectedIncidentId);
      await loadData();
      setSelectedInvestigationId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run AI investigation.');
    } finally {
      setAnalyzing(false);
    }
  }

  const selectedInvestigation =
    investigations.find((item) => item.id === selectedInvestigationId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-5 text-white">AI Investigations</h1>
          <p className="body-6 mt-1 text-[#9B9B9B]">
            Automated root cause analysis and troubleshooting guidance powered by NVIDIA AI.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadData} disabled={loading}>
          <ArrowClockwise size={14} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* NVIDIA Configuration & Trigger Bar */}
      <div className="rounded-2xl border border-[#272727] bg-[#181818] p-4 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#313131] bg-[#1F1F1F]">
              <Cpu size={18} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="title-4 text-white">NVIDIA AI Engine</span>
                <Badge tone={config?.configured ? 'healthy' : 'degraded'}>
                  {config?.configured ? 'Key configured' : 'Key missing in env'}
                </Badge>
              </div>
              <p className="font-mono caption-5 mt-0.5 text-[#9B9B9B]">
                Model: {config?.model ?? 'meta/llama-3.1-70b-instruct'}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
            <select
              id="investigations-incident-select"
              name="investigations-incident-select"
              aria-label="Select incident to analyze"
              value={selectedIncidentId}
              onChange={(e) => setSelectedIncidentId(e.target.value)}
              disabled={incidents.length === 0 || analyzing}
              className="min-w-0 w-full lg:max-w-xs rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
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
              disabled={!selectedIncidentId || analyzing}
              onClick={handleRunInvestigation}
            >
              <Sparkle size={16} weight="fill" />
              <span>{analyzing ? 'Analyzing...' : 'Run investigation'}</span>
            </Button>
          </div>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#5C1F24] bg-[#2B1215] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <WarningCircle size={20} className="mt-0.5 shrink-0 text-[#FCA5A5]" />
            <div>
              <p className="title-4 text-white">Investigation error</p>
              <p className="caption-2 mt-1 text-[#FCA5A5]">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setError('')}>
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* History & Findings Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section aria-label="Investigation history" className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="title-3 text-white">Investigation history</h2>
            <span className="font-mono caption-4 text-[#9B9B9B]">{investigations.length} runs</span>
          </div>

          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-24 rounded-2xl border border-[#272727] bg-[#181818]" />
              ))}
            </div>
          ) : investigations.length === 0 ? (
            <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 text-center space-y-2">
              <Sparkle size={22} className="mx-auto text-[#9B9B9B]" />
              <p className="title-4 text-white">No investigations recorded</p>
              <p className="caption-2 text-[#9B9B9B]">
                Select an incident above and run an investigation to generate root cause findings.
              </p>
            </div>
          ) : (
            investigations.map((item) => {
              const isSelected = item.id === selectedInvestigationId;
              return (
                <article
                  key={item.id}
                  onClick={() => setSelectedInvestigationId(item.id)}
                  className={`rounded-2xl border p-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    isSelected
                      ? 'border-[#313131] bg-[#1F1F1F]'
                      : 'border-[#272727] bg-[#181818] hover:bg-[#1F1F1F]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="title-4 text-white">{item.incident_title}</h3>
                    <Badge tone={SEVERITY_TONE[item.severity] ?? 'neutral'}>{item.severity}</Badge>
                  </div>
                  <p className="caption-2 mt-2 line-clamp-2 text-[#9B9B9B]">{item.root_cause}</p>
                  <div className="mt-3 flex items-center justify-between font-mono caption-5 text-[#9B9B9B]">
                    <span>{item.model}</span>
                    <span>{new Date(item.created_at).toLocaleString()}</span>
                  </div>
                </article>
              );
            })
          )}
        </section>

        <section
          aria-label="Investigation findings"
          className="lg:col-span-7 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6"
        >
          {!selectedInvestigation ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center space-y-2">
              <CheckCircle size={24} className="text-[#9B9B9B]" />
              <p className="title-3 text-white">Select an investigation</p>
              <p className="caption-2 max-w-sm text-[#9B9B9B]">
                Choose an investigation run from the list to inspect root cause, impact, and troubleshooting steps.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="title-1 text-white">{selectedInvestigation.incident_title}</h2>
                  <p className="font-mono caption-5 mt-1 text-[#9B9B9B]">
                    Model: {selectedInvestigation.model} · Generated{' '}
                    {new Date(selectedInvestigation.created_at).toLocaleString()}
                  </p>
                </div>
                <Badge tone={SEVERITY_TONE[selectedInvestigation.severity] ?? 'neutral'}>
                  {selectedInvestigation.severity} severity
                </Badge>
              </div>

              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-1">
                <p className="caption-3 text-[#9B9B9B]">Root cause</p>
                <p className="body-6 text-white">{selectedInvestigation.root_cause}</p>
              </div>

              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-1">
                <p className="caption-3 text-[#9B9B9B]">Impact assessment</p>
                <p className="body-6 text-white">{selectedInvestigation.impact}</p>
              </div>

              <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <ListChecks size={16} className="text-white" />
                  <p className="caption-3 text-white">Recommended troubleshooting steps</p>
                </div>

                {Array.isArray(selectedInvestigation.recommended_steps) &&
                selectedInvestigation.recommended_steps.length > 0 ? (
                  <ol className="space-y-2">
                    {selectedInvestigation.recommended_steps.map((step, index) => (
                      <li key={index} className="flex items-start gap-3 body-6 text-[#E5E5E5]">
                        <span className="font-mono caption-4 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#313131] bg-[#181818] text-white">
                          {index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="caption-2 text-[#9B9B9B]">No troubleshooting steps returned.</p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
