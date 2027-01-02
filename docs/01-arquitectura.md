# BigSchool-TFM — Decisiones de Arquitectura

**Fecha inicio**: 2026-06-06

Este documento registra las decisiones de arquitectura (ADR ligero) tomadas durante el proyecto.

---

## ADR-001: Monorepo

**Fecha**: 2026-06-06
**Estado**: Aceptado

**Contexto**: El proyecto tiene múltiples módulos (backend, frontend, mobile, MCP, RAG, infra).

**Decisión**: Usar un único repositorio con carpetas por módulo.

**Consecuencias**:
- (+) Más fácil de entregar como TFM
- (+) Docker Compose unificado
- (+) Coherencia de versiones
- (-) Repo más grande
- (-) CI/CD más complejo (si se añade)

---

## ADR-002: RAG Service como microservicio Python separado

**Fecha**: 2026-06-06
**Estado**: Aceptado

**Contexto**: Necesitamos integrar LLM con RAG. Las opciones eran: integrar en .NET (Semantic Kernel), servicio separado en Python (LangChain), o servicio separado en .NET.

**Decisión**: Servicio separado en Python con FastAPI + LangChain.

**Consecuencias**:
- (+) Ecosistema de IA más maduro en Python
- (+) Demuestra microservicios heterogéneos
- (+) Más documentación y ejemplos disponibles
- (-) Otro lenguaje en el proyecto
- (-) HTTP extra entre backend y RAG

---

## ADR-003: Qdrant como Vector Store

**Fecha**: 2026-06-06
**Estado**: Aceptado

**Contexto**: MySQL no soporta vectores nativos. Necesitamos un store para embeddings.

**Decisión**: Qdrant (se dockeriza fácil, API REST, ligero).

**Alternativas descartadas**:
- pgvector (requeriría cambiar a PostgreSQL)
- ChromaDB (más orientado a Python, menos robusto en producción)

---

## ADR-004: Vitest + Playwright para Frontend Web

**Fecha**: 2026-06-06
**Estado**: Aceptado

**Contexto**: Necesitamos framework de testing para Next.js.

**Decisión**: Vitest para tests unitarios/componentes, Playwright para E2E.

**Motivo**: Mayor comodidad del desarrollador con Vitest vs Jest.

---

## ADR-005: Azure OpenAI (GPT-4o-mini) como proveedor LLM

**Fecha**: 2026-06-06
**Estado**: Aceptado

**Contexto**: Necesitamos un proveedor de LLM para el módulo conversacional y embeddings. Presupuesto disponible: ~50€/mes en Azure.

**Decisión**: Azure OpenAI con modelo GPT-4o-mini para chat y ada-002 para embeddings. Rate limit implementado en el RAG service.

**Motivo**: 
- Acceso disponible con crédito personal
- GPT-4o-mini es suficiente para demo y mucho más económico
- 50€/mes cubre sobradamente desarrollo + evaluación del profesor
- Rate limit protege contra consumo accidental

**Alternativas descartadas**:
- OpenAI directo (sin ventaja, mismo coste)
- Ollama local (limitado en calidad)

---

## ADR-006: Soporte multimoneda con moneda base por usuario

**Fecha**: 2026-06-17
**Estado**: Aceptado

**Contexto**: El modelo inicial era monomoneda implícita: las transacciones no tenían moneda y las inversiones no contemplaban conversión. En el BC de Inversiones (Plan 3) las empresas cotizan en distintas monedas y cada valoración es un punto temporal con su propio tipo de cambio. Sin un modelo multimoneda, `Transaction` nacería monomoneda y habría que rehacerlo.

**Decisión**: Introducir soporte multimoneda transversal desde el Plan 2 (BC Finanzas Personales):

