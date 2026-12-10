"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useState } from "react";
import { Badge, units, type StatusTone } from "@/components/ui";
import { OrderDetails } from "@/features/orders/order-details";
import { capacity as operationCapacity, machineKey, machineOptions } from "@/features/orders/order-flow";
import { findOrder, usePlant } from "@/features/plant/plant-context";
import { OperatorCard, PauseControl } from "./operator-card";
import {
  getOperation,
  operatorName,
  recordOperation,
  startOperation,
  taskStatus,
  type WorkAction,
  type WorkItem,
} from "./workflow";

const tones = {
  Pendiente: "pendiente",
  Asignada: "pendiente",
  "En proceso": "proceso",
  Parcial: "pausada",
  Completa: "terminada",
} satisfies Record<ReturnType<typeof taskStatus>, StatusTone>;

export function WorkCard({
  task,
  operator = false,
  machineFilter = "*",
}: {
  task: WorkItem;
  operator?: boolean;
  machineFilter?: string;
}) {
  const { order, group, index, op, lane, side, remaining, capacity } = task;
  const { kiosk, snapshot, status, save } = usePlant();
  const [code, setCode] = useState<string>();
  const [amount, setAmount] = useState("");
  const [defects, setDefects] = useState("");
  const [note, setNote] = useState("");
  const enabled = status === "online";
  const dispatch = machineKey(op.stage) === "Despacho";
  const taskState = taskStatus(task);
  const completed = taskState === "Completa";
  const machines = operator && snapshot
    ? machineOptions(op.stage, order, snapshot.state.machines, op.flute)
    : [];
  const filteredMachine = operator && machineFilter !== "*" &&
    (op.machine === machineFilter || machines.includes(machineFilter))
    ? machineFilter
    : "";
  const selectedMachine = filteredMachine || op.machine;
  const machineChoices = op.machine && !machines.includes(op.machine)
    ? [...machines, op.machine]
    : machines;

  function selectMachine(machine: string) {
    void save((state) => {
      getOperation(findOrder(state, order), group, index).machine = machine;
    });
  }

  function start() {
    void save((state) => {
      const operationOrder = findOrder(state, order);
      const operation = getOperation(operationOrder, group, index);
      if (operationCapacity(operationOrder, group, index) <= 0)
        throw new Error("Completa el proceso anterior antes de iniciar esta operación.");
      if (filteredMachine && operation.machine && operation.machine !== filteredMachine)
        throw new Error("La máquina asignada cambió. Revisa el filtro antes de iniciar.");
      if (filteredMachine && !operation.machine) {
        if (!machineOptions(operation.stage, operationOrder, state.machines, operation.flute).includes(filteredMachine))
          throw new Error("La máquina seleccionada ya no está disponible para esta operación.");
        operation.machine = filteredMachine;
      }
      if (operation.flute && !machineOptions(operation.stage, operationOrder, state.machines, operation.flute).includes(operation.machine))
        throw new Error(`Selecciona un corrugador compatible con la flauta ${operation.flute}.`);
      startOperation(state, operation, code ?? op.startedBy ?? "");
    }, "Inicio guardado y confirmado.");
  }

  async function record(action: WorkAction) {
    const saved = await save(
      (state) =>
        recordOperation(
          state,
          findOrder(state, order),
          group,
          index,
          action,
          Number(amount),
          dispatch ? Number(defects) : 0,
          note,
        ),
      action === "shift"
        ? "Jornada guardada y confirmada."
        : dispatch
          ? "Despacho confirmado. Orden transferida a Entregado a cliente."
          : "Cantidad liberada y confirmada.",
    );
    if (saved) {
      setAmount("");
      setDefects("");
      setNote("");
    }
  }

  const codeField = (
    <label className="field">
      Código del operario
      <input
        value={code ?? op.startedBy ?? ""}
        onChange={(event) => setCode(event.target.value)}
      />
    </label>
  );
  const recordFields = (
    <div className="form-grid work-inputs">
      <label className="field">
        {dispatch ? "Cantidad despachada" : "Cantidad de hoy"}
        <input
          type="number"
          min={0}
          max={remaining}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0"
        />
      </label>
      {dispatch && (
        <label className="field">
          Averías
          <input
            type="number"
            min={0}
            max={remaining}
            value={defects}
            onChange={(event) => setDefects(event.target.value)}
            placeholder="0"
          />
        </label>
      )}
      <label className="field">
        Observación breve
        <input value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
    </div>
  );
  const history = !!op.history?.length && (
    <details className="work-history">
      <summary>Historial de jornada ({op.history.length})</summary>
      <ul>
        {op.history.map((entry, i) => (
          <li key={i}>
            {entry.date} · {entry.event ?? `${units(entry.qty)} und.`}
            {entry.operatorCode && (
              <>
                {" "}·{" "}
                {(snapshot && operatorName(snapshot.state, entry.operatorCode)) ||
                  entry.operatorName || "Operario"}{" "}
                · código {entry.operatorCode}
              </>
            )}
            {!!entry.defects && <> · {units(entry.defects)} averías</>}
            {entry.note && <> · {entry.note}</>}
          </li>
        ))}
      </ul>
    </details>
  );
  const canRecord = enabled && op.started && Boolean(op.startedBy);

  if (operator) {
    return (
      <OperatorCard
        order={order}
        status={taskState}
        tone={tones[taskState]}
        process={side ? `${op.stage} · ${side}` : op.stage}
        step={index + 1}
        available={capacity}
        recorded={op.produced}
        released={op.passed}
      >
        {dispatch && <p className="operator-card-summary">Averías {units(op.defects ?? 0)}</p>}
        {!completed && (
          <div className="operator-card-controls">
            {codeField}
            {!filteredMachine && (
              <label className="field">
                Máquina para iniciar
                <select
                  disabled={!enabled}
                  value={op.machine}
                  onChange={(event) => selectMachine(event.target.value)}
                >
                  <option value="">Selecciona una máquina</option>
                  {machineChoices.map((machine) => <option key={machine}>{machine}</option>)}
                </select>
              </label>
            )}
            <IconButton icon="play" label={filteredMachine ? `Iniciar en ${filteredMachine}` : "Iniciar"} className="primary operator-start"
              type="button"
              disabled={!enabled || !selectedMachine}
              onClick={start} />
            {op.started && (
              <>
                {recordFields}
                <div className="operator-work-actions">
                  {kiosk && <PauseControl />}
                  <IconButton icon="record" label="Registrar cantidad" disabled={!canRecord} onClick={() => void record("shift")} />
                  {!dispatch && (
                    <IconButton icon="arrow" label="Liberar cantidad parcial" disabled={!canRecord} onClick={() => void record("release")} />
                  )}
                  <IconButton icon="check" label={dispatch ? "Terminar despacho" : "Terminar"} className="primary" disabled={!canRecord} onClick={() => void record("finish")} />
                </div>
              </>
            )}
          </div>
        )}
        {history}
      </OperatorCard>
    );
  }

  return (
    <article className="station-card work-card">
      <header>
        <OrderDetails order={order} />
        <Badge>{taskState}</Badge>
      </header>
      <p>{op.stage} · {lane} · Paso {index + 1}</p>
      <p className="muted">
        OC {order.corr}
        {order.conv && ` · OV ${order.conv}`}
        {order.reverseConversion?.orden && ` · OV reverso ${order.reverseConversion.orden}`}
      </p>
      <p>
        {order.routeName && <><b>{order.routeName}</b> ·{" "}</>}
        Ingreso <b>{order.entryDate || "—"}</b> · Meta <b>{units(order.qty)}</b> cajas
        {!!order.corrQty && <> · Corrugadas <b>{units(order.corrQty)}</b></>}
        {!!order.convQty && <> · Convertidas <b>{units(order.convQty)}</b></>}
      </p>
      <p>
        Prioridad <b>{order.priority || "Normal"}</b> · Despacho{" "}
        <b>{order.dispatchDate || order.dueDate || "—"}</b>
      </p>
      <p>
        Disponible <b>{units(capacity)}</b> · Registrado <b>{units(op.produced)}</b> ·{" "}
        {dispatch ? "Despachado" : "Liberado"} <b>{units(op.passed)}</b>
        {dispatch && <> · Averías <b>{units(op.defects ?? 0)}</b></>}
      </p>
      <p>
        {op.machine ? <>Máquina prevista <b>{op.machine}</b></>
          : "Máquina por programar en Asignación de máquinas."}
      </p>
      {!completed && op.machine && (
        <div className="work-form">
          <div className="row work-start">
            {codeField}
            <IconButton icon="play" label="Iniciar" disabled={!enabled} onClick={start} />
          </div>
          {recordFields}
          <div className="row">
            <IconButton icon="record" label="Cerrar jornada" disabled={!canRecord} onClick={() => void record("shift")} />
            {!dispatch && (
              <IconButton icon="arrow" label="Liberar cantidad parcial" disabled={!canRecord} onClick={() => void record("release")} />
            )}
            <IconButton icon="check" label={dispatch ? "Finalizar despacho" : "Finalizar operación"} className="primary" disabled={!canRecord} onClick={() => void record("finish")} />
          </div>
        </div>
      )}
      {history}
    </article>
  );
}
