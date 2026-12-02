import { env } from '../config/env.js';

const VALID_SEVERITIES = new Set(['low', 'medium', 'high', 'critical']);

export class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigurationError';
    this.statusCode = 503;
  }
}

function extractJsonContent(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

export class AiInvestigationService {
  constructor(options = {}) {
    this.provider = options.provider ?? env.ai.provider;
    this.apiKey = options.apiKey ?? env.ai.apiKey;
    this.baseUrl = (options.baseUrl ?? env.ai.baseUrl).replace(/\/$/, '');
    this.defaultModel = options.model ?? env.ai.model;
    this.timeoutMs = options.timeoutMs ?? env.ai.timeoutMs;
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

  isConfigured() {
    return Boolean(this.apiKey && this.apiKey.trim());
  }

  buildMessages({ incident, service, recentChecks }) {
    const checkLines = (recentChecks || []).slice(0, 15).map((c) => {
      const statusLabel = c.is_up ? 'UP' : 'DOWN';
      const codeLabel = c.status_code ? `HTTP ${c.status_code}` : 'NO_HTTP_STATUS';
      const errLabel = c.error_message ? ` | Error: ${c.error_message}` : '';
      return `- ${c.checked_at}: ${statusLabel} (${codeLabel}, ${c.response_time_ms}ms)${errLabel}`;
    });

    const userPrompt = [
      'Analyze this production incident and return ONLY valid JSON with keys:',
      '"rootCause" (string), "severity" ("low" | "medium" | "high" | "critical"), "impact" (string), "recommendedSteps" (array of concise troubleshooting step strings).',
      '',
      `Incident Title: ${incident.title}`,
      `Current Severity: ${incident.severity}`,
      `Status: ${incident.status}`,
      `Failure Count: ${incident.failure_count}`,
      `Detected At: ${incident.detected_at}`,
      `Summary: ${incident.summary || 'None provided'}`,
      '',
      `Project: ${incident.project_name || 'Unknown'}`,
      `Service: ${service?.name || incident.service_name || 'Unknown'} (${service?.service_type || incident.service_type || 'http_api'})`,
      `Endpoint URL: ${service?.endpoint_url || incident.endpoint_url || 'Unknown'}`,
      `Check Interval: ${service?.check_interval_sec || incident.check_interval_sec || 60}s`,
      '',
      'Recent Monitoring Checks:',
      checkLines.length > 0 ? checkLines.join('\n') : 'No recent checks recorded.',
    ].join('\n');

    return [
      {
        role: 'system',
        content:
          'You are an experienced Site Reliability Engineer. Respond strictly with valid JSON containing rootCause, severity, impact, and recommendedSteps. Do not include markdown outside JSON.',
      },
      {
        role: 'user',
        content: userPrompt,
      },
    ];
  }

  async analyzeIncident({ incident, service, recentChecks, model }) {
    if (!this.isConfigured()) {
      throw new ConfigurationError(
        'AI API key is not configured. Set OPENROUTER_API_KEY or NVIDIA_API_KEY in backend/.env to run AI investigations.'
      );
    }

    const selectedModel = (model && model.trim()) || this.defaultModel;
    const messages = this.buildMessages({ incident, service, recentChecks });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: selectedModel,
          messages,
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
        const err = new Error('NVIDIA AI API returned an empty completion.');
        err.statusCode = 502;
        throw err;
      }

      let parsed;
      try {
        parsed = extractJsonContent(content);
      } catch {
        const err = new Error('NVIDIA AI API response was not valid JSON.');
        err.statusCode = 502;
        throw err;
      }

      const normalizedSeverity = VALID_SEVERITIES.has(String(parsed.severity || '').toLowerCase())
        ? String(parsed.severity).toLowerCase()
        : incident.severity || 'high';

      const recommendedSteps = Array.isArray(parsed.recommendedSteps)
        ? parsed.recommendedSteps.map((step) => String(step).trim()).filter(Boolean)
        : [];

      return {
        model: selectedModel,
        rootCause: String(parsed.rootCause || 'Unable to determine root cause.').trim(),
        severity: normalizedSeverity,
        impact: String(parsed.impact || 'Service availability may be degraded.').trim(),
        recommendedSteps,
      };
    } catch (error) {
      if (error.name === 'AbortError') {
        const timeoutErr = new Error(`NVIDIA AI API timed out after ${this.timeoutMs}ms.`);
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export const aiInvestigationService = new AiInvestigationService();
