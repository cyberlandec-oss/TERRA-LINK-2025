# Evidencia D-57: validación completa y QA de correos, 2026-12-26

**Entorno:** contenedor de nube aislado. El propietario autorizó correr aquí la validación («si necesitas córrelo en la nube», 2026-12-26). No es su equipo. No se tocaron sus datos, usuarios ni claves.

## `npm run validate`

| SHA | Resultado | Detalle |
|---|---|---|
| `a736cb4` | **FALLIDA** | 1392/1393. Falla `lots.int-spec.ts` (cierres concurrentes): la prueba exigía que ganara una operación concreta en una carrera entre tres. E2E no se ejecutó. Registros: `validation-results/2026-12-26T05-43-52-733Z`. |
| `f4982b3` | **APROBADA** | Candidato nuevo: solo corrige esa prueba (reintento con la operación ganadora; 409 para la perdedora). Servicios, analizador ráster, typecheck, lint, build, OpenAPI, API **1393/1393**, web 27/27, mcp 20/20, E2E **257** aprobadas (9 omitidas por diseño). Registros: `validation-results/2026-12-26T06-05-54-638Z`. |

**Diferencia de entorno, solo en este contenedor:**
- La red no alcanza `deb.debian.org`, de donde las imágenes `plot-import-reader` y `raster-analyzer` instalan GDAL.
- Para construirlas se etiquetó localmente `ubuntu:24.04` como `debian:bookworm-slim`, porque los repositorios de Ubuntu sí están permitidos.
- Los Dockerfiles del repositorio no cambiaron. Las imágenes resultantes usan GDAL de Ubuntu 24.04 en vez de Debian 12.
- Las pruebas del lector (17/17) y del analizador pasaron con ellas.
- En el equipo del propietario se construyen con Debian, como siempre.

## QA local de todos los correos del CRM

Repositorio del sitio y CRM, `main` `2b2f493`, script `apps/crm/scripts/qa-correos.ts`.

- *Servicios:* sitio 3001, CRM 3002, API de Terra Link 4000 y web de Terra Link 3000.
- *Correo:* todo el envío fue por SMTP a Mailpit, un buzón local. Ningún correo salió a internet.
- *Resultado:* **58/58** comprobaciones de flujo, **64/64** correos revisados sin problemas y **47/47** plantillas cubiertas.
- *En Terra Link:* el enlace de acceso de T0 abre la página para crear la contraseña, y la demo de autoservicio se otorgó (A) y se extendió 2 días desde el correo T3.
- *Detalle:* `docs/marketing/evidencia/QA-CORREOS-LOCAL-2026-12-26.md` del repositorio del sitio.

## Pendiente
- Servidor de correo real (SMTP, SPF/DKIM): el propietario lo deja para el final.
- Revisión legal de `/condiciones-demo` (borrador) y revisión de Marketing de las plantillas, aprobadas para la etapa local.
- E4: VPS de demos.
