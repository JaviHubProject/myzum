import { describe, expect, it } from 'vitest';
import { httpsUrl, pageConfig, pageLinks } from '../src/index.ts';
import { demoConfig } from './fixtures.ts';

describe('enlaces externos (ADR 0026)', () => {
  it.each([
    'https://github.com/ada/tienda',
    'https://tienda.example',
    'https://tienda.example/?a=1&b=%20#arriba',
    'https://sub.dominio.co.uk:8443/x',
    'https://xn--maana-pta.example/',
  ])('admite %s', (url) => expect(httpsUrl.safeParse(url).success).toBe(true));

  it.each([
    'http://tienda.example',
    'HTTPS://tienda.example',
    '//tienda.example',
    'https://',
    'https://localhost',
    'https://127.0.0.1/',
    'https://ada:clave@tienda.example/',
    'https://github.com@evil.example/',
    'https://mañana.example/',
    'https://tienda.example/<script>',
    'https://tienda.example/"onclick="x',
    "https://tienda.example/'x",
    'https://tienda.example\\@evil.example',
    'https://tienda.example/a b',
    'https://tienda.example/\u202Egpj.exe',
    ' https://tienda.example',
    'https://tienda.example\n',
    'java' + 'script:alert(1)',
    'data:text/html,x',
    `https://tienda.example/${'a'.repeat(300)}`,
  ])('rechaza %j', (url) => expect(httpsUrl.safeParse(url).success).toBe(false));

  it('uno por tipo, de tipos conocidos y sin texto propio', () => {
    const url = 'https://github.com/ada';
    expect(pageLinks.safeParse([{ kind: 'github', url }]).success).toBe(true);
    const twice = [
      { kind: 'github', url },
      { kind: 'github', url },
    ];
    expect(pageLinks.safeParse(twice).success).toBe(false);
    expect(pageLinks.safeParse([{ kind: 'banco', url }]).success).toBe(false);
    expect(pageLinks.safeParse([{ kind: 'github', url, text: 'Mi banco' }]).success).toBe(false);
  });

  it.each([
    ['github', 'https://github-login.evil.example/ada'],
    ['github', 'https://github.com.evil.example/ada'],
    ['github', 'https://gist.github.com/ada'],
    ['gitlab', 'https://evil.example/gitlab.com/'],
    ['linkedin', 'https://linkedin.com.evil.example/in/ada'],
    ['linkedin', 'https://notlinkedin.com/in/ada'],
  ])('un enlace de %s no puede llevar a %s', (kind, url) => {
    expect(pageLinks.safeParse([{ kind, url }]).success).toBe(false);
  });

  it.each([
    ['linkedin', 'https://www.linkedin.com/in/ada'],
    ['linkedin', 'https://es.linkedin.com/in/ada'],
    ['gitlab', 'https://gitlab.com/ada'],
    ['blog', 'https://ada.example'],
  ])('un enlace de %s sí puede llevar a %s', (kind, url) => {
    expect(pageLinks.safeParse([{ kind, url }]).success).toBe(true);
  });

  it('son opcionales: una config de antes sigue valiendo', () => {
    expect(pageConfig.safeParse(demoConfig()).success).toBe(true);
  });
});
