"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useState, type FormEvent } from "react";
import { configureOrderRoute } from "@/features/orders/order-flow";
import { routeCode } from "@/features/plant/catalog";
import { findOrder, usePlant } from "@/features/plant/plant-context";
import type { Order } from "@/types/plant";

export function ActivateOrder({ order }: { order: Order }) {
  const { snapshot, status, save } = usePlant();
  const routes = snapshot?.state.routes ?? [];
  const assigned = routes[order.route];
  const initial = assigned ? String(routeCode(assigned, order.route)) : "";
  const [route, setRoute] = useState(initial);
  const [qty, setQty] = useState(order.qty > 0 ? String(order.qty) : "");

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await save((state) => {
      const current = findOrder(state, order);
      if (!current.requiresPlanning) throw new Error("Esta orden ya fue incorporada a producción.");
      const index = state.routes.findIndex((item, index) => String(routeCode(item, index)) === route);
      const selected = state.routes[index];
      if (!selected?.steps.length) throw new Error("Selecciona una ruta de producción vigente.");
      const target = Number(qty);
      if (!Number.isFinite(target) || target <= 0) throw new Error("Ingresa una meta válida de cajas.");
      current.qty = target;
      current.status = "Pendiente";
      delete current.requiresPlanning;
      configureOrderRoute(current, selected, index);
    }, "Orden incorporada a las colas de producción.");
  }

  return (
    <form className="activate-order" onSubmit={(event) => void activate(event)}>
      <h3>Incorporar a producción</h3>
      <p className="muted">Revisa la producción histórica y confirma la ruta y la meta antes de crear las operaciones de esta orden.</p>
      <div className="form-grid">
        <label className="field">Ruta de producción
          <select value={route} onChange={(event) => setRoute(event.target.value)} required>
            <option value="" disabled>Selecciona una ruta</option>
            {routes.map((item, index) => {
              const code = routeCode(item, index);
              return <option key={code} value={code}>{item.name}</option>;
            })}
          </select>
        </label>
        <label className="field">Meta de cajas
          <input type="number" min="0" step="any" required value={qty} onChange={(event) => setQty(event.target.value)} />
        </label>
      </div>
      <IconButton icon="play" label="Incorporar a producción" className="primary" type="submit" disabled={status !== "online" || !route || !(Number(qty) > 0)} />
    </form>
  );
}
