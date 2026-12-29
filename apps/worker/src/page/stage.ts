import type { EventKind, Stage } from '@myzum/shared';

/** Cómo se suelen llamar los workflows de cada cosa. Gana la primera que encaje. */
const BY_NAME: readonly (readonly [Stage, RegExp])[] = [
  [
    'scan',
    /codeql|scorecard|security|segur|gitleaks|secret|trivy|snyk|semgrep|zizmor|sast|dast|audit|vuln|scan|trufflehog|grype|checkov|tfsec|bandit|sonar|dependency.(?:review|check)|revisi[oó]n de dependencias/i,
  ],
  ['docs', /\b(?:docs?|documentation|documentaci[oó]n|storybook|wiki)\b/i],
  ['deploy', /deploy|desplieg|release|publish|publica|\bpages\b|\bcd\b|docker|ship/i],
  ['upkeep', /dependabot|renovate|npm_and_yarn|github_actions|stale|label|greet|bump|update #/i],
  ['test', /\be2e\b|tests?\b|pruebas|coverage|cypress|playwright|lint/i],
];

/** Qué etapa es un aviso de la integración continua. Los demás tipos ya lo dicen solos. */
export function stageOf(
  kind: EventKind,
  workflow: string | undefined,
  job?: string,
): Stage | undefined {
  if (kind === 'ci.check') return 'test';
  if (kind !== 'ci.run' && kind !== 'ci.job') return undefined;
  const named = (text: string | undefined) =>
    text && BY_NAME.find(([, name]) => name.test(text))?.[0];
  // Un trabajo es lo que diga su nombre; si no dice nada, lo que sea su workflow. Pero lo que está
  // dentro de un análisis de seguridad lo es siempre.
  const whole = named(workflow);
  return (whole === 'scan' ? whole : named(job) || whole) || 'build';
}
