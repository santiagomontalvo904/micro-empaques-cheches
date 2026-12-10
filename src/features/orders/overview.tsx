"use client";

import { useState } from "react";
import { PlantIcon, type PlantIconName } from "@/components/plant-icon";
import { IconButton, IconLink } from "@/components/ui/icon-action";
import { Badge, FilterBar, Heading, Panel, units, RowNumber, RowNumberHeader } from "@/components/ui";
import { OrderSheetLink } from "@/features/clients/order-sheet-link";
import { displayName } from "@/features/clients/types";
import { formatPlantDate } from "@/features/plant/normalize";
import { usePlant } from "@/features/plant/plant-context";
import type { Order } from "@/types/plant";
import {
  allOperations,
  capacity,
  normalizeOrderSearch,
  orderKey,
  orderProgress,
  orderStatus,
} from "./order-flow";
import { OrderDetails } from "./order-details";
import { operatorName } from "@/features/production/workflow";

const pageSize = 25;

type OrderGroup = {
  label: string;
  icon: PlantIconName;
  matches: (order: Order) => boolean;
};

const supabaseGroups: OrderGroup[] = [
  { label: "Órdenes de Supabase", icon: "orders", matches: (order) => Boolean(order.sourceId) },
  { label: "Con ruta por revisar", icon: "progress", matches: (order) => Boolean(order.requiresPlanning && order.route >= 0) },
  { label: "Sin ruta asignada", icon: "partial", matches: (order) => Boolean(order.requiresPlanning && order.route < 0) },
  { label: "Activas en planta", icon: "arrow", matches: (order) => !order.requiresPlanning && orderStatus(order) !== "Completada" },
];

const localGroups: OrderGroup[] = [
  { label: "Órdenes activas", icon: "orders", matches: (order) => orderStatus(order) !== "Completada" },
  {
    label: "En proceso", icon: "progress",
    matches: (order) => Boolean(order.started && !order.streams) || allOperations(order).some(({ op }) => op.started),
  },
  {
    label: "Avances parciales", icon: "partial",
    matches: (order) => allOperations(order).some(({ op }) => op.produced > op.passed),
  },
  {
    label: "Listas para avanzar", icon: "arrow",
    matches: (order) => allOperations(order).some(({ group, index, op }) =>
      (index > 0 || group === "shared") && capacity(order, group, index) > op.passed),
  },
];

function OrderActions({ order }: { order: Order }) {
  const label = `Ver orden ${order.corr}${order.conv ? ` / ${order.conv}` : ""}`;
  return (
    <div className="row order-actions">
      <OrderDetails order={order} actionLabel={label} />
      <OrderSheetLink sourceId={order.sourceId} />
    </div>
  );
}

