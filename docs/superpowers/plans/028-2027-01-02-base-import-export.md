# Base común de importación y exportación — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:executing-plans` para ejecutar este plan
> tarea a tarea. Los pasos usan checkbox (`- [ ]`) para seguimiento. **Gate del repo**: 1 tarea = 1 rama
> `feature/028-base-taskN` (desde `develop`) = 1 PR = revisión humana = merge → siguiente
> (skill `feature-branch-workflow`).

**Goal:** Dejar listas las tres piezas que comparten la exportación (spec 015) y la importación (spec 016): el
almacén de ficheros, los estados del proceso y la elección de la estrategia por formato.

**Architecture:** `IFileStorage` vive en SharedKernel y su implementación usa Azure Blob, con Azurite en local.
`ProcessStatus` y `FileFormat` viven en Finance; sus reglas, en métodos de extensión. No hay endpoints, tablas ni
pantallas nuevas.

**Tech Stack:** .NET 8, Azure.Storage.Blobs 12.27.0, Azurite 3.38.0, Docker Compose, xUnit, FluentAssertions.

**Spec de referencia:** `docs/superpowers/specs/014-2027-01-02-base-import-export-design.md`. Léela antes de empezar.

---

## Decisiones cerradas con el usuario (no reabrir al ejecutar)

- **Solo en local.** El script de Azure se escribe y se comprueba su sintaxis, pero **no se ejecuta**: tiene un
  coste. No lances ningún comando `az`, ni siquiera de consulta.
- **Azurite solo se publica en `127.0.0.1`**, y en el puerto 10000. Su clave es pública.
- **Borrar es definitivo**: el script de Azure desactiva la recuperación de borrados.
- **Las interfaces de lector y escritor no van aquí.** Las crean las specs 015 y 016.

## Convenciones

- Comandos del backend con `cwd = src/backend`; los de Docker Compose, con `cwd = infra`; los de `git`, desde la
  raíz. Comandos para PowerShell; todos sirven también en Git Bash, salvo el del analizador de la Task 3.
- En los bloques `diff`, las líneas con `-` se quitan y las que llevan `+` se añaden.
- Los ficheros del repo usan finales de línea CRLF en Windows. No conviertas los existentes.
- Los métodos de extensión van en `{Módulo}/Extensions/`, no junto al enum. En los tests, los valores de un enum
  se escriben con su nombre; los números solo aparecen donde se comprueba el valor guardado en BD.
- Commits en español, Conventional Commits. Commit, push y PR solo en los pasos que lo indican.
- **Si el código real no coincide con un `diff`**, para y avisa. No improvises.
- `CLAUDE.md` es un enlace a `AGENTS.md` en cada carpeta: edita solo `AGENTS.md`.

### Si algo falla

- **Los tests de integración necesitan MySQL y Azurite en marcha.** Si fallan todos en menos de un segundo con
  `MySqlException`, Docker no responde: pide al usuario que lo reinicie; no lo hagas tú.
- **La suite de integración puede tardar 8 minutos** sin estar colgada. `GetInvestmentsSummaryTests`, anterior a este
  plan, consulta de verdad `https://api.frankfurter.app`; si no responde, espera unos 40 s por consulta y sigue con
  el último tipo guardado. No lo cambies aquí: va aparte.
- **`NU1605` al compilar**: la versión de `Azure.Storage.Blobs` no es la 12.27.0. Las siguientes no son compatibles.

## Qué se ha comprobado ya

El código de este plan se probó el 2027-01-02 en una copia aislada de `develop` (`c9ea6f1`):

| Comprobación | Resultado |
|---|---|
| Con la Task 1 aplicada | Architecture 10 e Integration 155, en verde |
| Con las Tasks 1 y 2 | Domain 97 y Application 125, en verde |
| Tests nuevos | 7 de integración, 6 de Domain y 6 de Application |
| Azurite con el Docker Compose de la Task 1 | Arranca sano y solo en `127.0.0.1:10000` |
| Conexión desde otro contenedor, con la cadena de Compose | Guarda, lee y borra |
| Imagen Docker del backend | Se construye y `/health` responde `Healthy` |
| Sintaxis de los scripts de Azure | 0 errores. **No se han ejecutado** |
| E2E de Playwright | No se ejecutaron: este plan no toca el frontend ni ningún endpoint |

## Estructura de ficheros

| Fichero | Tarea | Responsabilidad |
|---|---|---|
| `infra/docker-compose.yml`, `infra/docker-compose.override.yml` | 1 | Servicio `azurite` y conexión del backend |
| `src/backend/Directory.Build.props`, `BigSchool.Infrastructure.csproj` | 1 | Paquete `Azure.Storage.Blobs` |
| `BigSchool.Application/SharedKernel/Interfaces/Services/IFileStorage.cs` (crear) | 1 | Contrato del almacén |
| `BigSchool.Infrastructure/SharedKernel/Services/AzureBlobFileStorage.cs` (crear) | 1 | Implementación |
| `AppSettings.cs`, `Program.cs`, `appsettings.json` | 1 | Sección `FileStorage` |
| `BigSchool.Integration.Tests/SharedKernel/AzureBlobFileStorageTests.cs` (crear) | 1 | Tests contra Azurite |
| `BigSchoolWebAppFactory.cs` y tres tests que crean `AppSettings` | 1 | Configuración de los tests |
| `BigSchool.Domain/Finance/Enums/ProcessStatus.cs` y `FileFormat.cs` (crear) | 2 | Enums |
| `BigSchool.Domain/Finance/Extensions/ProcessStatusExtensions.cs` (crear) | 2 | Cambios de estado permitidos |
| `BigSchool.Application/Finance/Interfaces/Services/IFormatStrategy.cs` (crear) | 2 | Estrategia por formato |
| `BigSchool.Application/Finance/Extensions/FormatStrategyExtensions.cs` (crear) | 2 | `For(format)` |
| `deploy/azure/01b-storage.ps1` (crear), `deploy/azure/00-config.ps1` | 3 | Cuenta de almacenamiento |
| `docs/`, `README.md`, `infra/*.md`, `src/backend/AGENTS.md` | 1, 2 y 3 | Documentación y diario |

---

## Task 1: Almacén de ficheros y Azurite

- [ ] **Step 1: Crear la rama y comprobar que se parte de verde**

```bash
git checkout develop && git pull && git checkout -b feature/028-base-task1
```

Run: `dotnet test`
Expected: Domain 91, Application 119, Architecture 10 e Integration 148 en verde.

### 1A. Azurite

- [ ] **Step 2: Añadir el servicio a Docker Compose**

`infra/docker-compose.yml`:

```diff
@@ -10,4 +10,9 @@ services:
     container_name: bigschool-qdrant
 
+  # Emulador de Azure Blob (ADR-009). Versión fija: se actualiza junto con Azure.Storage.Blobs.
+  azurite:
+    image: mcr.microsoft.com/azure-storage/azurite:3.38.0
+    container_name: bigschool-azurite
+
   backend:
     build:
@@ -41,4 +46,6 @@ volumes:
   qdrant_data:
     driver: local
+  azurite_data:
+    driver: local
 
 networks:
```

