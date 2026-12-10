# Micro Empaques Cheches · servicio local

La aplicación organiza la planeación de planta, las diez rutas de producción, las colas por proceso y el registro de cantidades. Se ejecuta en el computador anfitrión de planta y sincroniza las terminales de la red local mediante un servicio Node.js.

## Requisitos e inicio

- Windows con Node.js 20.9 o posterior. El primer inicio instala las dependencias y compila Next.js.
- Descomprime el paquete en el computador anfitrión y ejecuta `INICIAR.bat`.
- También puedes abrir `ABRIR APLICACION.bat` o `ABRIR PLANEACION.bat`. En el primer inicio se crean en el Escritorio los accesos directos **Micro Empaques Cheches** y **Planeacion de planta - Micro Empaques Cheches**. El segundo abre directamente la sección Planeación.
- Si aún no existe configuración, el iniciador crea `config.local.bat` con datos en `%USERPROFILE%\Documents\Codex\MicroEmpaquesCheches-Datos` y respaldos en `%USERPROFILE%\Documents\Codex\MicroEmpaquesCheches-Respaldos`, que coincide con la instalación local previa.
- El iniciador comprueba Node.js, levanta el servicio en una ventana aparte, espera su confirmación y abre la aplicación en el navegador. Mantén abierta la ventana del servicio durante el turno. Si ya hay un servicio activo en el puerto 4173, solo abre la app.
- Usa uno de los archivos `.bat`. El inicio general abre `http://localhost:4173/` y Planeación abre `http://localhost:4173/planeacion`.
- Para cambiar las ubicaciones, edita `config.local.bat`. Configura una carpeta de respaldo en otro disco si necesitas protección frente a una falla del disco principal.
- El navegador abre `http://localhost:4173` automáticamente. En una instalación local nueva aparecen órdenes DEMO pendientes, una por cada ruta, para revisar los tableros. La información local queda en `planta.json` dentro de la carpeta de datos.

Para inicio manual, define ambas carpetas e inicia la aplicación:

```powershell
$env:DATA_DIR = 'C:\MicroEmpaques\datos'
$env:BACKUP_DIR = 'D:\MicroEmpaquesCheches\Respaldos'
$env:REQUIRE_SEPARATE_BACKUP = '1'
npm ci
npm run build
npm start
```

## Planeación

En **Planeación**, busca por número de orden, cliente o referencia, o filtra por estado. La tabla muestra las órdenes de corrugado y convertidora, la ruta, la meta de cajas y la fecha de despacho. Pulsa el icono del ojo para abrir el detalle de la orden.

La columna **Ficha técnica** muestra la imagen de la referencia. Las cuentas con permiso para modificar Configuración pueden subirla, reemplazarla o eliminarla desde **Planeación** o **Clientes**. La ficha se guarda en Supabase Storage y se comparte entre las órdenes de la misma referencia. Al reemplazarla o eliminarla, Supabase retira el archivo anterior.

En **Administración**, abre **Operarios** para gestionar los códigos y nombres del personal o **Máquinas por proceso** para gestionar los equipos de cada área. Cada catálogo guarda su propio borrador. La asignación de máquinas a las órdenes se administra en **Asignación de máquinas**.

## Rutas de producción

En **Operación → Rutas de producción** puedes agregar, editar o eliminar rutas y ordenar sus operaciones. Pulsa **Guardar cambios** para confirmar el catálogo. Las órdenes ya cargadas conservan su secuencia y su historial. Usa el código de planeación para identificar la ruta en el Excel, incluso después de renombrarla o eliminar otra ruta.

Las rutas iniciales siguen el orden de la lista:

1. Corrugador → Convertidora → Guillotina → Impresoras → Laminadoras → Troqueladoras → Despique → Contada → Estresada → Despachos.
2. Corrugador → Convertidora → Guillotina → Impresoras → Laminadoras → Troqueladoras → Despique → Pegadoras → Contada → Estresada → Despachos.
3. Corrugador → Convertidora → Guillotina → Impresoras → Laminadoras → Troqueladoras → Despique → Pegadoras → Contada → Zunchada → Despachos.
4. Corrugador → Convertidora → Guillotina → Impresoras → Laminadoras → Troqueladoras → Despique → Pegadoras → Contada → Encajada → Despachos.
5. Corrugador → Convertidora → Convertidora → Guillotina → Guillotina → Impresoras → Laminadoras → Laminadoras → Troqueladoras → Despique → Contada → Estresada → Despachos.
6. Corrugador → Corrugador → Convertidora → Convertidora → Guillotina → Guillotina → Impresoras → Laminadoras → Laminadoras → Troqueladoras → Despique → Contada → Estresada → Despachos.
7. Corrugador → Convertidora → Laminadoras → Cuchillos / score → Flexográfica → Pegadoras → Zunchada → Despachos.
8. Corrugador → Convertidora → Guillotina → Laminadoras → Flexográfica → Pegadoras → Zunchada → Despachos.
9. Corrugador → Convertidora → Guillotina → Impresoras → Laminadoras → Flexográfica → Troqueladoras → Despique → Contada → Estresada → Despachos.
10. Corrugador → Convertidora → Guillotina → Impresoras → Laminadoras → Troqueladoras → Despique → Pegada manual → Contada → Estresada → Despachos.

