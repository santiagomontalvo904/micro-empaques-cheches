"use client";

import { useState, type FormEvent } from "react";
import { FilterBar, Heading, Panel, RowNumber, RowNumberHeader, units } from "@/components/ui";
import { IconButton } from "@/components/ui/icon-action";
import { AccessDialog } from "@/features/access/access-dialog";
import type { Operator } from "@/types/plant";
import { CatalogActions } from "./catalog-actions";
import { searchCatalog, useCatalogDraft } from "./use-catalog-draft";

function prepareOperators(operators: Operator[]) {
  const clean = operators.map(({ code, name }) => ({ code: code.trim(), name: name.trim() }));
  if (clean.some(({ code, name }) => !code || !name))
    throw new Error("Completa el código y el nombre de cada operario.");
  if (new Set(clean.map(({ code }) => code.toLowerCase())).size !== clean.length)
    throw new Error("Cada operario debe tener un código único.");
  return clean;
}

function OperatorEditor({ operator, available, close, confirm }: {
  operator?: Operator;
  available: (code: string) => boolean;
  close: () => void;
  confirm: (operator: Operator) => void;
}) {
  const [code, setCode] = useState(operator?.code ?? "");
  const [name, setName] = useState(operator?.name ?? "");
  const duplicate = Boolean(code.trim() && !available(code.trim()));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (duplicate || !code.trim() || !name.trim()) return;
    confirm({ code: code.trim(), name: name.trim() });
  }

  return (
    <AccessDialog title={operator ? "Editar operario" : "Agregar operario"} close={close}>
      <form className="catalog-form" onSubmit={submit}>
        <label className="field">Código
          <input required autoFocus value={code} onChange={(event) => setCode(event.target.value)}
            aria-invalid={duplicate} aria-describedby={duplicate ? "operator-code-error" : undefined} />
        </label>
        {duplicate && <p id="operator-code-error" className="catalog-error" role="alert">Cada operario debe tener un código único.</p>}
        <label className="field">Nombre
          <input required value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <IconButton type="submit" icon="check" label="Aplicar al borrador" className="primary"
          disabled={duplicate || !code.trim() || !name.trim()} />
      </form>
    </AccessDialog>
  );
}

export function Operators() {
  const catalog = useCatalogDraft("operators", [], "Catálogo de operarios guardado y confirmado.", prepareOperators);
  const [editor, setEditor] = useState<{ base: Operator[]; index?: number }>();
  const [search, setSearch] = useState("");
  const term = searchCatalog(search);
  const operators = catalog.value.map((operator, index) => ({ operator, index }))
    .filter(({ operator }) => searchCatalog(`${operator.code} ${operator.name}`).includes(term));

  return (
    <div className="settings-catalog">
      <Heading title="Operarios" description="Administra los códigos y nombres de los operarios de planta."
        actions={catalog.writable && catalog.ready && (
          <CatalogActions {...catalog} add={() => setEditor({ base: catalog.value })} addLabel="Agregar operario" />
        )} />
      {catalog.ready && <FilterBar results={`${units(operators.length)} de ${units(catalog.value.length)} operarios`}>
        <label className="field">Buscar operario
          <input type="search" placeholder="Código o nombre" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>
      </FilterBar>}
      <Panel title="Catálogo de operarios">
        {operators.length ? (
          <div className="tablewrap production-table-wrap" role="region" aria-label="Catálogo de operarios" tabIndex={0}>
            <table className="production-table settings-catalog-table">
              <thead><tr>
                <RowNumberHeader /><th scope="col">Código</th><th scope="col">Nombre</th>
                {catalog.writable && <th scope="col">Acciones</th>}
              </tr></thead>
              <tbody>
                {operators.map(({ operator, index }, row) => (
                  <tr key={index}>
                    <RowNumber value={row + 1} />
                    <th scope="row" className="production-order-number">{operator.code}</th>
                    <td>{operator.name}</td>
                    {catalog.writable && <td><div className="row order-actions">
                      <IconButton icon="edit" label={`Editar operario ${operator.name}`} disabled={catalog.saving}
                        onClick={() => setEditor({ base: catalog.value, index })} />
                      <IconButton icon="trash" label={`Quitar operario ${operator.name}`} disabled={catalog.saving}
                        onClick={() => catalog.change(catalog.value.filter((_, position) => position !== index))} />
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{!catalog.ready ? "Esperando datos de planta." : term ? "No hay operarios que coincidan." : "No hay operarios registrados."}</p>
        )}
      </Panel>
      {catalog.writable && editor && (
        <OperatorEditor operator={editor.index === undefined ? undefined : editor.base[editor.index]}
          close={() => setEditor(undefined)}
          available={(code) => !editor.base.some((item, index) =>
            index !== editor.index && item.code.trim().toLowerCase() === code.toLowerCase())}
          confirm={(operator) => {
            const next = [...editor.base];
            if (editor.index === undefined) next.push(operator);
            else next[editor.index] = operator;
            catalog.change(next, editor.base);
            setEditor(undefined);
          }} />
      )}
    </div>
  );
}