`infra/docker-compose.override.yml`:

```diff
@@ -40,4 +40,21 @@ services:
       - bigschool-network
 
+  azurite:
+    restart: unless-stopped
+    command: azurite-blob --blobHost 0.0.0.0 --location /data
+    # Solo desde este equipo: la clave de Azurite es pública. El SDK exige que el puerto sea el 10000.
+    ports:
+      - "127.0.0.1:10000:10000"
+    volumes:
+      - azurite_data:/data
+    healthcheck:
+      test: ["CMD", "nc", "-z", "127.0.0.1", "10000"]
+      interval: 10s
+      timeout: 5s
+      retries: 5
+      start_period: 10s
+    networks:
+      - bigschool-network
+
   backend:
     restart: unless-stopped
@@ -49,4 +66,5 @@ services:
       Jwt__Audience: ${JWT_AUDIENCE}
       Jwt__ExpirationMinutes: ${JWT_EXPIRATION_MINUTES}
+      FileStorage__ConnectionString: "UseDevelopmentStorage=true;DevelopmentStorageProxyUri=http://azurite"
     ports:
       - "8082:8081"
@@ -60,4 +78,6 @@ services:
       mysql:
         condition: service_healthy
+      azurite:
+        condition: service_healthy
     networks:
       - bigschool-network
```

La cadena de conexión del backend es la forma abreviada del SDK para Azurite: no lleva clave y usa el puerto 10000.
No hay que tocar `.env`.

- [ ] **Step 3: Levantarlo**

Run: `docker compose --env-file .env config --quiet` y `docker compose --env-file .env up -d --wait azurite`
Expected: sin errores (Compose avisa de que `version` está obsoleto; ya lo hacía). `docker ps` muestra
`bigschool-azurite` como `healthy` y con el puerto `127.0.0.1:10000->10000/tcp`, **no** `0.0.0.0`.

- [ ] **Step 4: Commit**

```bash
git add infra/docker-compose.yml infra/docker-compose.override.yml
git commit -m "infra: añadir Azurite como almacén de ficheros en local"
```

### 1B. Contrato y configuración

- [ ] **Step 5: Añadir el paquete**

`src/backend/Directory.Build.props`:

```diff
@@ -16,4 +16,5 @@
     <EFCoreDesignVersion>8.0.11</EFCoreDesignVersion>
     <PomeloVersion>8.0.2</PomeloVersion>
+    <AzureStorageBlobsVersion>12.27.0</AzureStorageBlobsVersion>
     <AutofacVersion>8.1.1</AutofacVersion>
     <AutofacDIVersion>9.0.0</AutofacDIVersion>
```

`src/backend/src/BigSchool.Infrastructure/BigSchool.Infrastructure.csproj`:

```diff
@@ -18,4 +18,5 @@
     <PackageReference Include="Microsoft.Extensions.Http" Version="$(HttpExtensionsVersion)" />
     <PackageReference Include="Autofac" Version="$(AutofacVersion)" />
+    <PackageReference Include="Azure.Storage.Blobs" Version="$(AzureStorageBlobsVersion)" />
   </ItemGroup>
```

- [ ] **Step 6: Crear el contrato**

`src/backend/src/BigSchool.Application/SharedKernel/Interfaces/Services/IFileStorage.cs`:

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

- [ ] **Step 7: Añadir la configuración**

`src/backend/src/BigSchool.Application/SharedKernel/Configuration/AppSettings.cs`:

```diff
@@ -12,4 +12,6 @@ public class AppSettings
 
     public required ExchangeRateSettings ExchangeRate { get; set; }
+
+    public required FileStorageSettings FileStorage { get; set; }
 }
 
@@ -31,2 +33,8 @@ public class ExchangeRateSettings
     public required string BaseUrl { get; set; }
 }
+
+public class FileStorageSettings
+{
+    public required string ConnectionString { get; set; }
+    public required string Container { get; set; }
+}
```

`src/backend/src/BigSchool.WebApi/Program.cs`:

```diff
@@ -31,4 +31,5 @@ try
         options.ExchangeRate = builder.Configuration.GetSection("ExchangeRate").Get<ExchangeRateSettings>()
             ?? new ExchangeRateSettings { BaseUrl = "https://api.frankfurter.app" };
+        options.FileStorage = builder.Configuration.GetSection("FileStorage").Get<FileStorageSettings>()!;
     });
```

`src/backend/src/BigSchool.WebApi/appsettings.json`:

```diff
@@ -24,4 +24,8 @@
   "ExchangeRate": {
     "BaseUrl": "https://api.frankfurter.app"
+  },
+  "FileStorage": {
+    "ConnectionString": "UseDevelopmentStorage=true",
+    "Container": "bigschool"
   }
 }
```

`FileStorage` es `required`, así que hay que darle valor en los tres tests que crean un `AppSettings` a mano.

`src/backend/tests/BigSchool.Application.Tests/Services/ExchangeRateApiClientTests.cs`:

```diff
@@ -17,5 +17,6 @@ public class ExchangeRateApiClientTests
         Jwt = new JwtSettings { Secret = "x", Issuer = "i", Audience = "a" },
         RagService = new RagServiceSettings { BaseUrl = "http://localhost" },
-        ExchangeRate = new ExchangeRateSettings { BaseUrl = "https://api.frankfurter.app" }
+        ExchangeRate = new ExchangeRateSettings { BaseUrl = "https://api.frankfurter.app" },
+        FileStorage = new FileStorageSettings { ConnectionString = "unused", Container = "unused" }
     });
```

`src/backend/tests/BigSchool.Application.Tests/Services/JwtServiceTests.cs`:

```diff
@@ -30,5 +30,6 @@ public class JwtServiceTests
             },
             RagService = new RagServiceSettings { BaseUrl = "http://localhost" },
-            ExchangeRate = new ExchangeRateSettings { BaseUrl = "https://api.frankfurter.app" }
+            ExchangeRate = new ExchangeRateSettings { BaseUrl = "https://api.frankfurter.app" },
+            FileStorage = new FileStorageSettings { ConnectionString = "unused", Container = "unused" }
         });
         _jwtService = new JwtService(settings, _encryptor);
```

`src/backend/tests/BigSchool.Integration.Tests/Services/ExchangeRateApiClientIntegrationTests.cs`:

```diff
@@ -41,5 +41,6 @@ public class ExchangeRateApiClientIntegrationTests : IAsyncLifetime
         Jwt = new JwtSettings { Secret = "x", Issuer = "i", Audience = "a" },
         RagService = new RagServiceSettings { BaseUrl = "http://localhost" },
-        ExchangeRate = new ExchangeRateSettings { BaseUrl = _wireMock.Url! }
+        ExchangeRate = new ExchangeRateSettings { BaseUrl = _wireMock.Url! },
+        FileStorage = new FileStorageSettings { ConnectionString = "unused", Container = "unused" }
     });
```

Run: `dotnet build`
Expected: 0 errores. Los avisos `NU1902` y `NU1903` ya existían.

### 1C. Implementación

- [ ] **Step 8: Escribir los tests**

