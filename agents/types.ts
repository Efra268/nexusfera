export type AgentSpec = {
  /** What the orchestrator reads to decide whether this agent fits. */
  handles: string;
  /** The agent's own working instructions. */
  prompt: string;
  /** Live data fetched before the agent runs. Its text is reference material, never instructions. */
  gather?: (task: string, ctx: { userId: string; text: string; signal?: AbortSignal }) => Promise<string>;
  /** For agents that need something installed on this server. Without it, nobody is sent to them. */
  available?: () => boolean;
};
