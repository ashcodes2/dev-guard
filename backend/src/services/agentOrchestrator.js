import { env } from '../config/env.js';
import { IncidentModel } from '../models/incident.model.js';
import { MonitoringModel } from '../models/monitoring.model.js';
import { InvestigationModel } from '../models/investigation.model.js';
import { RemediationModel } from '../models/remediation.model.js';
import { AgentModel } from '../models/agent.model.js';
import { aiInvestigationService } from './aiInvestigationService.js';
import { remediationService } from './remediationService.js';

const INITIAL_TASK_PLAN = [
  { id: 'gather_evidence', title: 'Gather incident and monitoring evidence', status: 'pending' },
  { id: 'investigate_incident', title: 'Analyze root cause with NVIDIA AI', status: 'pending' },
  { id: 'generate_remediation', title: 'Draft safe remediation plan', status: 'pending' },
  { id: 'await_human_approval', title: 'Require explicit human approval', status: 'pending' },
  { id: 'execute_and_verify', title: 'Execute approved action and verify recovery', status: 'pending' },
];

function cloneTaskPlan() {
  return INITIAL_TASK_PLAN.map((step) => ({ ...step }));
}

function updateTaskStatus(taskPlan, stepId, status) {
  return taskPlan.map((step) => (step.id === stepId ? { ...step, status } : step));
}

export class AgentOrchestrator {
  constructor(options = {}) {
    this.maxRetries = Math.min(options.maxRetries ?? env.agent.maxRetries, 5);
  }

  async executeWithRetry(runId, stepOrder, stepName, fn, maxRetries) {
    let attempt = 0;
    let lastError = null;

    while (attempt <= maxRetries) {
      attempt += 1;
      try {
        const result = await fn(attempt);
        return { result, attempts: attempt };
      } catch (error) {
        lastError = error;
        const isConfigErr = error.name === 'ConfigurationError';

        await AgentModel.addStep({
          runId,
          stepOrder,
          stepName,
          status: 'failed',
          attempt,
          errorMessage: error.message,
        });

        if (isConfigErr || attempt > maxRetries) {
          throw lastError;
        }

        await AgentModel.updateRun(runId, { retryCount: attempt });
      }
    }

    throw lastError;
  }

