/** Configuración de ejemplo con datos FICTICIOS (nunca datos reales de una cuenta). */
export const demoConfig = () => ({
  version: 1,
  page: {
    slug: 'ada-demo',
    displayName: 'Ada Demo',
    ownerLogin: 'ada-demo',
    title: { es: 'Los proyectos de Ada', en: "Ada's projects" },
  },
  visitors: { defaultMode: 'safe' },
  projects: [
    {
      id: 'tienda',
      name: 'Tienda Ficticia',
      summary: { es: 'Una tienda web de ejemplo.' },
      order: 0,
      preset: 'web-app',
      sources: [{ connector: 'github', repoId: 123456, repoVisibility: 'public' }],
    },
    {
      id: 'notas',
      name: 'Notas',
      summary: { es: 'App de notas de ejemplo.' },
      order: 1,
      preset: 'web-app',
      rooms: [{ id: 'front', kind: 'frontend', name: { es: 'Frontend' } }],
      agents: [{ id: 'lin', role: 'frontend', name: 'Lin', room: 'front' }],
      sources: [{ connector: 'manual' }],
    },
  ],
});
