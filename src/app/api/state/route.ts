import { failure, json, readBody } from "@/server/http";
import { commit, getSnapshot, isPlantState } from "@/server/plant-repository";
import { guardPlant, requireSameSite } from "@/server/access";
import { authorizePlantWrite } from "@/server/plant-access";
import { normalizeState } from "@/features/plant/normalize";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await guardPlant("plant.read");
    const snapshot = await getSnapshot();
    return json(
      session ? { ...snapshot, state: normalizeState(snapshot.state) } : snapshot,
      200,
      { ETag: `"${snapshot.revision}"` },
    );
  } catch (error) {
    return failure(error, 500, "No se pudo leer el estado de la planta.");
  }
}

export async function PUT(request: Request) {
  let session;
  try {
    requireSameSite(request);
    session = await guardPlant("plant.read");
    if (session && request.headers.get("x-plant-account") !== session.id)
      return json({ error: "La sesión cambió. Vuelve a abrir la página." }, 403);
    if (session && !session.permissions.some(permission =>
      permission === "plant.write" || permission === "routes.write" || permission === "settings.write",
    )) return json({ error: "Tu rol solo puede consultar la planta." }, 403);
  } catch (error) {
    return failure(error, 500, "No se pudo verificar el acceso a la planta.");
  }
  const expected = Number(request.headers.get("if-match")?.replaceAll('"', ""));
  const id = request.headers.get("x-request-id")?.trim();
  if (!id || id.length > 120)
    return json(
      { error: "Falta el identificador idempotente de la escritura." },
      400,
    );
  let state: unknown;
  try {
    state = JSON.parse(
      (await readBody(request, 4 * 1024 * 1024)).toString("utf8"),
    );
  } catch (error) {
    return failure(error, 400, "JSON no válido.");
  }
  if (!isPlantState(state))
    return json({ error: "La estructura de datos no es válida." }, 400);
  try {
    const { kind, snapshot } = await commit(
      state, expected, id,
      session ? (current, next) => authorizePlantWrite(session, current, next) : undefined,
    );
    const { revision, lastBackupAt, lastBackupFile } = snapshot;
    if (kind === "conflict")
      return json(
        { revision, error: "Los datos cambiaron en otra sesión." },
        409,
      );
    const duplicate = kind === "duplicate";
    return json(
      {
        ok: true,
        duplicate,
        revision,
        lastBackupAt,
        lastBackupFile,
        state: duplicate ? snapshot.state : undefined,
      },
      200,
      { ETag: `"${revision}"` },
    );
  } catch (error) {
    return failure(error, 500, "No se pudo guardar el estado de la planta.");
  }
}