- **Moneda base por usuario** (`Users.BaseCurrency`, EUR por defecto). Balances y carteras se consolidan en ella.
- **Value Objects de dominio reutilizables**: `Currency` (enum), `Money` (importe + moneda) y `MoneyConversion` (snapshot: original + tipo + convertido + fecha).
- **Conversión por snapshot** en el momento del registro: se persiste el importe original, su moneda, el tipo aplicado, el importe convertido a base y la fecha del tipo. El balance histórico no cambia aunque cambien los tipos.
- **Tipos de cambio vía API externa** (Frankfurter/ECB) encapsulada en un anti-corruption layer (`ExchangeRateApiClient`), con tabla cache `ExchangeRates`: EF posee el esquema, el cliente lee/escribe con Dapper (UPSERT) desacoplado del `UnitOfWork` de negocio. El dominio recibe el tipo ya resuelto y **no realiza llamadas externas**.

**Consecuencias**:
- (+) `Transaction`, `Holding` y `Valuation` comparten el mismo modelo `Money`/`MoneyConversion`.
- (+) Balances y valoraciones consolidados en la moneda base del usuario; auditables.
- (+) Determinismo y resiliencia: el cache permite seeds reproducibles y operar sin red.
- (+) Dominio puro (sin dependencias HTTP); la llamada externa vive en Application/Infrastructure.
- (-) Más columnas por fila (snapshot) y una tabla/servicio adicionales.
- (-) Dependencia de una API externa de tipos (mitigada por el cache y un fallback).

**Alternativas descartadas**:
- Guardar solo el importe convertido a base (pierde el importe/moneda original).
- Conversión on-the-fly en queries (el balance histórico cambiaría al cambiar los tipos).
- Moneda base global única (no permite usuarios con bases distintas).
- Tipos introducidos manualmente por el usuario (carga al usuario, menos realista).

**Referencia**: `docs/superpowers/specs/2026-06-17-backend-finanzas-multicurrency-design.md`

---

## ADR-007: BC Inversiones — value investing multimoneda (Plan 3B)

**Fecha**: 2026-06-21
**Estado**: Aceptado

**Contexto**: El BC Inversiones necesita modelar una cartera por usuario con posiciones en empresas que cotizan en distintas monedas, soporte para ventas FIFO (obligatorio IRPF) y cálculo de performance realizada/no realizada en la moneda base del usuario.

**Decisión**: Tres entidades en un único agregado jerárquico de tres niveles:

- **`Portfolio` (AR por-usuario)** → **`Holding` (lote de compra)** → **`Disposal` (venta)**.
- **Catálogo global** (`Company`/`Valuation`) separado del agregado por-usuario: `Valuation.Price` es `Money` en moneda de la empresa; la conversión a base de usuario se realiza en las queries (no se snapshotea en el catálogo).
- **Modelo de compra**: `AddHolding` registra un nuevo lote siempre (recompra ≠ promedio); `AvgBuyPrice` es un `MoneyConversion` snapshot congelado a `BuyDate`.
- **Venta FIFO obligatoria** a nivel `(Portfolio, Company)`: `SellShares` ordena lotes por `BuyDate asc, IdHolding asc` y genera un `Disposal` por lote tocado. Motivo: obligación legal IRPF en España (criterio FIFO para cálculo de plusvalías).
- **`SellPrice` como `MoneyConversion` snapshot** congelado a `SellDate`: igual que `AvgBuyPrice`, garantiza que el cálculo de `RealizedPnL` por disposal sea inmutable e independiente de variaciones posteriores de tipos.
- **`RealizedPnL` persistido en `Portfolio`**: columna acumulada actualizada por el agregado en cada `SellShares` y revertida en `DeleteHolding`. Evita recalcular desde `Disposals` en tiempo de query; es el valor canónico.
- **Hijas/nietas accedidas solo a través del AR**: sin `InternalsVisibleTo`; `Holding.Create` y `Disposal.Create` son `internal`; los tests del agregado usan únicamente la API pública de `Portfolio`. Consecuencia: el AR debe cargar `Holdings` + `Disposals` en el mismo query (`GetByIdWithHoldingsAsync`).
- **Performance consolidada en base** mediante query Dapper con fallback de tipo (`HOLDING_VALUATION` fragment): última valoración de la empresa convertida al tipo cuya fecha ≤ fecha de valoración.

