import { STAGES } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { partsOf } from '../src/github/parts.ts';
import { stageOf } from '../src/page/stage.ts';

describe('departamentos reales (ADR 0048)', () => {
  const names = (folders: string[], flows: string[]) =>
    partsOf(folders, flows).map((p) => `${p.kind}: ${p.name}`);

  it('un monorepo son departamentos, no una sala por carpeta (ADR 0053)', () => {
    const folders = [
      ...['web', 'worker', 'shared', 'engine', 'simulator', 'auth', 'api', 'admin'],
      ...['.github', 'apps', 'packages', 'docs', 'tools', 'assets', 'prototipos', 'examples'],
    ];
    expect(names(folders, ['CI', 'CodeQL', 'OpenSSF Scorecard'])).toEqual([
      'backend: Desarrollo',
      'testing: Calidad',
      'security: Seguridad',
      'cicd: Sistemas',
      'design: Diseño',
    ]);
    expect(names(['web'], [])).toEqual(['frontend: Desarrollo']);
    expect(partsOf(['web'], [])[0]?.en).toBe('Development');
    // Ningún nombre de carpeta sale de aquí.
    expect(names(['web-CANARY', 'api-CANARY'], ['CANARY']).join()).not.toContain('CANARY');
  });

  it('sin saber qué es no propone nada, y nunca pasa de seis', () => {
    expect(partsOf(['foo', 'bar', '.github'], ['CI'])).toEqual([]);
    expect(partsOf([], ['CI', 'CodeQL'])).toEqual([]);
    expect(partsOf(['docs', 'tools'], ['CI'])).toEqual([]);
    const all = ['web', 'api', 'db', 'ml', 'mobile', 'auth', 'infra', 'tests', 'design'];
    expect(names(all, ['CI', 'CodeQL'])).toHaveLength(6);
  });

  it('cada workflow, a su etapa', () => {
    const stages = {
      CI: 'build',
      CodeQL: 'scan',
      'OpenSSF Scorecard': 'scan',
      ...{
        govulncheck: 'scan',
        trufflehog: 'scan',
        'dependency-check': 'scan',
        SonarCloud: 'scan',
      },
      'Deploy to production': 'deploy',
      'E2E tests': 'test',
      'pages build and deployment': 'deploy',
      'npm_and_yarn in /. - Update #1830634346': 'upkeep',
      'Build docs': 'docs',
      '': 'build',
    };
    for (const [name, stage] of Object.entries(stages)) {
      expect(stageOf('ci.run', name), name).toBe(stage);
      expect(STAGES).toContain(stage);
    }
    expect(stageOf('security.alert', 'CodeQL')).toBeUndefined();
    // Un trabajo es lo que diga su nombre; si no dice nada, lo que sea su workflow (ADR 0049).
    expect(stageOf('ci.job', 'CI', 'gitleaks')).toBe('scan');
    expect(stageOf('ci.job', 'CI', 'tests e2e')).toBe('test');
    expect(stageOf('ci.job', 'Deploy', 'paso 1')).toBe('deploy');
    expect(stageOf('ci.job', 'CI', 'paso 1')).toBe('build');
    // Dentro de un análisis de seguridad no hay nombre que valga.
    expect(stageOf('ci.job', 'CodeQL', 'tests')).toBe('scan');
  });
});
