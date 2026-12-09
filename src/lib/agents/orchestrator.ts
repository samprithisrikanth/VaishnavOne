
import { api } from '@/lib/api';

export type AgentRunStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'waiting_approval';

export type AgentStepStatus = AgentRunStatus;

export type AgentName =
  | 'orchestrator'
  | 'complaint'
  | 'intelligence'
  | 'action'
  | 'resolution';

export interface AgentRun {
  id: string;
  complaintId?: string;
  startedBy?: string;
  trigger: string;
  status: AgentRunStatus;
  summary?: string;
  createdAt: string;
  completedAt?: string;
}

export interface AgentStep {
  id: string;
  runId: string;
  agentName: AgentName;
  action: string;
  status: AgentStepStatus;
  inputSummary?: string;
  outputSummary?: string;
  toolName?: string;
  error?: string;
  startedAt: string;
  completedAt?: string;
}

interface CreateAgentRunInput {
  complaintId?: string;
  startedBy?: string;
  trigger?: string;
}

interface CreateAgentStepInput {
  runId: string;
  agentName: AgentName;
  action: string;
  inputSummary?: string;
  toolName?: string;
}

export async function createAgentRun(
  input: CreateAgentRunInput = {}
): Promise<string> {
  const { data, error } = await api
    .from('agent_runs')
    .insert({
      complaint_id: input.complaintId || null,
      started_by: input.startedBy || null,
      trigger: input.trigger || 'manual',
      status: 'running',
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(`Failed to create agent run: ${error.message}`);
  }

  return data.id;
}

export async function createAgentStep(
  input: CreateAgentStepInput
): Promise<string> {
  const { data, error } = await api
    .from('agent_steps')
    .insert({
      run_id: input.runId,
      agent_name: input.agentName,
      action: input.action,
      status: 'running',
      input_summary: input.inputSummary || null,
      tool_name: input.toolName || null,
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(`Failed to create agent step: ${error.message}`);
  }

  return data.id;
}

export async function completeAgentStep(
  stepId: string,
  outputSummary: string
): Promise<void> {
  const { error } = await api
    .from('agent_steps')
    .update({
      status: 'completed',
      output_summary: outputSummary,
      completed_at: new Date().toISOString(),
    })
    .eq('id', stepId);

  if (error) {
    throw new Error(`Failed to complete agent step: ${error.message}`);
  }
}

export async function failAgentStep(
  stepId: string,
  errorMessage: string
): Promise<void> {
  const { error } = await api
    .from('agent_steps')
    .update({
      status: 'failed',
      error: errorMessage,
      completed_at: new Date().toISOString(),
    })
    .eq('id', stepId);

  if (error) {
    throw new Error(`Failed to record agent failure: ${error.message}`);
  }
}

export async function updateAgentRun(
  runId: string,
  status: AgentRunStatus,
  summary?: string
): Promise<void> {
  const { error } = await api
    .from('agent_runs')
    .update({
      status,
      summary: summary || null,
      completed_at:
        status === 'completed' || status === 'failed'
          ? new Date().toISOString()
          : null,
    })
    .eq('id', runId);

  if (error) {
    throw new Error(`Failed to update agent run: ${error.message}`);
  }
}

export async function getAgentRunHistory(complaintId: string) {
  const { data, error } = await api
    .from('agent_runs')
    .select(`
      *,
      agent_steps (*)
    `)
    .eq('complaint_id', complaintId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to load agent history: ${error.message}`);
  }

  return data || [];
}


export async function testSolvixOrchestrator() {
  const { data, error } = await api.functions.invoke(
    'solvix-orchestrator',
    {
      body: {
        trigger: 'manual_test',
      },
    }
  );

  if (error) {
    throw new Error(
      `Orchestrator test failed: ${error.message}`
    );
  }

  if (!data?.success) {
    throw new Error(
      data?.error || 'Orchestrator initialization failed'
    );
  }

  return data;
}

export interface ComplaintAgentResult {
  success: boolean;
  error?: string;
  run?: {
    id: string;
    status: AgentRunStatus;
  };
  analysis?: {
    category: string;
    severity: string;
    urgency: string;
    priority: string;
    summary: string;
    priorityReason: string;
    recommendedDepartment: string;
    evidence: string[];
    missingInformation: string[];
    confidence: number;
  };
}

export async function analyzeComplaintWithAgent(
  complaintId: string
): Promise<ComplaintAgentResult> {
  if (!complaintId) {
    throw new Error('A complaint ID is required.');
  }

  const { data, error } = await api.functions.invoke(
    'solvix-orchestrator',
    {
      body: {
        trigger: 'complaint_submission',
        task: 'analyze_complaint',
        complaintId,
      },
    }
  );

  if (error) {
    throw new Error(
      `Complaint Agent invocation failed: ${error.message}`
    );
  }

  if (!data?.success) {
    throw new Error(
      data?.error || 'Complaint Agent analysis failed.'
    );
  }

  return data as ComplaintAgentResult;
}