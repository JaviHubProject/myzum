import { STAGES } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { partsOf } from '../src/github/parts.ts';
import { stageOf } from '../src/page/stage.ts';

describe('departamentos reales (ADR 0048)', () => {
  it('un monorepo da una sala por parte, con su nombre', () => {
    const folders = [
      ...['web', 'worker', 'shared', 'engine', 'simulator'],
      ...['.github', 'apps', 'packages', 'docs', 'tools', 'assets', 'prototipos', 'examples'],
    ];
    const parts = partsOf(folders, ['CI', 'CodeQL', 'OpenSSF Scorecard']);
    expect(parts.map((p) => `${p.kind}: ${p.name}`)).toEqual([
      'frontend: Web',
      'backend: Worker',
      'backend: Engine',
      'testing: Simulator',
      'docs: Docs',
      'design: Prototipos',
      'cicd: Tools',
      'security: Seguridad',
    ]);
  });

  it('sin partes reconocibles no propone nada, y nunca pasa de ocho', () => {
    expect(partsOf(['foo', 'bar', '.github'], ['CI'])).toEqual([]);
    expect(partsOf([], ['CI', 'CodeQL'])).toEqual([]);
    const many = ['web', 'app', 'site', 'admin', 'api', 'server', 'worker', 'core', 'db', 'docs'];
    const parts = partsOf([...many, 'ml', 'mobile', 'auth', 'infra'], ['CI', 'CodeQL']);
    expect(parts).toHaveLength(8);
    expect(parts.filter((p) => p.kind === 'frontend').length).toBeLessThanOrEqual(3);
    expect(parts.map((p) => p.kind)).toEqual(expect.arrayContaining(['cicd', 'security']));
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
