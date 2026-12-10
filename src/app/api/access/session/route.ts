import { accountsEnabled, closeSession, emailField, getAccessSession, openSession, passwordField, readAccessBody, requireSameSite } from "@/server/access";
import { failure, json } from "@/server/http";

export async function GET() {
  try {
    return json({ enabled: accountsEnabled, session: await getAccessSession() });
  } catch (error) {
    return failure(error, 500, "No se pudo verificar la sesión.");
  }
}

export async function POST(request: Request) {
  try {
    const body = await readAccessBody(request);
    await openSession(request, emailField(body.email), passwordField(body.password, 1));
    return json({ session: await getAccessSession() });
  } catch (error) {
    return failure(error, 500, "No se pudo iniciar sesión.");
  }
}

export async function DELETE(request: Request) {
  try {
    requireSameSite(request);
    await closeSession(request);
    return json({ ok: true });
  } catch (error) {
    return failure(error, 500, "No se pudo cerrar la sesión.");
  }
}
