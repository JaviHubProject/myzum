import { z } from 'zod';

/** Presets de oficina. El MVP implementa web-app; el resto llega en la Fase 1.5. */
export const PRESET_IDS = ['web-app', 'mobile-app', 'api', 'homelab', 'game'] as const;
export const presetId = z.enum(PRESET_IDS);
export type PresetId = z.infer<typeof presetId>;

/** Tipos de sala: cada uno representa una parte del proyecto y atrae ciertos eventos. */
export const ROOM_KINDS = [
  'frontend',
  'backend',
  'database',
  'auth',
  'cicd',
  'security',
  'testing',
  'infra',
  'mobile',
  'design',
  'docs',
  'ai',
  'kitchen',
  'reception',
] as const;
export const roomKind = z.enum(ROOM_KINDS);
export type RoomKind = z.infer<typeof roomKind>;

/** Roles de agente; el sistema de skins asigna modelo y color por rol. */
export const AGENT_ROLES = [
  'frontend',
  'backend',
  'data',
  'devops',
  'security',
  'observability',
] as const;
export const agentRole = z.enum(AGENT_ROLES);
export type AgentRole = z.infer<typeof agentRole>;