**Consecuencias**:
- (+) Invariantes FIFO y de realizado garantizados por el AR; imposible crear `Disposal` fuera del flujo `SellShares`.
- (+) `RealizedPnL` siempre consistente; sin posibilidad de inconsistencia entre columna y suma de disposals.
- (+) Sin `InternalsVisibleTo` — tests del agregado son verdaderamente de caja negra.
- (+) Snapshot multimoneda: ni el `AvgBuyPrice` ni el `SellPrice` cambian si cambian los tipos de cambio históricos.
- (-) El AR debe cargar todos los `Holdings` + `Disposals` activos para ejecutar FIFO — aceptable para colecciones pequeñas por usuario.
- (-) Bug de Pomelo MySQL con shared owned-entity instances en batch INSERT (workaround: `Money.Create` fresco por disposal en el loop FIFO).

**Alternativas descartadas**:
- FIFO calculado en query (sin persistir `RealizedPnL`): recalcular en tiempo real complica las queries y rompe el modelo de snapshot.
- `Holding` como AR independiente (sin `Portfolio` como padre): pierde el control de invariantes FIFO y la consolidación del realizado.
- Promediar precio en recompra (PEPS promediado): no es el criterio IRPF obligatorio en España.

---

## ADR-008: Reenfoque a MVP — IA mínima externa, RAG/MCP/Mobile a futuro

**Fecha**: 2026-06-23
**Estado**: Aceptado

**Contexto**: Tres factores obligan a revisar el alcance:
1. **Blocker de Azure**: la suscripción disponible no permite crear recursos de IA (Azure OpenAI), por lo que el RAG tal como estaba diseñado (embeddings + LLM en Azure) no es ejecutable ahora.
2. **Revisión de arquitectura del MCP**: el MCP se concibió como widget para ChatGPT (de ahí el TypeScript separado). En la práctica aporta más valor como **MCP integrado** consumible por un LLM de pago (Claude u otro), con una capa de IA por detrás (Azure para indexar/buscar en el RAG; un modelo económico tipo GPT-4o para tareas auxiliares).
3. **Necesidad de un MVP**: con el Backend ya implementado (Finanzas + Inversiones) es posible entregar valor construyendo ya el Frontend-Web, sin bloquearse por la IA.

**Decisión**: Reorientar la entrega del TFM a un **MVP** y reclasificar el resto como **trabajo futuro**.

- **MVP (entrega)**: Backend API (completo) + **Frontend-Web**. El frontend incluye una **zona de chat y subida de documentos**; el chat pasa por el **Backend API** hacia un **LLM de pago externo** (Claude / GPT-4o), **no Azure**. La subida de documentos queda como alimentador del futuro indexer.
- **Trabajo futuro**:
  - **RAG completo**: Indexer en Python + Qdrant + LLM de Azure para embeddings/indexación, cuando se habilite el acceso.
  - **MCP en Python** (se abandona el TypeScript): herramienta de **flujos de análisis** — *screener* (filtrar empresas), *criterios* (revisión a fondo de una empresa) y *revisión de cartera*.
  - **Mobile** (React Native, solo lectura).

**Consecuencias**:
- (+) Entrega desbloqueada: el MVP no depende de Azure ni del servicio Python.
- (+) La IA sigue presente en la entrega (chat vía LLM de pago) → cubre "aplicaciones potenciadas por IA" sin Azure.
- (+) El RAG/MCP/Mobile quedan documentados como roadmap coherente, no eliminados.
- (+) La subida de documentos por el Backend deja el "enganche" listo para el indexer futuro.
- (-) El RAG vectorial (Qdrant + embeddings) no se demuestra en la entrega; queda como diseño.
- (-) Reescritura pendiente del módulo MCP (TypeScript → Python) cuando se aborde.

