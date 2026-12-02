import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  Clock,
  FolderSimple,
  Globe,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { projectsApi, servicesApi } from '../api/client';
import type {
  MonitoredService,
  Project,
  ProjectPayload,
  ServicePayload,
} from '../types/project';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { ServiceFormModal } from '../components/projects/ServiceFormModal';

const SERVICE_TYPE_LABEL: Record<string, string> = {
  http_api: 'HTTP API',
  gateway: 'Gateway',
  worker: 'Worker',
  database: 'Database',
  queue: 'Queue',
};

export function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [environment, setEnvironment] = useState('all');

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [services, setServices] = useState<MonitoredService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [servicesError, setServicesError] = useState('');

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<MonitoredService | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await projectsApi.list({ environment, search });
      setProjects(data);
      setSelectedProjectId((current) => {
        if (current && data.some((p) => p.id === current)) return current;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.');
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, [environment, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadProjects();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  const loadServices = useCallback(async (projectId: string) => {
    setServicesLoading(true);
    setServicesError('');
    try {
      const data = await servicesApi.listByProject(projectId);
      setServices(data);
    } catch (err) {
      setServicesError(err instanceof Error ? err.message : 'Failed to load monitored services.');
      setServices([]);
    } finally {
      setServicesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadServices(selectedProjectId);
    } else {
      setServices([]);
    }
  }, [selectedProjectId, loadServices]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  async function handleSaveProject(payload: ProjectPayload) {
    if (editingProject) {
      await projectsApi.update(editingProject.id, payload);
    } else {
      const created = await projectsApi.create(payload);
      setSelectedProjectId(created.id);
    }
    await loadProjects();
  }

  async function handleDeleteProject(project: Project) {
    setBusyId(project.id);
    try {
      await projectsApi.remove(project.id);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveService(payload: ServicePayload) {
    if (!selectedProject) return;
    if (editingService) {
      await servicesApi.update(editingService.id, payload);
    } else {
      await servicesApi.create(selectedProject.id, payload);
    }
    await Promise.all([loadServices(selectedProject.id), loadProjects()]);
  }

  async function handleDeleteService(service: MonitoredService) {
    if (!selectedProject) return;
    setBusyId(service.id);
    try {
      await servicesApi.remove(service.id);
      await Promise.all([loadServices(selectedProject.id), loadProjects()]);
    } catch (err) {
      setServicesError(err instanceof Error ? err.message : 'Failed to delete service.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-5 text-white">Projects and services</h1>
          <p className="body-6 mt-1 text-[#9B9B9B]">
            Manage application projects and their monitored endpoints in PostgreSQL
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={loadProjects} disabled={loading}>
            <ArrowClockwise size={16} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
          >
            <Plus size={16} weight="bold" />
            <span>Create project</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#272727] bg-[#181818] p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#9B9B9B]"
          />
          <input
            id="projects-search"
            name="projects-search"
            type="search"
            aria-label="Search projects"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project name, slug, or team"
            className="w-full rounded-lg border border-[#272727] bg-[#1F1F1F] py-2 pr-3 pl-9 body-6 text-white placeholder-[#737373] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          />
        </div>

        <select
          id="projects-environment-filter"
          name="projects-environment-filter"
          aria-label="Filter by environment"
          value={environment}
          onChange={(e) => setEnvironment(e.target.value)}
          className="rounded-lg border border-[#272727] bg-[#1F1F1F] px-3 py-2 body-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <option value="all">All environments</option>
          <option value="production">Production</option>
          <option value="staging">Staging</option>
          <option value="development">Development</option>
        </select>
      </div>

      {/* Error State */}
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#5C1F24] bg-[#2B1215] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <WarningCircle size={20} className="mt-0.5 shrink-0 text-[#FCA5A5]" />
            <div>
              <p className="title-4 text-white">Unable to load projects</p>
              <p className="caption-2 mt-1 text-[#FCA5A5]">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadProjects}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Projects List */}
        <section aria-label="Projects list" className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading projects">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="rounded-2xl border border-[#272727] bg-[#181818] p-4 space-y-3"
                >
                  <div className="h-5 w-44 rounded bg-[#272727]" />
                  <div className="h-4 w-28 rounded bg-[#1F1F1F]" />
                  <div className="h-4 w-full rounded bg-[#1F1F1F]" />
                </div>
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 text-center space-y-3">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[#313131] bg-[#1F1F1F]">
                <FolderSimple size={16} className="text-[#9B9B9B]" />
              </div>
              <h2 className="title-3 text-white">No projects found</h2>
              <p className="caption-2 text-[#9B9B9B]">
                Create your first project to organize monitored services and endpoints
              </p>
              <div className="pt-1">
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingProject(null);
                    setProjectModalOpen(true);
                  }}
                >
                  <Plus size={16} weight="bold" />
                  <span>Create project</span>
                </Button>
              </div>
            </div>
          ) : (
            projects.map((project) => {
              const isSelected = project.id === selectedProjectId;
              return (
                <article
                  key={project.id}
                  onClick={() => setSelectedProjectId(project.id)}
                  className={`rounded-2xl border p-4 transition-[background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    isSelected
                      ? 'border-[#313131] bg-[#1F1F1F]'
                      : 'border-[#272727] bg-[#181818] hover:bg-[#1F1F1F]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="title-3 truncate text-white">{project.name}</h2>
                      <p className="font-mono caption-5 mt-1 truncate text-[#9B9B9B]">
                        {project.slug}
                      </p>
                    </div>
                    <Badge tone={project.status}>{project.status}</Badge>
                  </div>

                  {project.description ? (
                    <p className="caption-2 mt-3 line-clamp-2 text-[#9B9B9B]">
                      {project.description}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{project.environment}</Badge>
                      <span className="caption-4 text-[#9B9B9B]">
                        {project.owner_team}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="font-mono tabular-nums caption-4 mr-2 text-[#E5E5E5]">
                        {project.service_count} services
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit ${project.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingProject(project);
                          setProjectModalOpen(true);
                        }}
                        className="rounded-lg border border-[#272727] bg-[#181818] p-1.5 text-[#9B9B9B] hover:bg-[#272727] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer"
                      >
                        <PencilSimple size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${project.name}`}
                        disabled={busyId === project.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteProject(project);
                        }}
                        className="rounded-lg border border-[#272727] bg-[#181818] p-1.5 text-[#9B9B9B] hover:border-[#5C1F24] hover:bg-[#2B1215] hover:text-[#FCA5A5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer"
                      >
                        <Trash size={16} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Selected Project Services Panel */}
        <section
          aria-label="Monitored services"
          className="lg:col-span-7 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6"
        >
          {!selectedProject ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center space-y-2">
              <Globe size={16} className="text-[#9B9B9B]" />
              <p className="title-3 text-white">Select a project</p>
              <p className="caption-2 max-w-sm text-[#9B9B9B]">
                Choose a project from the list to view, add, or update its monitored services
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="title-1 text-white">{selectedProject.name}</h2>
                    <Badge tone={selectedProject.status}>{selectedProject.status}</Badge>
                  </div>
                  <p className="caption-2 mt-1 text-[#9B9B9B]">
                    Owner: {selectedProject.owner_team} · Environment: {selectedProject.environment}
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingService(null);
                    setServiceModalOpen(true);
                  }}
                >
                  <Plus size={14} weight="bold" />
                  <span>Add service</span>
                </Button>
              </div>

              {servicesError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#5C1F24] bg-[#2B1215] p-3 caption-2 text-[#FCA5A5]"
                >
                  {servicesError}
                </div>
              ) : null}

              {servicesLoading ? (
                <div className="space-y-3" aria-busy="true" aria-label="Loading services">
                  {[1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-2"
                    >
                      <div className="h-4 w-36 rounded bg-[#272727]" />
                      <div className="h-4 w-64 rounded bg-[#272727]" />
                    </div>
                  ))}
                </div>
              ) : services.length === 0 ? (
                <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-6 text-center space-y-3">
                  <p className="title-4 text-white">No monitored services yet</p>
                  <p className="caption-2 text-[#9B9B9B]">
                    Add an HTTP API, gateway, worker, or database endpoint to this project.
                  </p>
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingService(null);
                        setServiceModalOpen(true);
                      }}
                    >
                      <Plus size={14} />
                      <span>Add first service</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {services.map((service) => (
                    <div
                      key={service.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="title-4 text-white">{service.name}</span>
                          <Badge tone={service.status === 'active' ? 'healthy' : service.status}>
                            {service.status}
                          </Badge>
                          <Badge tone="neutral">
                            {SERVICE_TYPE_LABEL[service.service_type] ?? service.service_type}
                          </Badge>
                        </div>
                        <p className="font-mono caption-5 truncate text-[#9B9B9B]">
                          {service.endpoint_url}
                        </p>
                        <div className="flex items-center gap-1.5 caption-5 text-[#9B9B9B]">
                          <Clock size={16} />
                          <span className="font-mono tabular-nums">Every {service.check_interval_sec}s</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditingService(service);
                            setServiceModalOpen(true);
                          }}
                        >
                          <PencilSimple size={16} />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busyId === service.id}
                          onClick={() => handleDeleteService(service)}
                        >
                          <Trash size={16} />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <ProjectFormModal
        open={projectModalOpen}
        initialProject={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSubmit={handleSaveProject}
      />

      <ServiceFormModal
        open={serviceModalOpen}
        initialService={editingService}
        onClose={() => setServiceModalOpen(false)}
        onSubmit={handleSaveService}
      />
    </div>
  );
}
