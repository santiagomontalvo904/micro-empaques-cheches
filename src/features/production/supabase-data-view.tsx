"use client";

import { IconButton, IconLink } from "@/components/ui/icon-action";
import type { PlantIconName } from "@/components/plant-icon";
import { useEffect, useState } from "react";
import { FilterBar, PageHeader, Panel, units, RowNumber, RowNumberHeader } from "@/components/ui";
import { useAccess } from "@/features/access/access-context";
import { formatPlantDate } from "@/features/plant/normalize";
import { dataPageSize, dataViews, type DataRecord, type DataView } from "./supabase-data";

const viewIcons: Record<DataView, PlantIconName> = {
  production: "orders", summary: "partial", catalog: "users", machines: "machines",
};

const columns: Record<DataView, [string, string][]> = {
  production: [
    ["fecha", "Fecha"], ["orden_corrugado", "OC"], ["numero_orden", "Orden registrada"],
    ["bloque", "Bloque"], ["cara_convertidora", "Cara"], ["cliente", "Cliente"],
    ["referencia", "Referencia"], ["maquina", "Máquina"], ["operario", "Operario"],
    ["cantidades_producidas", "Producido"], ["unidad_medida", "Unidad"],
    ["cantidad_pedido", "Pedido"], ["cantidad_recibida", "Recibido"],
    ["averias_kg_desperdicio", "Desperdicio (kg)"], ["hora_entrada", "Entrada"],
    ["hora_salida", "Salida"], ["horas_trabajadas", "Horas"], ["observaciones", "Observaciones"],
  ],
  summary: [
    ["fecha", "Fecha"], ["maquina", "Máquina"], ["total_producido", "Producido"],
    ["unidad_medida", "Unidad"], ["total_desperdicio", "Desperdicio (kg)"], ["registros", "Registros"],
  ],
  catalog: [["cliente", "Cliente"], ["referencia", "Referencia"]],
  machines: [
    ["nombre", "Máquina"], ["alistamiento_base_min", "Alistamiento (min)"],
    ["tiempo_extra_tinta_min", "Tiempo por tinta (min)"], ["velocidad_por_hora", "Velocidad por hora"],
    ["eficiencia_pct", "Eficiencia (%)"], ["unidad_medida", "Unidad"],
  ],
};

const decimal = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 6 });

function cell(record: DataRecord, key: string) {
  const value = record[key];
  if (value == null || value === "") return "—";
  if (key === "fecha") return formatPlantDate(value);
  if (typeof value === "number" && key !== "orden_corrugado") return decimal.format(value);
  return value;
}

export function SupabaseData({ initialOrder, initialOrderId }: {
  initialOrder: string;
  initialOrderId: string;
}) {
  const canDownloadWorkbook = useAccess().can("settings.write");
  const [view, setView] = useState<DataView>("production");
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState(initialOrder);
  const [orderId, setOrderId] = useState(initialOrderId);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ total: number; records: DataRecord[] }>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    setError("");
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ view, q: search, from, to, page: String(page), oc: order, orderId });
        const response = await fetch(`/api/plant-data?${params}`, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!controller.signal.aborted) setResult(data);
      } catch (error) {
        if (!controller.signal.aborted)
          setError(error instanceof Error ? error.message : "No se pudo completar la consulta.");
      }
    }, 180);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [view, search, order, orderId, from, to, page, retry]);

  const current = dataViews[view];
  const dated = view === "production" || view === "summary";
  const results = error ? "Consulta no disponible" : result
    ? `${units(result.total)} ${result.total === 1 ? current.singular : current.plural}`
    : "Consultando Supabase…";

  return (
    <>
      <PageHeader eyebrow="Operación" title="Datos de Supabase"
        description="Consulta la producción, el resumen diario, los catálogos y los parámetros de máquinas."
        actions={canDownloadWorkbook && (
          <IconLink icon="download" label="Descargar Excel original" href="/api/plant-data/workbook" prefetch={false} download />
        )} />
      <div className="row data-views" aria-label="Vistas de Supabase">
        {(Object.keys(dataViews) as DataView[]).map((key) => (
          <IconButton key={key} icon={viewIcons[key]} label={dataViews[key].label} aria-pressed={key === view}
            onClick={() => { setView(key); setSearch(""); setPage(1); }} />
        ))}
      </div>
      <FilterBar results={results}>
        <label className="field">
          {view === "production" ? "Buscar orden, cliente, referencia o máquina" : view === "catalog" ? "Buscar cliente o referencia" : "Buscar máquina"}
          <input type="search" value={search} maxLength={160} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        {dated && <>
          <label className="field">Desde<input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></label>
          <label className="field">Hasta<input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></label>
        </>}
      </FilterBar>
      {view === "production" && (order || orderId) && <div className="row data-views">
        <strong>{order ? `OC ${order}` : "Orden seleccionada"}</strong>
        <IconButton icon="close" label="Mostrar todas las órdenes" onClick={() => { setOrder(""); setOrderId(""); setPage(1); }} />
      </div>}
      <Panel title={current.label}>
        {error ? <div className="row">
          <p role="alert">{error}</p><IconButton icon="refresh" label="Reintentar" onClick={() => setRetry((value) => value + 1)} />
        </div> : result?.records.length ? (
          <div className="tablewrap" tabIndex={0} role="region" aria-label={current.label}>
            <table className={view === "production" ? "historical-table" : undefined}>
              <thead><tr><RowNumberHeader />{columns[view].map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
              <tbody>{result.records.map((record, index) => (
                <tr key={index}>
                  <RowNumber value={(page - 1) * dataPageSize + index + 1} />
                  {columns[view].map(([key]) => <td key={key}>{cell(record, key)}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="muted">{result ? "No hay resultados para estos filtros." : "Cargando registros…"}</p>}
        {result && (page > 1 || result.total > dataPageSize) && <div className="row data-pagination">
          <IconButton icon="previous" label="Página anterior" disabled={page === 1} onClick={() => setPage((value) => value - 1)} />
          <span>Página {page} de {Math.max(1, Math.ceil(result.total / dataPageSize))}</span>
          <IconButton icon="next" label="Página siguiente" disabled={page * dataPageSize >= result.total} onClick={() => setPage((value) => value + 1)} />
        </div>}
      </Panel>
    </>
  );
}
