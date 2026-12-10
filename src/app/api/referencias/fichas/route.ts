import { guardPlant } from "@/server/access";
import { catalogFailure } from "@/server/client-catalog";
import { json } from "@/server/http";
import { postgresPool } from "@/server/postgres";
import type { OrderReference } from "@/features/clients/types";

export async function GET() {
  try {
    await guardPlant("plant.read");
    const { rows } = await postgresPool().query<OrderReference & { orderId: string }>(`
      select o.id::text as "orderId", r.id::text, r.nombre as name,
        r.ficha_tecnica_path is not null as "hasSheet",
        r.ficha_tecnica_actualizada_at as "sheetUpdatedAt"
      from public.ordenes o join public.referencias r on r.id = o.referencia_id
    `);
    return json(Object.fromEntries(rows.map(({ orderId, ...reference }) => [orderId, reference])));
  } catch (error) {
    return catalogFailure(error, "No se pudieron consultar las fichas de las órdenes.");
  }
}
