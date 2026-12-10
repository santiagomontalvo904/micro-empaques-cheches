"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useState } from "react";
import { machineKey } from "@/features/orders/order-flow";
import { findOrder, usePlant } from "@/features/plant/plant-context";
import type { Order } from "@/types/plant";
import { operatorName, recordLegacy } from "./workflow";
import { OperatorCard, PauseControl } from "./operator-card";

export function LegacyWorkCard({ order, machineFilter }: { order: Order; machineFilter: string }) {
  const { kiosk, snapshot, status, save } = usePlant();
  const [code, setCode] = useState<string>();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const enabled = status === "online";
  const stage = machineKey(order.stage);
  const quantity = stage === "Corrugador" ? order.corrQty || order.qty
    : stage === "Convertidora" ? order.convQty || order.qty : order.qty;
  const available = stage === "Convertidora" ? quantity : Math.min(quantity, order.availableQty || quantity);
  const steps = order.routeSteps ?? snapshot?.state.routes[order.route]?.steps ?? [];
  const index = steps.findIndex((step) => machineKey(step) === stage);
  function start() {
    void save((state) => {
      const operatorCode = (code ?? order.operatorCode ?? "").trim();
      if (!operatorCode)
        throw new Error("Ingresa tu código de operario antes de iniciar.");
      const current = findOrder(state, order);
      Object.assign(current, {
        operatorCode,
        started: true,
        status: "En proceso",
      });
      (current.history ??= []).push({
        qty: 0,
        note: "",
        event: "Inicio",
        stage: order.stage,
        date: new Date().toLocaleDateString("es-CO"),
        operatorCode,
        operatorName: operatorName(state, operatorCode),
      });
    });
  }
  async function record(finish: boolean) {
    if (
      await save((state) =>
        recordLegacy(
          state,
          findOrder(state, order),
          Number(amount),
          note,
          finish,
        ),
      )
    ) {
      setAmount("");
      setNote("");
    }
  }
  return (
    <OperatorCard
      order={order}
      status={order.status || (order.started ? "En proceso" : "Asignada")}
      tone={order.done ? "pausada" : order.started ? "proceso" : "pendiente"}
      process={order.stage}
      step={index >= 0 ? index + 1 : undefined}
      available={available}
      recorded={order.done ?? 0}
    >
      <div className="operator-card-controls">
        <label className="field">
          Código del operario
          <input
            value={code ?? order.operatorCode ?? ""}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        {machineFilter === "*" && (
          <label className="field">
            Máquina para iniciar
            <select value={order.machine} disabled><option>{order.machine}</option></select>
          </label>
        )}
        <IconButton icon="play" label={machineFilter === "*" ? "Iniciar" : `Iniciar en ${order.machine}`} className="primary operator-start" disabled={!enabled || !order.machine} onClick={start} />
        {order.started && (
          <>
            <label className="field">
              Cantidad de hoy
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label className="field">
              Observación breve
              <input value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            <div className="operator-work-actions">
              {kiosk && <PauseControl />}
              <IconButton icon="record" label="Registrar cantidad" disabled={!enabled} onClick={() => void record(false)} />
              <IconButton icon="check" label="Terminar" className="primary" disabled={!enabled} onClick={() => void record(true)} />
            </div>
          </>
        )}
      </div>
    </OperatorCard>
  );
}
