import { env } from '../config/env.js';
import { isDatabaseUnavailableError } from '../config/database.js';
import { MonitoringModel } from '../models/monitoring.model.js';
import { IncidentModel } from '../models/incident.model.js';

export class MonitoringEngine {
  constructor(options = {}) {
    this.tickIntervalMs = options.tickIntervalMs ?? env.monitoring.tickIntervalMs;
    this.requestTimeoutMs = options.requestTimeoutMs ?? env.monitoring.requestTimeoutMs;
    this.failureThreshold = options.failureThreshold ?? env.monitoring.failureThreshold;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.timer = null;
    this.isTickRunning = false;
  }

  async checkService(service) {
    const start = performance.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.requestTimeoutMs);

    let statusCode = null;
    let isUp = false;
    let errorMessage = null;

    try {
      const response = await this.fetchImpl(service.endpoint_url, {
        method: 'GET',
        signal: controller.signal,
      });
      statusCode = response.status;
      isUp = response.status >= 200 && response.status < 400;
      if (!isUp) {
        errorMessage = `HTTP ${response.status} ${response.statusText || 'Error'}`.trim();
      }
    } catch (error) {
      isUp = false;
      if (error.name === 'AbortError') {
        errorMessage = `Request timed out after ${this.requestTimeoutMs}ms`;
      } else {
        errorMessage = error.message || 'Network request failed';
      }
    } finally {
      clearTimeout(timeoutId);
    }

    const responseTimeMs = Math.max(1, Math.round(performance.now() - start));

    const checkRecord = await MonitoringModel.recordCheck({
      serviceId: service.id,
      statusCode,
      responseTimeMs,
      isUp,
      errorMessage,
    });

    let incident = null;
    let nextFailures = 0;
    let nextStatus = 'active';

    if (isUp) {
      nextFailures = 0;
      nextStatus = 'active';
      await MonitoringModel.updateServiceCheckState(service.id, {
        status: nextStatus,
        consecutiveFailures: nextFailures,
      });
      await IncidentModel.resolveOpenByService(service.id);
    } else {
      nextFailures = (service.consecutive_failures || 0) + 1;
      const reachedThreshold = nextFailures >= this.failureThreshold;
      nextStatus = reachedThreshold ? 'degraded' : service.status === 'paused' ? 'paused' : 'active';

      await MonitoringModel.updateServiceCheckState(service.id, {
        status: nextStatus,
        consecutiveFailures: nextFailures,
      });

      if (reachedThreshold) {
        const existingOpen = await IncidentModel.findOpenByService(service.id);
        const summary = `Service ${service.name} failed ${nextFailures} consecutive checks (${errorMessage}).`;

        if (existingOpen) {
          incident = await IncidentModel.incrementFailureCount(existingOpen.id, nextFailures, summary);
        } else {
          incident = await IncidentModel.create({
            projectId: service.project_id,
            serviceId: service.id,
            title: `${service.name} unreachable or returning errors`,
            severity: statusCode === null || statusCode >= 500 ? 'high' : 'medium',
            summary,
            failureCount: nextFailures,
          });
        }
      }
    }

    return {
      check: checkRecord,
      serviceStatus: nextStatus,
      consecutiveFailures: nextFailures,
      incident,
    };
  }

  async runDueChecks() {
    if (this.isTickRunning) return [];
    this.isTickRunning = true;

    try {
      const dueServices = await MonitoringModel.findDueServices();
      if (dueServices.length === 0) return [];

      const results = await Promise.allSettled(
        dueServices.map((service) => this.checkService(service))
      );

      return results;
    } catch (error) {
      if (!isDatabaseUnavailableError(error)) {
        console.error('[monitoring] Engine tick failed:', error.message);
      }
      return [];
    } finally {
      this.isTickRunning = false;
    }
  }

  start() {
    if (this.timer) return;
    console.log(
      `[monitoring] Engine started (tick=${this.tickIntervalMs}ms, timeout=${this.requestTimeoutMs}ms, threshold=${this.failureThreshold})`
    );
    this.timer = setInterval(() => {
      this.runDueChecks();
    }, this.tickIntervalMs);
  }

  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    console.log('[monitoring] Engine stopped.');
  }
}

export const monitoringEngine = new MonitoringEngine();
