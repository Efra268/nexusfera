import { debate } from './debate/agent';
import { humanities } from './humanities/agent';
import { news } from './news/agent';
import { creative } from './creative/agent';
import { stem } from './stem/agent';
import { translation } from './translation/agent';
import { health } from './health/agent';
import { law } from './law/agent';
import { intl } from './intl/agent';
import { business } from './business/agent';
import type { AgentSpec } from './types';

export const AGENTS = { stem, humanities, health, law, intl, business, debate, news, creative, translation } satisfies Record<string, AgentSpec>;
export type AgentId = keyof typeof AGENTS;
export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];