**Notas**:
- El detalle de la pieza **Frontend-Web** se tratará en una conversación de diseño aparte (no incluida en este reenfoque preliminar).
- Afecta a `README.md`, `docs/00-vision.md` y `docs/02-backend-design.md` (sección IA/RAG reclasificada).

---

## ADR-009: Almacén de ficheros sobre Azure Blob, con Azurite en local

**Fecha**: 2026-12-31
**Estado**: Aceptado

**Contexto**: Importar y exportar transacciones (`docs/06-import-export.md`) maneja ficheros de hasta 5 MB. El wizard de importación tiene varios pasos sobre el mismo fichero, y las exportaciones deben poder descargarse más tarde. Hoy el proyecto no guarda ficheros en ningún sitio.

**Decisión**: Una interfaz `IFileStorage` en SharedKernel (guardar, leer y borrar por clave), implementada con Azure Blob Storage. En local y en los tests, el emulador **Azurite** como un servicio más de Docker Compose. El fichero se sube una vez y los pasos siguientes solo envían JSON con su identificador. Las descargas pasan por la API, que comprueba el propietario y lee del almacén con la credencial del servidor: el navegador nunca habla con Azure.

**Consecuencias**:
- (+) El mismo código en local y en Azure, donde ya se despliega el proyecto; solo cambia la cadena de conexión.
- (+) Pasar a S3 es escribir otra implementación de la interfaz.
- (+) Un servicio en segundo plano podrá leer el fichero sin depender de la petición HTTP (ADR-011).
- (+) Queda disponible para la futura subida de documentos del RAG.
- (-) Un contenedor más en local y una cuenta de almacenamiento en los scripts de despliegue.
- (-) Los ficheros contienen datos personales: contenedor privado, acceso solo a través de la API y borrado físico cuando el usuario lo pide.
- (-) Cada descarga ocupa la API mientras se transmite; asumible con ficheros de este tamaño.