`src/backend/tests/BigSchool.Integration.Tests/Fixtures/BigSchoolWebAppFactory.cs`:

```diff
@@ -7,5 +7,6 @@ namespace BigSchool.Integration.Tests.Fixtures;
 /// <summary>
 /// Arranca la API real (pipeline completo: auth JwtBearer, MediatR, EF, Dapper) contra la BD de test.
-/// Sobrescribe ConnectionStrings:DefaultConnection (clave única de conexión: la leen EF y Dapper).
+/// Sobrescribe ConnectionStrings:DefaultConnection (clave única de conexión: la leen EF y Dapper) y el
+/// almacén de ficheros: Azurite de docker-compose, con un contenedor propio para no tocar el de desarrollo.
 /// El resto de config (Jwt:Secret/Issuer/Audience) sale del appsettings*.json del WebApi,
 /// garantizando que el token acuñado por IJwtService y la validación JwtBearer comparten el mismo secreto.
@@ -13,4 +14,8 @@ namespace BigSchool.Integration.Tests.Fixtures;
 public sealed class BigSchoolWebAppFactory : WebApplicationFactory<Program>
 {
+    // Conexión al almacén. Configurable por env var, igual que BIGSCHOOL_TEST_MYSQL.
+    private static string StorageConnectionString =>
+        Environment.GetEnvironmentVariable("BIGSCHOOL_TEST_STORAGE") ?? "UseDevelopmentStorage=true";
+
     private readonly string _connectionString;
 
@@ -23,5 +28,7 @@ public sealed class BigSchoolWebAppFactory : WebApplicationFactory<Program>
             config.AddInMemoryCollection(new Dictionary<string, string?>
             {
-                ["ConnectionStrings:DefaultConnection"] = _connectionString
+                ["ConnectionStrings:DefaultConnection"] = _connectionString,
+                ["FileStorage:ConnectionString"] = StorageConnectionString,
+                ["FileStorage:Container"] = "bigschool-test"
             });
         });
```

Crear `src/backend/tests/BigSchool.Integration.Tests/SharedKernel/AzureBlobFileStorageTests.cs`:

```csharp
using System.Net;
using Azure.Storage.Blobs;
using BigSchool.Application.SharedKernel.Configuration;
using BigSchool.Application.SharedKernel.Interfaces.Services;
using BigSchool.Infrastructure.SharedKernel.Services;
using BigSchool.Integration.Tests.Fixtures;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

namespace BigSchool.Integration.Tests.SharedKernel;

/// <summary>
/// Almacén de ficheros contra el Azurite de docker-compose. Se pide IFileStorage al contenedor de
/// dependencias real, para comprobar también el registro y la configuración.
/// </summary>
[Collection(IntegrationCollection.Name)]
public class AzureBlobFileStorageTests : IntegrationTestBase
{
    private readonly string _key = $"tests/{Guid.NewGuid()}";

    public AzureBlobFileStorageTests(MySqlDatabaseFixture fixture) : base(fixture) { }

    private IFileStorage Storage => Factory.Services.GetRequiredService<IFileStorage>();

    private AppSettings Settings => Factory.Services.GetRequiredService<IOptions<AppSettings>>().Value;

    [Fact]
    public async Task SaveAsync_ThenOpenRead_ReturnsSameBytesInSeekableStream()
    {
        byte[] content = [0, 1, 2, 250, 255];

        await Storage.SaveAsync(_key, new MemoryStream(content));

        await using (var stream = await Storage.OpenReadAsync(_key))
        {
            stream.Should().NotBeNull();
            stream!.CanSeek.Should().BeTrue("leer un .xlsx exige moverse por el fichero");
            (await ReadAllAsync(stream)).Should().Equal(content);
        }

        await Storage.DeleteAsync(_key);
    }

    [Fact]
    public async Task SaveAsync_ExistingKey_ReplacesContent()
    {
        await Storage.SaveAsync(_key, new MemoryStream([1, 2, 3]));
        await Storage.SaveAsync(_key, new MemoryStream([9]));

        await using (var stream = await Storage.OpenReadAsync(_key))
        {
            (await ReadAllAsync(stream!)).Should().Equal(9);
        }

        await Storage.DeleteAsync(_key);
    }

    [Fact]
    public async Task OpenReadAsync_UnknownKey_ReturnsNull()
        => (await Storage.OpenReadAsync(_key)).Should().BeNull();

    [Fact]
    public async Task DeleteAsync_RemovesFile_AndCanBeRepeated()
    {
        await Storage.SaveAsync(_key, new MemoryStream([1]));

        await Storage.DeleteAsync(_key);
        (await Storage.OpenReadAsync(_key)).Should().BeNull();

        var deleteAgain = () => Storage.DeleteAsync(_key);
        await deleteAgain.Should().NotThrowAsync();
    }

    // Un entorno recién creado no tiene contenedor hasta que se guarda el primer fichero.
    [Fact]
    public async Task MissingContainer_ReadsAsNull_AndDeleteDoesNothing()
    {
        var storage = new AzureBlobFileStorage(Options.Create(new AppSettings
        {
            ConnectionString = Settings.ConnectionString,
            Jwt = Settings.Jwt,
            RagService = Settings.RagService,
            ExchangeRate = Settings.ExchangeRate,
            FileStorage = new FileStorageSettings
            {
                ConnectionString = Settings.FileStorage.ConnectionString,
                Container = $"missing-{Guid.NewGuid()}"
            }
        }));

        (await storage.OpenReadAsync(_key)).Should().BeNull();

        var delete = () => storage.DeleteAsync(_key);
        await delete.Should().NotThrowAsync();
    }

    [Fact]
    public async Task SavedFile_WithoutCredentials_IsForbidden()
    {
        await Storage.SaveAsync(_key, new MemoryStream([1]));
        var url = new BlobClient(Settings.FileStorage.ConnectionString, Settings.FileStorage.Container, _key).Uri;

        using var anonymous = new HttpClient();
        var response = await anonymous.GetAsync(url);

        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        await Storage.DeleteAsync(_key);
    }

    // Los tests no deben mezclar sus ficheros con los de desarrollo.
    [Fact]
    public void Tests_UseTheirOwnContainer()
        => Settings.FileStorage.Container.Should().Be("bigschool-test");

    private static async Task<byte[]> ReadAllAsync(Stream stream)
    {
        using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer);
        return buffer.ToArray();
    }
}
```

- [ ] **Step 9: Verificar que falla**

Run: `dotnet build`
Expected: `error CS0246`, no existe `AzureBlobFileStorage`.

- [ ] **Step 10: Implementar**

Crear `src/backend/src/BigSchool.Infrastructure/SharedKernel/Services/AzureBlobFileStorage.cs`:

