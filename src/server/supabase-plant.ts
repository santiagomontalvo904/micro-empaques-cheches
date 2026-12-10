import type { PoolClient } from "pg";
import { machineKey, routeMachineNames } from "@/features/orders/order-flow";
import { routeCode } from "@/features/plant/catalog";
import type { Cell, Machines, Order, PlantState, Route } from "@/types/plant";
import { RequestError } from "./http";

const technicalFields = {
  clave: "Clave",
  ancho_rollo_cm: "Ancho del rollo (cm)",
  ancho_corrugador: "Ancho corrugador",
  largo_corrugado_cm: "Largo corrugado (cm)",
  tipo_flauta: "Tipo de flauta",
  gramaje_liner: "Gramaje liner",
  kg_liner_estimados: "Kg liner estimados",
  gramaje_medio: "Gramaje medio",
  kg_medio_estimados: "Kg medio estimados",
  cantidad_real_corrugador: "Cantidad real corrugador",
  material_papel: "Material del papel",
  gramaje_papel: "Gramaje del papel",
  kg_papel_convertidor: "Kg papel convertidor",
  cavidad_convertidora: "Cavidad convertidora",
  ancho_papel_convertidor: "Ancho papel convertidor",
  largo_papel_convertidor: "Largo papel convertidor",
  macula: "Mácula",
  total_laminas: "Total láminas",
  total_cajas_meta: "Meta original de cajas",
  ancho_refile_guillotina: "Ancho refile guillotina",
  largo_refile_guillotina: "Largo refile guillotina",
  numero_troquel: "Número de troquel",
  numero_tarjeta: "Número de tarjeta",
  num_tintas: "Número de tintas",
  plastificada: "Plastificada",
  terminado: "Terminado",
  impresora_asignada: "Impresora asignada",
  ruta_la_roland: "Ruta La Roland",
  cavidad: "Cabida",
  golpes_reales_a_producir: "Golpes reales a producir",
  origen: "Origen",
} as const;

type OrderRow = Partial<Record<keyof typeof technicalFields, Cell | boolean | null>> & {
  id: string;
  orden_corrugado: number;
  orden_convertidora: number | null;
  orden_convertidora_reverso: number | null;
  convertidora_reverso: Order["reverseConversion"] | null;
  cliente: string | null;
  referencia: string | null;
  ruta_asignada: number | null;
  ingreso: string | null;
  despacho: string | null;
  cavidad: string | null;
  total_cajas_meta: string | null;
  cantidad_laminas_corrugadas: string | null;
  cantidad_laminas_convertido: string | null;
};

function amount(value: string | null) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