**Alternativas descartadas**:
- URL firmada y temporal de Azure (SAS) para descargar: ahorra tráfico a la API, pero cualquiera que tenga el enlace puede usarlo hasta que caduque. Reconsiderar si los ficheros crecen mucho.
- Enviar el fichero en cada paso del wizard: repite la subida, no permite volver a descargarlo e impide procesarlo en segundo plano.
- LocalStack: emula AWS, no Azure, y desde marzo de 2026 [exige una cuenta y un token](https://blog.localstack.cloud/localstack-single-image-next-steps/).
- Guardar los bytes en MySQL: engorda la base de datos y sus copias con contenido que nunca se consulta.
- Disco del servidor: obliga a gestionar volúmenes y no sirve con más de una instancia.

---

## ADR-010: EPPlus para `.xlsx` y `.csv` como formato sencillo

**Fecha**: 2026-12-31
**Estado**: Aceptado

**Contexto**: La exportación necesita fórmulas y gráficas nativas de Excel; la importación, distinguir un número escrito de una fórmula. `.xlsx` es un formato abierto (ECMA-376, ISO/IEC 29500), pero las librerías .NET que lo manejan tienen licencias y capacidades distintas.

**Decisión**:
- **EPPlus 8** para leer y escribir `.xlsx`, y `.csv` como segundo formato para mover datos sin fórmulas ni gráficas.
- Los dos llevan lo mismo: el total de cada subcategoría en cada mes. Por eso comparten commands, emparejamiento, comparación y guardado.
- Lo que cambia con el formato es una **estrategia** (Strategy), con una interfaz por paso: `ITransactionFileWriter` (escribir) e `ITransactionFileReader` (leer). Ninguna expone tipos de EPPlus.
- Cada estrategia declara su `Format`. El handler recibe `IEnumerable<T>` y elige la que coincide. Detalle en `docs/06-import-export.md` §9.

**Validación**: prueba desechable del 2026-12-30 con EPPlus 8.7.4 en .NET 8. Leyó correctamente un libro real de 8 años y generó otro con fórmulas y 9 gráficas que Excel abrió sin reparaciones.

**Consecuencias**:
- (+) Fórmulas, formato y gráficas con una sola librería.
- (+) El CSV no depende de ella: si hubiera que retirar EPPlus, los datos seguirían entrando y saliendo.
- (+) Añadir un formato es un valor en `FileFormat` y sus clases; ni los handlers ni el registro de dependencias se tocan.
- (+) Una sola forma de comparar y de resolver conflictos, sea cual sea el formato.
- (-) El CSV no sirve como copia de los movimientos: no lleva fecha exacta, descripción ni moneda original.
- (-) `IEnumerable<T>` crea todas las estrategias aunque se use una. Son ligeras y sin estado, así que no importa.
- (-) Licencia **Polyform Noncommercial**: [gratuita para uso personal y no comercial](https://github.com/EPPlusSoftware/EPPlus/wiki/License-change). Si el proyecto pasara a ser comercial habría que comprarla o cambiar de librería.
- (-) EPPlus escribe en los comentarios de cada libro que genera el nombre con el que se declara la licencia. Se usará el del proyecto, nunca el de una persona.

**Alternativas descartadas**:
- ClosedXML: licencia más abierta, pero [no permite crear gráficas](https://github.com/ClosedXML/ClosedXML/issues/50).
- Open XML SDK a mano: sin restricciones de licencia, pero cada gráfica son cientos de líneas de XML que mantener.
- Solo CSV: no cubre las fórmulas ni la hoja de gráficas, que son un requisito.
- CSV con una fila por transacción: guarda más detalle, pero obliga a comparar y a resolver conflictos de dos maneras. Si hiciera falta, sería un formato más, solo de exportación.
- Importar una transacción por cada sumando de la fórmula: inventa movimientos sin fecha ni descripción y no permite saber cuál cambió.
- Un `IImportService` y un `IExportService` completos por formato: cada uno repetiría estados, emparejamiento y guardado.
- Elegir la estrategia con `IIndex<K,V>`: es un tipo de Autofac y ataría `Application` al contenedor. Ocultarlo tras una interfaz propia lo evita, pero añade una clase y un registro con clave sin ganar nada.

---

## ADR-011: Importar y exportar dentro de Finance, en línea y listo para segundo plano

**Fecha**: 2026-12-31
**Estado**: Aceptado

**Contexto**: Importar crea `Transaction` y `SubCategory`, los dos agregados de Finance. Los tests de arquitectura prohíben que un módulo de negocio dependa de otro. Son procesos que encajarían en un servicio en segundo plano, pero esa infraestructura no existe todavía.

**Decisión**:
- La funcionalidad vive en el módulo **Finance**. Lo que no es de finanzas (`IFileStorage`) va a SharedKernel.
- Cada importación y exportación es un agregado con su propio estado (`Draft`, `Pending`, `Processing`, `Completed`, `Failed`) y su configuración persistida.
- Los commands de proceso solo reciben `IdUser` e `IdImport` o `IdExport`. Hoy los envía el endpoint; en el futuro, un servicio de escucha.

**Consecuencias**:
- (+) Subcategorías y transacciones se guardan en una única transacción de BD, sin eventos entre módulos.
- (+) Pasar a segundo plano solo cambia quién envía el command; ni los handlers ni el frontend se tocan.
- (+) Guardar la configuración permite proponerla en la siguiente importación.
- (-) Finance crece. Si Investments necesitara exportar, habría que extraer la parte común.
- (-) Mientras sea en línea, un fichero grande ocupa la petición HTTP hasta terminar.

**Alternativas descartadas**:
- Módulo `ImportExport` propio: tendría que duplicar los contratos de Finance o escribir en él por eventos, y perdería la atomicidad.
- Montar ya una cola y un servicio en segundo plano: infraestructura que el volumen actual no justifica (YAGNI).

---

*Añadir nuevas decisiones al final del documento siguiendo el mismo formato.*
