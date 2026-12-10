import { catalogFailure, catalogId, catalogName, readCatalogChange } from "@/server/client-catalog";
import { json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await readCatalogChange(request);
    const { rows } = await postgresPool().query(`
      insert into public.referencias (cliente_id, nombre)
      select id, $2 from public.clientes where id = $1 returning id::text, nombre as name
    `, [catalogId((await params).id), catalogName(body.nombre)]);
    if (!rows[0]) throw new RequestError("El cliente no existe.", 404);
    return json(rows[0], 201);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "23503")
      return json({ error: "El cliente no existe." }, 404);
    return catalogFailure(error, "No se pudo crear la referencia.", "Esta referencia ya existe para este cliente");
  }
}
