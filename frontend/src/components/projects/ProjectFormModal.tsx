import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type { Environment, Project, ProjectPayload, ProjectStatus } from '../../types/project';

interface ProjectFormModalProps {
  open: boolean;
  initialProject?: Project | null;
  onClose: () => void;
  onSubmit: (payload: ProjectPayload) => Promise<void>;
}

export function ProjectFormModal({
  open,
  initialProject,
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const [name, setName] = useState('');
  const [ownerTeam, setOwnerTeam] = useState('');
  const [environment, setEnvironment] = useState<Environment>('production');
  const [status, setStatus] = useState<ProjectStatus>('healthy');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialProject?.name ?? '');
      setOwnerTeam(initialProject?.owner_team ?? '');
      setEnvironment(initialProject?.environment ?? 'production');
      setStatus(initialProject?.status ?? 'healthy');
      setDescription(initialProject?.description ?? '');
      setError('');
    }
  }, [open, initialProject]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    if (!ownerTeam.trim()) {
      setError('Owner team is required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        ownerTeam: ownerTeam.trim(),
        environment,
        status: initialProject ? status : 'healthy',
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialProject ? 'Edit project' : 'Create project'}
      description={
        initialProject
          ? 'Update project configuration stored in PostgreSQL.'
          : 'Register a new application or service group for monitoring.'
      }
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
          <label htmlFor="project-name" className="block title-5 text-[#E5E5E5] mb-2">
            Project name
          </label>
          <input
            id="project-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Checkout API Cluster"
            className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="project-owner" className="block title-5 text-[#E5E5E5] mb-2">
              Owner team
            </label>
            <input
              id="project-owner"
              type="text"
              value={ownerTeam}
              onChange={(e) => setOwnerTeam(e.target.value)}
              placeholder="Core Platform"
              className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            />
          </div>

          <div>
            <label htmlFor="project-env" className="block title-5 text-[#E5E5E5] mb-2">
              Environment
            </label>
            <select
              id="project-env"
              value={environment}
              onChange={(e) => setEnvironment(e.target.value as Environment)}
              className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <option value="production">Production</option>
              <option value="staging">Staging</option>
              <option value="development">Development</option>
            </select>
          </div>
        </div>

        {initialProject ? (
          <div>
            <label htmlFor="project-status" className="block title-5 text-[#E5E5E5] mb-2">
              Status
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <option value="healthy">Healthy</option>
              <option value="degraded">Degraded</option>
              <option value="critical">Critical</option>
              <option value="paused">Paused</option>
            </select>
          </div>
        ) : null}

        <div>
          <label htmlFor="project-description" className="block title-5 text-[#E5E5E5] mb-2">
            Description
          </label>
          <textarea
            id="project-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Primary payment processing and order routing services"
            className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : initialProject ? 'Save changes' : 'Create project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
