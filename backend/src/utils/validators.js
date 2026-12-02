const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ENVIRONMENTS = new Set(['production', 'staging', 'development']);
const VALID_PROJECT_STATUSES = new Set(['healthy', 'degraded', 'critical', 'paused']);
const VALID_SERVICE_TYPES = new Set(['http_api', 'worker', 'database', 'queue', 'gateway']);
const VALID_SERVICE_STATUSES = new Set(['active', 'paused', 'degraded']);

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function slugify(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function validateProjectPayload(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      errors.push('Project name is required.');
    } else if (body.name.trim().length > 120) {
      errors.push('Project name must be 120 characters or fewer.');
    } else {
      data.name = body.name.trim();
    }
  }

  if (body.slug !== undefined) {
    if (typeof body.slug !== 'string' || !slugify(body.slug)) {
      errors.push('Slug must contain alphanumeric characters.');
    } else {
      data.slug = slugify(body.slug);
    }
  } else if (!partial && data.name) {
    data.slug = slugify(data.name);
  }

  if (!partial || body.ownerTeam !== undefined) {
    if (typeof body.ownerTeam !== 'string' || !body.ownerTeam.trim()) {
      errors.push('Owner team is required.');
    } else if (body.ownerTeam.trim().length > 80) {
      errors.push('Owner team must be 80 characters or fewer.');
    } else {
      data.ownerTeam = body.ownerTeam.trim();
    }
  }

  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      errors.push('Description must be text.');
    } else {
      data.description = body.description.trim();
    }
  }

  if (!partial || body.environment !== undefined) {
    const envValue = body.environment ?? 'production';
    if (!VALID_ENVIRONMENTS.has(envValue)) {
      errors.push('Environment must be production, staging, or development.');
    } else {
      data.environment = envValue;
    }
  }

  if (body.status !== undefined) {
    if (!VALID_PROJECT_STATUSES.has(body.status)) {
      errors.push('Project status must be healthy, degraded, critical, or paused.');
    } else {
      data.status = body.status;
    }
  }

  return { valid: errors.length === 0, errors, data };
}

export function validateServicePayload(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      errors.push('Service name is required.');
    } else if (body.name.trim().length > 120) {
      errors.push('Service name must be 120 characters or fewer.');
    } else {
      data.name = body.name.trim();
    }
  }

  if (!partial || body.endpointUrl !== undefined) {
    if (typeof body.endpointUrl !== 'string' || !body.endpointUrl.trim()) {
      errors.push('Endpoint URL is required.');
    } else {
      try {
        const parsed = new URL(body.endpointUrl.trim());
        const blockedMetadataHosts = new Set(['169.254.169.254', 'metadata.google.internal']);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          errors.push('Endpoint URL must use http or https.');
        } else if (blockedMetadataHosts.has(parsed.hostname.toLowerCase())) {
          errors.push('Endpoint URL cannot target cloud metadata addresses.');
        } else {
          data.endpointUrl = body.endpointUrl.trim();
        }
      } catch {
        errors.push('Endpoint URL must be a valid URL.');
      }
    }
  }

  if (!partial || body.serviceType !== undefined) {
    const typeValue = body.serviceType ?? 'http_api';
    if (!VALID_SERVICE_TYPES.has(typeValue)) {
      errors.push('Service type must be http_api, worker, database, queue, or gateway.');
    } else {
      data.serviceType = typeValue;
    }
  }

  if (!partial || body.checkIntervalSec !== undefined) {
    const interval = body.checkIntervalSec ?? 60;
    const num = Number(interval);
    if (!Number.isInteger(num) || num < 10 || num > 3600) {
      errors.push('Check interval must be an integer between 10 and 3600 seconds.');
    } else {
      data.checkIntervalSec = num;
    }
  }

  if (body.status !== undefined) {
    if (!VALID_SERVICE_STATUSES.has(body.status)) {
      errors.push('Service status must be active, paused, or degraded.');
    } else {
      data.status = body.status;
    }
  }

  return { valid: errors.length === 0, errors, data };
}
