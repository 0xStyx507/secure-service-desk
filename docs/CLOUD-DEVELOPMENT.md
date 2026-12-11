# Desarrollo cloud compatible con AWS

El runtime principal sigue usando MongoDB como fuente de verdad, Redis/BullMQ
como infraestructura interna y GridFS para adjuntos. La adaptación cloud es
opcional y se mantiene detrás de ports/adapters.

## Modelo de entornos

```text
DEV local  -> AWS SDK v3 -> Floci externo en Docker
PROD       -> AWS SDK v3 -> AWS real (futuro, no validado)
Runtime    -> MongoDB + Redis + BullMQ + GridFS
```

Los adapters están en `src/infrastructure/cloud/` y se configuran mediante
`AWS_ENDPOINT_URL`, bucket/cola y credenciales del entorno. En desarrollo,
`AWS_ENDPOINT_URL=http://localhost:4566` hace que el código consulte el Floci
externo. Las credenciales `test` solo son válidas para laboratorio local.

## Floci

Floci no es un módulo NestJS ni un servicio de negocio; se levanta por separado:

```powershell
docker compose -f compose.yml -f compose.floci.yml --profile floci up -d floci
```

El perfil no reemplaza MongoDB, Redis, BullMQ ni GridFS. Sirve para smoke tests
de la adaptación S3/SQS y no demuestra IAM, TLS o paridad completa con AWS
administrado.

## Validación y límites

- Unit tests de adapters con `jest.spyOn`, sin red externa.
- Smoke S3/SQS contra Floci con recursos temporales.
- No hay migración automática de adjuntos, eventos o secretos.
- AWS real, permisos IAM, TLS, rotación y rollback en un entorno cloud siguen pendientes.

## Laboratorio CloudOps: despliegue fallido y rollback

Desde la raíz del repo, con Bash, Docker y Compose v2.24.4 o posterior,
`openssl`, `jq` y GNU `timeout`:

```bash
bash labs/floci-rollback/run.sh
```

También se ejecuta en el workflow **CloudOps Lab**. La prueba:

1. Construye dos imágenes de la API a partir del mismo código. La candidata tiene
   una etiqueta de imagen diferenciadora y un `PORT` deliberadamente inválido.
2. Verifica liveness, readiness real de MongoDB y Redis, y una línea de log
   correlacionada por ID de petición. La candidata debe fallar al arrancar y
   registrar el error esperado.
3. Restaura la imagen sana por su ID local exacto (`sha256`), verifica salud y log
   de nuevo y comprueba que MongoDB, Redis y Floci siguen siendo los mismos
   contenedores.
4. Escribe y relee en CloudWatch Logs de Floci tres marcadores sintéticos:
   baseline listo, fallo de candidata y recuperación. No exporta logs de
   aplicación ni credenciales a Floci.

La red de ejecución es interna, sin puertos publicados ni socket Docker
montado. El laboratorio usa credenciales ficticias y el endpoint local de
Floci; las descargas de imágenes/dependencias del build sí requieren Internet.
Cada ejecución elimina exclusivamente sus propios contenedores, volúmenes
y etiquetas. No necesita el `.env` del proyecto.

**Alcance:** rollback de imagen/configuración en Docker Compose y evidencia de
eventos en el servicio emulado. No demuestra rollback de migraciones,
persistencia de datos de negocio, ECS/EKS, IAM, TLS, CloudWatch de producción ni
un despliegue sobre AWS real.
