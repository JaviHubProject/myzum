# local/

Carpeta ignorada por git (salvo este archivo). Aquí va la configuración real del dueño
de la instancia, por ejemplo `local/javier.myzum.yaml`. Los proyectos personales son
**datos de una cuenta**, nunca código del repositorio.

Para empezar, copia el ejemplo con datos ficticios, que documenta cada campo y sus
valores permitidos:

```bash
cp examples/demo.myzum.yaml local/<tu-nombre>.myzum.yaml
```

## Ver tu página en local

Solo la primera vez:

```bash
echo "DEV_SEED_TOKEN=$(openssl rand -hex 32)" > apps/worker/.dev.vars
pnpm --filter @myzum/worker db:migrate:local
```

Cada vez, en una terminal deja el Worker de desarrollo en marcha:

```bash
pnpm dev:worker
```

Y en otra, siembra todas tus configs y abre la URL que imprime:

```bash
pnpm seed
```

`pnpm seed` valida todos los `local/*.myzum.yaml` antes de enviar nada y solo habla con
`localhost` (ADR 0016). Puedes pasarle archivos concretos, con la ruta relativa a la raíz del repo:
`pnpm seed local/x.myzum.yaml`.
