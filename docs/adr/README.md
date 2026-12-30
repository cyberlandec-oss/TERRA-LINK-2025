# Registro de decisiones de arquitectura

Los ADR de este paquete empiezan PROPUESTOS. No son decisiones aceptadas del repositorio ni autorización para migrar. Resolver con evidencia y conservar superseded/history cuando cambie una decisión.

| ADR | Tema | Estado |
| --- | --- | --- |
| [0001](0001-stack-y-repositorio.md) | Stack y layout frente a fuentes históricas | ADOPTADO PARA DESARROLLO (ratificación pendiente) |
| [0002](0002-tenancy-y-comparticion.md) | Tenancy, integridad y grants | PROPUESTO |
| [0003](0003-eventos-y-stock.md) | Eventos, ledger y correcciones | PROPUESTO |
| [0004](0004-preparacion-y-dds.md) | Readiness, paquete y presentación oficial | PROPUESTO |
| [0005](0005-autenticacion.md) | Autenticación inicial y paso a OIDC | PROPUESTO |
| [0006](0006-movil-offline.md) | Móvil de campo y captura offline (P0-023) | PROPUESTO |
| [0007](0007-multilenguaje.md) | Extensión multilenguaje, con el español primero (P1-015) | PROPUESTO |
| [0008](0008-sso-identidad-federada.md) | Inicio de sesión federado (P1-015) | PROPUESTO — bloqueado por decisión de negocio |
| [0009](0009-consumo-limites-y-coste.md) | Consumo, límites y coste (P1-015) | PARCIALMENTE ADOPTADO — límites sí, coste abierto |
| [0010](0010-demo-autoservicio.md) | Demo de autoservicio de 3 a 5 días provisionada desde el CRM (D-57) | PROPUESTA — pendiente del propietario |
| [0011](0011-campo-offline-web.md) | Campo offline PWA, cierre exclusivamente web (numerado 0010 en su rama original) | ACEPTADA — DONE_LOCAL en 742b0da (rama `feat/campo-offline-jornada`); **reintegrada en la línea actual el 2026-12-28 (D-59)** |

Para nueva decisión usar [plantilla ADR](../templates/ADR.md). Registrar alcance, alternativas, motivo, impactos, evidencia, responsable, aceptación y pruebas. Decisión de framework no cambia por preferencia del agente; cambio requiere caso concreto y transición revisada.
