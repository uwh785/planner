# Notas estilo AppFlowy (web y móvil)

Estado: pendiente de aprobación. Fecha: 2026-12-18.

## Intención

Tomar notas dentro de Planner con la forma de AppFlowy: un árbol de páginas en una barra lateral, con subpáginas, y una página con título grande y cuerpo para escribir. Se usa en el escritorio (hoy la web; la app Tauri de M8 la reutilizará) y en el móvil. Las notas son de uso personal y de cualquier tema.

## Metas

- Crear, editar, mover y borrar páginas, con subpáginas.
- En el móvil todo funciona sin conexión y se sincroniza como tareas y eventos.
- Las notas cuentan dentro del límite del plan Free.
- Nunca se pierde texto escrito: si un guardado falla, se ve y se reintenta.

## No metas (en esta entrega)

- Editor de bloques, menú "/", arrastrar para ordenar (enfoque B; se puede añadir encima).
- Renderizar Markdown: el cuerpo se guarda como texto Markdown y se muestra y edita como texto.
- Papelera con restaurar, búsqueda, imágenes y archivos adjuntos.
- Edición colaborativa o fusión de cambios (enfoque C).
- La web sin conexión: sigue siendo solo en línea, como hoy.

## Anti-metas

- Que dos dispositivos se pisen en silencio sin que nadie lo sepa: se acepta "gana la última escritura" por página, pero debe estar documentado en la interfaz de ayuda o el README.
- Que una página rompa la sincronización de lo demás (tareas, eventos).

## Enfoques considerados

A) Texto con Markdown por página (elegido, 2026-12-18). B) Editor de bloques: en React Native no hay una librería buena, el móvil sería otro proyecto. C) CRDT: reescribe la sincronización sin necesidad para un solo usuario. Se eligió A por ser barata, sincronizable con lo que ya existe y ampliable a B.

## Diseño

**Entidad `note`**: `note_id` (lo genera el cliente), `parent_id` (nulo en la raíz), `title`, `body` (Markdown), `created_at`, `updated_at`, `deleted`. Orden en el árbol: por fecha de creación.

**Reglas**
- Título hasta 200 caracteres (puede estar vacío: se muestra "Sin título"), cuerpo hasta 20 000. Se cuentan caracteres, no bytes. Validación en el backend, como `ValidateEvent`.
- Borrar una página borra sus subpáginas (todas con tombstone, para que la sincronización las propague).
- Una página cuyo padre no existe o fue borrado se muestra en la raíz.
- Mover una página: el padre elegido no puede ser ella misma ni una descendiente; el cliente lo impide. El backend solo rechaza un `parent_id` igual al propio id: no exige que el padre exista, porque en una sincronización sin conexión el hijo puede llegar antes que el padre o después de que otro dispositivo borró al padre. Si dos dispositivos mueven páginas a la vez puede formarse un ciclo; los clientes lo toleran mostrando en la raíz las páginas del ciclo.
- Conflictos: gana la última escritura por página (`updated_at` del servidor), como el resto de entidades.

**Plan Free**: `MaxNotes` en `plan.Limits`: Free 20, Pro ilimitado; cuentan todas las páginas, incluidas subpáginas. Se añade `ResourceNote` y `notes` al uso y límites que ya devuelve `GET /plan`, y a los avisos de límite (web y móvil). Además, un tope de almacenamiento por usuario, como los demás recursos (`odd/tasks/storage-caps.md`).

**Backend**: migración (tabla `notes` con índice `(user_id, updated_at)`), modelo y validación, store (crear idempotente, actualizar, borrar con tombstone, contar), rutas `/api/notes`, y la entidad `note` en `GET /api/sync` y `POST /api/sync/push`.

**Web**: ruta `/notes` y `/notes/[id]` con la barra lateral de árbol (expandir y contraer, "Nueva página", "Nueva subpágina"), título grande editable y cuerpo en un área de texto, con guardado automático. Entrada "Notas" en la navegación. En ancho estrecho, el árbol y la página pasan a ser dos pantallas.

**Lista del backend**: `GET /api/notes` devuelve el árbol sin el cuerpo (títulos y `parent_id`); `GET /api/notes/{id}` devuelve la página completa. La sincronización sí lleva el cuerpo.

**Móvil**: tabla `notes` (migración SQLite), repositorio, outbox y aplicación de cambios remotos como el resto de entidades; pantalla de árbol con sangría y pantalla de edición con guardado local inmediato. Flujo observado en AppFlowy móvil (2026-12-18): la lista es un árbol con un "+" que crea una página en blanco y la abre al instante, con el título grande en negrita ("Untitled" mientras está vacío) y el teclado listo; arriba, flecha atrás y un menú "⋯". Lo copiamos así; la barra de formato sobre el teclado queda para la versión de bloques. Textos en español e inglés.

## Orden de entrega

1. Backend con pruebas.
2. Web.
3. Móvil.

Cada parte se revisa y se publica por separado; la 2 y la 3 dependen de la 1.

## Decisiones mías (a revisar)

- Límite Free de 20 páginas.
- Título 200 y cuerpo 20 000 caracteres.
- Orden por creación, sin ordenar a mano.
- Sin papelera: borrar es definitivo (el tombstone solo sirve para sincronizar).
- En el móvil, "Notas" como pestaña nueva. Con seis pestañas la barra queda justa con la fuente grande; la alternativa es una entrada en Configuración.

## Para quien lo construya

- `POST /api/sync/push` acepta hasta 1 MiB por petición (el resto de rutas, 64 KiB): el cliente móvil debe partir los lotes por tamaño además de por número de cambios, o un lote con muchas notas largas recibe 413 completo.
- `GET /api/notes` devuelve resúmenes sin el campo `body`; nunca se debe guardar una página construida desde un resumen.
- Pendiente conocido: el pull manda todos los cuerpos en una respuesta (en Free son unos 400 KB; con cientos de páginas largas en Pro habría que paginar). Un `PUT` puede formar un ciclo de padres; los clientes lo muestran en la raíz.
- Seguir el patrón de `events` en backend (`createIdempotent`, `ReplayEvent`, `guardEvent`) y en el móvil (`EventSqlRepository`, `OutboxWriter`, `RemoteChangesApplier`).
- Las migraciones del backend solo se añaden al final y deben ser idempotentes.
