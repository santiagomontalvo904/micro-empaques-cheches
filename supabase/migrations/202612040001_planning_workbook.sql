-- The production sheet uses different order numbers in its two blocks.
alter table public.produccion_diaria
  add column if not exists numero_orden_excel text;

-- A route can use the workbook label while retaining the machine's identity.
alter table public.rutas
  add column if not exists nombre_operacion text;

create index if not exists ordenes_corrugado_id_idx
  on public.ordenes (orden_corrugado, id);
create index if not exists ordenes_convertidora_id_idx
  on public.ordenes (orden_convertidora, id);

create or replace view micro_empaques.produccion_libro as
select p.id,
  p.fecha,
  m.nombre as maquina,
  op.nombre as operario,
  coalesce(o.orden_corrugado,
    case when p.bloque is distinct from 'derecho (O-Z)' then p.orden_corrugado end
  ) as orden_corrugado,
  coalesce(c.nombre, p.cliente_registrado) as cliente,
  coalesce(r.nombre, o.referencia, p.referencia_registrada) as referencia,
  p.hora_entrada,
  p.hora_salida,
  round(extract(epoch from (p.hora_salida - p.hora_entrada)) / 3600.0, 2) as horas_trabajadas,
  case when p.bloque = 'derecho (O-Z)'
    then coalesce(o.total_cajas_meta, p.cantidad_pedido)
    else coalesce(o.cantidad_laminas_corrugadas, p.cantidad_pedido)
  end as cantidad_pedido,
  p.cantidad_recibida,
  p.averias_kg_desperdicio,
  p.cantidades_producidas,
  p.observaciones,
  m.unidad_medida,
  o.id as orden_id,
  o.orden_convertidora,
  coalesce(p.numero_orden_excel, p.orden_corrugado::text) as numero_orden,
  p.bloque
from public.produccion_diaria p
left join public.maquinas m on m.id = p.maquina_id
left join public.operarios op on op.id = p.operario_id
left join lateral (
  -- XLOOKUP takes the first occurrence when the sheet repeats an order number.
  select x.id, x.orden_corrugado, x.orden_convertidora, x.cliente_id, x.referencia_id,
    x.referencia, x.total_cajas_meta, x.cantidad_laminas_corrugadas
  from public.ordenes x
  where p.bloque is distinct from 'derecho (O-Z)' and x.orden_corrugado = p.orden_corrugado
  union all
  select x.id, x.orden_corrugado, x.orden_convertidora, x.cliente_id, x.referencia_id,
    x.referencia, x.total_cajas_meta, x.cantidad_laminas_corrugadas
  from public.ordenes x
  where p.bloque = 'derecho (O-Z)' and x.orden_convertidora = p.orden_corrugado
  order by id
  limit 1
) o on true
left join public.clientes c on c.id = o.cliente_id
left join public.referencias r on r.id = o.referencia_id;

revoke all on micro_empaques.produccion_libro from public, anon, authenticated;

-- Preserve the column contract for existing consumers of the public view.
create or replace view public.v_produccion_diaria as
select id, fecha, maquina, operario, orden_corrugado, cliente, referencia,
  hora_entrada, hora_salida, horas_trabajadas, cantidad_pedido, cantidad_recibida,
  averias_kg_desperdicio, cantidades_producidas, observaciones
from micro_empaques.produccion_libro;

-- Preserve formulas, reports, and lookup ranges in the original file.
create table if not exists micro_empaques.planning_workbooks (
  content_sha256 text primary key,
  filename text not null,
  workbook bytea not null,
  imported_at timestamptz not null default now()
);

alter table micro_empaques.planning_workbooks enable row level security;
revoke all on micro_empaques.planning_workbooks from public, anon, authenticated;
