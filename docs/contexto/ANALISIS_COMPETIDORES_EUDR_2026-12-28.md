# Análisis de plataformas EUDR comparables: Koltiva, Satelligence y Sylva (2026-12-28)

**Origen.** Pedido del propietario el 2026-12-28: analizar una a una Koltiva, Satelligence y Sylva (ITC) para «analizar mejor la situación y no complicarnos mucho». El propietario observó que ninguna presenta ante TRACES ni dice tener una «DDS aprobada», y que Terra Link tampoco debería necesitarlo. Se registra **tal como se entregó en la sesión**.

**Limitación de la fuente.** Las tres páginas indicadas no se pudieron abrir desde la sesión: la red del entorno no permite esos sitios.
- https://www.koltiva.com/es/eudrcompliance
- https://satelligence.com/home/eudr-due-diligence-solutions/
- https://sylva.intracen.org/

El análisis sale de un buscador web, que da fragmentos de las páginas de los proveedores y de terceros, **no** del texto completo. Antes de usarlo comercialmente conviene leer las páginas completas.

## Punto de partida: la «DDS aprobada» no existe
En el sistema de la UE (TRACES / EUDR-IS) la empresa **presenta** su declaración y recibe un **número de referencia**; nadie la «aprueba». La presenta el **operador** que pone el producto en el mercado europeo (normalmente el importador) o su representante, no la cooperativa de Ecuador. SGS: el sistema de la UE no hace la diligencia debida; la empresa debe llegar a TRACES con el análisis ya hecho.

## 1. Koltiva (KoltiTrace)
- Ofrece mapeo de parcelas por GPS o polígono, un panel de cumplimiento EUDR e informes preparados para auditoría.
- Uno de sus artículos menciona «ejecución DDS/TRACES» dentro de su flujo. No se encontró documentación que confirme una conexión directa con TRACES.
- No habla de DDS aprobada ni garantiza el cumplimiento.
- **Para Terra Link:** es el competidor más parecido. Trabaja para grandes compradores y cadenas completas.

## 2. Satelligence
- Es sobre todo **monitoreo satelital** de deforestación sobre las parcelas que entregan las organizaciones de productores.
- Fairtrade la cita como un insumo de riesgo dentro de otras herramientas.
- No se encontró que presente declaraciones en TRACES. Eso lo hacen otros proveedores, como Source Intelligence o TrusTrace.
- **Para Terra Link:** cumple el mismo papel que el análisis con Whisp ya integrado. No es una plataforma de trazabilidad.

## 3. Sylva (ITC)
- El buscador no encontró nada con ese nombre. No se describe para no inventar.
- Lo encontrado del ITC y la FAO, gratis:
  - la app de captura Open Foris Ground;
  - **Whisp**, el mismo motor que usa Terra Link;
  - un portal para que los compradores encuentren productores verificados (Deforestation-Free Trade Gateway).
- El IISD advierte que estas herramientas ayudan a recolectar datos y filtrar riesgo, pero no reemplazan la responsabilidad de la empresa.
- **Para Terra Link:** las gratuitas resuelven la geolocalización y el filtro satelital, no la trazabilidad lote a lote ni el expediente. Ahí está el valor de Terra Link.

## Recomendación entregada
1. **Dar por cerrada** la meta de «DDS aprobada» y sacar la presentación en TRACES de la hoja de ruta. Queda solo como integración futura para clientes importadores.
2. **Definir el producto así:** trazabilidad del lote, parcelas georreferenciadas, análisis satelital con Whisp, riesgo, legalidad como lista de verificación, y un **paquete descargable para que el importador presente su DDS**. Ya funciona: expediente DD-2026-00002, aprobado y exportado el 2026-12-28.
3. **Simplificar la legalidad:** que el perfil sea una lista de verificación configurable que revisa el propio cliente, en vez de esperar una revisión legal externa para operar. La aclaración «no acredita cumplimiento» se mantiene.
4. **Siguiente paso concreto:** comprobar que el paquete exportado incluya los datos y el formato de geolocalización (GeoJSON) que pide el sistema de la UE, para que el importador solo tenga que cargarlo.

El propietario aceptó registrarlo («si registra en la documentación este análisis como está»). La decisión resultante es **D-58** en `docs/22_DECISIONES_Y_PENDIENTES.md`.

## Comprobación posterior en el repositorio (2026-12-28)
- El paquete DD (`terra-link-dd-package` 0.2.0) **ya incluye** la geometría de cada parcela (coordenadas, huella y versión). **No** incluye un archivo GeoJSON aparte listo para cargar en el sistema de la UE.
- El repositorio **ya tiene** un conector con EUDR-IS/TRACES (P1-007: `apps/api/src/eudr-is/`, con envío, consulta y conciliación de la DDS, y la pantalla `eudr-is`). Nunca se usó contra el sistema real. Con D-58 queda **desactivado y fuera de la hoja de ruta actual**: se conserva para un cliente importador futuro.

## Fuentes
- [Koltiva – EUDR compliance](https://www.koltiva.com/eudrcompliance)
- [Koltiva – artículo sobre evidencia y DDS/TRACES en cacao](https://www.koltiva.com/post/how-cocoa-companies-can-operationalize-supplier-evidence-geospatial-assessment-production-traceabi)
- [SGS – Guía práctica de TRACES y DDS](https://www.sgs.com/en-co/news/2026/07/a-practical-guide-to-traces-and-dds-for-eudr-companies)
- [Fairtrade – árbol de decisión de herramientas EUDR](https://www.fairtrade.net/content/dam/fairtrade/global/fairthrive/EUDR%20Decision%20tree%20software%20tool.pdf)
- [Confectionery News – satélites y deforestación (Satelligence)](https://www.confectionerynews.com/Article/2023/11/15/technology-against-deforestation-cleaning-up-supply-chains-with-satellites-maps-and-data/)
- [Source Intelligence – solución EUDR](https://natlawreview.com/press-releases/eudr-solution-source-intelligence-simplifies-deforestation-due-diligence)
- [TrusTrace – EUDR](https://trustrace.com/solutions/deforestation-compliance-eudr)
- [eTrade for all – herramientas ITC/FAO](https://etradeforall.org/es/node/14030)
- [FAO – Whisp](https://www.fao.org/fileadmin/user_upload/faoweb/NFM/WhispOverview.pdf)
- [IISD – Pequeños productores y la EUDR](https://www.iisd.org/publications/report/smallholders-european-union-deforestation-regulation)
- [TechnoServe – TerraTrac](https://technoserve.org/tns-labs/terratrac-eudr-compliance)
