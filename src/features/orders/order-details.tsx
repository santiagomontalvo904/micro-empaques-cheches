"use client";

import { IconButton, IconLink } from "@/components/ui/icon-action";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { units, RowNumber, RowNumberHeader } from "@/components/ui";
import type { Cell, Order } from "@/types/plant";
import { usePlant } from "@/features/plant/plant-context";
import { allOperations } from "./order-flow";
import { OrderTechnicalData } from "./order-technical-data";
import { ActivateOrder } from "@/features/planning/activate-order";
import { useAccess } from "@/features/access/access-context";
import { OrderSheetLink, useOrderSheetIndex } from "@/features/clients/order-sheet-link";
import { displayName } from "@/features/clients/types";

export function OrderDetails({
  order,
  children,
  actionLabel,
}: {
  order: Order;
  children?: ReactNode;
  actionLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const label = actionLabel ?? `Ver orden ${order.corr}${order.conv ? ` / ${order.conv}` : ""}`;
  return (
    <>
      <span className="order-identity-action">
        {!actionLabel && <span>{children ?? [order.customer || "Sin cliente", order.product].join(" · ")}</span>}
        <IconButton icon="eye" label={label} onClick={() => setOpen(true)} />
      </span>
      {open && <OrderDialog order={order} onClose={() => setOpen(false)} />}
    </>
  );
}

function OrderDialog({
  order,
  onClose,
}: {
  order: Order;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { snapshot, kiosk } = usePlant();
  const access = useAccess();
  const writable = access.can("plant.write");
  const { index, enabled, ready, error } = useOrderSheetIndex();
  const hasSheet = Boolean(order.sourceId && index[order.sourceId]?.hasSheet);
  const loadingSheet = Boolean(order.sourceId && enabled && !ready && !error);
  const fields = (order.sourceHeaders ?? [])
    .map((header, index) => ({
      header,
      value: order.sourceValues?.[index] ?? "",
    }))
    .filter(({ value }) => String(value).trim());
  const matching = (pattern: RegExp) =>
    fields.find(({ header }) => pattern.test(header))?.value;
  const cabida = String(order.cabida || matching(/cabida/i) || "");
  const factor = Number(
    cabida.match(/([124])\s*x/i)?.[1] ??
      (/^[124]$/.test(cabida.trim()) ? cabida.trim() : 0),
  );
  const corr = order.corrQty ?? 0;
  const conv = order.convQty ?? 0;
  const metrics: [string, Cell | undefined][] = [
    [order.reverseConversion ? "OV Anverso" : "OV Convertidora", order.conv],
    ...(order.reverseConversion ? [["OV Reverso", order.reverseConversion.orden] as [string, Cell | undefined]] : []),
    ["Ruta", order.routeName || snapshot?.state.routes[order.route]?.name],
    ["Fecha ingreso", order.entryDate],
    ["Fecha despacho", order.dispatchDate || order.dueDate],
    ["Prioridad", order.priority],
    ...(!order.sourceId ? [
      ["Clave", matching(/clave|código|codigo/i)],
      ["Ancho del rollo", matching(/ancho.*rollo/i)],
      ["Ancho corrugado", matching(/ancho.*corrug/i)],
      ["Largo corrugado", matching(/largo.*corrug|longitud.*corrug/i)],
      ["Tipo de flauta", matching(/flauta|onda/i)],
      ["Gramajes", fields.filter(({ header }) => /gramaje|gramos por|g\/m/i.test(header))
        .map(({ header, value }) => `${header}: ${value}`).join(" · ")],
      ["Cabida", cabida],
      ["Láminas corrugadas", units(corr)],
      ["Láminas convertidas", units(conv)],
    ] as [string, Cell | undefined][] : []),
    ["Meta de cajas", order.qty > 0 ? units(order.qty) : undefined],
  ];
  const assignments = allOperations(order).filter(({ op }) => op.machine);
  const hasPreview = Boolean(loadingSheet || hasSheet || order.technicalImageId);
  return (
    <dialog
      ref={dialog}
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="order-ficha"
      aria-label={`Ficha técnica de ${order.corr}`}
    >
      <div className="order-ficha-head">
        <h2>Ficha técnica · OC {order.corr}</h2>
        <div className="row order-ficha-actions">
          {order.sourceId && !kiosk && (
            <IconLink icon="orders" label="Ver producción registrada para la OC"
              href={`/datos-supabase?${new URLSearchParams({ oc: order.corr, orderId: order.sourceId })}`} onClick={onClose} />
          )}
          <form method="dialog">
            <IconButton icon="close" label="Cerrar" type="submit" />
          </form>
        </div>
      </div>
      <div className="order-ficha-body">
        <div className="order-ficha-overview" data-preview={hasPreview}>
          {hasPreview && (
            <section className="order-reference-sheet">
              <h3>{hasSheet || loadingSheet ? "Ficha técnica de la referencia" : order.technicalImageName || "Plano de la orden"}</h3>
              {loadingSheet ? <p className="order-sheet-preview muted" role="status">Cargando ficha técnica…</p> : hasSheet ? (
                <OrderSheetLink sourceId={order.sourceId} large editable={access.can("settings.write") && !kiosk} />
              ) : order.technicalImageId && (
                <img className="technical-image" src={`/api/order-images/${encodeURIComponent(order.technicalImageId)}`}
                  alt={`Plano de ${order.product}`} />
              )}
            </section>
          )}
          <section className="order-ficha-summary" aria-label="Datos de la orden">
            <p className="muted">{displayName(order.customer || "Sin cliente")}</p>
            <h3>{order.product}</h3>
            <dl className="tech-grid">
              {metrics.filter(([, value]) => value !== undefined && value !== "").map(([label, value]) => (
                <div key={label} className="tech-item">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        {!order.sourceId && factor > 0 && (
          <p className="banner">
            Salida teórica con cabida {cabida} · Corrugación{" "}
            {units(corr * factor)} piezas · Convertidora {units(conv * factor)}{" "}
            piezas.
          </p>
        )}
        <section className="order-ficha-technical">
          <h3>{order.sourceId ? "Datos técnicos" : `Fila original · ${order.sourceSheet || "Orden sin archivo asociado"}`}</h3>
          {order.sourceId ? <OrderTechnicalData order={order} fields={fields} /> : fields.length > 0 && (
          <div className="tablewrap">
            <table className="tech-table">
              <thead>
                <tr>
                  <RowNumberHeader />
                  <th scope="col">Campo</th>
                  <th scope="col">Valor</th>
                </tr>
              </thead>
              <tbody>
                {fields.map(({ header, value }, index) => (
                  <tr key={index}>
                    <RowNumber value={index + 1} />
                    <td>{header}</td>
                    <td>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </section>
        {assignments.length > 0 ? (
          <details className="order-ficha-assignments">
            <summary>Máquinas asignadas ({units(assignments.length)})</summary>
            <ul>{assignments.map(({ group, index, op }) => (
              <li key={`${group}-${index}`}>{op.stage} · {op.machine}</li>
            ))}</ul>
          </details>
        ) : <p className="muted">Aún no hay máquinas asignadas.</p>}
        {order.requiresPlanning && writable && !kiosk && <ActivateOrder order={order} />}
      </div>
    </dialog>
  );
}
