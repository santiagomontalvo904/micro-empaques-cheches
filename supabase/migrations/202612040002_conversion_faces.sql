-- Maintain the old order IDs so historical production and attachments remain addressable.
alter table public.ordenes
  add column if not exists orden_convertidora_reverso integer,
  add column if not exists convertidora_reverso jsonb
    check (convertidora_reverso is null or jsonb_typeof(convertidora_reverso) = 'object'),
  add column if not exists orden_consolidada_id bigint references public.ordenes (id) on delete restrict
    check (orden_consolidada_id is distinct from id);

create index if not exists ordenes_convertidora_reverso_idx
  on public.ordenes (orden_convertidora_reverso, id)
  where orden_convertidora_reverso is not null and orden_consolidada_id is null;

create index if not exists ordenes_consolidada_idx
  on public.ordenes (orden_consolidada_id)
  where orden_consolidada_id is not null;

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
    then coalesce(
      case when o.cara = 'Reverso' then (o.convertidora_reverso->>'cantidad')::numeric end,
      o.total_cajas_meta, p.cantidad_pedido
    )
    else coalesce(o.cantidad_laminas_corrugadas, p.cantidad_pedido)
  end as cantidad_pedido,
  p.cantidad_recibida,
  p.averias_kg_desperdicio,
  p.cantidades_producidas,
  p.observaciones,
  m.unidad_medida,
  o.id as orden_id,
  case when o.cara = 'Reverso' then o.orden_convertidora_reverso else o.orden_convertidora end as orden_convertidora,
  coalesce(p.numero_orden_excel, p.orden_corrugado::text) as numero_orden,
  p.bloque,
  o.cara as cara_convertidora
from public.produccion_diaria p
left join public.maquinas m on m.id = p.maquina_id
left join public.operarios op on op.id = p.operario_id
left join lateral (
  select x.*, matches.cara
  from (
    select id, null::text as cara from public.ordenes
    where p.bloque is distinct from 'derecho (O-Z)' and orden_corrugado = p.orden_corrugado
      and orden_consolidada_id is null
    union all
    select id, 'Anverso' from public.ordenes
    where p.bloque = 'derecho (O-Z)' and orden_convertidora = p.orden_corrugado
      and orden_consolidada_id is null
    union all
    select id, 'Reverso' from public.ordenes
    where p.bloque = 'derecho (O-Z)' and orden_convertidora_reverso = p.orden_corrugado
      and orden_consolidada_id is null
  ) matches
  join public.ordenes x on x.id = matches.id
  order by x.id, matches.cara
  limit 1
) o on true
left join public.clientes c on c.id = o.cliente_id
left join public.referencias r on r.id = o.referencia_id;

