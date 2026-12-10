import { guardPlant } from "@/server/access";
import { useSupabaseData } from "@/server/config";
import { failure, json, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";
import { dataPageSize, type DataRecord, type DataView } from "@/features/production/supabase-data";

const queries = {
  production: {
    fields: `
      select v.id::text, v.fecha::text, v.maquina, v.operario, v.orden_corrugado, v.numero_orden, v.cara_convertidora,
        case v.bloque when 'derecho (O-Z)' then 'Convertidora' when 'izquierdo (A-L)' then 'Principal' end as bloque,
        v.cliente, v.referencia, v.hora_entrada::text, v.hora_salida::text, v.horas_trabajadas,
        v.cantidad_pedido, v.cantidad_recibida, v.averias_kg_desperdicio,
        v.cantidades_producidas, v.observaciones, v.unidad_medida
      from micro_empaques.produccion_libro v
      where ($1 = '' or position(lower($1) in lower(concat_ws(' ', v.orden_corrugado, v.numero_orden, v.cliente,
        v.referencia, v.maquina, v.operario))) > 0)
      and ($2::date is null or v.fecha >= $2) and ($3::date is null or v.fecha <= $3)
      and ($4 = '' or v.orden_corrugado::text = $4)
      and ($7::bigint is null or v.orden_id = $7)
    `,
    sort: "fecha desc nulls last, id::bigint desc",
  },
  summary: {
    fields: `
      select s.fecha::text, s.maquina, s.total_producido, s.total_desperdicio, s.registros,
        (select m.unidad_medida from public.maquinas m where m.nombre = s.maquina order by m.id limit 1) as unidad_medida
      from public.v_resumen_diario s
      where ($1 = '' or position(lower($1) in lower(s.maquina)) > 0)
      and ($2::date is null or s.fecha >= $2) and ($3::date is null or s.fecha <= $3)
      and $4::text = ''
    `,
    sort: "fecha desc nulls last, maquina",
  },
  catalog: {
    fields: `
      select c.id::text as cliente_id, r.id::text as referencia_id, c.nombre as cliente, r.nombre as referencia
      from public.clientes c full join public.referencias r on r.cliente_id = c.id
      where ($1 = '' or position(lower($1) in lower(concat_ws(' ', c.nombre, r.nombre))) > 0)
      and $2::date is null and $3::date is null and $4::text = ''
    `,
    sort: "cliente, referencia, cliente_id, referencia_id",
  },
  machines: {
    fields: `
      select id::text, nombre, alistamiento_base_min, tiempo_extra_tinta_min,
        velocidad_por_hora, eficiencia * 100 as eficiencia_pct, unidad_medida
      from public.maquinas
      where ($1 = '' or position(lower($1) in lower(nombre)) > 0)
      and $2::date is null and $3::date is null and $4::text = ''
    `,
    sort: "nombre, id",
  },
} satisfies Record<DataView, { fields: string; sort: string }>;

function parseDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value)
    throw new RequestError("Selecciona una fecha válida.", 400);
  return value;
}

export async function GET(request: Request) {
  try {
    await guardPlant("plant.read");
    if (!useSupabaseData) throw new RequestError("Los datos de Supabase no están activos.", 404);
    const params = new URL(request.url).searchParams;
    const view = params.get("view") ?? "production";
    if (!Object.hasOwn(queries, view)) throw new RequestError("Vista inválida.", 400);
    const query = queries[view as DataView];
    const search = (params.get("q") || "").trim().slice(0, 160);
    const dated = view === "production" || view === "summary";
    const from = dated ? parseDate(params.get("from")) : null;
    const to = dated ? parseDate(params.get("to")) : null;
    if (from && to && to < from) throw new RequestError("La fecha final debe ser igual o posterior a la inicial.", 400);
    const oc = view === "production" ? (params.get("oc") || "").slice(0, 30) : "";
    const orderId = view === "production" ? params.get("orderId") || null : null;
    if (orderId && (!/^\d{1,19}$/.test(orderId) || BigInt(orderId) > 9223372036854775807n))
      throw new RequestError("Identificador de orden inválido.", 400);
    const page = Number(params.get("page") || 1);
    if (!Number.isInteger(page) || page < 1 || page > 1_000_000)
      throw new RequestError("Página inválida.", 400);
    const { rows } = await postgresPool().query<{ total: number; records: DataRecord[] }>(`
      with filtered as (${query.fields})
      select (select count(*)::int from filtered) as total,
        coalesce((select json_agg(record order by ${query.sort}) from
          (select * from filtered order by ${query.sort} limit $5 offset $6) record), '[]'::json) as records
    `, view === "production"
      ? [search, from, to, oc, dataPageSize, (page - 1) * dataPageSize, orderId]
      : [search, from, to, oc, dataPageSize, (page - 1) * dataPageSize]);
    return json(rows[0]);
  } catch (error) {
    return failure(error, 500, "No se pudieron consultar los datos de Supabase.");
  }
}
