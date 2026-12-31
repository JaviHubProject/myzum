import type { RepoSheet, RoomKind } from '@myzum/shared';
import { stageOf } from '../page/stage.ts';

export type Part = NonNullable<RepoSheet['parts']>[number];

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
type Department = readonly [name: string, en: string, kinds: readonly [RoomKind, ...RoomKind[]]];
/**
 * Los departamentos de una empresa, no las carpetas de un repo (ADR 0053): cada uno junta lo que haría
 * la misma gente. La sala es del primer tipo suyo que tenga el proyecto. Van por importancia.
 */
const DEPARTMENTS: readonly Department[] = [
  ['Desarrollo', 'Development', ['backend', 'frontend', 'auth']],
  ['Calidad', 'Quality', ['testing']],
  ['Seguridad', 'Security', ['security']],
  ['Sistemas', 'Operations', ['infra', 'cicd']],
  ['Datos', 'Data', ['database', 'ai']],
  ['Móvil', 'Mobile', ['mobile']],
  ['Diseño', 'Design', ['design']],
];
/** Como mucho, sin contar el comedor y la recepción. */
const MOST = 6;

/** Los departamentos de un proyecto, según cómo se llaman sus carpetas y sus workflows. */
export function partsOf(folders: readonly string[], workflows: readonly unknown[]): Part[] {
  const kinds = new Set<RoomKind>();
  for (const folder of folders) {
    if (NESTS.includes(folder) || NOISE.test(folder)) continue;
    const kind = BY_FOLDER.find(([, name]) => name.test(folder))?.[0];
    if (kind) kinds.add(kind);
  }
  // Con solo automatismos o documentación no se sabe qué es el proyecto.
  if (![...kinds].some((kind) => !['cicd', 'security', 'docs'].includes(kind))) return [];
  const flows = workflows.filter((w): w is string => typeof w === 'string');
  if (flows.length) kinds.add('cicd');
  if (flows.some((name) => stageOf('ci.run', name) === 'scan')) kinds.add('security');
  return DEPARTMENTS.flatMap(([name, en, all]) => {
    const kind = all.find((k) => kinds.has(k));
    return kind ? [{ kind, name, en }] : [];
  }).slice(0, MOST);
}
