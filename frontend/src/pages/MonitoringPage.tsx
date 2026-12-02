import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Clock,
  Play,
  Pulse,
  WarningCircle,
} from '@phosphor-icons/react';
import { incidentsApi, monitoringApi } from '../api/client';
import type { MonitoringOverview } from '../types/project';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export function MonitoringPage() {
  const [overview, setOverview] = useState<MonitoringOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const data = await monitoringApi.getOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load monitoring telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(loadData, 10000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadData]);

  async function handleRunCheck(serviceId: string) {
    setCheckingId(serviceId);
    setError('');
    try {
      await monitoringApi.triggerCheck(serviceId);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual check failed.');
    } finally {
      setCheckingId(null);
    }
  }

  async function handleResolveIncident(incidentId: string) {
    setResolvingId(incidentId);
    try {
      await incidentsApi.resolve(incidentId);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve incident.');
    } finally {
      setResolvingId(null);
    }
  }

  const services = overview?.services ?? [];
  const recentChecks = overview?.recentChecks ?? [];
  const openIncidents = overview?.openIncidents ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-5 text-white">Live monitoring</h1>
          <p className="body-6 mt-1 text-[#9B9B9B]">
            Periodic HTTP checks, latency measurements, and automated downtime detection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={autoRefresh ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setAutoRefresh((prev) => !prev)}
          >
            <Pulse size={14} />
            <span>{autoRefresh ? 'Live polling on' : 'Live polling paused'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={loadData} disabled={loading}>
            <ArrowClockwise size={14} />
            <span>Refresh</span>
          </Button>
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
              <p className="title-4 text-white">Monitoring request failed</p>
              <p className="caption-2 mt-1 text-[#FCA5A5]">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadData}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Registered Services Status Table */}
      <section
        aria-label="Monitored endpoints"
        className="rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="title-2 text-white">Endpoint status</h2>
          <span className="font-mono caption-4 text-[#9B9B9B]">{services.length} endpoints</span>
        </div>

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-16 rounded-xl border border-[#272727] bg-[#1F1F1F]" />
            ))}
          </div>
        ) : services.length === 0 ? (
          <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-2">
            <p className="title-4 text-white">No endpoints configured</p>
            <p className="caption-2 text-[#9B9B9B]">
              Create a project and add monitored services to start tracking uptime and response time.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {services.map((service) => (
              <div
                key={service.id}
                className="flex flex-col gap-3 rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="title-4 text-white">{service.name}</span>
                    <Badge tone={service.status === 'active' ? 'healthy' : service.status}>
                      {service.status}
                    </Badge>
                    <Badge tone="neutral">{service.project_name}</Badge>
                  </div>
                  <p className="font-mono caption-5 truncate text-[#9B9B9B]">
                    {service.endpoint_url}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                  <div className="grid grid-cols-3 gap-4 font-mono caption-4">
                    <div>
                      <span className="block caption-5 text-[#9B9B9B]">Uptime</span>
                      <span className="text-white">
                        {service.uptime_percent !== null ? `${service.uptime_percent}%` : 'Pending'}
                      </span>
                    </div>
                    <div>
                      <span className="block caption-5 text-[#9B9B9B]">Latency</span>
                      <span className="text-white">{service.avg_response_time_ms} ms</span>
                    </div>
                    <div>
                      <span className="block caption-5 text-[#9B9B9B]">Interval</span>
                      <span className="text-white">{service.check_interval_sec}s</span>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={checkingId === service.id}
                    onClick={() => handleRunCheck(service.id)}
                  >
                    <Play size={14} weight="fill" />
                    <span>{checkingId === service.id ? 'Checking...' : 'Run check'}</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Open Incidents & Recent Check Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-label="Detected incidents"
          className="lg:col-span-5 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 space-y-4"
        >
          <h2 className="title-2 text-white">Detected incidents</h2>

          {openIncidents.length === 0 ? (
            <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-2">
              <CheckCircle size={22} className="mx-auto text-[#10B981]" />
              <p className="title-4 text-white">No open incidents</p>
              <p className="caption-2 text-[#9B9B9B]">
                Repeated service failures trigger automatic incident creation.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {openIncidents.map((incident) => (
                <div
                  key={incident.id}
                  className="rounded-xl border border-[#5C1F24] bg-[#2B1215] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="title-4 text-white">{incident.title}</p>
                    <Badge tone="critical">{incident.severity}</Badge>
                  </div>
                  {incident.summary ? (
                    <p className="caption-2 text-[#FCA5A5]">{incident.summary}</p>
                  ) : null}
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono caption-5 text-[#E5E5E5]">
                      {incident.failure_count} failures
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={resolvingId === incident.id}
                      onClick={() => handleResolveIncident(incident.id)}
                    >
                      {resolvingId === incident.id ? 'Resolving...' : 'Mark resolved'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          aria-label="Recent check results"
          className="lg:col-span-7 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 space-y-4"
        >
          <h2 className="title-2 text-white">Recent check history</h2>

          {recentChecks.length === 0 ? (
            <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-2">
              <Clock size={22} className="mx-auto text-[#9B9B9B]" />
              <p className="title-4 text-white">No check history yet</p>
              <p className="caption-2 text-[#9B9B9B]">
                Results appear here as the monitoring engine probes registered endpoints.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentChecks.map((check) => (
                <div
                  key={check.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#272727] bg-[#1F1F1F] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={check.is_up ? 'healthy' : 'critical'}>
                        {check.is_up ? 'UP' : 'DOWN'}
                      </Badge>
                      <span className="title-5 truncate text-white">{check.service_name}</span>
                    </div>
                    {check.error_message ? (
                      <p className="caption-5 mt-1 truncate text-[#FCA5A5]">
                        {check.error_message}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-4 font-mono caption-5 text-[#9B9B9B]">
                    <span className="text-white">
                      {check.status_code ? `HTTP ${check.status_code}` : 'ERR'}
                    </span>
                    <span>{check.response_time_ms} ms</span>
                    <span>{new Date(check.checked_at).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