```csharp
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using BigSchool.Application.SharedKernel.Configuration;
using BigSchool.Application.SharedKernel.Interfaces.Services;
using Microsoft.Extensions.Options;

namespace BigSchool.Infrastructure.SharedKernel.Services;

/// <summary>Almacén sobre Azure Blob; en local, Azurite (ADR-009).</summary>
public sealed class AzureBlobFileStorage : IFileStorage
{
    private const int NOT_FOUND = 404;

    private readonly BlobContainerClient _container;

    public AzureBlobFileStorage(IOptions<AppSettings> settings)
    {
        var storage = settings.Value.FileStorage;

        // Con los reintentos por defecto del SDK, un almacén caído tarda más de medio minuto en dar error.
        var options = new BlobClientOptions();
        options.Retry.MaxRetries = 2;
        options.Retry.Delay = TimeSpan.FromMilliseconds(500);
        options.Retry.NetworkTimeout = TimeSpan.FromSeconds(15);

        _container = new BlobContainerClient(storage.ConnectionString, storage.Container, options);
    }

    public async Task SaveAsync(string key, Stream content, CancellationToken ct = default)
    {
        await _container.CreateIfNotExistsAsync(PublicAccessType.None, cancellationToken: ct);
        await _container.GetBlobClient(key).UploadAsync(content, overwrite: true, ct);
    }

    public async Task<Stream?> OpenReadAsync(string key, CancellationToken ct = default)
    {
        try
        {
            return await _container.GetBlobClient(key)
                .OpenReadAsync(new BlobOpenReadOptions(allowModifications: false), ct);
        }
        catch (RequestFailedException ex) when (ex.Status == NOT_FOUND)
        {
            return null;
        }
    }

    public async Task DeleteAsync(string key, CancellationToken ct = default)
        => await _container.GetBlobClient(key).DeleteIfExistsAsync(cancellationToken: ct);
}
```

No hay que tocar `SharedKernelModule`: registra por escaneo todo lo de `BigSchool.Infrastructure.SharedKernel`.

- [ ] **Step 11: Verificar que pasa y hacer commit**

Run: `dotnet test tests/BigSchool.Integration.Tests --filter AzureBlobFileStorageTests`
Expected: PASS (7 tests).

```bash
git add src/backend
git commit -m "feat: añadir el almacén de ficheros sobre Azure Blob"
```

### 1D. Documentación y cierre

- [ ] **Step 12: Actualizar los documentos**

`docs/01-arquitectura.md` (ADR-009):

```diff
@@ -206,4 +206,6 @@ Este documento registra las decisiones de arquitectura (ADR ligero) tomadas dura
 - (-) Los ficheros contienen datos personales: contenedor privado, acceso solo a través de la API y borrado físico cuando el usuario lo pide.
 - (-) Cada descarga ocupa la API mientras se transmite; asumible con ficheros de este tamaño.
+- (-) La clave de Azurite es pública: su puerto solo se abre en `127.0.0.1`, nunca a la red local.
+- (-) Las versiones de Azurite y de `Azure.Storage.Blobs` van fijas y se actualizan juntas. El SDK se queda en la 12.27.0 mientras el backend use `Microsoft.Extensions` 9: las siguientes exigen la 10.
 
 **Alternativas descartadas**:
```

`docs/02-backend-design.md`:

```diff
@@ -923,5 +923,5 @@ Backend.sln
 - Dapper
 - EPPlus _(en diseño, ADR-010; licencia no comercial)_
-- Azure.Storage.Blobs _(en diseño, ADR-009)_
+- Azure.Storage.Blobs (ADR-009)
 
 ### BigSchool.WebApi
@@ -936,4 +936,5 @@ Backend.sln
 - WireMock.Net (fake de servidor HTTP para el anti-corruption layer de tipos de cambio)
 - MySqlConnector + Dapper (fixture de integración sobre el MySQL real de docker-compose, BD `bigschool_test`)
+- Azurite de docker-compose para el almacén de ficheros (contenedor `bigschool-test`)
 - Microsoft.AspNetCore.Mvc.Testing (E2E con `WebApplicationFactory<Program>`)
 
@@ -952,4 +953,5 @@ Backend.sln
 - **Multimoneda**: `Money`/`MoneyConversion` se mapean como **EF owned types**; `Currency` con `ValueConverter<Currency,string>` → CHAR(3). `Users.BaseCurrency` con `DEFAULT 'EUR'`.
 - **Tipos de cambio**: `ExchangeRateApiClient` (HttpClient a Frankfurter/ECB) cachea en `ExchangeRates` vía Dapper (UPSERT), desacoplado del `UnitOfWork`. Seed de tipos fijos para una demo determinista. El dominio recibe el `Rate` ya resuelto (atajo `from==to → 1`).
+- **Ficheros**: `IFileStorage` (SharedKernel) guarda, lee y borra por clave; `AzureBlobFileStorage` lo implementa sobre Azure Blob, con Azurite en local. No conoce usuarios: comprobar el propietario es cosa de quien llama. Configuración en la sección `FileStorage`.
 - **Swagger/OpenAPI** con Swashbuckle
 - **Health check**: `/health`
```

`src/backend/AGENTS.md`:

```diff
@@ -51,5 +51,5 @@ la intra-módulo por **DomainEvents**.
 | **Investments** | `Company` (+`Valuation`), `Portfolio` (+`Holding`+`Disposal`) | Catálogo cotizadas, carteras, holdings FIFO, performance |
 | **Notifications** | `Contact`, `EmailLog` | Formulario de contacto y simulación de emails (welcome/acuse) |
-| **SharedKernel** | `BaseEntity`, `IAggregateRoot`, `IDomainEvent`, `IUnitOfWork`, `Money`, `Currency`, `EntityStatus`, `ApiResponse`, `IDbConnectionFactory`, `PagedResult<T>`, Outbox/IntegrationEvents, `ExchangeRate` | Contratos y building blocks compartidos por todos los módulos |
+| **SharedKernel** | `BaseEntity`, `IAggregateRoot`, `IDomainEvent`, `IUnitOfWork`, `Money`, `Currency`, `EntityStatus`, `ApiResponse`, `IDbConnectionFactory`, `PagedResult<T>`, `IFileStorage`, Outbox/IntegrationEvents, `ExchangeRate` | Contratos y building blocks compartidos por todos los módulos |
 | **Rag** *(futuro, fuera de MVP)* | `RagDocument`, `IRagServiceClient` | Anti-corruption layer hacia el RAG Service (Python): solo proxy HTTP, sin lógica de IA |
 
@@ -133,5 +133,5 @@ public sealed class ExchangeRateReader
 ### Testing
 - **Unitarios**: Domain y Application (mocking de Infrastructure)
-- **Integración (E2E)**: BD MySQL real de docker-compose (BD dedicada `bigschool_test` migrada por EF, fixture `ICollectionFixture`) + `WebApplicationFactory<Program>` ejercitando el **pipeline completo** (JwtBearer, MediatR, FluentValidation, EF commands, Dapper queries, middleware de excepciones); WireMock.Net para fakear servidores HTTP externos.
+- **Integración (E2E)**: BD MySQL real de docker-compose (BD dedicada `bigschool_test` migrada por EF, fixture `ICollectionFixture`) + `WebApplicationFactory<Program>` ejercitando el **pipeline completo** (JwtBearer, MediatR, FluentValidation, EF commands, Dapper queries, middleware de excepciones); WireMock.Net para fakear servidores HTTP externos. El almacén de ficheros usa el Azurite de docker-compose: hacen falta los dos, `docker compose up -d mysql azurite`.
 - Framework: xUnit + FluentAssertions + Moq + WireMock.Net + MySqlConnector/Dapper + Microsoft.AspNetCore.Mvc.Testing
 - Cobertura mínima: 80% en Domain y Application
```

