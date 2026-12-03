# M5e: cambios sin sincronizar (cliente móvil)

## Intención
Hoy la app avisa que hay cambios que requieren atención, pero no permite verlos ni resolverlos.
Un cambio aparcado además impide que ese elemento reciba cambios del servidor.
La persona debe poder ver qué falló y por qué, y reintentarlo o descartarlo.

## Alcance
Incluye: pantalla de cambios aparcados, reintentar, descartar y aislar el cambio malo ante un HTTP 400.
No incluye: cambios en el backend, edición del cambio desde la pantalla, notificaciones (M6), reintentos automáticos de aparcados.
Anti-objetivos: alarmar (PRODUCT.md: calma y discreción) o perder datos sin confirmación.

## Restricciones
Offline-first; presentación no importa infraestructura; textos en es y en; WCAG 2.1 AA;
el estado no se comunica solo con color; no modificar migraciones ya publicadas.

## Enfoques para recuperar la versión del servidor al descartar
1. **Marcar descarga completa para la próxima sincronización (elegido).** Funciona sin conexión, sin tocar el backend. El valor local se ve hasta que vuelva la red.
2. Restaurar en el momento: resultado inmediato, pero solo con conexión y con un camino aparte.
3. Copia anterior de cada elemento: instantáneo y offline, pero exige migración, tocar todos los repositorios y puede estar desactualizada.

## Pantalla
- La línea de estado de Panel y Config se puede tocar cuando hay cambios aparcados y abre la pantalla.
- Una fila por elemento: tipo, nombre (también si está borrado localmente), acción (guardar, borrar, iniciar, pausar, completar),
  estado (bloqueado o rechazado) con explicación traducida y el mensaje del servidor como detalle.
- Por fila: Reintentar y Descartar. Arriba: Reintentar todo. No hay "Descartar todo".
- Sin elementos aparcados: estado vacío.

## Reintentar
Devuelve a pendiente los cambios aparcados del elemento, conservando su orden, y pide sincronizar de inmediato.
Sin conexión quedan esperando.

## Descartar
- Pide confirmación y dice que se pierden todos los cambios sin subir de ese elemento (aparcados y pendientes).
- Elemento que el servidor nunca vio (`origin = create`): se borra del teléfono junto con lo que depende solo de él
  (subtareas y vínculos de una tarea; vínculos de una etiqueta). Las tareas de una lista nueva quedan sin lista.
  La confirmación lo dice.
- Elemento conocido por el servidor: se quitan sus cambios de la cola y se marca descarga completa (`since=0`).
  La marca sobrevive a reinicios y solo se limpia cuando se aplica una descarga completa pedida después de marcarla
  (una sincronización ya en curso no la limpia ni la pisa con su cursor).
- Descartar un borrado de lista no vuelve a asignar las tareas que ya se desvincularon.

## Error HTTP 400
Un lote rechazado con 400 se divide y reenvía hasta aislar los cambios que fallan solos; solo esos quedan rechazados.
El orden por id se mantiene.

## Pruebas
TDD con Jest para repositorio, motor y pantalla; typecheck y lint limpios; recorrido en emulador contra el backend real.

## A criterio de quien implemente
Nombres de módulos y componentes, cómo persistir la marca, y la disposición visual dentro de DESIGN.md.
