import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type {
  MonitoredService,
  ServicePayload,
  ServiceStatus,
  ServiceType,
} from '../../types/project';

interface ServiceFormModalProps {
  open: boolean;
  initialService?: MonitoredService | null;
  onClose: () => void;
  onSubmit: (payload: ServicePayload) => Promise<void>;
}

export function ServiceFormModal({
  open,
  initialService,
  onClose,
  onSubmit,
}: ServiceFormModalProps) {
  const [name, setName] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType>('http_api');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [checkIntervalSec, setCheckIntervalSec] = useState(60);
  const [status, setStatus] = useState<ServiceStatus>('active');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialService?.name ?? '');
      setServiceType(initialService?.service_type ?? 'http_api');
      setEndpointUrl(initialService?.endpoint_url ?? '');
      setCheckIntervalSec(initialService?.check_interval_sec ?? 60);
      setStatus(initialService?.status ?? 'active');
      setError('');
    }
  }, [open, initialService]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Service name is required.');
      return;
    }
    try {
      const parsed = new URL(endpointUrl.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        setError('Endpoint URL must start with http or https.');
        return;
      }
    } catch {
      setError('Please enter a valid endpoint URL.');
      return;
    }

    if (checkIntervalSec < 10 || checkIntervalSec > 3600) {
      setError('Check interval must be between 10 and 3600 seconds.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        serviceType,
        endpointUrl: endpointUrl.trim(),
        checkIntervalSec: Number(checkIntervalSec),
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save service.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialService ? 'Edit monitored service' : 'Add monitored service'}
      description="Configure endpoint metadata and check cadence for this project."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-[#5C1F24] bg-[#2B1215] p-3 caption-2 text-[#FCA5A5]"
          >
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="service-name" className="block title-5 text-[#E5E5E5] mb-2">
            Service name
          </label>
          <input
            id="service-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Auth Gateway"
            className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          />
        </div>

        <div>
          <label htmlFor="service-url" className="block title-5 text-[#E5E5E5] mb-2">
            Endpoint URL
          </label>
          <input
            id="service-url"
            type="url"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="https://auth.internal.example.com/health"
            className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 font-mono caption-2 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="service-type" className="block title-5 text-[#E5E5E5] mb-2">
              Service type
            </label>
            <select
              id="service-type"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ServiceType)}
              className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <option value="http_api">HTTP API</option>
              <option value="gateway">Gateway</option>
              <option value="worker">Worker</option>
              <option value="database">Database</option>
              <option value="queue">Queue</option>
            </select>
          </div>

          <div>
            <label htmlFor="service-interval" className="block title-5 text-[#E5E5E5] mb-2">
              Interval (seconds)
            </label>
            <input
              id="service-interval"
              type="number"
              min={10}
              max={3600}
              value={checkIntervalSec}
              onChange={(e) => setCheckIntervalSec(Number(e.target.value))}
              className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 font-mono caption-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            />
          </div>
        </div>

        {initialService ? (
          <div>
            <label htmlFor="service-status" className="block title-5 text-[#E5E5E5] mb-2">
              Status
            </label>
            <select
              id="service-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ServiceStatus)}
              className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="degraded">Degraded</option>
            </select>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : initialService ? 'Save changes' : 'Add service'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
