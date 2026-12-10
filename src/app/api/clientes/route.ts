import { guardPlant } from "@/server/access";
import { catalogFailure, catalogName, listClients, readCatalogChange } from "@/server/client-catalog";
import { json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function GET(request: Request) {
  try {
    await guardPlant("plant.read");
    const params = new URL(request.url).searchParams;
    const page = Number(params.get("page") || 1);
    const limit = Number(params.get("limit") || 25);
    if (!Number.isInteger(page) || page < 1 || page > 1_000_000 || !Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new RequestError("La página o el límite no son válidos.", 400);
    return json(await listClients((params.get("search") || "").trim().slice(0, 250), limit, (page - 1) * limit));
  } catch (error) {
    return catalogFailure(error, "No se pudieron consultar los clientes.");
  }
}

export async function POST(request: Request) {
  try {
    const body = await readCatalogChange(request);
    const { rows } = await postgresPool().query(
      "insert into public.clientes (nombre) values ($1) returning id::text, nombre as name",
      [catalogName(body.nombre)],
    );
    return json(rows[0], 201);
  } catch (error) {
    return catalogFailure(error, "No se pudo crear el cliente.", "Ya existe un cliente con ese nombre.");
  }
}
