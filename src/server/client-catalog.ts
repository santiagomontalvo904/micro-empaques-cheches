import "server-only";
import { field, guardPlant, readAccessBody, requireSameSite } from "./access";
import { failure, json, RequestError } from "./http";
import { postgresPool } from "./postgres";
import type { ClientReference, ClientSummary } from "@/features/clients/types";

export function catalogId(id: string) {
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n)
    throw new RequestError("El identificador no es válido.", 400);
  return id;
}

export async function readCatalogChange(request: Request) {
  await guardPlant("settings.write");
  return readAccessBody(request);
}

export async function guardSheetChange(request: Request) {
  await guardPlant("settings.write");
  requireSameSite(request);
}

export function catalogName(value: unknown) {
  return field(value, "nombre", 250);
}

export function catalogFailure(error: unknown, fallback: string, duplicate?: string) {
  if ((error as NodeJS.ErrnoException)?.code === "23505" && duplicate)
    return json({ error: duplicate }, 409);
  return failure(error, 500, fallback);
}

export async function listClients(search: string, limit: number, offset: number) {
  const { rows } = await postgresPool().query<{ clients: ClientSummary[]; total: number }>(`
    with matches as (
      select id, nombre from public.clientes
      where $1 = '' or position(lower($1) in lower(replace(nombre, '_', ' '))) > 0
    ), page as (
      select id, nombre from matches order by lower(nombre), id limit $2 offset $3
    ), refs as (
      select r.cliente_id, count(*)::int as count, count(r.ficha_tecnica_path)::int as fichas
      from public.referencias r join page on page.id = r.cliente_id group by r.cliente_id
    ), ords as (
      select o.cliente_id, count(*)::int as count
      from public.ordenes o join page on page.id = o.cliente_id group by o.cliente_id
    )
    select (select count(*)::int from matches) as total,
      coalesce(json_agg(json_build_object('id', p.id::text, 'name', p.nombre, 'references',
        coalesce(refs.count, 0), 'withSheet', coalesce(refs.fichas, 0), 'orders', coalesce(ords.count, 0))
        order by lower(p.nombre), p.id) filter (where p.id is not null), '[]'::json) as clients
    from page p left join refs on refs.cliente_id = p.id left join ords on ords.cliente_id = p.id
  `, [search.replaceAll("_", " "), limit, offset]);
  return rows[0];
}

export async function readClient(id: string) {
  const pool = postgresPool();
  const { rows } = await pool.query<{ id: string; name: string }>(
    "select id::text, nombre as name from public.clientes where id = $1", [id],
  );
  if (!rows[0]) throw new RequestError("El cliente no existe.", 404);
  const { rows: references } = await pool.query<ClientReference & { path: string | null }>(`
    select id::text, cliente_id::text as "clientId", cliente as "clientName",
      referencia as name, activo as active, tiene_ficha as "hasSheet",
      ficha_tecnica_actualizada_at as "sheetUpdatedAt", ordenes::int as orders,
      ficha_tecnica_path as path
    from public.v_referencias where cliente_id = $1 order by lower(referencia), id
  `, [id]);
  return { client: rows[0], references };
}
