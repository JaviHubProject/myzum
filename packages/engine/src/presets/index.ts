import type { PresetId } from '@myzum/shared';
import type { PresetDef } from '../core/preset.ts';
import { webAppPreset } from './web-app.ts';

/** Presets implementados. El resto (mobile-app, api, homelab, game) llega en la Fase 1.5. */
export const PRESETS: Partial<Record<PresetId, PresetDef>> = {
  'web-app': webAppPreset,
};

export { webAppPreset };
