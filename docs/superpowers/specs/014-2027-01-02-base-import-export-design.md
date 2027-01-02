# BigSchool-TFM — Base común de importación y exportación

**Fecha**: 2027-01-02
**Estado**: Aprobada (2027-01-02)
**Relación**: ADR-009 (almacén), ADR-010 (formatos) y ADR-011 (estados), en `docs/01-arquitectura.md`;
`docs/06-import-export.md` §8, §9 y §11. La necesitan las specs 015 (exportación) y 016 (importación).
**Ejecutor**: Sonnet 5.6, sin acceso a la conversación de diseño. Todo lo necesario está aquí, en los
documentos citados y en el plan 028.

---

## 1. Contexto y alcance

Exportar e importar comparten tres piezas que hoy no existen. Este incremental las añade, con sus tests, para
que las specs 015 y 016 solo se ocupen de su proceso:

1. **Almacén de ficheros** (`IFileStorage`) sobre Azure Blob, con Azurite en local.
2. **Estados del proceso** (`ProcessStatus`) y qué cambios de estado son válidos.
3. **Elección de la estrategia por formato** (`FileFormat`, `IFormatStrategy`, `For(format)`).

**No cambia nada visible**: ni endpoints, ni pantallas, ni tablas, ni migraciones.

**Solo en local.** De momento la importación y la exportación se usan únicamente en local. El script de Azure se
deja escrito, pero no se ejecuta: crear la cuenta tiene un coste.

**Fuera de alcance**

| Qué | Dónde va | Por qué |
|---|---|---|
| Agregados `Export` e `Import`, sus tablas y repositorios | 015 y 016 | Son el proceso, no la base |
| `ITransactionFileWriter` / `ITransactionFileReader` | 015 / 016 | Sus parámetros (`ExportData`, `FileLayout`) se definen allí |
| EPPlus | 015 | Aquí no se usa |
| Límite de 5 MB y comprobación del contenido | 016 | Son reglas de la subida |
| Azurite en `docker-compose.e2e.yml` y en `global-setup.ts` | 015 | Ningún E2E usa ficheros todavía |

---

## 2. Almacén de ficheros

### Contrato

`src/BigSchool.Application/SharedKernel/Interfaces/Services/IFileStorage.cs`, junto a `IExchangeRateProvider`:

```csharp
namespace BigSchool.Application.SharedKernel.Interfaces.Services;

/// <summary>Ficheros guardados por clave (docs/06-import-export.md §11). No sabe de quién es cada uno:
/// comprobar el propietario es cosa de quien llama.</summary>
public interface IFileStorage
{
    /// <summary>Guarda el contenido desde la posición actual del stream. Si la clave ya existe, lo
    /// sustituye: así se puede reintentar un proceso.</summary>
    Task SaveAsync(string key, Stream content, CancellationToken ct = default);

    /// <summary>Abre el fichero, o devuelve null si no existe. Quien llama cierra el stream.</summary>
    Task<Stream?> OpenReadAsync(string key, CancellationToken ct = default);

    /// <summary>Borra el fichero. Si no existe, no hace nada.</summary>
    Task DeleteAsync(string key, CancellationToken ct = default);
}
```

- La clave la crea el servidor (`exports/{guid}`, `imports/{guid}`), nunca el usuario. El nombre original no
  llega al almacén.
- `SaveAsync` guarda **desde la posición actual**: quien escribe un fichero en memoria tiene que volver al
  principio antes de guardarlo. Si no, se guarda vacío y sin error.
- El stream de lectura admite saltos (`CanSeek`), que es lo que necesita un `.xlsx`.
- Si el almacén no responde, la excepción sube tal cual: la API devuelve `500 INTERNAL_ERROR`, y los procesos
  de 015 y 016 la capturarán para pasar a `Failed`.

### Implementación

