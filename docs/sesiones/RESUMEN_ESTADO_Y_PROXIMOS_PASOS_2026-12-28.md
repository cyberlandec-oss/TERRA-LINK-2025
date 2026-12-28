# Terra Link — En qué estado queda la plataforma y próximos pasos (2026-12-28)

Este resumen se escribió para el propietario después de la auditoría integral, las correcciones, la diligencia debida de punta a punta y la decisión **D-58**. Se mantienen tres distinciones:
- DONE_LOCAL: funciona y está validado en la instalación local;
- piloto o producción;
- conformidad EUDR, que ninguna herramienta otorga.

## 1. Qué funciona hoy (comprobado en local)
- **Cadena completa.**
  - En la web, cada uno con su rol: productor y parcela con polígono → entrega y recepción → calidad → transformación → lote → riesgo → mitigación → expediente → comprador, embarque y reserva.
- **Diligencia debida aprobada y exportada.** Expediente DD-2026-00002 (DEMO Río Verde):
  - cumple los **16 de 16 requisitos**;
  - el responsable EUDR lo aprobó y descargó el paquete interno (`DD_PACKAGE`).
- **Análisis satelital real con Whisp.**
  - Una sola clave de plataforma sirve para todas las organizaciones y todos los análisis.
  - La parcela se analizó en unos 8 s y el resultado se guarda con su procedencia.
  - La suficiencia de la evidencia es una decisión humana con motivo.
- **Controles que no ceden.**
  - Lo no evaluado bloquea: sin satélite el expediente seguía BLOQUEADO.
  - Las aprobaciones las hacen personas distintas.
  - Los documentos con datos personales solo se muestran a quien tiene permiso.
  - El antivirus revisa cada archivo, todo queda auditado y todo es versionado.
- **Otros módulos.**
  - traspasos entre organizaciones;
  - acceso temporal de plataforma (elevación);
  - demos de autoservicio desde el CRM;
  - conector MCP para asistentes de IA;
  - app móvil (Expo) con captura offline.
- **Calidad.** Última validación completa **APROBADA** sobre `2e436a6`: API 1394/1394, web 27/27, mcp 20/20, E2E 260. El recorrido de la auditoría pasó por 1001 páginas sin caídas.

## 2. Qué se simplificó con D-58 (análisis de Koltiva, Satelligence y Sylva)
- **Sin «DDS aprobada» ni presentación en TRACES en la hoja de ruta actual.** Las plataformas más usadas tampoco lo ofrecen como promesa central, y la DDS la presenta el importador europeo, no la cooperativa ni la exportadora. El conector EUDR-IS ya construido queda guardado y desactivado.
- **El entregable es el paquete descargable** que el importador usa para presentar su DDS.
- **Legalidad como lista de verificación configurable** que revisa el propio cliente. La revisión legal externa ya no bloquea la operación.

## 3. Cómo quedan los pendientes anteriores
| Antes | Ahora |
| --- | --- |
| P1 Whisp con parcelas reales | **Resuelto en local:** proveedor seleccionado, clave de plataforma y análisis real de una parcela |
| P3 Revisión jurídica competente | **Ya no bloquea** (D-58): la legalidad pasa a lista configurable del cliente |
| P4 Canales GUIA y EUDR-IS | **Fuera de la hoja de ruta actual** (D-58): conector guardado |
| P0-022 Diligencia y paquete | **Demostrado de punta a punta** con configuración legal ficticia; falta hacerlo con el perfil configurable real |
| P0-028 Proveedor satelital | **Demostrado** con una parcela y la clave de plataforma |
| P8 Teléfono físico | Sigue pendiente |
| P6 Organización piloto | Sigue pendiente |
| P5 Objetivos RPO/RTO y p95 | Sigue pendiente; se necesita para producción |
| Producción (servidor, dominio, TLS, correo, respaldos) | Fuera de esta etapa, por decisión del propietario: todo es local |

## 4. Próximos pasos recomendados, en orden

**A. Producto (programación, en local)**
1. **Exportar el GeoJSON del lote** en el formato que pide el sistema de la UE, junto al paquete, para que el importador solo tenga que cargarlo.
2. **Perfil legal configurable por el cliente.** Hoy un perfil se publica solo por migración. Hace falta:
   - una pantalla para que la organización, o la plataforma, cree y publique su lista de verificación;
   - plantillas base para Ecuador, rotuladas «orientativas».
3. **Mensajes y textos alineados con D-58.** Quitar o ajustar referencias a TRACES, a la presentación oficial y a la revisión legal externa como requisito, en:
   - la web y la ayuda;
   - el sitio comercial y el CRM;
   - docs 13 y 18.
4. **Análisis satelital al alcance de la operación diaria.** Un botón «Analizar» en la parcela o el lote, análisis en bloque de las parcelas de un lote, y una vista clara del resultado y de sus límites.
5. Cerrar la entrega con **una sola `npm run validate`**, despliegue local y demostración, como siempre.

**B. Validaciones que dependen del propietario**
1. **Teléfono físico (P8):** instalar la app, capturar offline, sincronizar y resolver un conflicto.
2. **Organización piloto (P6):** una cooperativa o exportadora real con unas pocas parcelas y un lote, de punta a punta, con su lista legal configurada por ella.
3. **Importador de prueba:** que un comprador europeo reciba el paquete y el GeoJSON y confirme que le sirve para su DDS. Es la validación comercial más importante después de D-58.

**C. Antes de producción (más adelante)**
- Servidor, dominio, TLS, correo SMTP, respaldos y restauración probados, objetivos RPO/RTO y monitoreo.
- Revisar los términos de uso de Whisp para uso comercial, y su cuota.
- Condiciones de servicio y política de datos del cliente.

## 5. Qué no se debe decir de la plataforma
- No acredita conformidad EUDR ni «aprueba» una DDS.
- El paquete es una preparación interna para que el operador de la UE presente su declaración.
- Un riesgo «bajo» de Whisp, o un expediente READY, no prueba que no haya deforestación ni que el producto sea legal. Son insumos con límites declarados.
