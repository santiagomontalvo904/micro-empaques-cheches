import { authClient, emailField, field, passwordField, readAccessBody, requirePermission, uuidField } from "@/server/access";
import { failure, json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function GET(request: Request) {
  try {
    await requirePermission("users.read");
    const params = new URL(request.url).searchParams;
    const search = field(params.get("q"), "búsqueda", 120, true);
    const inactive = params.get("inactive") === "1";
    const limit = Number(params.get("limit") || 50);
    if (![25, 50, 100].includes(limit)) throw new RequestError("Límite no válido.", 400);
    const { rows } = await postgresPool().query(`
      select p.id, p.name, u.email, p.job_title as "jobTitle", p.active, p.role_id as "roleId",
             r.name as "roleName", u.last_sign_in_at as "lastSignIn"
      from micro_empaques.access_users p
      join auth.users u on u.id = p.id
      join micro_empaques.access_roles r on r.id = p.role_id
      where (p.active or $2) and
        (position(lower($1) in lower(p.name)) > 0 or position(lower($1) in lower(u.email)) > 0)
      order by lower(p.name), p.id limit $3
    `, [search, inactive, limit + 1]);
    return json({ users: rows.slice(0, limit), more: rows.length > limit });
  } catch (error) {
    return failure(error, 500, "No se pudieron consultar los usuarios.");
  }
}

async function getRole(roleId: string) {
  const { rows } = await postgresPool().query<{ system_admin: boolean }>(
    "select system_admin from micro_empaques.access_roles where id = $1", [roleId],
  );
  if (!rows[0]) throw new RequestError("El rol seleccionado no existe.", 400);
  return rows[0];
}

export async function POST(request: Request) {
  try {
    await requirePermission("users.write");
    const body = await readAccessBody(request);
    const name = field(body.name, "nombre", 120);
    const jobTitle = field(body.jobTitle, "cargo", 120, true);
    const email = emailField(body.email);
    const password = passwordField(body.password, 12);
    const roleId = uuidField(body.roleId);
    await getRole(roleId);
    const client = authClient("secret");
    const { data, error } = await client.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) {
      if (error?.code === "email_exists" || error?.code === "user_already_exists")
        throw new RequestError("El correo ya está registrado en Supabase Auth.", 409);
      if (error?.status === 400 || error?.status === 422)
        throw new RequestError("Supabase rechazó el correo o la contraseña.", 400);
      throw new RequestError("Supabase Auth no pudo crear la cuenta.", 503);
    }
    try {
      await postgresPool().query(`
        insert into micro_empaques.access_users (id, name, job_title, role_id)
        values ($1, $2, $3, $4)
      `, [data.user.id, name, jobTitle, roleId]);
    } catch (error) {
      const { error: cleanup } = await client.admin.deleteUser(data.user.id);
      if (cleanup) console.error("No se pudo revertir el alta de un usuario de Auth.", cleanup.code);
      throw error;
    }
    return json({ ok: true }, 201);
  } catch (error) {
    return failure(error, 500, "No se pudo crear la cuenta.");
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("users.write");
    const body = await readAccessBody(request);
    const id = uuidField(body.id);
    const db = postgresPool();
    const { rows } = await db.query<{ roleId: string; active: boolean; systemAdmin: boolean }>(`
      select p.role_id as "roleId", p.active, r.system_admin as "systemAdmin"
      from micro_empaques.access_users p
      join micro_empaques.access_roles r on r.id = p.role_id where p.id = $1
    `, [id]);
    const user = rows[0];
    if (!user) throw new RequestError("La cuenta ya no existe.", 404);
    if (body.password !== undefined) {
      if (user.systemAdmin)
        throw new RequestError("Cambia la contraseña de administrador en Supabase Auth.", 403);
      const password = passwordField(body.password, 12);
      const { error } = await authClient("secret").admin.updateUserById(id, { password });
      if (error) throw new RequestError("Supabase Auth rechazó el cambio de contraseña.", 400);
      await db.query("delete from micro_empaques.access_sessions where user_id = $1", [id]);
    } else {
      const name = field(body.name, "nombre", 120);
      const jobTitle = field(body.jobTitle, "cargo", 120, true);
      const roleId = uuidField(body.roleId);
      const active = body.active;
      if (typeof active !== "boolean") throw new RequestError("Selecciona un estado válido.", 400);
      if ((actor.id === id || user.systemAdmin) && (!active || user.roleId !== roleId))
        throw new RequestError("El rol y el estado de las cuentas administradoras están protegidos.", 403);
      await getRole(roleId);
      const result = await db.query(`
        with updated as (
          update micro_empaques.access_users set name = $2, job_title = $3, role_id = $4, active = $5
          where id = $1 and role_id = $6 and active = $7 returning id
        ), revoked as (
          delete from micro_empaques.access_sessions
          where user_id in (select id from updated) and not $5::boolean
        )
        select id from updated
      `, [id, name, jobTitle, roleId, active, user.roleId, user.active]);
      if (!result.rowCount) throw new RequestError("La cuenta cambió. Vuelve a cargarla.", 409);
    }
    return json({ ok: true });
  } catch (error) {
    return failure(error, 500, "No se pudo actualizar la cuenta.");
  }
}