`src/BigSchool.Infrastructure/SharedKernel/Services/AzureBlobFileStorage.cs`, con `Azure.Storage.Blobs`
**12.27.0** (versión en `Directory.Build.props`).

- **No subir de la 12.27.0**: a partir de la 12.28.0 exige `Microsoft.Extensions` 10 y el backend fija la 9, así
  que no compila (`NU1605`).

- **Sin cambios en `SharedKernelModule`**: ya registra por escaneo todo lo de `Infrastructure.SharedKernel`.
- `SaveAsync` crea el contenedor si falta, siempre **privado** (`PublicAccessType.None`). Es una llamada más
  por cada guardado, a cambio de no depender de ningún paso previo.
- `OpenReadAsync` devuelve `null` ante cualquier `404`: falta el fichero (`BlobNotFound`) o el contenedor
  (`ContainerNotFound`). `DeleteAsync` tampoco falla en ninguno de los dos casos.
- **Reintentos acotados**: 2, con 500 ms de espera inicial y 15 s por intento. Con los valores por defecto del
  SDK, un almacén caído tarda 37 s en dar error; con estos, unos 8 s (medido en Windows).

### Configuración

Sección `FileStorage`, con la clase `FileStorageSettings` en `AppSettings.cs` y su lectura en `Program.cs`:

| Clave | En `appsettings.json` | Docker Compose | Azure |
|---|---|---|---|
| `FileStorage:ConnectionString` | `UseDevelopmentStorage=true` (Azurite en `127.0.0.1:10000`) | `UseDevelopmentStorage=true;DevelopmentStorageProxyUri=http://azurite` | La de la cuenta |
| `FileStorage:Container` | `bigschool` | (igual) | (igual) |

- `AppSettings.FileStorage` es `required`, como el resto. Hay que añadirla en los tres tests que construyen
  un `AppSettings` a mano: `ExchangeRateApiClientTests`, `JwtServiceTests` y
  `ExchangeRateApiClientIntegrationTests`.
- La API **arranca aunque no haya almacén**: solo se usa al guardar o leer un fichero. `/health` no lo mira.

---

## 3. Azurite en local

Servicio `azurite` en `docker-compose.yml` y `docker-compose.override.yml`:

- Imagen `mcr.microsoft.com/azure-storage/azurite:3.38.0`, con la **versión fija**: cada versión de Azurite
  admite hasta una versión concreta de la API, y actualizar solo una de las dos partes puede romperlo.
- Solo el servicio de blobs: `azurite-blob --blobHost 0.0.0.0 --location /data`.
- Volumen `azurite_data` y healthcheck `nc -z 127.0.0.1 10000`. El backend espera a que esté sano.
- **Puerto `127.0.0.1:10000:10000`**, accesible solo desde el propio equipo. La clave de Azurite es pública y
  conocida: con `10000:10000`, cualquiera de la red local podría leer los libros importados.
- **El puerto tiene que ser el 10000.** Con el 10900, las peticiones a `localhost` y a `host.docker.internal`
  respondieron `400`.

En `docker-compose.override.yml`, el backend usa la forma abreviada de la cadena de conexión, que no lleva clave.
No hace falta nada nuevo en `.env`.

**Comprobado el 2027-01-02** con una prueba desechable (Azurite 3.38.0, SDK 12.27.0 y 12.30.2, .NET 8): guardar,
sustituir, leer y borrar funciona desde Windows (`127.0.0.1` y `localhost`) y desde un contenedor (`azurite` y
`host.docker.internal`), con el puerto abierto solo en `127.0.0.1`. Una lectura anónima devuelve `403`.

---

## 4. Estados del proceso

`src/BigSchool.Domain/Finance/Enums/ProcessStatus.cs`, en Finance porque hoy solo lo usa ese módulo (ADR-011):

```csharp
public enum ProcessStatus : short { Draft = 1, Pending = 2, Processing = 3, Completed = 4, Failed = 5 }
```

