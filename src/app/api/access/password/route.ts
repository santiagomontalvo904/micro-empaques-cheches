import { authClient, closeSession, getAccessSession, passwordField, readAccessBody } from "@/server/access";
import { failure, json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function POST(request: Request) {
  try {
    const session = await getAccessSession();
    if (!session) throw new RequestError("Inicia sesión para continuar.", 401);
    const body = await readAccessBody(request);
    const current = passwordField(body.current, 1);
    const password = passwordField(body.password, 12);
    const client = authClient("public");
    const { data, error } = await client.signInWithPassword({ email: session.email, password: current });
    if (error || data.user?.id !== session.id)
      throw new RequestError("No se pudo verificar tu contraseña actual.", 401);
    const result = await client.updateUser({ password });
    await client.signOut({ scope: "local" });
    if (result.error) throw new RequestError("Supabase rechazó la nueva contraseña.", 400);
    await postgresPool().query("delete from micro_empaques.access_sessions where user_id = $1", [session.id]);
    await closeSession(request);
    return json({ ok: true });
  } catch (error) {
    return failure(error, 500, "No se pudo cambiar la contraseña.");
  }
}
