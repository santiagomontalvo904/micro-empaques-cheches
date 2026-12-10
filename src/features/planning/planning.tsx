"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useState } from "react";
import { PlantIcon } from "@/components/plant-icon";
import { Badge, FilterBar, Heading, Panel, units, RowNumber, RowNumberHeader } from "@/components/ui";
import { useAccess } from "@/features/access/access-context";
import { UploadSheetDialog } from "@/features/clients/catalog-dialogs";
import { OrderSheetLink, useOrderSheetIndex } from "@/features/clients/order-sheet-link";
import { displayName, type OrderReference } from "@/features/clients/types";
import { OrderDetails } from "@/features/orders/order-details";
import { normalizeOrderSearch, orderKey, orderStatus } from "@/features/orders/order-flow";
import { formatPlantDate } from "@/features/plant/normalize";
import { usePlant } from "@/features/plant/plant-context";
import type { Order } from "@/types/plant";

const pageSize = 25;

function OrderRow({ order, rowNumber, route, writable, editSheet }: {
  order: Order;
  rowNumber: number;
  route?: string;
  writable: boolean;
  editSheet: (reference: OrderReference) => void;
}) {
  const { index, enabled, ready, error } = useOrderSheetIndex();
  const reference = order.sourceId ? index[order.sourceId] : undefined;
  const sheetAction = reference?.hasSheet ? "Reemplazar ficha técnica" : "Subir ficha técnica";
  const viewOrder = `Ver orden ${order.corr}${order.conv ? ` / ${order.conv}` : ""}`;

  return (
    <tr>
      <RowNumber value={rowNumber} />
      <th scope="row" className="production-order-number">
        OC {order.corr || "—"}
        {order.conv && <small className="muted">OV {order.conv}</small>}
        {order.reverseConversion?.orden && <small className="muted">OV reverso {order.reverseConversion.orden}</small>}
      </th>
      <td className="production-order-product">
        <span>{displayName(reference?.name ?? order.product)}</span>
        <small className="muted">{displayName(order.customer || "Sin cliente")}</small>
      </td>
      <td>{order.routeName || route || "—"}</td>
      <td className="production-quantity">{units(order.qty)}</td>
      <td className="production-date">{formatPlantDate(order.dispatchDate || order.dueDate) || "—"}</td>
      <td>{order.priority || "Normal"}</td>
      <td><Badge>{orderStatus(order)}</Badge></td>
      <td>
        {reference?.hasSheet ? (
          <OrderSheetLink sourceId={order.sourceId} thumbnail editable={writable} />
        ) : (
          <span className="muted planning-no-sheet">
            {reference ? "Sin ficha" : enabled && !ready && !error ? "Consultando…" : "—"}
          </span>
        )}
      </td>
      <td>
        <div className="row order-actions">
          <OrderDetails order={order} actionLabel={viewOrder} />
          {writable && reference && (
            <IconButton icon={reference.hasSheet ? "refresh" : "upload"} label={`${sheetAction} de ${reference.name}`}
              type="button"
              onClick={() => editSheet(reference)} />
          )}
        </div>
      </td>
    </tr>
  );
}

export function Planning() {
  const { snapshot, status } = usePlant();
  const state = snapshot?.state;
  const writable = useAccess().can("settings.write");
  const { index, enabled, error, reload } = useOrderSheetIndex();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<OrderReference>();
  const orders = state?.orders ?? [];
  const statuses = [...new Set(orders.map(orderStatus))].sort((a, b) => a.localeCompare(b, "es"));
  const term = normalizeOrderSearch(search.trim());
  const filtered = orders.filter((order) =>
    (!statusFilter || orderStatus(order) === statusFilter) &&
    (!term || normalizeOrderSearch([
      `OC ${order.corr}`, order.conv ? `OV ${order.conv}` : "",
      order.reverseConversion?.orden ? `OV ${order.reverseConversion.orden}` : "", order.customer, order.product,
      order.sourceId ? index[order.sourceId]?.name : undefined,
    ].join(" ")).includes(term)),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);

  return (
    <div className="planning-page">
      <Heading title="Planeación" description="Consulta las órdenes, su estado y la ficha técnica de cada referencia." />
      <FilterBar results={state ? `${units(filtered.length)} de ${units(orders.length)} órdenes` : "Consultando órdenes…"}>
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
          <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
            <option value="">Todos los estados</option>
            {statuses.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      </FilterBar>
      {enabled && error && (
        <div className="banner row" role="alert">
          {error} <IconButton icon="refresh" label="Reintentar" onClick={reload} />
        </div>
      )}
      <Panel title="Órdenes cargadas">
        {visible.length ? (
          <div className="tablewrap production-table-wrap" tabIndex={0} role="region" aria-label="Órdenes cargadas">
            <table className="production-table planning-orders-table">
              <thead>
                <tr>
                  <RowNumberHeader />
                  <th scope="col">Orden</th>
                  <th scope="col">Referencia / cliente</th>
                  <th scope="col">Ruta</th>
                  <th scope="col" className="production-quantity">Meta de cajas</th>
                  <th scope="col">Despacho</th>
                  <th scope="col">Prioridad</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Ficha técnica</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((order, index) => (
                  <OrderRow key={order.sourceId ?? orderKey(order)} order={order} rowNumber={start + index + 1} route={state?.routes[order.route]?.name}
                    writable={writable} editSheet={setEditor} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted" role="status">
            {state
              ? orders.length ? "Ninguna orden coincide con los filtros." : "No hay órdenes cargadas."
              : status === "loading" ? "Cargando órdenes…" : "No se pudieron consultar las órdenes."}
          </p>
        )}
        {totalPages > 1 && (
          <div className="row table-pagination">
            <span className="muted">Página {currentPage} de {totalPages}</span>
            <div className="row">
              <IconButton icon="previous" label="Página anterior" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} />
              <IconButton icon="next" label="Página siguiente" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} />
            </div>
          </div>
        )}
      </Panel>
      {editor && writable && <UploadSheetDialog reference={editor} close={() => setEditor(undefined)} changed={reload} />}
    </div>
  );
}
