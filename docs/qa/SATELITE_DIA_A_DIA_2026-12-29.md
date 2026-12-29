# A4 · Análisis satelital en el día a día — 2026-12-29

## Qué se hizo
- **Parcela:**
  - la tarjeta «Análisis satelital» abre con «Último análisis», una lectura en una frase del último resultado;
  - la acción principal es **«Analizar: <operación>»**, con la primera operación que declara el proveedor; las demás quedan como secundarias («Solicitar: …»).
- **Lectura clara** (`lib/satellite-lectura.ts`). No interpreta más de lo que dice el proveedor:
  - sin analizar, en curso, fallido o cancelado nunca se presentan como favorables;
  - un ensayo o un resultado de un polígono anterior nunca se leen como «riesgo bajo»;
  - con Whisp se usa su propio indicador para cacao, `risk_pcrop`:
    - `low` se lee «El proveedor indica riesgo bajo… no prueba por sí solo la ausencia de deforestación ni es una conclusión»;
    - `high` se lee «revisar»;
    - `more_info_needed` se lee «no es un resultado favorable».
- **Lote:** nueva tarjeta «Análisis satelital de las parcelas del lote»:
  - un resumen (con resultado, en curso, sin evaluar), una fila por parcela de origen con su lectura y un enlace a la parcela;
  - el botón **«Analizar todas las parcelas del lote»**;
  - se actualiza sola mientras hay análisis en curso.
- **API:**
  - `GET` y `POST api/v1/organizations/:orgId/lots/:lotId/satellite[/analyses]` (OpenAPI: 364 rutas);
  - las parcelas salen del detalle del lote, así que se respeta el alcance de quien consulta;
  - el encargo en bloque llama al mismo encargo por parcela, con permisos (`satellite:request`, `plot:read_geometry`), proveedor, idempotencia (`operation_id` derivado por parcela) y auditoría;
  - una parcela sin geometría u otra imposible se informa sin detener las demás; las que ya están en curso no se duplican;
  - sin `satellite:request` responde 403; otra organización recibe 404.

## Pruebas ejecutadas (dirigidas)
| Prueba | Resultado |
|---|---|
| `test/lote-satelital.int-spec.ts` (nueva) | 3/3 |
| Junto con `satellite`, `satellite-autorizacion` y `a01-alcance-propio` | 77/77 |
| `lib/satellite-lectura.test.ts` (nueva) | 4/4 |
| Web vitest | 37/37 |
| E2E `lote-satelital` (nueva), `satelite-resultado-proveedor` y `lista-legal` | 13/13 |
| typecheck y lint | sin errores |

**Nota:** con el `.env` local (`SATELLITE_LIVE_CALLS` activo por el ensayo con Whisp), `satellite.int-spec` falla en su aserción «interruptor apagado». `npm run validate` vacía esos interruptores a propósito, y repetida igual que `validate` pasa 77/77. Es un efecto del entorno, no del código.

## Límites
- La E2E del lote simula el estado satelital en el navegador, porque el entorno E2E no tiene proveedor. El encargo real se prueba en integración con la fixture sintética.
- Ningún resultado es una conclusión: la decisión sigue siendo humana (D-07.6).

**Cierre (A5):** `npm run validate` APROBADA sobre `faba293` (API 1411, web 37, mcp 20, E2E 279), desplegado y demostrado. Ver `CIERRE_A2_A4_2026-12-29.md`.