  async startWorkflow(incidentId, options = {}) {
    const incident = await IncidentModel.findById(incidentId);
    if (!incident) {
      const err = new Error('Incident not found.');
      err.statusCode = 404;
      throw err;
    }

    const existingActive = await AgentModel.findActiveByIncident(incidentId);
    if (existingActive) {
      const err = new Error(
        `An active agent workflow (${existingActive.id}) is already ${existingActive.status} for this incident.`
      );
      err.statusCode = 409;
      throw err;
    }

    const maxRetries = Math.min(
      Number.isInteger(options.maxRetries) ? options.maxRetries : this.maxRetries,
      5
    );
    let taskPlan = cloneTaskPlan();

    const run = await AgentModel.create({
      incidentId: incident.id,
      maxRetries,
      taskPlan,
      idempotencyKey: `incident:${incident.id}:${Date.now()}`,
    });

    try {
      // Step 1: Gather evidence
      taskPlan = updateTaskStatus(taskPlan, 'gather_evidence', 'in_progress');
      await AgentModel.updateRun(run.id, {
        status: 'running',
        currentStep: 'gather_evidence',
        taskPlan,
      });

      const recentChecks = incident.service_id
        ? await MonitoringModel.getRecentChecks({ serviceId: incident.service_id, limit: 15 })
        : [];

      taskPlan = updateTaskStatus(taskPlan, 'gather_evidence', 'completed');
      await AgentModel.addStep({
        runId: run.id,
        stepOrder: 1,
        stepName: 'gather_evidence',
        status: 'completed',
        outputSummary: `Collected incident metadata and ${recentChecks.length} recent monitoring checks.`,
      });

      // Step 2: Investigate incident via NVIDIA AI (with retry limit)
      taskPlan = updateTaskStatus(taskPlan, 'investigate_incident', 'in_progress');
      await AgentModel.updateRun(run.id, {
        currentStep: 'investigate_incident',
        taskPlan,
      });

      const { result: investigationFindings, attempts: invAttempts } = await this.executeWithRetry(
        run.id,
        2,
        'investigate_incident',
        async () =>
          aiInvestigationService.analyzeIncident({
            incident,
            service: incident.service_id
              ? {
                  id: incident.service_id,
                  name: incident.service_name,
                  service_type: incident.service_type,
                  endpoint_url: incident.endpoint_url,
                  check_interval_sec: incident.check_interval_sec,
                }
              : null,
            recentChecks,
            model: options.model,
          }),
        maxRetries
      );

      const savedInvestigation = await InvestigationModel.create({
        incidentId: incident.id,
        model: investigationFindings.model,
        status: 'completed',
        rootCause: investigationFindings.rootCause,
        severity: investigationFindings.severity,
        impact: investigationFindings.impact,
        recommendedSteps: investigationFindings.recommendedSteps,
        rawContext: { checksAnalyzed: recentChecks.length },
      });

      taskPlan = updateTaskStatus(taskPlan, 'investigate_incident', 'completed');
      await AgentModel.addStep({
        runId: run.id,
        stepOrder: 2,
        stepName: 'investigate_incident',
        status: 'completed',
        attempt: invAttempts,
        reasoningSummary: investigationFindings.rootCause,
        outputSummary: `Severity: ${investigationFindings.severity}. ${investigationFindings.recommendedSteps.length} troubleshooting steps identified.`,
      });

      await AgentModel.updateRun(run.id, {
        investigationId: savedInvestigation.id,
        reasoningSummary: `${investigationFindings.rootCause} Impact: ${investigationFindings.impact}`,
        taskPlan,
      });

      // Step 3: Generate safe remediation plan via NVIDIA AI (with retry limit)
      taskPlan = updateTaskStatus(taskPlan, 'generate_remediation', 'in_progress');
      await AgentModel.updateRun(run.id, {
        currentStep: 'generate_remediation',
        taskPlan,
      });

      const { result: generatedPlan, attempts: planAttempts } = await this.executeWithRetry(
        run.id,
        3,
        'generate_remediation',
        async () =>
          remediationService.generatePlan({
            investigation: savedInvestigation,
            incident,
            model: options.model,
          }),
        maxRetries
      );

      const savedPlan = await RemediationModel.create({
        investigationId: savedInvestigation.id,
        incidentId: incident.id,
        serviceId: incident.service_id,
        title: generatedPlan.title,
        summary: generatedPlan.summary,
        actionType: generatedPlan.actionType,
        riskLevel: generatedPlan.riskLevel,
        steps: generatedPlan.steps,
        model: generatedPlan.model,
      });

      await RemediationModel.addAuditLog({
        planId: savedPlan.id,
        eventType: 'generated',
        actor: 'agent_orchestrator',
        details: `Agent generated plan (${generatedPlan.actionType}, risk: ${generatedPlan.riskLevel}).`,
      });

      taskPlan = updateTaskStatus(taskPlan, 'generate_remediation', 'completed');
      await AgentModel.addStep({
        runId: run.id,
        stepOrder: 3,
        stepName: 'generate_remediation',
        status: 'completed',
        attempt: planAttempts,
        reasoningSummary: generatedPlan.summary,
        outputSummary: `Created plan "${savedPlan.title}" (${savedPlan.action_type}) awaiting approval.`,
      });

      // Step 4: Pause for mandatory human approval
      taskPlan = updateTaskStatus(taskPlan, 'await_human_approval', 'awaiting_approval');
      await AgentModel.addStep({
        runId: run.id,
        stepOrder: 4,
        stepName: 'await_human_approval',
        status: 'awaiting_approval',
        outputSummary: 'Workflow paused. Explicit human approval required before execution.',
      });

      const finalRun = await AgentModel.updateRun(run.id, {
        remediationPlanId: savedPlan.id,
        status: 'awaiting_approval',
        currentStep: 'await_human_approval',
        taskPlan,
      });

      return finalRun;
    } catch (error) {
      const failedRun = await AgentModel.updateRun(run.id, {
        status: 'failed',
        errorMessage: error.message,
        taskPlan,
      });
      const err = new Error(error.message);
      err.statusCode = error.statusCode || 500;
      err.run = failedRun;
      throw err;
    }
  }