Las operaciones repetidas se conservan como pasos separados. Flexográfica tiene su propia cola y no se mezcla con Impresoras. Contada, Estresada, Zunchada y Encajada también tienen colas distintas. Pegadoras incluye la máquina de caja regular.

## Tableros y producción

El **Resumen de planta** presenta el cliente, la referencia y las órdenes relacionadas. Los indicadores y la actividad se calculan a partir de las órdenes e historiales guardados.

El **Tablero de estaciones** tiene una cola por operación. Todas las órdenes pendientes aparecen en cada etapa que les corresponde según su ruta; por ejemplo, una orden de Ruta 1 sin avance aparece pendiente en Corrugadores. Corrugación y convertidora pueden avanzar en paralelo. Las operaciones posteriores solo reciben la cantidad que liberaron sus pasos anteriores y, para el laminado compartido, ambas ramas.

La pantalla de programación de máquinas muestra el equipo previsto por operación. En **Operarios** se administra el catálogo de códigos y nombres, y los registros muestran el nombre junto al código. En Vista de operario, cada tarea requiere escoger una máquina y pulsar Iniciar antes de registrar cantidad. Después se puede cerrar jornada o liberar una operación. El modo operario oculta las demás secciones y deja Vista de operario y Tablero de estaciones disponibles; es un control de pantalla, no un inicio de sesión ni un permiso de seguridad.

Despacho registra unidades despachadas y averías aparte. La cola **Entregado a cliente** registra la cantidad efectivamente recibida; ese registro no cambia el total despachado ni las averías.

## Sincronización, respaldos y recuperación

El computador anfitrión ejecuta el servicio central todo el turno. En cada terminal de la misma red de planta abre `http://IP-DEL-ANFITRION:4173`; permite Node.js en el Firewall solo para la red privada de planta. La aplicación consulta el servidor cada cinco segundos y cada terminal conserva su selección de área y máquina, por lo que el monitor de coordinación mantiene la vista completa mientras cada terminal puede mostrar su máquina. Este servicio está preparado para la LAN de planta; para acceder desde fuera de esa red hace falta una VPN o una instalación remota protegida. No expongas el puerto directamente a Internet.

Los registros de producción, liberación, despacho y entrega solo aparecen confirmados después de que el servidor sincronice el archivo principal y su respaldo. Mientras esperan, el encabezado indica **Pendiente de confirmación**. Una liberación pendiente permanece en su estación hasta que el servidor confirma el registro. Las escrituras usan revisiones e identificadores idempotentes. Ante una revisión incompatible, la app conserva el cambio pendiente en la cola durable cuando está disponible. El encabezado permite descartarlo y cargar la revisión central tras confirmar.

Por cada escritura, el servidor sincroniza el JSON y una copia versionada de la misma revisión. Al iniciar, recupera la revisión válida más alta si el archivo principal falta, está dañado o quedó atrasado. Para restaurar manualmente, detén el servicio y conserva una copia del archivo actual antes de reemplazar `DATA_DIR\planta.json` por el respaldo elegido. Es recomendable conectar un UPS al computador anfitrión y al router o switch.

La aplicación intenta mantener una cola en IndexedDB con durabilidad estricta y una copia recuperable local. Cuando IndexedDB no está disponible, el registro requiere conexión al servidor. `localStorage` por sí solo no garantiza sincronización física a disco; considera una acción guardada cuando la interfaz muestre confirmación del servidor.

## Verificación y alcance

La instalación en el computador anfitrión, la apertura del Firewall privado y el acceso entre terminales de la LAN se comprueban físicamente en planta.

La app se ejecuta con almacenamiento local por defecto. Si usas la [conexión opcional a Supabase](README.md#conectar-supabase), las nuevas revisiones y los nuevos adjuntos se guardan en PostgreSQL. La [configuración de usuarios y roles](README.md#usuarios-y-roles-en-supabase) habilita el inicio de sesión de planta con Supabase Auth y guarda los permisos en la misma base.