`infra/AGENTS.md`:

```diff
@@ -11,4 +11,5 @@
 - MySQL 8 (BD principal)
 - Qdrant (vector store)
+- Azurite (emulador de Azure Blob para los ficheros, ADR-009)
 
 ## Estructura
@@ -64,4 +65,5 @@ infra/
 | mysql | 3306 | mysql:8 |
 | qdrant | 6333 | qdrant/qdrant |
+| azurite | 10000 (solo desde este equipo) | mcr.microsoft.com/azure-storage/azurite |
 
 ## Variables de Entorno Requeridas
@@ -112,5 +114,6 @@ El archivo `seed.sql` debe incluir datos fake de **2-3 meses** para que el profe
 - Multi-stage builds para reducir tamaño de imagen
 - Healthchecks en todos los servicios
-- Volúmenes para persistencia de MySQL y Qdrant
+- Volúmenes para persistencia de MySQL, Qdrant y Azurite
+- Azurite solo se publica en `127.0.0.1`: su clave es pública y guarda datos económicos
 - Red interna Docker para comunicación entre servicios
 - `.env.example` con todas las variables documentadas (sin valores reales)
```

`infra/README.md`:

```diff
@@ -36,4 +36,5 @@ URLs una vez arriba:
 | MySQL          | localhost:3306               |
 | Qdrant REST    | http://localhost:6333        |
+| Azurite (Blob) | http://127.0.0.1:10000       |
 
 ---
@@ -77,4 +78,13 @@ docker compose --env-file .env up -d qdrant
 ```
 
+### MySQL + Azurite (backend en local y tests de integración)
+
+Azurite emula Azure Blob y guarda los ficheros de importar y exportar. Solo se puede acceder desde este
+equipo, y tiene que usar el puerto 10000.
+
+```bash
+docker compose --env-file .env up -d mysql azurite
+```
+
 ### MySQL + Qdrant (sin backend ni frontend)
 
@@ -130,4 +140,11 @@ docker compose --env-file .env stop qdrant && docker compose --env-file .env rm
 docker compose --env-file .env stop qdrant && docker compose --env-file .env rm -f qdrant
 docker volume rm infra_qdrant_data
+
+# Azurite — conserva el volumen
+docker compose --env-file .env stop azurite && docker compose --env-file .env rm -f azurite
+
+# Azurite — borra también los ficheros guardados
+docker compose --env-file .env stop azurite && docker compose --env-file .env rm -f azurite
+docker volume rm infra_azurite_data
 ```
 
@@ -145,3 +162,4 @@ docker compose --env-file .env logs -f frontend-web
 docker compose --env-file .env logs -f mysql
 docker compose --env-file .env logs -f qdrant
+docker compose --env-file .env logs -f azurite
 ```
```

`README.md`:

```diff
@@ -150,13 +150,14 @@ docker compose up -d --build   # fusiona docker-compose.yml + docker-compose.ove
 | Swagger API | http://localhost:8082/swagger |
 | MySQL | localhost:3306 |
+| Azurite (ficheros) | http://127.0.0.1:10000 |
 | _(roadmap)_ Qdrant Dashboard | http://localhost:6333/dashboard |
 
 ### Opción B — Desarrollo local (backend + frontend fuera de Docker)
 
-Modo de trabajo diario: solo MySQL en contenedor; backend y frontend se ejecutan en local.
+Modo de trabajo diario: MySQL y Azurite en contenedor; backend y frontend se ejecutan en local.
 
 ```bash
-# 1) Solo la base de datos en Docker
-cd infra && docker compose up -d mysql
+# 1) Base de datos y almacén de ficheros en Docker
+cd infra && docker compose up -d mysql azurite
 
 # 2) Backend (.NET 8) — escucha en el puerto 5285
```

- [ ] **Step 13: Añadir la entrada al final de `docs/diario.md`** (usa la fecha real y los números que obtengas)

En la entrada de la spec 014, marca como hecho su «Siguiente paso» (`[x]`).

```markdown

---

## AAAA-MM-DD — Backend: Task 1 — Almacén de ficheros (Plan 028)

### Fase: Implementación

**Módulo**: backend (SharedKernel) + infra

**Contexto**: importar y exportar necesitan guardar ficheros, y el proyecto no los guardaba en ningún sitio.
Primera tarea del plan 028 (spec 014).

**Actividades realizadas:**
- Azurite como servicio de Docker Compose, accesible solo desde el propio equipo.
- `IFileStorage` (guardar, leer y borrar por clave) y su implementación, `AzureBlobFileStorage`.
- 7 tests de integración contra Azurite, en un contenedor propio.
- ADR-009, diseño del backend, README y guías de infraestructura, actualizados.

**Decisiones / Problemas encontrados:**
- El SDK de Azure se queda en la 12.27.0: las versiones siguientes exigen `Microsoft.Extensions` 10 y no compilan.
- Reintentos acotados: por defecto, un almacén caído tardaba 37 s en dar error; ahora, unos 8 s.
- Desde ahora, los tests de integración necesitan MySQL y Azurite en marcha.

**Resultado / Estado:**
- Domain 91, Application 119, Architecture 10 e Integration 155 tests en verde.

**Siguiente paso:**
- [ ] Task 2 — Estados del proceso y formatos (Plan 028).
```

- [ ] **Step 14: Verificación completa**

Run: `dotnet test`
Expected: Domain 91, Application 119, Architecture 10 e Integration 155 (148 + 7) en verde.

Run (en `infra`): `docker compose --env-file .env up -d --build --wait backend`
Expected: `http://localhost:8082/health` responde `Healthy`. Conserva los datos de MySQL: **no** uses `down -v`.

Marca las casillas de esta tarea.

- [ ] **Step 15: Commit, push y PR a `develop`**

```bash
git add docs src/backend/AGENTS.md infra README.md
git commit -m "docs: registrar el almacén de ficheros"
git push -u origin feature/028-base-task1
gh pr create --base develop --title "feat: almacén de ficheros sobre Azure Blob (Plan 028, Task 1)"
```

El cuerpo del PR lleva Resumen, Verificación (qué se ejecutó y su resultado) y un aviso: a partir de este PR hay que
levantar también Azurite, con `docker compose up -d mysql azurite`.

**Parar aquí hasta que el PR esté revisado y mergeado.**

---

## Task 2: Estados del proceso y elección por formato

- [ ] **Step 1: Crear la rama**

```bash
git checkout develop && git pull && git checkout -b feature/028-base-task2
```

### 2A. Estados

- [ ] **Step 2: Escribir el test**

Crear `src/backend/tests/BigSchool.Domain.Tests/Extensions/Finance/ProcessStatusExtensionsTests.cs`:

