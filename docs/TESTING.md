# Testing y calidad

## Gates locales

```powershell
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:cov
pnpm test:e2e
pnpm test:integration
pnpm build
pnpm openapi:export
pnpm web:lint
pnpm web:test
pnpm web:build
```

Las pruebas unitarias cubren políticas, servicios y contratos futuros con
mocks sin red externa. Testcontainers valida MongoDB, Redis, GridFS y BullMQ
reales con contenedores desechables.

Floci se ejecuta separado del API. El smoke S3/SQS contra ese contenedor valida
el adapter compatible localmente, pero no equivale a una integración productiva
AWS ni prueba IAM, TLS o disponibilidad administrada.

## DevSecOps

GitHub Actions ejecuta calidad, integración, e2e, build, OpenAPI, Trivy,
Dependabot y ZAP. ZAP permanece report-only hasta revisar el primer artefacto y
clasificar falsos positivos. Los hallazgos de ZAP no bloquean el job, pero sí
lo bloquea la falta de reportes HTML o JSON: deben publicarse los cuatro
archivos de evidencia del frontend y de la API en `zap-reports`.

## Smoke de navegador

Secure CI ejecuta `pnpm test:browser` contra la demo desechable de Docker
Compose, antes de ZAP. Usa Chromium y verifica la creación de tickets,
comentarios públicos e internos, cambio de estado y recarga ante un conflicto.
No se sustituye la API por mocks.

`docker compose up --build --detach --wait` espera los healthchecks de la API,
el frontend, MongoDB y Redis. El worker tiene su propia imagen sin healthcheck
HTTP: Compose espera que esté en ejecución y la suite de integración verifica
su trabajo con Redis y MongoDB.

Para repetirlo en local, levanta un stack de prueba en
`http://127.0.0.1:3001` con un administrador ficticio (ver
[bootstrap de administrador](AUTHENTICATION.md#administrador-inicial)).
Define `SSD_BROWSER_ADMIN_EMAIL` y `SSD_BROWSER_ADMIN_PASSWORD` con esa cuenta,
y ejecuta:

```sh
pnpm exec playwright install chromium
pnpm test:browser
```

La prueba crea usuarios y tickets: usa una base desechable, nunca producción.
