# GitHub y CI/CD

El workflow [`Secure CI`](../.github/workflows/security.yml) ejecuta calidad,
tests, integración, e2e, build, OpenAPI, Trivy y ZAP. Dependabot mantiene
actualizaciones para dependencias, Actions y Docker.

## Actualizaciones de dependencias

- Los PR automáticos de **versión** (npm/pnpm, Actions y Docker) se abren
  contra `construction`. Se revisan de forma aislada y solo se promueven a
  `main` mediante otro PR con CI en verde.
- GitHub dirige las **actualizaciones de seguridad** a la rama predeterminada
  (`main`), incluso con `target-branch`. Pasan por las mismas comprobaciones.
- Los PR de dependencias no publican la demo. GitHub Pages se despliega
  exclusivamente desde `main`; verificar el workflow y el acceso público tras
  actualizar la acción de despliegue. Si falla la publicación tras promover
  una actualización, revertir el PR y volver a verificar Pages. No requiere
  cambios en AWS ni en el entorno DEV con Compose.

## Configuración manual requerida

GitHub debe configurar branch protection para `main` con:

- Pull request obligatorio.
- `Secure CI / Quality gates` obligatorio.
- `Secure CI / Real infrastructure integration` obligatorio.
- `Secure CI / DAST with OWASP ZAP` obligatorio después del triage inicial.
- Prohibición de push directo y conversaciones resueltas.

Estas reglas no pueden garantizarse desde archivos locales. La identidad de Git
también debe usar el correo que el propietario elija —idealmente un correo
`noreply` de GitHub— antes del siguiente commit público.