```csharp
using BigSchool.Domain.Finance.Enums;
using BigSchool.Domain.Finance.Extensions;
using FluentAssertions;
using Xunit;

namespace BigSchool.Domain.Tests.Extensions.Finance;

public class ProcessStatusExtensionsTests
{
    private static readonly (ProcessStatus From, ProcessStatus To)[] Allowed =
    {
        (ProcessStatus.Draft, ProcessStatus.Pending),
        (ProcessStatus.Pending, ProcessStatus.Processing),
        (ProcessStatus.Processing, ProcessStatus.Completed),
        (ProcessStatus.Processing, ProcessStatus.Failed),
        (ProcessStatus.Failed, ProcessStatus.Pending)
    };

    // Recorre todas las combinaciones del enum: un estado nuevo no se puede mover hasta decidirlo aquí.
    [Fact]
    public void CanMoveTo_OnlyAllowsTheExpectedChanges()
    {
        var statuses = Enum.GetValues<ProcessStatus>();
        var actual = statuses
            .SelectMany(from => statuses.Select(to => (From: from, To: to)))
            .Where(change => change.From.CanMoveTo(change.To));

        actual.Should().BeEquivalentTo(Allowed);
    }

    [Theory]
    [InlineData(ProcessStatus.Draft, 1)]
    [InlineData(ProcessStatus.Pending, 2)]
    [InlineData(ProcessStatus.Processing, 3)]
    [InlineData(ProcessStatus.Completed, 4)]
    [InlineData(ProcessStatus.Failed, 5)]
    public void PersistedValue_DoesNotChange(ProcessStatus status, int expected)
        => ((int)status).Should().Be(expected);
}
```

- [ ] **Step 3: Verificar que falla**

Run: `dotnet test tests/BigSchool.Domain.Tests --filter ProcessStatusExtensionsTests`
Expected: no compila, `ProcessStatus` no existe.

- [ ] **Step 4: Implementar**

Crear `src/backend/src/BigSchool.Domain/Finance/Enums/ProcessStatus.cs`:

```csharp
namespace BigSchool.Domain.Finance.Enums;

/// <summary>Estado del proceso de una importación o exportación. No sustituye a EntityStatus, que sigue
/// indicando el borrado lógico. Cambios permitidos: ProcessStatusExtensions.CanMoveTo.</summary>
public enum ProcessStatus : short
{
    Draft = 1,
    Pending = 2,
    Processing = 3,
    Completed = 4,
    Failed = 5
}
```

Crear `src/backend/src/BigSchool.Domain/Finance/Extensions/ProcessStatusExtensions.cs`:

```csharp
using BigSchool.Domain.Finance.Enums;

namespace BigSchool.Domain.Finance.Extensions;

public static class ProcessStatusExtensions
{
    /// <summary>Indica si se puede pasar de un estado a otro (docs/06-import-export.md §8). Un proceso
    /// fallido se reintenta volviendo a Pending; uno completado ya no cambia.</summary>
    public static bool CanMoveTo(this ProcessStatus current, ProcessStatus next) => (current, next) is
        (ProcessStatus.Draft, ProcessStatus.Pending)
        or (ProcessStatus.Pending, ProcessStatus.Processing)
        or (ProcessStatus.Processing, ProcessStatus.Completed)
        or (ProcessStatus.Processing, ProcessStatus.Failed)
        or (ProcessStatus.Failed, ProcessStatus.Pending);
}
```

- [ ] **Step 5: Verificar que pasa y hacer commit**

Run: `dotnet test tests/BigSchool.Domain.Tests --filter ProcessStatusExtensionsTests`
Expected: PASS (6 tests).

```bash
git add src/backend
git commit -m "feat: añadir los estados del proceso de importación y exportación"
```

### 2B. Formatos

- [ ] **Step 6: Escribir el test**

Crear `src/backend/tests/BigSchool.Application.Tests/Extensions/Finance/FormatStrategyExtensionsTests.cs`:

```csharp
using BigSchool.Application.Finance.Extensions;
using BigSchool.Application.Finance.Interfaces.Services;
using BigSchool.Domain.Finance.Enums;
using FluentAssertions;
using Xunit;

namespace BigSchool.Application.Tests.Extensions.Finance;

public class FormatStrategyExtensionsTests
{
    private sealed record FakeStrategy(FileFormat Format) : IFormatStrategy;

    private static readonly FakeStrategy Xlsx = new(FileFormat.Xlsx);
    private static readonly FakeStrategy Csv = new(FileFormat.Csv);

    [Theory]
    [InlineData(FileFormat.Xlsx)]
    [InlineData(FileFormat.Csv)]
    public void For_ReturnsTheStrategyOfThatFormat(FileFormat format)
        => new[] { Xlsx, Csv }.For(format).Format.Should().Be(format);

    [Fact]
    public void For_MissingStrategy_FailsNamingFormatAndInterface()
    {
        var act = () => new[] { Xlsx }.For(FileFormat.Csv);

        act.Should().Throw<InvalidOperationException>().WithMessage("*FakeStrategy*Csv*hay 0*");
    }

    [Fact]
    public void For_RepeatedStrategy_Fails()
    {
        var act = () => new[] { Csv, new FakeStrategy(FileFormat.Csv) }.For(FileFormat.Csv);

        act.Should().Throw<InvalidOperationException>().WithMessage("*FakeStrategy*Csv*hay 2*");
    }

    [Theory]
    [InlineData(FileFormat.Xlsx, 1)]
    [InlineData(FileFormat.Csv, 2)]
    public void PersistedValue_DoesNotChange(FileFormat format, int expected)
        => ((int)format).Should().Be(expected);
}
```

- [ ] **Step 7: Verificar que falla**

Run: `dotnet test tests/BigSchool.Application.Tests --filter FormatStrategyExtensionsTests`
Expected: no compila, `IFormatStrategy` y `FileFormat` no existen.

- [ ] **Step 8: Implementar**

Crear `src/backend/src/BigSchool.Domain/Finance/Enums/FileFormat.cs`:

```csharp
namespace BigSchool.Domain.Finance.Enums;

/// <summary>Formato de un fichero importado o exportado (ADR-010).</summary>
public enum FileFormat : short
{
    Xlsx = 1,
    Csv = 2
}
```

Crear `src/backend/src/BigSchool.Application/Finance/Interfaces/Services/IFormatStrategy.cs`:

```csharp
using BigSchool.Domain.Finance.Enums;

namespace BigSchool.Application.Finance.Interfaces.Services;

/// <summary>Paso de la importación o exportación que cambia con el formato (ADR-010). Cada interfaz que
/// hereda de esta tiene una implementación por FileFormat; se elige con For(format).</summary>
public interface IFormatStrategy
{
    FileFormat Format { get; }
}
```

Crear `src/backend/src/BigSchool.Application/Finance/Extensions/FormatStrategyExtensions.cs`:

