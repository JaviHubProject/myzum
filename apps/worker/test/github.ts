import { Browser } from './browser.ts';

export const WEBHOOK_SECRET = 'CANARY-webhook-secret-51aa';
const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

export async function sign(body: string, secret = WEBHOOK_SECRET): Promise<string> {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(secret), algorithm, false, [
    'sign',
  ]);
  return `sha256=${hex(await crypto.subtle.sign('HMAC', key, bytes.encode(body)))}`;
}

/** Un aviso como los que manda GitHub. */
export async function deliver(
  event: string,
  payload: unknown,
  { headers = {}, vars = {} }: { headers?: Record<string, string>; vars?: object } = {},
): Promise<Response> {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return new Browser({ GITHUB_WEBHOOK_SECRET: WEBHOOK_SECRET, ...vars }).go('/webhooks/github', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-GitHub-Event': event,
      'X-Hub-Signature-256': await sign(body),
      ...headers,
    },
    body,
  });
}

export const REPO = 777_001;
export const repository = (owner = 41, over = {}) => ({
  id: REPO,
  name: 'tienda',
  private: false,
  full_name: 'CANARY-full/tienda',
  description: 'CANARY-descripcion',
  owner: { id: owner, login: 'CANARY-owner', type: 'User', email: 'CANARY@correo.test' },
  ...over,
});
/** Lo que GitHub manda de verdad lleva mucho más de lo que se usa: aquí, marcado como CANARY. */
const noise = {
  sender: { id: 9, login: 'CANARY-sender', email: 'CANARY@sender.test' },
  installation: { id: 55, node_id: 'CANARY-node' },
};

let run = 90_000;
/** Un build de GitHub Actions. */
export const workflowRun = (over: object = {}, body: object = {}) => ({
  action: 'completed',
  workflow_run: {
    id: run++,
    run_attempt: 1,
    // El título de la ejecución: lo puede escribir cualquiera que la lance.
    name: 'CANARY-titulo',
    event: 'push',
    conclusion: 'success',
    head_branch: 'rama-secreta',
    head_sha: 'a'.repeat(40),
    updated_at: new Date().toISOString(),
    html_url: 'https://github.com/CANARY-url',
    path: '.github/workflows/CANARY.yml',
    head_repository: { id: REPO },
    actor: { login: 'autora-real', avatar_url: 'CANARY-avatar' },
    head_commit: {
      message: 'fix: mensaje privado\n\nCANARY-cuerpo',
      author: { name: 'CANARY-nombre', email: 'CANARY@autora.test' },
    },
    pull_requests: [{ title: 'CANARY-pr' }],
    ...over,
  },
  workflow: { id: 3, name: 'CI', path: 'CANARY.yml' },
  repository: repository(),
  ...noise,
  ...body,
});

/** Un trabajo de un build. GitHub no dice en él si lo ha lanzado un desconocido. */
export const workflowJob = (run_id: number, over: object = {}, body: object = {}) => ({
  action: 'completed',
  workflow_job: {
    id: run++,
    run_id,
    run_attempt: 1,
    name: 'gitleaks',
    workflow_name: 'CANARY-workflow',
    head_branch: 'CANARY-rama',
    head_sha: 'c'.repeat(40),
    status: 'completed',
    conclusion: 'success',
    started_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
    html_url: 'https://github.com/CANARY-url',
    runner_name: 'CANARY-maquina',
    labels: ['CANARY-etiqueta'],
    steps: [{ name: 'CANARY-paso', conclusion: 'success' }],
    ...over,
  },
  repository: repository(),
  ...noise,
  ...body,
});

export const codeAlert = (action = 'created', body: object = {}) => ({
  action,
  alert: {
    number: 4,
    created_at: new Date().toISOString(),
    rule: { security_severity_level: 'high', description: 'CANARY-regla' },
    most_recent_instance: { location: { path: 'CANARY/archivo.ts' } },
  },
  repository: repository(),
  ...noise,
  ...body,
});

/** Una página con un proyecto que sigue ese repo. */
export const following = (
  slug: string,
  { display = {}, source = {}, project = {} }: Record<string, object> = {},
) => ({
  version: 1,
  page: { slug, displayName: 'Ada Demo', ownerLogin: 'ada', title: { es: 'Ciudad' } },
  visitors: { defaultMode: 'sim' },
  projects: [
    {
      id: 'tienda',
      name: 'Tienda',
      summary: { es: 'Una tienda.' },
      order: 0,
      preset: 'web-app',
      sources: [
        { connector: 'github', repoId: REPO, repoVisibility: 'public', display, ...source },
      ],
      ...project,
    },
  ],
});
export const ALL = { commitMessages: true, branches: true, authors: true, securityDetails: true };
