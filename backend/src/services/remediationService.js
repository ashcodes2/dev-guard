import { env } from '../config/env.js';
import { ConfigurationError } from './aiInvestigationService.js';
import { RemediationModel } from '../models/remediation.model.js';
import { ServiceModel } from '../models/service.model.js';
import { MonitoringModel } from '../models/monitoring.model.js';
import { monitoringEngine } from './monitoringEngine.js';

export const SAFE_ACTION_TYPES = new Set([
  'http_health_probe',
  'reset_failure_counter',
  'pause_monitoring',
  'resume_monitoring',
  'manual_runbook',
]);

const VALID_RISK_LEVELS = new Set(['low', 'medium', 'high']);

function extractJsonContent(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

export class RemediationService {
  constructor(options = {}) {
    this.provider = options.provider ?? env.ai.provider;
    this.apiKey = options.apiKey ?? env.ai.apiKey;
    this.baseUrl = (options.baseUrl ?? env.ai.baseUrl).replace(/\/$/, '');
    this.defaultModel = options.model ?? env.ai.model;
    this.aiTimeoutMs = options.aiTimeoutMs ?? env.ai.timeoutMs;
    this.executionTimeoutMs = options.executionTimeoutMs ?? env.remediation.executionTimeoutMs;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  buildHeaders() {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
    };
    if (this.provider === 'openrouter' || this.baseUrl.includes('openrouter.ai')) {
      headers['HTTP-Referer'] = env.ai.siteUrl;
      headers['X-Title'] = env.ai.appName;
    }
    return headers;
  }

  async generatePlan({ investigation, incident, model }) {
    if (!this.apiKey || !this.apiKey.trim()) {
      throw new ConfigurationError(
        'AI API key is not configured. Set OPENROUTER_API_KEY or NVIDIA_API_KEY in backend/.env to generate remediation plans.'
      );
    }

    const selectedModel = (model && model.trim()) || this.defaultModel;
    const prompt = [
      'Generate a safe, actionable remediation plan based on this incident investigation.',
      'Return ONLY valid JSON with keys:',
      '"title" (string), "summary" (string), "actionType" (one of: "http_health_probe", "reset_failure_counter", "pause_monitoring", "resume_monitoring", "manual_runbook"), "riskLevel" ("low" | "medium" | "high"), "steps" (array of concise action strings).',
      '',
      `Incident: ${incident.title} (Status: ${incident.status})`,
      `Root Cause: ${investigation.root_cause}`,
      `Severity: ${investigation.severity}`,
      `Impact: ${investigation.impact}`,
      `Recommended Troubleshooting Steps: ${JSON.stringify(investigation.recommended_steps || [])}`,
    ].join('\n');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.aiTimeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: selectedModel,
          messages: [
            {
              role: 'system',
              content:
                'You are an SRE remediation planner. Respond strictly with valid JSON. Only choose actionType from the allowed safe list.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
          max_tokens: 2500,
        }),
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const apiError = payload?.error?.message || payload?.detail || `HTTP ${response.status}`;
        const err = new Error(`NVIDIA AI API request failed: ${apiError}`);
        err.statusCode = response.status >= 500 ? 502 : 400;
        throw err;
      }

      const content = payload?.choices?.[0]?.message?.content;
      if (!content) {
        const err = new Error('NVIDIA AI API returned an empty remediation plan.');
        err.statusCode = 502;
        throw err;
      }

      let parsed;
      try {
        parsed = extractJsonContent(content);
      } catch {
        const err = new Error('NVIDIA AI API remediation response was not valid JSON.');
        err.statusCode = 502;
        throw err;
      }

      const actionType = SAFE_ACTION_TYPES.has(parsed.actionType)
        ? parsed.actionType
        : 'manual_runbook';
      const riskLevel = VALID_RISK_LEVELS.has(String(parsed.riskLevel || '').toLowerCase())
        ? String(parsed.riskLevel).toLowerCase()
        : 'low';
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps.map((s) => String(s).trim()).filter(Boolean)
        : [];

      return {
        model: selectedModel,
        title: String(parsed.title || `Remediation for ${incident.title}`).trim().slice(0, 200),
        summary: String(parsed.summary || investigation.root_cause).trim(),
        actionType,
        riskLevel,
        steps,
      };
    } catch (error) {
      if (error.name === 'AbortError') {
        const timeoutErr = new Error(`NVIDIA AI API timed out after ${this.aiTimeoutMs}ms.`);
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async runSafeAction(plan) {
    if (!SAFE_ACTION_TYPES.has(plan.action_type)) {
      throw new Error(`Action type "${plan.action_type}" is not in the safe allowlist.`);
    }

    if (plan.action_type === 'manual_runbook') {
      return 'Manual runbook verified and marked complete by operator.';
    }

    if (!plan.service_id) {
      throw new Error('Target service is required to execute automated service action.');
    }

    const service = await ServiceModel.findById(plan.service_id);
    if (!service) {
      throw new Error('Target monitored service no longer exists.');
    }

    switch (plan.action_type) {
      case 'http_health_probe': {
        const result = await monitoringEngine.checkService(service);
        return `Health probe completed: HTTP ${result.check.status_code ?? 'ERR'} in ${result.check.response_time_ms}ms (status: ${result.serviceStatus}).`;
      }
      case 'reset_failure_counter': {
        await MonitoringModel.updateServiceCheckState(service.id, {
          status: 'active',
          consecutiveFailures: 0,
        });
        return `Reset consecutive failure counter to 0 and set service "${service.name}" to active.`;
      }
      case 'pause_monitoring': {
        await ServiceModel.update(service.id, { status: 'paused' });
        return `Paused monitoring checks for service "${service.name}".`;
      }
      case 'resume_monitoring': {
        await ServiceModel.update(service.id, { status: 'active' });
        return `Resumed monitoring checks for service "${service.name}".`;
      }
      default:
        throw new Error(`Unsupported safe action: ${plan.action_type}`);
    }
  }

  async executePlan(planId, actor = 'operator') {
    const plan = await RemediationModel.findById(planId);
    if (!plan) {
      const err = new Error('Remediation plan not found.');
      err.statusCode = 404;
      throw err;
    }

    if (plan.status !== 'approved' || !plan.approved_by) {
      await RemediationModel.addAuditLog({
        planId: plan.id,
        eventType: 'safeguard_blocked',
        actor,
        details: `Blocked execution attempt while plan status was "${plan.status}". Explicit approval is required.`,
      });
      const err = new Error('Execution blocked: remediation plan must be explicitly approved first.');
      err.statusCode = 409;
      throw err;
    }

    await RemediationModel.updateExecutionState(plan.id, { status: 'executing' });
    await RemediationModel.addAuditLog({
      planId: plan.id,
      eventType: 'execution_started',
      actor,
      details: `Started safe action "${plan.action_type}".`,
    });

    try {
      let beforeSnapshot = {
        status: 'unknown',
        failures: 0,
        statusCode: null,
        responseTimeMs: null,
      };
      let targetService = null;

      if (plan.service_id) {
        targetService = await ServiceModel.findById(plan.service_id);
        const recent = await MonitoringModel.getRecentChecks({ serviceId: plan.service_id, limit: 1 });
        if (targetService) {
          beforeSnapshot = {
            status: targetService.status,
            failures: targetService.consecutive_failures ?? 0,
            statusCode: recent[0]?.status_code ?? null,
            responseTimeMs: recent[0]?.response_time_ms ?? null,
          };
        }
      }

      const output = await Promise.race([
        this.runSafeAction(plan),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error(`Execution timed out after ${this.executionTimeoutMs}ms.`)),
            this.executionTimeoutMs
          )
        ),
      ]);

      await RemediationModel.addAuditLog({
        planId: plan.id,
        eventType: 'execution_succeeded',
        actor,
        details: output,
      });

      // Automatically recheck affected service after remediation execution
      const verification = await this.verifyPostExecution({
        plan,
        beforeSnapshot,
        targetService,
        actor,
      });

      const finalStatus = verification.recovered ? 'executed' : 'unsuccessful';
      const updated = await RemediationModel.updateExecutionState(plan.id, {
        status: finalStatus,
        executionOutput: output,
        executed: true,
      });

      return { plan: updated, verification };
    } catch (error) {
      await RemediationModel.updateExecutionState(plan.id, {
        status: 'failed',
        executionOutput: error.message,
        executed: false,
      });

      await RemediationModel.addAuditLog({
        planId: plan.id,
        eventType: 'execution_failed',
        actor,
        details: error.message,
      });

      const execErr = new Error(error.message);
      execErr.statusCode = 500;
      throw execErr;
    }
  }

  async generateRollbackRecommendation({ plan, recheckResult }) {
    const errorDetail = recheckResult?.check?.error_message || `HTTP ${recheckResult?.check?.status_code ?? 'ERR'}`;
    const fallback = `Post remediation check failed (${errorDetail}). Rollback recent changes to "${plan.service_name || 'target service'}", verify upstream dependencies, and escalate to on call SRE.`;

    if (!this.apiKey || !this.apiKey.trim()) {
      return { recommendation: fallback, aiUsed: false };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.aiTimeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: this.defaultModel,
          messages: [
            {
              role: 'system',
              content:
                'You are an SRE incident commander. Respond with ONLY valid JSON: {"recommendation": "concise rollback or manual recovery guidance"}.',
            },
            {
              role: 'user',
              content: `Remediation "${plan.title}" (${plan.action_type}) executed, but post execution health check failed with: ${errorDetail}. Provide a concise rollback or manual recovery recommendation.`,
            },
          ],
          temperature: 0.2,
          max_tokens: 1500,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return { recommendation: fallback, aiUsed: false };
      }

      const payload = await response.json().catch(() => ({}));
      const content = payload?.choices?.[0]?.message?.content;
      if (!content) {
        return { recommendation: fallback, aiUsed: false };
      }

      const parsed = extractJsonContent(content);
      const rec = String(parsed.recommendation || '').trim();
      return {
        recommendation: rec || fallback,
        aiUsed: Boolean(rec),
      };
    } catch {
      return { recommendation: fallback, aiUsed: false };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async verifyPostExecution({ plan, beforeSnapshot, targetService, actor }) {
    if (!plan.service_id || !targetService) {
      const verification = await RemediationModel.createVerification({
        planId: plan.id,
        serviceId: null,
        beforeStatus: beforeSnapshot.status,
        beforeFailures: beforeSnapshot.failures,
        beforeStatusCode: beforeSnapshot.statusCode,
        beforeResponseTimeMs: beforeSnapshot.responseTimeMs,
        afterStatus: 'active',
        afterFailures: 0,
        afterStatusCode: null,
        afterResponseTimeMs: null,
        recovered: true,
        verificationStatus: 'verified_recovered',
        rollbackRecommendation: null,
        aiUsed: false,
      });

      await RemediationModel.addAuditLog({
        planId: plan.id,
        eventType: 'verification_succeeded',
        actor,
        details: 'Manual runbook completed; no service endpoint attached for automated recheck.',
      });

      return verification;
    }

    const latestService = (await ServiceModel.findById(plan.service_id)) || targetService;
    const recheck = await monitoringEngine.checkService(latestService);
    const recovered = Boolean(recheck.check?.is_up);

    let rollbackRecommendation = null;
    let aiUsed = false;

    if (!recovered) {
      const advice = await this.generateRollbackRecommendation({ plan, recheckResult: recheck });
      rollbackRecommendation = advice.recommendation;
      aiUsed = advice.aiUsed;
    }

    const verification = await RemediationModel.createVerification({
      planId: plan.id,
      serviceId: plan.service_id,
      beforeStatus: beforeSnapshot.status,
      beforeFailures: beforeSnapshot.failures,
      beforeStatusCode: beforeSnapshot.statusCode,
      beforeResponseTimeMs: beforeSnapshot.responseTimeMs,
      afterStatus: recheck.serviceStatus,
      afterFailures: recheck.consecutiveFailures,
      afterStatusCode: recheck.check?.status_code ?? null,
      afterResponseTimeMs: recheck.check?.response_time_ms ?? null,
      recovered,
      verificationStatus: recovered ? 'verified_recovered' : 'verification_failed',
      rollbackRecommendation,
      aiUsed,
    });

    await RemediationModel.addAuditLog({
      planId: plan.id,
      eventType: recovered ? 'verification_succeeded' : 'verification_failed',
      actor,
      details: recovered
        ? `Post execution check passed (HTTP ${recheck.check?.status_code ?? 'OK'} in ${recheck.check?.response_time_ms}ms). Service recovered.`
        : `Post execution check failed (${recheck.check?.error_message || 'unhealthy'}). Plan marked unsuccessful.`,
    });

    return verification;
  }
}

export const remediationService = new RemediationService();
