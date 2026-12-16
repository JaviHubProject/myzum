/** Config mínima válida con datos FICTICIOS. */
export const validConfig = (title = 'Los proyectos de Ada') => ({
  version: 1,
  page: {
    slug: 'ada-demo',
    displayName: 'Ada Demo',
    ownerLogin: 'ada-demo',
    title: { es: title },
  },
  visitors: { defaultMode: 'safe' },
  projects: [
    {
      id: 'tienda',
      name: 'Tienda Ficticia',
      summary: { es: 'Una tienda de ejemplo.' },
      order: 0,
      preset: 'web-app',
      sources: [{ connector: 'manual' }],
    },
  ],
});
