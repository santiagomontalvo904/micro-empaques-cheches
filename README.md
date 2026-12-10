# Micro Empaques Cheches

Aplicación web para planeación de planta, asignación de máquinas, seguimiento de órdenes y registro de producción. Usa React, Next.js App Router y TypeScript.

## Ejecutar

Con Node.js 20.9 o posterior:

```sh
npm ci
npm run dev
```

Abre [http://localhost:4173](http://localhost:4173). Para la instalación de planta, ejecuta `npm run build` y luego `npm start`. En Windows, `ABRIR APLICACION.bat` y `ABRIR PLANEACION.bat` instalan y compilan en el primer inicio, cuando faltan las dependencias o la compilación. Después de actualizar el código, ejecuta nuevamente `npm ci` y `npm run build` antes de iniciar el servicio.

## Organización

| Directorio | Responsabilidad |
| --- | --- |
| `src/app` | Rutas del App Router. Resumen, planeación, asignación, operario, estaciones y configuración. |
| `src/app/api` | Endpoints para estado, salud del servicio, vista previa de archivos y adjuntos. |
| `src/features` | Componentes y lógica por área. Órdenes, planeación, producción, configuración y sincronización. |
| `src/components` | Navegación y componentes de interfaz compartidos. |
| `src/types` | Tipos de órdenes, rutas, operaciones, entregas y contratos de la API. |
| `src/server` | Persistencia, respaldos, adjuntos y lectura de Excel/CSV. |

`npm run typecheck` verifica los tipos. `npm run build` valida y genera la compilación de producción.

## Usar los datos de la instalación anterior

Detén el servidor antiguo antes de iniciar Next.js. Usa los mismos valores de `DATA_DIR` y `BACKUP_DIR` de la instalación anterior. El servicio lee el mismo `planta.json`, sus respaldos y las imágenes existentes. En Windows, el iniciador toma esas rutas de `config.local.bat`. En una instalación nueva, los valores predeterminados desde npm son `data/` y `data/backups/`.

Por defecto, la persistencia usa archivos locales. Las terminales de planta acceden al mismo servidor por la red privada. Consulta [la guía de operación](LEEME.md) para configurar el almacenamiento, consultar las órdenes y operar los tableros.

## Conectar Supabase

1. En Supabase, abre **Connect → Session pooler → View parameters**. Copia los valores de conexión al archivo `.env` en la raíz del proyecto.

   ```dotenv
   PLANT_STORAGE=postgres
   DB_HOST=host_del_session_pooler
   DB_PORT=5432
   DB_NAME=postgres
   DB_USER=postgres.referencia_del_proyecto
   DB_PASSWORD=contraseña_de_la_base_de_datos
   ```

   Usa la contraseña de PostgreSQL del proyecto. Las credenciales se usan en el servidor y `.env` está excluido de Git. Si la conexión requiere un certificado de CA personalizado, guarda el certificado PEM y define `DB_SSL_CA` con su ruta.
2. Reinicia la aplicación y abre [la ruta de salud](http://localhost:4173/api/health). La respuesta debe incluir `"ok": true` y `"storage": "postgres"`.

Al usar una base vacía, la app importa la revisión local recuperada desde `DATA_DIR` y `BACKUP_DIR`. Después guarda las nuevas revisiones y los nuevos adjuntos en el esquema `micro_empaques`. Los adjuntos anteriores se pueden seguir consultando desde sus carpetas originales. Conserva esas carpetas si cambias de equipo.

### Usar las tablas existentes de Supabase

Usa `PLANT_STORAGE=supabase` para inicializar la planta desde `public.v_ordenes`, `public.rutas`, `public.maquinas` y `public.operarios`. El primer acceso guarda esa revisión en `micro_empaques.plant_revisions`. Después, la app conserva allí sus cambios de operación y de configuración.

Aplica [la migración del libro de planeación](supabase/migrations/202612040001_planning_workbook.sql) y [la migración de anverso y reverso](supabase/migrations/202612040002_conversion_faces.sql) antes de iniciar esta versión con `PLANT_STORAGE=supabase`.

**Operación → Datos de Supabase** consulta en directo la producción diaria, el resumen, los clientes, las referencias y los parámetros de máquinas. El bloque principal enlaza por orden de corrugado y el bloque de convertidora por orden de convertidora. La ficha de una orden abre sus registros vinculados. Las órdenes quedan por revisar hasta que se confirmen la ruta y la meta en su ficha técnica.

**Rutas de producción** conserva el código de planeación y el orden de los pasos. En modo Supabase, guardar cambios actualiza los pasos en `public.rutas` y guarda la revisión de planta en la misma transacción. El archivo fuente, con sus fórmulas, rangos y reportes, se conserva en `micro_empaques.planning_workbooks`. Las cuentas con permiso para modificar Configuración pueden descargarlo desde **Datos de Supabase**.

### Clientes, referencias y fichas

**Administración → Clientes** usa la conexión PostgreSQL existente para consultar y actualizar el catálogo. Las fichas usan el bucket privado `fichas-tecnicas`. Configura `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el servidor, tal como se muestra en [la plantilla de entorno](.env.example). Si el servidor ya tiene `SUPABASE_SECRET_KEY`, puede usarla como credencial de Storage. Los enlaces firmados caducan en diez minutos.

## Usuarios y roles en Supabase

1. Aplica [la migración de acceso](supabase/migrations/202612020001_plant_access.sql) al proyecto. Crea los roles Administrador, Operación y Consulta en el esquema `micro_empaques`.
2. En **Authentication → Users** de Supabase, crea o identifica al primer administrador. Usa su UUID para asignarle el rol del sistema en el **SQL Editor**.

   ```sql
   insert into micro_empaques.access_users (id, name, role_id)
   select 'UUID_DEL_USUARIO'::uuid, 'Nombre del administrador', id
   from micro_empaques.access_roles
   where system_admin;
   ```

3. Define `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` en el entorno del servidor. Activa `PLANT_AUTH_ENABLED=1` y reinicia cuando el primer administrador esté registrado. Usa HTTPS al alojar la app fuera de localhost.

**Usuarios** crea cuentas y asigna roles. **Roles y permisos** administra el acceso de consulta y los permisos de escritura de planta, rutas y configuración. La consulta de planta incluye los datos compartidos entre sus pantallas. En **Mi cuenta**, cada persona puede cambiar su contraseña. Cuando se exige inicio de sesión, el navegador mantiene los datos de planta en memoria durante la sesión.
