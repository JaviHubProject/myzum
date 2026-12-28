import { firstLine } from '@myzum/shared';
import type { RoomKind } from '@myzum/shared';
import { stageOf } from '../page/stage.ts';

export interface Part {
  kind: RoomKind;
  name: string;
}

/** Carpetas que agrupan a otras: sus hijas son las partes del proyecto. */
export const NESTS: readonly string[] = ['apps', 'packages', 'services', 'src', 'modules'];
/** Lo que no es una parte del proyecto, sino de cómo se guarda. */
const NOISE =
  /^(?:\.|_|node_modules$|dist$|build$|out$|vendor$|assets?$|images?$|img$|examples?$|types?$|utils?$|common$|shared$|local$|tmp$)/i;

/** Cómo se suele llamar la carpeta de cada cosa. Gana la primera que encaje. */
const BY_FOLDER: readonly (readonly [RoomKind, RegExp])[] = [
  ['mobile', /mobile|android|^ios$|flutter|react-native|movil/i],
  ['testing', /^(?:tests?|e2e|specs?|cypress|playwright|__tests__|qa|simulator)$/i],
  ['docs', /^(?:docs?|documentation|wiki|manual)$/i],
  ['design', /design|^(?:figma|brand|prototip|prototype|ui-kit|storybook|styles?|theme)/i],
  ['ai', /^(?:ai|ia|ml|agents?|models?|prompts?|llm|rag|notebooks?)$/i],
  ['auth', /auth|identity|login|secret|vault|crypto/i],
  ['security', /secur|segur|policy|policies/i],
  ['database', /^(?:db|database|data|datos|migrations?|prisma|drizzle|sql|supabase|schemas?)$/i],
  ['infra', /infra|terraform|k8s|kubernetes|helm|docker|ansible|deploy|proxmox|cloud/i],
  ['cicd', /^(?:tools?|scripts?|ci|bin|automation)$/i],
  [
    'frontend',
    /web|front|client|^(?:app|ui|www|site|public|pages|views|components|dashboard|admin|landing|widgets?)$/i,
  ],
  [
    'backend',
    /api|server|back|worker|service|function|lambda|engine|core|^(?:lib|cmd|internal|bot|jobs?|handlers?|routes?|controllers?)$/i,
  ],
];
/** Como mucho, salas de trabajo; el comedor y la recepción van aparte. */
const MOST = 8;
/** De un mismo tipo caben varias, pero no todas: que un monorepo no sean diez servidores. */
const SAME = 3;

const clean = (name: string) => {
  const text = firstLine(name.replace(/[-_]+/g, ' ').trim(), 40);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Las partes de un proyecto, según cómo se llaman sus carpetas y sus workflows. */
export function partsOf(folders: readonly string[], workflows: readonly unknown[]): Part[] {
  const parts: Part[] = [];
  const add = (kind: RoomKind, name: string, most = SAME) => {
    const known = parts.some((p) => p.name.toLowerCase() === name.toLowerCase());
    if (name && !known && parts.filter((p) => p.kind === kind).length < most) {
      parts.push({ kind, name });
    }
  };
  for (const folder of folders) {
    if (NESTS.includes(folder) || NOISE.test(folder)) continue;
    const kind = BY_FOLDER.find(([, name]) => name.test(folder))?.[0];
    if (kind) add(kind, clean(folder));
  }
  // Los workflows no son carpetas: dicen que hay integración continua, y si hay análisis de seguridad.
  const flows = workflows.filter((w): w is string => typeof w === 'string');
  const stages = new Set(flows.map((name) => stageOf('ci.run', name)));
  const has = (kind: RoomKind) => parts.some((p) => p.kind === kind);
  if (flows.length && !has('cicd')) add('cicd', 'CI/CD');
  if (stages.has('scan') && !has('security')) add('security', 'Seguridad');
  if (!parts.some((p) => p.kind !== 'cicd' && p.kind !== 'security')) return [];
  // Lo que cuenta cómo se construye y se protege no se queda fuera por falta de sitio.
  const first = parts.filter((p) => p.kind === 'cicd' || p.kind === 'security').slice(0, 3);
  return [...parts.filter((p) => !first.includes(p)).slice(0, MOST - first.length), ...first];
}