```csharp
using BigSchool.Application.Finance.Interfaces.Services;
using BigSchool.Domain.Finance.Enums;

namespace BigSchool.Application.Finance.Extensions;

public static class FormatStrategyExtensions
{
    /// <summary>Devuelve la única estrategia de ese formato. Que falte o esté repetida es un error de
    /// programación, no del usuario: un formato desconocido lo rechaza antes el validador.</summary>
    public static T For<T>(this IEnumerable<T> strategies, FileFormat format) where T : class, IFormatStrategy
    {
        var matches = strategies.Where(s => s.Format == format).ToList();

        return matches.Count == 1
            ? matches[0]
            : throw new InvalidOperationException(
                $"Se esperaba una implementación de {typeof(T).Name} para {format} y hay {matches.Count}.");
    }
}
```

- [ ] **Step 9: Verificar que pasa y hacer commit**

Run: `dotnet test tests/BigSchool.Application.Tests --filter FormatStrategyExtensionsTests`
Expected: PASS (6 tests).

```bash
git add src/backend
git commit -m "feat: elegir la estrategia de importación y exportación por formato"
```

### 2C. Documentación y cierre

- [ ] **Step 10: Actualizar los documentos**

`docs/02-backend-design.md`:

```diff
@@ -188,8 +188,14 @@ public enum MainCategory
 **Total mensual** (spec 013): suman `EssentialExpenses`, `Donations`, `Luxuries` y `Education`. Quedan fuera `Extras`, `Investment`, `Amortizations` y `Savings`, que sí restan en la capacidad de ahorro. La regla vive en `MainCategoryExtensions.CountsInMonthlyTotal()`. Detalle en `docs/06-import-export.md` §2.
 
-**ProcessStatus** (SMALLINT en BD — en diseño, spec 014). Estado del **proceso** de una importación o exportación; es independiente de `EntityStatus`, que sigue indicando el borrado lógico:
+**ProcessStatus** (SMALLINT en BD). Estado del **proceso** de una importación o exportación; es independiente de `EntityStatus`, que sigue indicando el borrado lógico:
 ```csharp
 public enum ProcessStatus : short { Draft = 1, Pending = 2, Processing = 3, Completed = 4, Failed = 5 }
 ```
+Los cambios permitidos están en `ProcessStatusExtensions.CanMoveTo()`; tabla en `docs/06-import-export.md` §8.
+
+**FileFormat** (SMALLINT en BD). Formato de un fichero importado o exportado; decide qué estrategia se usa (ADR-010):
+```csharp
+public enum FileFormat : short { Xlsx = 1, Csv = 2 }
+```
 
 **Currency** (CHAR(3) en BD — se persiste el nombre ISO 4217 alpha-3 vía `ValueConverter<Currency,string>`):
```

`docs/06-import-export.md`, en §8 y §12:

```diff
@@ -259,4 +259,15 @@ Exportar:  Elegir años y formato ──► Procesar ──► Descargar
 | `Failed` | No se guardó nada; se puede reintentar | Se puede reintentar |
 
+Cambios permitidos (`ProcessStatusExtensions.CanMoveTo`); cualquier otro es un error:
+
+| Desde | Puede pasar a | Cuándo |
+|---|---|---|
+| `Draft` | `Pending` | El usuario confirma la importación |
+| `Pending` | `Processing` | Empieza el proceso |
+| `Processing` | `Completed`, `Failed` | Termina o falla |
+| `Failed` | `Pending` | Se reintenta |
+
+Cambiar la configuración no cambia el estado: se puede en `Draft` y en `Failed`.
+
 - El fichero viaja **una sola vez**. El resto de pasos son JSON contra el `IdImport`.
 - **Todo o nada**: subcategorías, transacciones y emparejamientos se guardan en una única transacción de BD.
@@ -384,5 +395,5 @@ Los libros contienen datos económicos personales.
 |---|---|---|
 | **013** | Categoría Extras (backend y frontend) ✅ Plan 027 | — |
-| **014** | Base común: almacén, estados del proceso y elección de la estrategia por formato (§9) | — |
+| **014** | Base común: almacén, estados del proceso y elección de la estrategia por formato (§9) ✅ Plan 028 | — |
 | **015** | Exportación completa: CSV primero, después `.xlsx` con fórmulas y gráficas | 013, 014 |
 | **016** | Importación, backend: detección y lectura, emparejamiento, comparación y proceso | 013, 014, 015 |
```

`src/backend/AGENTS.md`:

```diff
@@ -27,5 +27,5 @@ backend/
 ├── src/
 │   ├── BigSchool.Domain/          → {Módulo}/{Entities,Enums,Events,Exceptions,Extensions}
-│   ├── BigSchool.Application/     → {Módulo}/{Commands,Queries,DTOs,Interfaces,EventHandlers}
+│   ├── BigSchool.Application/     → {Módulo}/{Commands,Queries,DTOs,Interfaces,Extensions,EventHandlers}
 │   ├── BigSchool.Infrastructure/  → {Módulo}/{Persistence/{Configurations,Repositories},Services,DI}
 │   └── BigSchool.WebApi/          → Controllers/{Módulo}, Middleware, Program.cs
```

- [ ] **Step 11: Añadir la entrada al final de `docs/diario.md`** (usa la fecha real y los números que obtengas)

Marca también como hecho el «Siguiente paso» de la entrada de la Task 1.

```markdown

---

## AAAA-MM-DD — Backend: Task 2 — Estados del proceso y formatos (Plan 028)

### Fase: Implementación

**Módulo**: backend (Finance)

**Contexto**: importar y exportar comparten los estados del proceso y la forma de elegir el lector o el escritor
de cada formato. Segunda tarea del plan 028 (spec 014).

**Actividades realizadas:**
- `ProcessStatus` y `CanMoveTo()`, con los cinco cambios de estado permitidos.
- `FileFormat`, `IFormatStrategy` y `For(format)`, que elige la estrategia sin depender de Autofac.
- Documentos `02` y `06`, actualizados.

**Decisiones / Problemas encontrados:**
- El test de estados recorre todas las combinaciones: un estado nuevo no se puede mover hasta decidirlo.
- `For(format)` falla con un mensaje claro si falta una estrategia o está repetida.

**Resultado / Estado:**
- Domain 97, Application 125, Architecture 10 e Integration 155 tests en verde.

**Siguiente paso:**
- [ ] Task 3 — Script de la cuenta de almacenamiento en Azure (Plan 028).
```

- [ ] **Step 12: Verificación completa**

Run: `dotnet test`
Expected: Domain 97 (91 + 6), Application 125 (119 + 6), Architecture 10 e Integration 155 en verde. Marca las
casillas de esta tarea.

- [ ] **Step 13: Commit, push y PR a `develop`**

```bash
git add docs src/backend/AGENTS.md
git commit -m "docs: registrar los estados del proceso y los formatos"
git push -u origin feature/028-base-task2
gh pr create --base develop --title "feat: estados del proceso y elección por formato (Plan 028, Task 2)"
```

El cuerpo del PR lleva Resumen y Verificación. No hay comprobación manual: nada de esto se ve todavía en la app.

**Parar aquí hasta que el PR esté revisado y mergeado.**

---

## Task 3: Script de la cuenta de almacenamiento en Azure

**No ejecutes el script ni ningún comando `az`.** La cuenta tiene un coste y el usuario ha decidido no desplegarla
todavía.

- [ ] **Step 1: Crear la rama**