export function Overview() {
  const { snapshot } = usePlant();
  const [page, setPage] = useState(1);
  const [groupLabel, setGroupLabel] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const state = snapshot?.state;
  const orders = state?.orders ?? [];
  const supabase = state?.dataSource === "supabase";
  const groups = supabase ? supabaseGroups : localGroups;
  const group = groups.find(({ label }) => label === groupLabel);
  const statuses = [...new Set(orders.map(orderStatus))].sort((first, second) => first.localeCompare(second, "es"));
  const term = normalizeOrderSearch(search.trim());
  const filtered = orders.filter((order) =>
    (!group || group.matches(order)) &&
    (!status || orderStatus(order) === status) &&
    (!term || normalizeOrderSearch([
      `OC ${order.corr}`, order.conv ? `OV ${order.conv}` : "",
      order.reverseConversion?.orden ? `OV ${order.reverseConversion.orden}` : "",
      order.customer, order.product,
    ].join(" ")).includes(term)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  const hasFilters = Boolean(group || search || status);
  const activity = orders
    .flatMap((order) =>
      [
        ...(order.streams
          ? allOperations(order).flatMap(({ op }) => op.history ?? [])
          : (order.history ?? [])),
        ...(order.delivery?.history ?? []),
      ].map((event) => ({ order, event })),
    )
    .slice(-6)
    .reverse();
  return (
    <div className="overview">
      <Heading
        title="Resumen de planta"
        description="Seguimiento de órdenes y avance por operación."
      />
      {orders.some((order) => order.isDemo) && (
        <p className="banner">Estás viendo órdenes de demostración.</p>
      )}
      <div className="stats overview-stats" role="group" aria-label="Filtrar por indicador">
        {groups.map(({ label, icon, matches }) => (
          <button type="button" className="stat" key={label} aria-pressed={group?.label === label}
            onClick={() => { setGroupLabel(group?.label === label ? "" : label); setPage(1); }}>
            <span className="stat-label">
              <span className="stat-mark"><PlantIcon name={icon} /></span>
              {label}
            </span>
            <span className="stat-value">{units(orders.filter(matches).length)}</span>
          </button>
        ))}
      </div>
      <Panel title="Órdenes de producción">
        <FilterBar results={state
          ? `${group ? `${group.label} · ` : ""}${units(filtered.length)} de ${units(orders.length)} órdenes`
          : "Esperando datos de planta."}>
          <label className="field">
            Buscar orden, cliente o referencia
            <span className="planning-search">
              <PlantIcon name="search" />
              <input type="search" value={search} placeholder="OC, OV, cliente o referencia"
                onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            </span>
          </label>
          <label className="field">
            Estado
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">Todos los estados</option>
              {statuses.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <IconButton icon="close" label="Limpiar filtros" disabled={!hasFilters} onClick={() => {
            setGroupLabel(""); setSearch(""); setStatus(""); setPage(1);
          }} />
        </FilterBar>
        {visible.length ? (
          <div className="tablewrap production-table-wrap" tabIndex={0} role="region" aria-label="Órdenes de producción">
            <table className="production-table overview-orders-table">
              <thead>
                <tr>
                  <RowNumberHeader />
                  <th scope="col">Orden</th>
                  <th scope="col">Referencia / cliente</th>
                  <th scope="col">Ruta</th>
                  <th scope="col" className="production-quantity">Avance / meta</th>
                  <th scope="col">Entrega prevista</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((order, index) => {
                  const { done, qty } = orderProgress(order);
                  return (
                    <tr key={order.sourceId ?? orderKey(order)}>
                      <RowNumber value={start + index + 1} />
                      <th scope="row" className="production-order-number">
                        OC {order.corr || "—"}
                        {order.conv && <small className="muted">OV {order.conv}</small>}
                        {order.reverseConversion?.orden && <small className="muted">OV reverso {order.reverseConversion.orden}</small>}
                      </th>
                      <td className="production-order-product">
                        {displayName(order.product)}
                        <small className="muted">{displayName(order.customer || "Sin cliente")}</small>
                      </td>
                      <td>{order.route >= 0 ? order.routeName || state?.routes[order.route]?.name || "—" : "—"}</td>
                      <td className="production-quantity">
                        {order.requiresPlanning ? (qty > 0 ? `— / ${units(qty)}` : "—") : `${units(done)} / ${units(qty)}`}
                      </td>
                      <td className="production-date">{formatPlantDate(order.dispatchDate || order.dueDate) || "—"}</td>
                      <td>
                        <Badge>{orderStatus(order)}</Badge>
                      </td>
                      <td><OrderActions order={order} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            {state ? hasFilters ? "No hay órdenes que coincidan con estos filtros." : "No hay órdenes cargadas." : "Esperando datos de planta."}
          </p>
        )}
        {pages > 1 && (
          <div className="row table-pagination" aria-label="Paginación de órdenes">
            <span className="muted" role="status">{units(start + 1)}–{units(start + visible.length)} de {units(filtered.length)} órdenes</span>
            <div className="row">
              <IconButton icon="previous" label="Página anterior" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} />
              <IconButton icon="next" label="Página siguiente" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} />
            </div>
          </div>
        )}
      </Panel>
      <Panel title="Actividad reciente">
        {supabase && (
          <p className="data-views">
            <IconLink icon="orders" label="Ver producción registrada y resumen diario" href="/datos-supabase" />
          </p>
        )}
        {activity.length ? (
          <div className="tablewrap production-table-wrap" tabIndex={0} role="region" aria-label="Actividad reciente">
            <table className="production-table overview-activity-table">
              <thead>
                <tr>
                  <RowNumberHeader />
                  <th scope="col">Fecha</th>
                  <th scope="col">Orden / referencia</th>
                  <th scope="col">Operación</th>
                  <th scope="col">Operario</th>
                  <th scope="col" className="production-quantity">Unidades</th>
                  <th scope="col">Observación</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {activity.map(({ order, event }, index) => (
                  <tr key={index}>
                    <RowNumber value={index + 1} />
                    <td className="production-date">{formatPlantDate(event.date) || "—"}</td>
                    <th scope="row" className="overview-activity-order">
                      {displayName(order.product)}
                      <small className="muted">OC {order.corr}</small>
                    </th>
                    <td>{event.stage || "Entrega"}</td>
                    <td>
                      {(state && event.operatorCode && operatorName(state, event.operatorCode)) ||
                        event.operatorName || (event.operatorCode ? "Operario" : "—")}
                      {event.operatorCode && <small className="muted">{event.operatorCode}</small>}
                    </td>
                    <td className="production-quantity">{units(event.qty)}</td>
                    <td className="overview-activity-note">{event.note || "—"}</td>
                    <td><OrderActions order={order} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{supabase ? "Aún no hay actividad nueva registrada desde esta aplicación." : "Sin actividad registrada."}</p>
        )}
      </Panel>
    </div>
  );
}
