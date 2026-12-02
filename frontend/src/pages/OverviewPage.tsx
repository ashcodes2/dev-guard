import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  Heartbeat,
  Pulse,
  WarningCircle,
} from '@phosphor-icons/react';
import { monitoringApi } from '../api/client';
import type { MonitoringOverview } from '../types/project';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export function OverviewPage() {
  const [overview, setOverview] = useState<MonitoringOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await monitoringApi.getOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load monitoring overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const timer = window.setInterval(loadOverview, 15000);
    return () => window.clearInterval(timer);
  }, [loadOverview]);

  const summary = overview?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-5 text-white">Infrastructure dashboard</h1>
          <p className="body-6 mt-1 text-[#9B9B9B]">
            Live service availability, response latency, and detected incidents from PostgreSQL.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={loadOverview} disabled={loading}>
            <ArrowClockwise size={16} />
            <span>Refresh</span>
          </Button>
          <Link to="/monitoring">
            <Button variant="primary">
              <span>Open monitoring</span>
              <ArrowRight size={16} />
            </Button>
          </Link>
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
              <p className="title-4 text-white">Monitoring data unavailable</p>
              <p className="caption-2 mt-1 text-[#FCA5A5]">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadOverview}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#272727] bg-[#181818] p-4">
          <div className="flex items-center gap-2 text-[#9B9B9B]">
            <Pulse size={16} />
            <span className="caption-1">Monitored services</span>
          </div>
          <p className="heading-4 font-mono mt-2 text-white">
            {loading ? '...' : summary?.totalServices ?? 0}
          </p>
          <p className="caption-5 mt-1 text-[#9B9B9B]">
            {loading
              ? 'Loading inventory'
              : `${summary?.activeServices ?? 0} active, ${summary?.degradedServices ?? 0} degraded`}
          </p>
        </div>

        <div className="rounded-2xl border border-[#272727] bg-[#181818] p-4">
          <div className="flex items-center gap-2 text-[#9B9B9B]">
            <CheckCircle size={16} />
            <span className="caption-1">Average uptime</span>
          </div>
          <p className="heading-4 font-mono mt-2 text-white">
            {loading
              ? '...'
              : summary?.avgUptimePercent !== null && summary?.avgUptimePercent !== undefined
                ? `${summary.avgUptimePercent}%`
                : 'No checks'}
          </p>
          <p className="caption-5 mt-1 text-[#9B9B9B]">Across checked endpoints</p>
        </div>

        <div className="rounded-2xl border border-[#272727] bg-[#181818] p-4">
          <div className="flex items-center gap-2 text-[#9B9B9B]">
            <Heartbeat size={16} />
            <span className="caption-1">Average latency</span>
          </div>
          <p className="heading-4 font-mono mt-2 text-white">
            {loading ? '...' : `${summary?.avgResponseTimeMs ?? 0} ms`}
          </p>
          <p className="caption-5 mt-1 text-[#9B9B9B]">HTTP check round trip</p>
        </div>

        <div className="rounded-2xl border border-[#272727] bg-[#181818] p-4">
          <div className="flex items-center gap-2 text-[#9B9B9B]">
            <WarningCircle size={16} />
            <span className="caption-1">Open incidents</span>
          </div>
          <p className="heading-4 font-mono mt-2 text-white">
            {loading ? '...' : summary?.openIncidents ?? 0}
          </p>
          <p className="caption-5 mt-1 text-[#9B9B9B]">Detected by monitoring engine</p>
        </div>
      </div>

      {/* Live Service Status & Open Incidents */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-label="Service health summary"
          className="lg:col-span-7 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="title-2 text-white">Service health</h2>
            <Link to="/projects" className="caption-1 text-[#9B9B9B] hover:text-white">
              Configure services
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-14 rounded-xl border border-[#272727] bg-[#1F1F1F]" />
              ))}
            </div>
          ) : !overview || overview.services.length === 0 ? (
            <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-2">
              <p className="title-4 text-white">No services registered</p>
              <p className="caption-2 text-[#9B9B9B]">
                Add a project and service endpoint to begin periodic health checks.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {overview.services.map((service) => (
                <div
                  key={service.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#272727] bg-[#1F1F1F] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="title-4 truncate text-white">{service.name}</span>
                      <Badge tone={service.status === 'active' ? 'healthy' : service.status}>
                        {service.status}
                      </Badge>
                    </div>
                    <p className="font-mono caption-5 mt-1 truncate text-[#9B9B9B]">
                      {service.endpoint_url}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 font-mono caption-4 text-[#E5E5E5]">
                    <span>
                      {service.uptime_percent !== null ? `${service.uptime_percent}%` : 'Pending'}
                    </span>
                    <span>{service.avg_response_time_ms} ms</span>
                    <span>
                      {service.last_status_code ? `HTTP ${service.last_status_code}` : 'No code'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          aria-label="Open incidents"
          className="lg:col-span-5 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 space-y-4"
        >
          <h2 className="title-2 text-white">Open incidents</h2>

          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2].map((idx) => (
                <div key={idx} className="h-16 rounded-xl border border-[#272727] bg-[#1F1F1F]" />
              ))}
            </div>
          ) : !overview || overview.openIncidents.length === 0 ? (
            <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-2">
              <CheckCircle size={22} className="mx-auto text-[#10B981]" />
              <p className="title-4 text-white">All monitored services operational</p>
              <p className="caption-2 text-[#9B9B9B]">
                Repeated endpoint failures will automatically open an incident here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {overview.openIncidents.map((incident) => (
                <div
                  key={incident.id}
                  className="rounded-xl border border-[#5C1F24] bg-[#2B1215] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="title-4 text-white">{incident.title}</span>
                    <Badge tone="critical">{incident.severity}</Badge>
                  </div>
                  {incident.summary ? (
                    <p className="caption-2 text-[#FCA5A5]">{incident.summary}</p>
                  ) : null}
                  <p className="font-mono caption-5 text-[#E5E5E5]">
                    Failures: {incident.failure_count} · Detected{' '}
                    {new Date(incident.detected_at).toLocaleTimeString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
