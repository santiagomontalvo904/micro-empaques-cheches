import { guardPlant } from "@/server/access";
import { catalogFailure, catalogId, catalogName, readCatalogChange, readClient } from "@/server/client-catalog";
import { json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";
import { signThumbnails } from "@/server/reference-sheets";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    await guardPlant("plant.read");
    const { client, references } = await readClient(catalogId((await params).id));
    const signed = await signThumbnails(references);
    return json({ client, references: references.map(({ path, ...reference }) => ({
      ...reference, thumbnail: path ? signed.get(path) : undefined,
    })) });
  } catch (error) {
    return catalogFailure(error, "No se pudo consultar el cliente.");
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const body = await readCatalogChange(request);
    const { rows } = await postgresPool().query(
      "update public.clientes set nombre = $2 where id = $1 returning id::text, nombre as name",
      [catalogId((await params).id), catalogName(body.nombre)],
    );
    if (!rows[0]) throw new RequestError("El cliente no existe.", 404);
    return json(rows[0]);
  } catch (error) {
    return catalogFailure(error, "No se pudo actualizar el cliente.", "Ya existe un cliente con ese nombre.");
  }
}
