"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useEffect, useRef, useState, type Ref } from "react";
import { Heading, Panel, RouteSteps, RowNumber, RowNumberHeader } from "@/components/ui";
import { AccessDialog } from "@/features/access/access-dialog";
import { defaultRoutes, routeCode } from "@/features/plant/catalog";
import { usePlant } from "@/features/plant/plant-context";
import { useAccess } from "@/features/access/access-context";
import { reindexOrderRoutes } from "@/features/plant/route-catalog";
import type { PlantState, Route } from "@/types/plant";

type CatalogDraft = {
  routes: (Route & { code: number })[];
  nextCode: number;
};

const defaultOperations = [...new Set(defaultRoutes.flatMap((route) => route.steps))];

type RouteFields = Pick<Route, "name" | "steps">;

function RouteFieldsEditor({ route, change, nameInput, operations }: {
  route: RouteFields;
  change: (update: (route: RouteFields) => void) => void;
  nameInput?: Ref<HTMLInputElement>;
  operations?: string[];
}) {
  return (
    <>
      <label className="field">
        Nombre de la ruta
        <input
          ref={nameInput}
          required={Boolean(operations)}
          value={route.name}
          onChange={(event) => {
            const name = event.target.value;
            change((next) => { next.name = name; });
          }}
        />
      </label>
      {route.steps.map((step, position) => {
        function changeOperation(value: string) {
          change((next) => { next.steps[position] = value; });
        }

        return (
          <div className="row step-editor" key={position}>
            <label className="field">
              Operación {position + 1}
              {operations ? (
                <select required value={step} onChange={(event) => changeOperation(event.target.value)}>
                  <option value="" disabled>Selecciona una operación</option>
                  {operations.map((operation) => <option key={operation} value={operation}>{operation}</option>)}
                </select>
              ) : (
                <input list="route-operations" value={step} onChange={(event) => changeOperation(event.target.value)} />
              )}
            </label>
            {[-1, 1].map((delta) => (
              <IconButton icon={delta < 0 ? "up" : "down"} label={delta < 0 ? "Subir" : "Bajar"}
                type="button"
                key={delta}
                disabled={position + delta < 0 || position + delta >= route.steps.length}
                onClick={() => change(({ steps }) => {
                  const target = position + delta;
                  [steps[position], steps[target]] = [steps[target], steps[position]];
                })} />
            ))}
            <IconButton icon="trash" label={`Quitar operación ${position + 1}`}
              type="button"
              disabled={route.steps.length === 1}
              onClick={() => change(({ steps }) => { steps.splice(position, 1); })} />
          </div>
        );
      })}
      <IconButton icon="plus" label="Agregar operación"
        type="button" onClick={() => change(({ steps }) => {
        steps.push("");
      })} />
    </>
  );
}

function NewRouteDialog({ operations, close, add }: {
  operations: string[];
  close: () => void;
  add: (route: RouteFields) => void;
}) {
  const [route, setRoute] = useState<RouteFields>({ name: "", steps: [""] });
  const nameInput = useRef<HTMLInputElement>(null);
  const valid = route.name.trim() && route.steps.every((step) => operations.includes(step));

  useEffect(() => { nameInput.current?.focus(); }, []);

  return (
    <AccessDialog title="Nueva ruta de producción" close={close} wide>
      <form method="dialog" onSubmit={(event) => {
        if (!valid) {
          event.preventDefault();
          return;
        }
        add({ ...route, name: route.name.trim() });
      }}>
        <RouteFieldsEditor route={route} nameInput={nameInput} operations={operations} change={(update) => {
          setRoute((current) => {
            const next = { ...current, steps: [...current.steps] };
            update(next);
            return next;
          });
        }} />
        <div className="row new-route-actions">
          <IconButton icon="close" label="Cancelar"
            type="button"
            onClick={(event) => event.currentTarget.closest("dialog")?.close()} />
          <IconButton icon="check" label="Agregar al borrador" className="primary" type="submit" disabled={!valid} />
        </div>
      </form>
    </AccessDialog>
  );
}

function createDraft(state: PlantState): CatalogDraft {
  const routes = state.routes.map((route, index) => ({
    name: route.name,
    steps: [...route.steps],
    code: routeCode(route, index),
  }));
  const nextCode = routes.reduce(
    (next, route) => Math.max(next, route.code + 1),
    state.nextRouteCode ?? 1,
  );
  return { routes, nextCode };
}

