import { catalogFailure, catalogId, catalogName, readCatalogChange } from "@/server/client-catalog";
import { json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await readCatalogChange(request);
    if (body.activo !== undefined && typeof body.activo !== "boolean")
      throw new RequestError("El estado activo no es válido.", 400);
    const name = body.nombre === undefined ? null : catalogName(body.nombre);
    if (name === null && body.activo === undefined)
      throw new RequestError("Indica el nombre o el estado de la referencia.", 400);
    const { rows } = await postgresPool().query(`
      update public.referencias set nombre = coalesce($2, nombre), activo = coalesce($3, activo)
      where id = $1 returning id::text, nombre as name, activo as active
    `, [catalogId((await params).id), name, body.activo ?? null]);
    if (!rows[0]) throw new RequestError("La referencia no existe.", 404);
    return json(rows[0]);
  } catch (error) {
    return catalogFailure(error, "No se pudo actualizar la referencia.", "Esta referencia ya existe para este cliente");
  }
}