export async function readSupabasePlant(client: PoolClient): Promise<PlantState> {
  const { rows: catalog } = await client.query<{ id: string; nombre: string }>(
    "select id, nombre from public.maquinas order by id",
  );
  const { rows: steps } = await client.query<{ ruta: number; nombre: string }>(`
    select r.ruta, coalesce(r.nombre_operacion, m.nombre) as nombre from public.rutas r
    join public.maquinas m on m.id = r.maquina_id
    order by r.ruta, r.paso
  `);
  const { rows: operators } = await client.query<{ code: string; name: string }>(`
    select id::text as code, nombre as name from public.operarios
    where activo order by nombre, id
  `);
  const { rows: source } = await client.query<OrderRow>(`
    select o.*, o.fecha_ingreso::text as ingreso, o.fecha_despacho::text as despacho,
      base.orden_convertidora_reverso, base.convertidora_reverso
    from public.v_ordenes o
    join public.ordenes base on base.id = o.id
    where base.orden_consolidada_id is null
    order by o.fecha_ingreso desc nulls last, o.id desc
  `);

  const machines: Machines = {};
  for (const { nombre } of catalog) (machines[machineKey(nombre)] ??= []).push(nombre);

  const routesByCode = new Map<number, Route>();
  for (const { ruta, nombre } of steps) {
    const route = routesByCode.get(ruta) ?? { code: ruta, name: `Ruta ${ruta}`, steps: [] };
    route.steps.push(nombre);
    routesByCode.set(ruta, route);
  }
  const routes = [...routesByCode.values()];
  const indexes = new Map(routes.map(({ code }, index) => [code, index]));
  const orders = source.map((row): Order => {
    const route = indexes.get(row.ruta_asignada ?? undefined) ?? -1;
    const fields = Object.entries(technicalFields) as [keyof typeof technicalFields, string][];
    return {
      sourceId: String(row.id),
      requiresPlanning: true,
      corr: String(row.orden_corrugado),
      conv: row.orden_convertidora == null ? undefined : String(row.orden_convertidora),
      customer: row.cliente ?? undefined,
      product: row.referencia?.trim() || "Sin referencia",
      qty: amount(row.total_cajas_meta),
      corrQty: amount(row.cantidad_laminas_corrugadas),
      convQty: amount(row.cantidad_laminas_convertido),
      fluteType: typeof row.tipo_flauta === "string" ? row.tipo_flauta : undefined,
      reverseConversion: row.convertidora_reverso ? {
        ...row.convertidora_reverso,
        ...(row.orden_convertidora_reverso != null && { orden: row.orden_convertidora_reverso }),
      } : undefined,
      route,
      routeName: routes[route]?.name,
      routeSteps: routes[route]?.steps,
      status: route < 0 ? "Sin ruta asignada" : "Por revisar",
      stage: "",
      entryDate: row.ingreso ?? undefined,
      dispatchDate: row.despacho ?? undefined,
      cabida: row.cavidad ?? undefined,
      sourceSheet: "Supabase · Órdenes",
      sourceHeaders: [
        ...fields.map(([, label]) => label),
        "Cantidad láminas corrugadas", "Cantidad láminas convertidas",
      ],
      sourceValues: [...fields.map(([field]) => {
        const value = row[field];
        return typeof value === "boolean" ? (value ? "Sí" : "No") : value ?? "";
      }), row.cantidad_laminas_corrugadas ?? "", row.cantidad_laminas_convertido ?? ""],
    };
  });
  return { dataSource: "supabase", orders, routes, machines, operators, routeCatalogVersion: 1 };
}

export async function saveSupabaseRouteSteps(client: PoolClient, previous: Route[], next: Route[]) {
  const previousSteps = new Map(previous.map((route, index) => [routeCode(route, index), route.steps]));
  const nextSteps = new Map(next.map((route, index) => [routeCode(route, index), route.steps]));
  const removed = [...previousSteps.keys()].filter((code) => !nextSteps.has(code));
  const changed = [...nextSteps].filter(([code, steps]) =>
    JSON.stringify(previousSteps.get(code)) !== JSON.stringify(steps),
  );
  if (!removed.length && !changed.length) return;

  if (removed.length) {
    const assigned = await client.query(
      "select 1 from public.ordenes where ruta_asignada = any($1::integer[]) limit 1",
      [removed],
    );
    if (assigned.rowCount)
      throw new RequestError("No se puede eliminar una ruta vinculada a órdenes de Supabase.", 422);
  }

  const steps = changed.flatMap(([code, operations]) => operations.map((label, index) => ({
    code,
    position: index + 1,
    label,
    machine: routeMachineNames[label] ?? label,
  })));
  if (steps.length) {
    const unknown = await client.query<{ label: string }>(`
      select distinct s.label
      from jsonb_to_recordset($1) s(label text, machine text)
      where not exists (
        select 1 from public.maquinas m where m.nombre in (s.label, s.machine)
      )
      order by s.label
      limit 1
    `, [JSON.stringify(steps)]);
    if (unknown.rows.length)
      throw new RequestError(`La operación «${unknown.rows[0].label}» no pertenece al catálogo de máquinas de Supabase.`, 400);
  }

  await client.query("delete from public.rutas where ruta = any($1::integer[])", [
    [...removed, ...changed.map(([code]) => code)],
  ]);
  if (steps.length) {
    const written = await client.query(`
      insert into public.rutas (ruta, paso, maquina_id, nombre_operacion)
      select s.code, s.position, m.id, nullif(s.label, m.nombre)
      from jsonb_to_recordset($1) s(code integer, position integer, label text, machine text)
      join lateral (
        select id, nombre from public.maquinas
        where nombre in (s.label, s.machine)
        order by (nombre = s.label) desc
        limit 1
      ) m on true
    `, [JSON.stringify(steps)]);
    if (written.rowCount !== steps.length)
      throw new RequestError("El catálogo de máquinas cambió durante el guardado. Revisa las operaciones.", 422);
  }
}