| Desde | Puede pasar a | Cuándo |
|---|---|---|
| `Draft` | `Pending` | El usuario confirma la importación |
| `Pending` | `Processing` | Empieza el proceso |
| `Processing` | `Completed`, `Failed` | Termina o falla |
| `Failed` | `Pending` | Se reintenta |
| `Completed` | — | Es definitivo |

La regla vive en `src/BigSchool.Domain/Finance/Extensions/ProcessStatusExtensions.cs`:

```csharp
public static bool CanMoveTo(this ProcessStatus current, ProcessStatus next)
```

- `Import` y `Export` la consultarán antes de cambiar de estado y lanzarán su propio error. Así la regla está
  una sola vez y cada agregado conserva su mensaje.
- Cambiar la configuración de una importación no cambia su estado: se puede en `Draft` y en `Failed`.
- `ProcessStatus` no sustituye a `EntityStatus`, que sigue indicando el borrado lógico.
- Que dos procesos no cojan la misma fila se resuelve en BD con una actualización condicionada (spec 015).

---

## 5. Elegir la estrategia por formato

| Fichero (en `src/backend/src/`) | Contenido |
|---|---|
| `BigSchool.Domain/Finance/Enums/FileFormat.cs` | `public enum FileFormat : short { Xlsx = 1, Csv = 2 }` |
| `BigSchool.Application/Finance/Interfaces/Services/IFormatStrategy.cs` | `FileFormat Format { get; }` |
| `BigSchool.Application/Finance/Extensions/FormatStrategyExtensions.cs` | `For(format)` |

```csharp
public static T For<T>(this IEnumerable<T> strategies, FileFormat format) where T : class, IFormatStrategy
```

- Devuelve la única estrategia con ese `Format`. Si no hay ninguna o hay más de una, lanza
  `InvalidOperationException` con el formato y la interfaz en el mensaje. Es un error de programación, no del
  usuario: un formato desconocido lo rechaza antes el validador, con un `400`.
- Uso previsto en la spec 015: `_writers.For(export.Format).Write(data)`.

---

## 6. Azure

Script nuevo `deploy/azure/01b-storage.ps1`. Va aparte de `01-provision.ps1` porque el entorno de demo ya
existe y volver a ejecutar aquel recargaría `init.sql` y `seed.sql`. **Ningún otro script lo llama**: se lanza a
mano el día que se decida desplegar la exportación.

- Cuenta `StorageV2` con `Standard_LRS`, solo HTTPS, TLS 1.2 como mínimo y **sin acceso público a blobs**.
- **Recuperación de borrados desactivada**: cuando el usuario borra una exportación, su fichero desaparece.
- Añade `FileStorage__ConnectionString` a la Web App del backend. No muestra la cadena en pantalla.
- Nombre en `00-config.ps1`: `stbstfminvesting` + la fecha sin guiones, 24 caracteres (el máximo de Azure).

> **Nadie lo ejecuta por ahora.** El ejecutor no lanza ningún comando `az`: solo escribe el script y comprueba su
> sintaxis. Decidir cuándo desplegar es cosa del propietario. Sin la cuenta, la demo de Azure sigue funcionando,
> pero en ella no se podrá importar ni exportar.

---

## 7. Cambios en la documentación

