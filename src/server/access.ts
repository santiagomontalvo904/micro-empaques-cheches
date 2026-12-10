import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { GoTrueClient } from "@supabase/auth-js";
import { permissions, reservedPermissions, type AccessSession, type Permission } from "@/features/access/permissions";
import { RequestError, readBody } from "./http";
import { postgresPool } from "./postgres";

export const accountsEnabled = process.env.PLANT_AUTH_ENABLED === "1";
const cookieName = "mc_plant_session";
const sessionSeconds = 12 * 60 * 60;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const validToken = (token?: string): token is string => Boolean(token && /^[A-Za-z0-9_-]{43}$/.test(token));

export function authClient(keyType: "public" | "secret") {
  const url = process.env.SUPABASE_URL;
  const key = keyType === "public"
    ? process.env.SUPABASE_PUBLISHABLE_KEY
    : process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new RequestError("Falta configurar Supabase Auth.", 503);
  return new GoTrueClient({
    url: new URL("/auth/v1", url).toString(),
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
    fetch: (input, init) => fetch(input, {
      ...init,
      signal: AbortSignal.timeout(10000),
    }),
  });
}

export async function getAccessSession(): Promise<AccessSession | null> {
  if (!accountsEnabled) return null;
  const token = (await cookies()).get(cookieName)?.value;
  if (!validToken(token)) return null;
  const { rows } = await postgresPool().query<AccessSession & { systemAdmin: boolean }>(`
    select p.id, p.name, u.email, r.name as role, r.permissions, r.system_admin as "systemAdmin"
    from micro_empaques.access_sessions s
    join micro_empaques.access_users p on p.id = s.user_id
    join micro_empaques.access_roles r on r.id = p.role_id
    join auth.users u on u.id = p.id
    where s.token_hash = $1 and s.expires_at > now() and p.active
      and (u.banned_until is null or u.banned_until <= now())
  `, [hashToken(token)]);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    permissions: row.systemAdmin
      ? permissions
      : row.permissions.filter((value) => permissions.includes(value) && !reservedPermissions.includes(value)),
  };
}

export async function requirePermission(permission: Permission) {
  const session = await getAccessSession();
  if (!session)
    throw new RequestError(accountsEnabled ? "Inicia sesión para continuar." : "Activa las cuentas de planta en la configuración del servidor.", accountsEnabled ? 401 : 503);
  if (!session.permissions.includes(permission))
    throw new RequestError("Tu rol no tiene permiso para esta acción.", 403);
  return session;
}

export async function guardPlant(permission: Permission) {
  return accountsEnabled ? requirePermission(permission) : null;
}

function cookieOptions(request: Request) {
  return {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https",
    sameSite: "strict" as const,
    path: "/",
  };
}

export async function closeSession(request: Request) {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (accountsEnabled && validToken(token))
    await postgresPool().query("delete from micro_empaques.access_sessions where token_hash = $1", [hashToken(token)]);
  jar.set(cookieName, "", { ...cookieOptions(request), maxAge: 0 });
}

export async function openSession(request: Request, email: string, password: string) {
  if (!accountsEnabled) throw new RequestError("Las cuentas de planta aún están desactivadas.", 503);
  const client = authClient("public");
  const { data, error } = await client.signInWithPassword({ email, password });
  if (error || !data.user) {
    if (error?.status === 429) throw new RequestError("Espera antes de volver a intentar.", 429);
    if (error && (!error.status || error.status >= 500))
      throw new RequestError("El servicio de inicio de sesión no responde.", 503);
    throw new RequestError("El correo o la contraseña no son válidos.", 401);
  }
  // Supabase verifies credentials. The web app keeps a separate, revocable session.
  await client.signOut({ scope: "local" });
  const pool = postgresPool();
  const token = randomBytes(32).toString("base64url");
  const result = await pool.query(`
    insert into micro_empaques.access_sessions (token_hash, user_id, expires_at)
    select $1, id, now() + ($3::integer * interval '1 second')
    from micro_empaques.access_users where id = $2 and active
  `, [hashToken(token), data.user.id, sessionSeconds]);
  if (!result.rowCount) throw new RequestError("Esta cuenta no tiene acceso activo a la planta.", 403);
  await closeSession(request);
  (await cookies()).set(cookieName, token, { ...cookieOptions(request), maxAge: sessionSeconds });
  await pool.query("delete from micro_empaques.access_sessions where expires_at <= now()");
}

export function requireSameSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none")
    throw new RequestError("Solicitud fuera de la aplicación.", 403);
}

export async function readAccessBody(request: Request) {
  requireSameSite(request);
  if (!request.headers.get("content-type")?.match(/^application\/json(?:;|$)/i))
    throw new RequestError("Se requiere una solicitud JSON.", 415);
  const body = await readBody(request, 16384);
  try {
    const data: unknown = JSON.parse(body.toString("utf8"));
    if (data && typeof data === "object" && !Array.isArray(data))
      return data as Record<string, unknown>;
  } catch {
    // Return the same validation error for malformed JSON or a non-object body.
  }
  throw new RequestError("La solicitud no es válida.", 400);
}

export function field(value: unknown, label: string, max: number, optional = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > max || (!optional && !text))
    throw new RequestError(`Revisa el campo ${label}.`, 400);
  return text;
}

export function emailField(value: unknown) {
  const email = field(value, "correo", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new RequestError("Escribe un correo válido.", 400);
  return email;
}

export function passwordField(value: unknown, minimum: number) {
  if (typeof value !== "string" || value.length < minimum || Buffer.byteLength(value) > 72)
    throw new RequestError(minimum > 1
      ? `Usa una contraseña de al menos ${minimum} caracteres y máximo 72 bytes.`
      : "Escribe tu contraseña.", 400);
  return value;
}

export function uuidField(value: unknown) {
  if (typeof value !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value))
    throw new RequestError("Selecciona un registro válido.", 400);
  return value;
}
