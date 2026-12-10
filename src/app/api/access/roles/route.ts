import { permissions, reservedPermissions, type AccessRole, type Permission } from "@/features/access/permissions";
import { field, readAccessBody, requirePermission, uuidField } from "@/server/access";
import { failure, json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function GET() {
  try {
    await requirePermission("roles.read");
    const { rows } = await postgresPool().query<AccessRole>(`
      select id, name, description, permissions, system_admin as "systemAdmin"
      from micro_empaques.access_roles order by system_admin desc, lower(name)
    `);
    return json({ roles: rows.map(role => ({
      ...role,
      permissions: role.systemAdmin ? permissions : role.permissions.filter(value =>
        permissions.includes(value) && !reservedPermissions.includes(value)),
    })) });
  } catch (error) {
    return failure(error, 500, "No se pudieron consultar los roles.");
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("roles.write");
    const body = await readAccessBody(request);
    const id = body.id == null ? null : uuidField(body.id);
    const name = field(body.name, "nombre", 80);
    const description = field(body.description, "descripción", 300, true);
    if (!Array.isArray(body.permissions) || body.permissions.some(
      (value) => !permissions.includes(value) || reservedPermissions.includes(value),
    )) throw new RequestError("El rol incluye permisos que no se pueden asignar.", 400);
    const allowed = [...new Set<Permission>(body.permissions)];
    if (["plant.write", "routes.write", "settings.write"].some(
      permission => allowed.includes(permission as Permission),
    ) && !allowed.includes("plant.read"))
      throw new RequestError("Los cambios de planta requieren permiso de consulta.", 400);
    const pool = postgresPool();
    const result = id ? await pool.query<{ id: string }>(`
      update micro_empaques.access_roles set name = $1, description = $2, permissions = $3
      where id = $4 and not system_admin returning id
    `, [name, description, allowed, id]) : await pool.query<{ id: string }>(`
      insert into micro_empaques.access_roles (name, description, permissions)
      values ($1, $2, $3) returning id
    `, [name, description, allowed]);
    if (!result.rows[0]) throw new RequestError("El rol del sistema está protegido o el rol no existe.", 403);
    return json(result.rows[0], id ? 200 : 201);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "23505")
      return json({ error: "Ya existe un rol con ese nombre." }, 409);
    return failure(error, 500, "No se pudo guardar el rol.");
  }
}
