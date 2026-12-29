# A2 · Lista de verificación legal propia (D-58 §3) — 2026-12-29

## Qué se hizo
- **Dónde:** pantalla «Perfil jurídico» de la organización (`/organizaciones/:id/perfil-juridico`), nueva sección «Lista de verificación legal de tu organización». No se agregó ninguna pestaña al menú.
- **Plantillas orientativas para Ecuador:**
  - `EC-CACAO-PARCELA` tiene 7 puntos: tenencia o derecho de uso, uso del suelo, ambiente si aplica, trabajo si hay personas no familiares, trabajo infantil, derechos de terceros si aplica y tributario si aplica.
  - `EC-MINIMA` tiene 3 puntos.
  - Ambas salen de las familias documentales de `contexto/CONTEXTO_FUNCIONAL_EUDR_ECUADOR_2026-10-22.md` §5.3.
  - Se presentan como «Las plantillas son orientativas» y aclaran que no son una lista obligatoria.
- **Borrador** (tabla nueva `legal_checklist_drafts`):
  - se crea desde una plantilla, desde una versión propia publicada o vacío;
  - se editan sus puntos: código, materia, a quién se dirige, cuándo aplica, evidencia y referencia;
  - la concurrencia se controla con `expected_revision`, no admite códigos repetidos y se puede descartar.
- **Publicación:**
  - escribe una versión **inmutable** `ORG-<organización>-<n>` en el catálogo de perfiles (append-only), con sus reglas;
  - pide alcance completo o parcial, materias pendientes y motivo, y opcionalmente la adopta en la misma transacción;
  - es idempotente por `operation_id` y queda auditada en `legal_checklist.publish`;
  - el estado es `CLIENT_REVIEWED`: es la revisión del propio cliente, no una revisión jurídica externa, y no acredita cumplimiento legal.
- **Efecto:**
  - la lista adoptada rige las evaluaciones legales nuevas por parcela y el requisito `LEGAL_PROFILE` del expediente;
  - el perfil de plataforma sigue siendo la referencia del catálogo de riesgo (`RISK_CATALOG_APPROVED`);
  - si se retira la lista, la legalidad vuelve al perfil de plataforma adoptado;
  - una organización sin lista propia genera el mismo contenido de expediente que antes, así que sus huellas no cambian.
- **Permisos:**
  - leer requiere `traceability:read_catalog`;
  - crear, editar, publicar y adoptar requiere `risk:approve_rules` (ORG_ADMIN);
  - una lista ajena no se ve (404), no se adopta (422) y no sirve de base para otra (422).
- **API:** `api/v1/organizations/:orgId/legal-checklists` con `templates`, la lista, crear, ver, editar, `publish` y `discard`. OpenAPI: 362 rutas.

## Pruebas ejecutadas (dirigidas)
| Prueba | Resultado |
|---|---|
| `test/lista-legal.int-spec.ts` (nueva, base real) | 5/5 |
| Suites legales existentes (`legal-profile`, `legal-profile-review`) junto con la nueva | 39/39 |
| `cadena-tecnica-completa`, `dd`, `dd-geo-panel`, `risk-catalog-link`, `risk-catalog-profile`, `risk-conclusion` | 49/49 |
| `src/dd/requirements.spec.ts` (4 casos nuevos de lista propia) | 58/58 |
| E2E `lista-legal.spec.ts` (nueva) y `revision-perfil.spec.ts` | 8/8 |
| Web vitest | 33/33 |
| typecheck y lint del repositorio | sin errores |

**Pendiente:** la validación completa única (`npm run validate`), el despliegue local y la demostración se hacen en el cierre A5, junto con A3 y A4.

## Límites
- Las plantillas son texto de partida y no verifican la vigencia ni la aplicabilidad de cada documento.
- Publicar no es una revisión jurídica externa y no acredita cumplimiento legal.

**Cierre (A5):** `npm run validate` APROBADA sobre `faba293` (API 1411, web 37, mcp 20, E2E 279), desplegado y demostrado. Ver `CIERRE_A2_A4_2026-12-29.md`.
