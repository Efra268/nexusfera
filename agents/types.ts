export type AgentSpec = {
  /** What the orchestrator reads to decide whether this agent fits. */
  handles: string;
  /** The agent's own working instructions. */
  prompt: string;
  /** Live data fetched before the agent runs. Its text is reference material, never instructions. */
  gather?: (task: string, ctx: { userId: string }) => Promise<string>;
};