| Tarea | Documento | Cambio |
|---|---|---|
| 1 | `docs/02-backend-design.md` | En paquetes, quitar «en diseño» a `Azure.Storage.Blobs`. En Notas de implementación, una línea sobre `IFileStorage` |
| 1 | `docs/01-arquitectura.md` (ADR-009) | Dos consecuencias: Azurite usa una clave pública y por eso su puerto solo se abre en `127.0.0.1`; su versión y la del SDK van fijas y se actualizan juntas |
| 1 | `src/backend/AGENTS.md` | `IFileStorage` en la fila SharedKernel. En Testing, los de integración también necesitan Azurite |
| 1 | `infra/README.md`, `infra/AGENTS.md` | Servicio, puerto, volumen y cómo levantarlo y borrarlo |
| 1 | `README.md` | Azurite en la tabla de servicios, y `docker compose up -d mysql azurite` en la Opción B |
| 2 | `docs/02-backend-design.md` | Quitar «en diseño» a `ProcessStatus` y añadir `FileFormat` |
| 2 | `docs/06-import-export.md` | La tabla de cambios de estado en §8. En §12, la spec 014 como hecha |
| 2 | `src/backend/AGENTS.md` | `Extensions` en las carpetas de Application |
| 3 | `docs/01-arquitectura.md` (ADR-009) | La cuenta de Azure tiene coste y la crea un script que se lanza a mano |
| 1, 2, 3 | `docs/diario.md` | Una entrada por tarea |

El plan 028 incluye el texto exacto de cada cambio.

---

## 8. Tareas y tests

Tres tareas, cada una con su rama y su PR: **1** almacén y Azurite, **2** estados y formatos, **3** script de Azure.

**Task 1 — Almacén** (`tests/BigSchool.Integration.Tests/SharedKernel/AzureBlobFileStorageTests.cs`)
Contra el Azurite de Docker Compose y con `IFileStorage` obtenido del contenedor de dependencias real, para
comprobar también el registro y la configuración:
- Guardar y leer devuelve los mismos bytes, y el stream admite saltos.
- Guardar dos veces con la misma clave deja el segundo contenido.
- Leer una clave inexistente, o de un contenedor que no existe, devuelve `null`.
- Borrar elimina el fichero; borrar dos veces no falla.
- Una petición HTTP sin credenciales no puede leer el fichero (`403`).
- Los tests usan su propio contenedor.

Los tests usan el contenedor `bigschool-test`, fijado en `BigSchoolWebAppFactory`, para no mezclarse con los
ficheros de desarrollo. La variable `BIGSCHOOL_TEST_STORAGE` permite cambiar la conexión, como ya hace
`BIGSCHOOL_TEST_MYSQL`.

**Task 2 — Estados y formatos** (unitarios)
- `Domain.Tests/Extensions/Finance/ProcessStatusExtensionsTests.cs`: las 25 combinaciones de estados, de las que
  solo 5 son válidas, y los valores que se guardan en BD.
- `Application.Tests/Extensions/Finance/FormatStrategyExtensionsTests.cs`: elige la que coincide, y falla con
  un mensaje claro si falta o está repetida. También, los valores de `FileFormat` que se guardan en BD.

**Task 3 — Azure**: comprobación sintáctica de los scripts con el analizador de PowerShell, sin ejecutarlos.

**Antes de cada PR**: `dotnet test` completo. A partir de la Task 1 hacen falta MySQL y Azurite en marcha. En
la Task 1, además, levantar el stack completo y comprobar que `/health` responde.

---

## 9. Decisiones aprobadas

| Decisión | Motivo | Alternativa descartada |
|---|---|---|
| Azurite solo accesible desde el propio equipo | Su clave es pública y los libros tienen datos económicos | Abrir el puerto a la red, como MySQL |
| `OpenReadAsync` devuelve `null` si no existe | Obliga a quien llama a decidir: `404` al descargar, `Failed` al procesar | Una excepción propia |
| Conexión a Azure por cadena de conexión | Igual que MySQL hoy y el mismo código en local | Identidad administrada: más segura, pero distinta en local |
| El script de Azure se escribe, pero no se ejecuta | De momento solo se usa en local y la cuenta tiene un coste | Crearla ya, o que la cree `01-provision.ps1` |
| Borrado definitivo en Azure, sin recuperación | Son datos económicos: lo que el usuario borra, desaparece | Conservar los borrados unos días |
| `ProcessStatus` y `FileFormat` en Finance | Solo los usa Finance (ADR-011) | SharedKernel, por si otro módulo los necesita |
