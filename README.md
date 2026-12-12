# Secure Service Desk API

Secure Service Desk es una API de service desk para portafolio construida con
TypeScript estricto, NestJS, MongoDB/Mongoose, GridFS, Redis, BullMQ y React/Vite.
El CRUD Express original permanece en `legacy/` como historial de migracion.

[Abrir la demo pública](https://0xstyx507.github.io/secure-service-desk/). Usa
datos ficticios y muestra un inicio de sesión simulado sin credenciales.
Tickets, comentarios y estados se conservan en el mismo navegador. Para
borrar los cambios, cierra la sesión y selecciona **Restablecer demo**.

## Arquitectura rapida

```text
Browser -> Nginx/frontend -> NestJS API -> MongoDB + GridFS
                                      -> Redis/BullMQ -> workers PDF/notificaciones
```

MongoDB es la fuente de verdad. Redis es reconstruible. API y worker son
procesos separados. Floci y AWS SDK son integraciones cloud opcionales y no
forman parte del runtime productivo por defecto.

## Capacidades

- JWT RS256, refresh HttpOnly, CSRF, MFA TOTP y step-up.
- RBAC `ADMIN`, `SUPPORT`, `USER` y autorizacion por recurso.
- Tickets, comentarios, watchers, workflow, paginacion, filtros y cache.
- Adjuntos JPEG/PNG en GridFS con validacion de formato y limites.
- Auditoria critica, logs estructurados, outbox, notificaciones y PDF.
- BullMQ, reintentos, dead letters y recovery administrativo.
- MCP con consultas directas y mutaciones `prepare -> confirm/cancel`.
- OpenAPI, frontend demo, Docker, Trivy, Dependabot y OWASP ZAP report-only.

## Inicio rapido

Para la demo necesitas Docker con el plugin Compose (`docker compose`).
En Linux (incluido CachyOS) puedes usar Docker Engine; no necesitas Docker Desktop.
Node.js 22 y pnpm 11.8.0 son para ejecutar las verificaciones desde el host,
no para arrancar el stack con Compose.

Desde la raíz del repo, crea `.env` solo si todavía no existe:

**Linux (Bash o Fish)**

```sh
test -f .env || cp .env.example .env
```

**Windows (PowerShell)**

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Completa `JWT_PRIVATE_KEY_BASE64` y `JWT_PUBLIC_KEY_BASE64` con las claves
locales de 3072 bits siguiendo la [guía de autenticación](docs/AUTHENTICATION.md#crear-las-claves-rs256).
En Linux, los dos comandos de OpenSSL de esa guía también funcionan; usa
`openssl base64 -A -in private.pem` y `openssl base64 -A -in public.pem`
en vez de las líneas de PowerShell para convertirlas. Genera un valor aparte
para `MFA_ENCRYPTION_KEY_BASE64` con `openssl rand -base64 32`.
No subas estas claves ni `.env` a Git.

Después, el arranque es igual en ambos sistemas:

```sh
docker compose --env-file .env up --build -d
docker compose --env-file .env ps
```

URLs:

- Demo: `http://localhost:3001`
- Swagger: `http://localhost:3001/api/docs`
- Liveness: `http://localhost:3001/api/health/live`
- Readiness: `http://localhost:3001/api/health/ready`

El navegador solo conoce `/api`; Nginx hace reverse proxy. El access token vive
en memoria y el refresh token permanece en cookie HttpOnly.

## Validacion

```sh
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

Las pruebas de integracion usan contenedores desechables para MongoDB, Redis,
GridFS y BullMQ. No ejecutan operaciones destructivas sobre la persistencia
del usuario.

## Seguridad y limites

La autenticacion, autorizacion y reglas de negocio viven en el backend. No se
usa Keycloak, RapidAPI ni otra API SaaS funcional. `CONTENT_VALIDATED` significa
validacion de formato, no antivirus/CDR. El MVP es monoinquilino.

ZAP, Trivy y Dependabot forman parte del pipeline. ZAP permanece report-only
hasta revisar el primer artefacto. El [smoke local con Floci](docs/CLOUD-DEVELOPMENT.md#validación-y-límites)
cubre S3/SQS. El [laboratorio CloudOps](labs/floci-rollback/run.sh) practica un
despliegue fallido y rollback en Compose con evidencia en CloudWatch Logs
emulado. Ninguno equivale a un despliegue o a una validación de IAM/TLS en AWS real.

## Documentacion

- [Arquitectura actual](docs/ARCHITECTURE.md)
- [Seguridad](docs/SECURITY.md)
- [Autenticacion y sesiones](docs/AUTHENTICATION.md)
- [MCP](docs/MCP.md)
- [Testing y calidad](docs/TESTING.md)
- [Desarrollo cloud](docs/CLOUD-DEVELOPMENT.md)
- [Despliegue](docs/DEPLOYMENT.md)
- [Contrato API/OpenAPI](docs/API.md)
- [Decisiones](docs/DECISIONS.md)
- [Indice de implementacion](docs/IMPLEMENTATION-LOG.md)
- [Demo UI](docs/DEMO-UI.md)
- [Historial documental](docs/history/README.md)

## Persistencia y secretos

No se guardan `.env` reales, claves privadas ni tokens. MongoDB conserva la
persistencia entre reinicios de Compose; Redis puede reconstruirse y no
reemplaza a MongoDB. El rollback de codigo no requiere borrar colecciones.