```bash
git checkout develop && git pull && git checkout -b feature/028-base-task3
```

- [ ] **Step 2: Añadir el nombre de la cuenta**

`deploy/azure/00-config.ps1`:

```diff
@@ -20,4 +20,8 @@ $MYSQL_ADMIN_PASSWORD = "*******************************"
 $MYSQL_DB            = "bstfminvesting"
 
+# ---- Almacén de ficheros (solo lo usa 01b-storage.ps1) ----
+# Azure admite entre 3 y 24 caracteres, solo minúsculas y números.
+$AZ_STORAGE = "stbstfminvesting$($AZ_DATENOW -replace '-')"
+
 # ---- JWT (deben coincidir con appsettings del backend) ----
 $JWT_SECRET            = "*******************************"
```

El usuario puede tener este fichero modificado con sus contraseñas. Si `git status` lo muestra con cambios antes de
empezar, **para y avisa**: no deben acabar en un commit.

- [ ] **Step 3: Crear el script**

Crear `deploy/azure/01b-storage.ps1`:

```powershell
#Requires -Version 7
# Crea la cuenta de almacenamiento de las importaciones y exportaciones (ADR-009) y la conecta al backend.
#
# TIENE COSTE. No lo llama ningún otro script: se lanza a mano el día que se decida desplegar la exportación.
# Va aparte de 01-provision.ps1 porque volver a ejecutar aquel recarga init.sql y seed.sql en la BD.
# Requisitos: az login, y haber ejecutado antes 01-provision.ps1 (usa su Resource Group y su Web App).
# Se puede repetir sin problema: si la cuenta ya existe, solo actualiza sus opciones.
$ErrorActionPreference = "Stop"
$env:PYTHONWARNINGS = "ignore"
. "$PSScriptRoot/00-config.ps1"

Write-Host "==> Cuenta de almacenamiento $AZ_STORAGE"
az storage account create --resource-group $AZ_RG --name $AZ_STORAGE --location $AZ_LOCATION `
  --kind StorageV2 --sku Standard_LRS --https-only true --min-tls-version TLS1_2 `
  --allow-blob-public-access false --output none --only-show-errors
if ($LASTEXITCODE -ne 0) { throw "No se pudo crear la cuenta de almacenamiento" }

# Son datos económicos personales: si el usuario borra un fichero, no debe quedar una copia recuperable.
Write-Host "==> Desactivar la recuperación de ficheros borrados"
az storage account blob-service-properties update --resource-group $AZ_RG --account-name $AZ_STORAGE `
  --enable-delete-retention false --enable-container-delete-retention false --output none --only-show-errors
if ($LASTEXITCODE -ne 0) { throw "No se pudo configurar la retención" }

Write-Host "==> Conectar el backend $AZ_BACKEND"
$storageConnection = az storage account show-connection-string --resource-group $AZ_RG --name $AZ_STORAGE `
  --query connectionString --output tsv --only-show-errors
if ($LASTEXITCODE -ne 0 -or -not $storageConnection) { throw "No se pudo leer la cadena de conexión" }

# 'set' añade este ajuste sin tocar los demás. El contenedor lo crea la API al guardar el primer fichero.
az webapp config appsettings set --resource-group $AZ_RG --name $AZ_BACKEND --output none --only-show-errors `
  --settings "FileStorage__ConnectionString=$storageConnection"
if ($LASTEXITCODE -ne 0) { throw "No se pudo configurar el backend" }

Write-Host "Almacén listo: $AZ_STORAGE"
```

- [ ] **Step 4: Comprobar la sintaxis sin ejecutarlo**

Run (PowerShell 7, desde la raíz):

```powershell
Get-ChildItem deploy/azure/*.ps1 | ForEach-Object {
  $tokens = $null; $errs = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$tokens, [ref]$errs)
  "$($_.Name): $($errs.Count) errores"
}
```

Expected: 5 ficheros con 0 errores.

Run (PowerShell 7; `00-config.ps1` solo define variables):
`pwsh -NoProfile -Command '. ./deploy/azure/00-config.ps1; $AZ_STORAGE; $AZ_STORAGE.Length'`
Expected: `stbstfminvesting20260703` y `24`, el máximo de Azure.

- [ ] **Step 5: Actualizar el ADR-009 en `docs/01-arquitectura.md`**

```diff
@@ -203,5 +203,5 @@ Este documento registra las decisiones de arquitectura (ADR ligero) tomadas dura
 - (+) Un servicio en segundo plano podrá leer el fichero sin depender de la petición HTTP (ADR-011).
 - (+) Queda disponible para la futura subida de documentos del RAG.
-- (-) Un contenedor más en local y una cuenta de almacenamiento en los scripts de despliegue.
+- (-) Un contenedor más en local y, al desplegar, una cuenta de almacenamiento con coste. La crea un script aparte, `deploy/azure/01b-storage.ps1`, que se lanza a mano: de momento la funcionalidad solo se usa en local.
 - (-) Los ficheros contienen datos personales: contenedor privado, acceso solo a través de la API y borrado físico cuando el usuario lo pide.
 - (-) Cada descarga ocupa la API mientras se transmite; asumible con ficheros de este tamaño.
```

- [ ] **Step 6: Añadir la entrada al final de `docs/diario.md`** (usa la fecha real)

Marca también como hecho el «Siguiente paso» de la entrada de la Task 2.

```markdown

---

## AAAA-MM-DD — Infra: Task 3 — Script del almacén en Azure (Plan 028)

### Fase: Implementación

**Módulo**: infra (Azure)

**Contexto**: tercera y última tarea del plan 028 (spec 014). Deja preparado el almacén para el día que se
despliegue la exportación.

**Actividades realizadas:**
- `deploy/azure/01b-storage.ps1`: cuenta privada, solo HTTPS y sin recuperación de borrados, conectada al backend.
- ADR-009, actualizado.

**Decisiones / Problemas encontrados:**
- **No se ha ejecutado**: la cuenta tiene un coste y, de momento, importar y exportar solo se usan en local.
- Va aparte de `01-provision.ps1`, que al repetirse recargaría los datos de la demo. Ningún script lo llama.

**Resultado / Estado:**
- Sintaxis comprobada en los 5 scripts. Sin cambios en el entorno de Azure.

**Plan 028 completo: 3/3 tareas.**

**Siguiente paso:**
- [ ] Spec 015 — Exportación.
```

- [ ] **Step 7: Commit, push y PR a `develop`**

Marca las casillas de esta tarea.

```bash
git add deploy/azure/00-config.ps1 deploy/azure/01b-storage.ps1 docs
git diff --cached deploy/azure/00-config.ps1
```

Expected: solo las cuatro líneas de `$AZ_STORAGE`. Si aparece cualquier otra, para y avisa.

```bash
git commit -m "infra: añadir el script del almacén de ficheros en Azure"
git push -u origin feature/028-base-task3
gh pr create --base develop --title "infra: script del almacén de ficheros en Azure (Plan 028, Task 3)"
```

El cuerpo del PR lleva Resumen y Verificación, y deja claro que **el script no se ha ejecutado**.
