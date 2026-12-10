"use client";

import { useState, type FormEvent } from "react";
import { FilterBar, Heading, Panel, RowNumber, RowNumberHeader, units } from "@/components/ui";
import { IconButton } from "@/components/ui/icon-action";
import { AccessDialog } from "@/features/access/access-dialog";
import type { Machines } from "@/types/plant";
import { CatalogActions } from "./catalog-actions";
import { searchCatalog, useCatalogDraft } from "./use-catalog-draft";

type MachineLocation = { process: string; index: number };
type Editor = { base: Machines; location?: MachineLocation; process?: string };

function MachineEditor({ editor, processes, close, confirm }: {
  editor: Editor;
  processes: string[];
  close: () => void;
  confirm: (process: string, name: string) => void;
}) {
  const { location, base } = editor;
  const [process, setProcess] = useState(location?.process ?? editor.process ?? processes[0] ?? "");
  const [name, setName] = useState(location ? base[location.process][location.index] : "");
  const duplicate = Boolean(name.trim() && base[process]?.some((item, index) =>
    item === name.trim() && (location?.process !== process || location.index !== index)));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!process || duplicate || !name.trim()) return;
    confirm(process, name.trim());
  }

  return (
    <AccessDialog title={location ? "Editar máquina" : "Agregar máquina"} close={close}>
      <form className="catalog-form" onSubmit={submit}>
        <label className="field">Proceso
          <select required value={process} onChange={(event) => setProcess(event.target.value)}>
            {processes.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">Máquina
          <input required autoFocus value={name} onChange={(event) => setName(event.target.value)}
            aria-invalid={duplicate} aria-describedby={duplicate ? "machine-name-error" : undefined} />
        </label>
        {duplicate && <p id="machine-name-error" className="catalog-error" role="alert">Ya existe una máquina con ese nombre en el proceso.</p>}
        <IconButton type="submit" icon="check" label="Aplicar al borrador" className="primary"
          disabled={!process || duplicate || !name.trim()} />
      </form>
    </AccessDialog>
  );
}

export function MachinesByProcess() {
  const catalog = useCatalogDraft("machines", {}, "Catálogo de máquinas guardado y confirmado.");
  const [editor, setEditor] = useState<Editor>();
  const [search, setSearch] = useState("");
  const [processFilter, setProcessFilter] = useState("");
  const processes = Object.keys(catalog.value).sort((a, b) => a.localeCompare(b, "es"));
  const term = searchCatalog(search);
  const machines = processes.flatMap((process) =>
    catalog.value[process].map((name, index) => ({ process, index, name })));
  const visible = machines.filter(({ process, name }) =>
    (!processFilter || process === processFilter) && searchCatalog(`${process} ${name}`).includes(term));

  function updateMachine(process: string, name: string) {
    if (!editor) return;
    const { base, location } = editor;
    const next = structuredClone(base);
    if (location?.process === process) {
      next[process][location.index] = name;
    } else {
      if (location) next[location.process].splice(location.index, 1);
      next[process].push(name);
    }
    catalog.change(next, base);
    setEditor(undefined);
  }

  return (
    <div className="settings-catalog">
      <Heading title="Máquinas por proceso" description="Organiza los equipos disponibles en cada proceso de planta."
        actions={catalog.writable && catalog.ready && processes.length > 0 && (
          <CatalogActions {...catalog} addLabel="Agregar máquina"
            add={() => setEditor({ base: catalog.value, process: processFilter || undefined })} />
        )} />
      {catalog.ready && <FilterBar results={`${units(visible.length)} de ${units(machines.length)} máquinas`}>
        <label className="field">Buscar máquina
          <input type="search" placeholder="Nombre o proceso" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label className="field">Proceso
          <select value={processFilter} onChange={(event) => setProcessFilter(event.target.value)}>
            <option value="">Todos los procesos</option>
            {processes.map((process) => <option key={process}>{process}</option>)}
          </select>
        </label>
      </FilterBar>}
      <Panel title="Catálogo de máquinas">
        {visible.length ? (
          <div className="tablewrap production-table-wrap" role="region" aria-label="Catálogo de máquinas" tabIndex={0}>
            <table className="production-table settings-catalog-table">
              <thead><tr>
                <RowNumberHeader /><th scope="col">Proceso</th><th scope="col">Máquina</th>
                {catalog.writable && <th scope="col">Acciones</th>}
              </tr></thead>
              <tbody>
                {visible.map(({ process, name, index }, row) => (
                  <tr key={JSON.stringify([process, index])}>
                    <RowNumber value={row + 1} />
                    <td>{process}</td>
                    <th scope="row" className="settings-machine-name">{name}</th>
                    {catalog.writable && <td><div className="row order-actions">
                      <IconButton icon="edit" label={`Editar máquina ${name}`} disabled={catalog.saving}
                        onClick={() => setEditor({ base: catalog.value, location: { process, index } })} />
                      <IconButton icon="trash" label={`Quitar máquina ${name}`} disabled={catalog.saving}
                        onClick={() => catalog.change({
                          ...catalog.value,
                          [process]: catalog.value[process].filter((_, position) => position !== index),
                        })} />
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{!catalog.ready ? "Esperando datos de planta." : term || processFilter ? "No hay máquinas que coincidan." : "No hay máquinas registradas."}</p>
        )}
      </Panel>
      {catalog.writable && editor && (
        <MachineEditor editor={editor} processes={Object.keys(editor.base).sort((a, b) => a.localeCompare(b, "es"))}
          close={() => setEditor(undefined)} confirm={updateMachine} />
      )}
    </div>
  );
}