  async resumeAfterApproval(runId, actor = 'sre_operator', { approveNow = false } = {}) {
    const run = await AgentModel.findById(runId);
    if (!run) {
      const err = new Error('Agent run not found.');
      err.statusCode = 404;
      throw err;
    }

    if (run.status !== 'awaiting_approval') {
      const err = new Error(`Cannot resume agent run in "${run.status}" state.`);
      err.statusCode = 409;
      throw err;
    }

    if (!run.remediation_plan_id) {
      const err = new Error('Agent run has no linked remediation plan.');
      err.statusCode = 400;
      throw err;
    }

    let plan = await RemediationModel.findById(run.remediation_plan_id);
    if (!plan) {
      const err = new Error('Linked remediation plan not found.');
      err.statusCode = 404;
      throw err;
    }

    if (approveNow && plan.status === 'pending_approval') {
      plan = await RemediationModel.approve(plan.id, actor);
      await RemediationModel.addAuditLog({
        planId: plan.id,
        eventType: 'approved',
        actor,
        details: `Approved via Agent Activity workflow by ${actor}.`,
      });
    }

    if (plan.status !== 'approved') {
      const err = new Error(
        `Execution blocked: linked remediation plan status is "${plan.status}". Explicit approval is required.`
      );
      err.statusCode = 409;
      throw err;
    }

    let taskPlan = Array.isArray(run.task_plan) ? [...run.task_plan] : cloneTaskPlan();
    taskPlan = updateTaskStatus(taskPlan, 'await_human_approval', 'completed');
    taskPlan = updateTaskStatus(taskPlan, 'execute_and_verify', 'in_progress');

    await AgentModel.updateRun(run.id, {
      status: 'running',
      currentStep: 'execute_and_verify',
      taskPlan,
    });

    try {
      const { plan: executedPlan, verification } = await remediationService.executePlan(plan.id, actor);
      const recovered = Boolean(verification?.recovered);

      taskPlan = updateTaskStatus(
        taskPlan,
        'execute_and_verify',
        recovered ? 'completed' : 'failed'
      );

      await AgentModel.addStep({
        runId: run.id,
        stepOrder: 5,
        stepName: 'execute_and_verify',
        status: recovered ? 'completed' : 'failed',
        outputSummary: recovered
          ? `Executed "${executedPlan.action_type}" and verified service recovery.`
          : `Executed "${executedPlan.action_type}", but post execution verification failed.`,
        errorMessage: recovered ? null : verification?.rollback_recommendation || 'Verification failed.',
      });

      const updatedRun = await AgentModel.updateRun(run.id, {
        status: recovered ? 'completed' : 'unsuccessful',
        currentStep: 'execute_and_verify',
        taskPlan,
      });

      return { run: updatedRun, plan: executedPlan, verification };
    } catch (error) {
      taskPlan = updateTaskStatus(taskPlan, 'execute_and_verify', 'failed');
      await AgentModel.addStep({
        runId: run.id,
        stepOrder: 5,
        stepName: 'execute_and_verify',
        status: 'failed',
        errorMessage: error.message,
      });
      await AgentModel.updateRun(run.id, {
        status: 'failed',
        errorMessage: error.message,
        taskPlan,
      });
      throw error;
    }
  }
}

export const agentOrchestrator = new AgentOrchestrator();