export function ProductionRoutes() {
  const { snapshot, status, save } = usePlant();
  const writable = useAccess().can("routes.write");
  const [edited, setEdited] = useState<{ draft: CatalogDraft; base: CatalogDraft }>();
  const [editingCode, setEditingCode] = useState<number>();
  const [adding, setAdding] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingCode !== undefined) nameInput.current?.focus();
  }, [editingCode]);

  if (!snapshot)
    return <Heading title="Rutas de producción" description="Esperando datos de planta." />;

  const base = edited?.base ?? createDraft(snapshot.state);
  const draft = edited?.draft ?? base;
  const saving = status === "saving";
  const catalogOperations = [...new Set([
    ...Object.values(snapshot.state.machines).flat(),
    ...snapshot.state.routes.flatMap((route) => route.steps),
    ...(snapshot.state.dataSource === "supabase" ? [] : defaultOperations),
  ].map((operation) => operation.trim()).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second, "es"));

  function change(update: (next: CatalogDraft) => void) {
    const next = structuredClone(draft);
    update(next);
    setEdited({ draft: next, base });
  }

  function discard() {
    setEdited(undefined);
    setEditingCode(undefined);
  }

  function addRoute(route: RouteFields) {
    change((next) => {
      next.routes.push({ ...route, code: next.nextCode });
      next.nextCode++;
    });
  }

  async function persist() {
    const confirmed = await save((state) => {
      if (JSON.stringify(base) !== JSON.stringify(createDraft(state)))
        throw new Error(
          "El catálogo de rutas cambió en el servidor. Descarta el borrador y vuelve a editar.",
        );

      const routes = draft.routes.map(({ code, name, steps }) => ({
        code,
        name: name.trim(),
        steps: steps.map((step) => step.trim()),
      }));
      if (routes.some(({ name, steps }) => !name || !steps.length || steps.some((step) => !step)))
        throw new Error("Completa el nombre y todas las operaciones de cada ruta.");

      reindexOrderRoutes(state.orders, base.routes, routes);
      state.routes = routes;
      state.nextRouteCode = draft.nextCode;
    }, "Rutas de producción guardadas y confirmadas.");
    if (confirmed) discard();
  }

  return (
    <>
      <Heading
        title="Rutas de producción"
        description="Configura la secuencia de operaciones que se asignará a las nuevas órdenes."
        actions={writable &&
          <IconButton icon="plus" label="Agregar ruta"
            aria-haspopup="dialog"
            disabled={saving}
            onClick={() => setAdding(true)} />
        }
      />
      <Panel title="Catálogo de rutas">
        <datalist id="route-operations">
          {catalogOperations.map((operation) => <option key={operation} value={operation} />)}
        </datalist>
        {draft.routes.length === 0 && (
          <p className="muted">Agrega una ruta para asignarla en Planeación.</p>
        )}
        {draft.routes.length > 0 && (
          <div className="tablewrap route-table-wrap" role="region" aria-label="Catálogo de rutas" tabIndex={0}>
            <table className="route-table">
              <thead>
                <tr>
                  <RowNumberHeader />
                  <th scope="col">Código</th>
                  <th scope="col">Ruta</th>
                  <th scope="col">Secuencia de operaciones</th>
                  {writable && <th scope="col">Acciones</th>}
                </tr>
              </thead>
              {draft.routes.map((route, index) => {
                const editing = editingCode === route.code;
                const name = route.name.trim() || "Nueva ruta";
                const editorId = `route-editor-${route.code}`;
                return (
                  <tbody key={route.code}>
                    <tr>
                      <RowNumber value={index + 1} />
                      <td className="route-code">{route.code}</td>
                      <th scope="row">{name}</th>
                      <td><RouteSteps steps={route.steps.filter(Boolean)} /></td>
                      {writable && <td>
                        <div className="row route-table-actions">
                          <IconButton icon={editing ? "close" : "edit"} label={editing ? `Cerrar editor de ${name}` : `Editar ${name}`}
                            aria-expanded={editing}
                            aria-controls={editorId}
                            onClick={() => setEditingCode(editing ? undefined : route.code)} />
                          <IconButton icon="trash" label={`Eliminar ${name}`}
                            disabled={saving}
                            onClick={() => {
                              change((next) => { next.routes.splice(index, 1); });
                              if (editing) setEditingCode(undefined);
                            }} />
                        </div>
                      </td>}
                    </tr>
                    {writable && <tr id={editorId} hidden={!editing} className="route-table-editor">
                      <td colSpan={5}>
                        {editing && <fieldset className="route-editor" disabled={saving}>
                          <legend>Editar {name}</legend>
                          <RouteFieldsEditor
                            route={route}
                            nameInput={nameInput}
                            operations={snapshot.state.dataSource === "supabase" ? catalogOperations : undefined}
                            change={(update) => change((next) => { update(next.routes[index]); })}
                          />
                        </fieldset>}
                      </td>
                    </tr>}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </Panel>
      {writable && edited && (
        <div className="row route-draft-actions">
          <IconButton icon="close" label="Descartar borrador" disabled={saving} onClick={discard} />
          <IconButton icon="save" label="Guardar cambios" className="primary"
            disabled={status !== "online"}
            onClick={() => void persist()} />
        </div>
      )}
      {writable && adding && (
        <NewRouteDialog
          operations={catalogOperations}
          close={() => setAdding(false)}
          add={addRoute}
        />
      )}
    </>
  );
}
