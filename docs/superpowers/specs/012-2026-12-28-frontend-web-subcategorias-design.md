# BigSchool-TFM — Frontend-Web: gestión de subcategorías

**Fecha**: 2026-12-28
**Estado**: Diseño aprobado; spec pendiente de revisión
**Relación**: continúa la iteración 2 del Frontend-Web
(`011-2026-07-06-frontend-web-backend-integracion-design.md`). Consume el alta y el borrado de
subcategorías que el backend ya expone (spec 009).

---

## 1. Contexto y alcance

El usuario puede asignar subcategorías a sus transacciones, pero solo desde la API puede crear las
suyas o borrarlas. Este incremental añade la pantalla que falta: **listar, crear y borrar**.

**Solo frontend.** El backend no cambia.

**Fuera de alcance**: renombrar subcategorías (el backend no tiene `PUT`), bloquear el borrado de las
que están en uso y seguir mostrando el nombre de las borradas en las transacciones antiguas.

---

## 2. Endpoints (verificados en `CategoriesController`)

| Método | Ruta | Respuesta | Errores relevantes |
|---|---|---|---|
| GET | `/categories` | `CategoryDto[]`: las 11 categorías con sus subcategorías globales y del usuario, sin paginar | — |
| POST | `/categories/sub` | `SubCategoryFromCategoryDto` | 409 si el nombre ya existe en esa categoría |
| DELETE | `/categories/sub/{id}` | `null` (borrado lógico) | 404 si no existe, es por defecto o es de otro usuario |

- Body del POST: `{ mainCategory, name }`. `mainCategory` viaja como nombre del enum (`"Luxuries"`).
- **Unicidad**: por **categoría principal + nombre**, sin distinguir mayúsculas, contra las por
  defecto y las del usuario. El mismo nombre puede existir en dos categorías distintas.

---

## 3. Pantalla `/subcategories`

**Acceso**: opción "Subcategorías" en el menú de las iniciales, justo debajo de "Editar perfil".

**Listado**
- Pestañas **Gastos** / **Ingresos** (Gastos al entrar).
- Filtro por categoría principal, con las categorías de la pestaña activa. Empieza en "Todas las
  categorías" y vuelve a ese valor al cambiar de pestaña.
- Tabla plana: Nombre, Categoría y acción. Primero las del usuario y después las por defecto; dentro
  de cada grupo se conserva el orden del backend (categoría y nombre).
- Las por defecto llevan la etiqueta "Por defecto" y **no tienen papelera**.
- Sin paginación: el endpoint devuelve la lista completa.
- Estados de carga, error y vacío.

**Alta** (modal centrado, botón "Nueva subcategoría")
- **Categoría**: solo las de la pestaña activa. Preselecciona la del filtro; sin filtro, la primera.
- **Nombre**: obligatorio, máximo 100 caracteres, se recortan los espacios de los extremos.
- 409 → debajo del campo Nombre: "Ya existe una subcategoría con ese nombre en esta categoría". El
  modal sigue abierto. Cambiar de categoría limpia el aviso.
- Cualquier otro error → toast, con el modal abierto.

**Borrado** (modal de confirmación)
- Avisa de que las transacciones que la usan se conservan, pero dejarán de mostrar la subcategoría.
- 404 → toast "La subcategoría ya no existe", se cierra el modal y se recarga el listado.
- Cualquier otro error → toast, con el modal abierto para reintentar.

---

## 4. Diseño técnico

Mismas capas que el resto del módulo: `types` → `services` → `hooks` → página.

| Pieza | Responsabilidad |
|---|---|
| `services/categoryService.ts` | `list`, `createSub`, `removeSub` |
| `hooks/useCategories.ts` | Existente; pasa a usar el servicio y `categoryKeys` |
| `hooks/useSubCategoryMutations.ts` | Alta y borrado, con invalidación de caché |
| `lib/finance/subCategoryRows.ts` | Función pura: árbol de categorías → filas filtradas y ordenadas |
| `lib/schemas/subCategory.ts` | Esquema Zod, espejo del validador del backend |
| `components/subcategories/*-modal.tsx` | Un modal por fichero: alta y borrado |
| `app/(private)/subcategories/page.tsx` | Pestaña, filtro, tabla y apertura de modales |

- **Caché**: alta y borrado invalidan `['categories']`. Es la misma entrada que leen Gastos/Ingresos
  y el formulario de transacciones, que se actualizan sin más cambios.
- **Ajuste incluido**: la lista de categorías está duplicada en `types/enums.ts` y
  `lib/schemas/transaction.ts`. Como el esquema nuevo sería la tercera copia, se unifica en
  `MAIN_CATEGORIES`, con el patrón que ya usa `CURRENCIES`.

---

## 5. Testing y entrega

- Vitest + RTL: servicio, mutaciones, función de filas, página (listado, borrado y alta) y menú.
- `typecheck` limpio y E2E existentes en verde. No se añade un E2E nuevo.
- Dos tareas, dos PRs: **T1** menú, listado y borrado; **T2** alta.
- Plan: `docs/superpowers/plans/026-2026-12-28-frontend-web-subcategorias.md`.
