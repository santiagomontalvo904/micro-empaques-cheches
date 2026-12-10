"use client";

import { IconButton, IconLink } from "@/components/ui/icon-action";
import { useState } from "react";
import { PlantIcon } from "@/components/plant-icon";
import { FilterBar, PageHeader, Panel, StatusBadge, units } from "@/components/ui";
import { useAccess } from "@/features/access/access-context";
import { changeCatalog, useCatalogQuery } from "./client-api";
import { ClientNameDialog, ReferenceNameDialog, UploadSheetDialog } from "./catalog-dialogs";
import { SheetViewer, sheetDate } from "./sheet-viewer";
import { displayName, type ClientDetail, type ClientReference } from "./types";

type Editor =
  | { kind: "client" }
  | { kind: "reference"; reference?: ClientReference }
  | { kind: "upload" | "view"; reference: ClientReference };

const normalize = (text: string) => displayName(text).trim().toLocaleLowerCase("es")
  .normalize("NFD").replace(/\p{Diacritic}/gu, "");

function ReferenceCard({ reference, writable, edit, toggle, busy }: {
  reference: ClientReference;
  writable: boolean;
  edit: (editor: Editor) => void;
  toggle: () => void;
  busy: boolean;
}) {
  const [brokenUrl, setBrokenUrl] = useState("");
  const name = displayName(reference.name);
  const timestamp = sheetDate(reference.sheetUpdatedAt);
  return (
    <article className="panel reference-card">
      <div className="reference-preview">
        {reference.thumbnail && brokenUrl !== reference.thumbnail
          ? <img src={reference.thumbnail} alt={`Miniatura de ${name}`} loading="lazy"
              onError={() => setBrokenUrl(reference.thumbnail ?? "")} />
          : <div><PlantIcon name="image" /><span>{reference.hasSheet ? "Vista previa no disponible" : "Sin ficha técnica"}</span></div>}
      </div>
      <div className="reference-body">
        <div className="reference-title">
          <h2>{name}</h2>
          <StatusBadge status={!reference.active ? "Inactiva" : reference.hasSheet ? "Con ficha" : "Sin ficha"}
            tone={!reference.active ? "pendiente" : reference.hasSheet ? "terminada" : "pausada"} />
        </div>
        <p className="muted">{units(reference.orders)} {reference.orders === 1 ? "orden" : "órdenes"}
          {timestamp && ` · Ficha actualizada el ${timestamp}`}</p>
        <div className="row reference-actions">
          {reference.hasSheet && <IconButton icon="eye" label="Ver ficha" onClick={() => edit({ kind: "view", reference })} />}
          {writable && <>
            <IconButton icon={reference.hasSheet ? "refresh" : "upload"} label={reference.hasSheet ? "Reemplazar ficha" : "Subir ficha"} onClick={() => edit({ kind: "upload", reference })} />
            <IconButton icon="edit" label={`Editar referencia ${name}`} onClick={() => edit({ kind: "reference", reference })} />
            <IconButton icon={reference.active ? "close" : "check"} label={reference.active ? "Desactivar" : "Activar"} disabled={busy} onClick={toggle} />
          </>}
        </div>
      </div>
    </article>
  );
}

export function ClientDetails({ id }: { id: string }) {
  const writable = useAccess().can("settings.write");
  const { data, error, loading, reload } = useCatalogQuery<ClientDetail>(`clientes/${id}`);
  const [search, setSearch] = useState("");
  const [sheetFilter, setSheetFilter] = useState("all");
  const [inactive, setInactive] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState<string>();
  const [actionError, setActionError] = useState("");
  const references = (data?.references ?? []).filter(reference =>
    (inactive || reference.active) && normalize(reference.name).includes(normalize(search)) &&
    (sheetFilter === "all" || reference.hasSheet === (sheetFilter === "with")),
  );
  const close = () => setEditor(undefined);

  async function toggle(reference: ClientReference) {
    setActionError("");
    setBusy(reference.id);
    try {
      await changeCatalog(`referencias/${reference.id}`, "PATCH", { activo: !reference.active });
      reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "No se pudo cambiar el estado.");
    } finally { setBusy(undefined); }
  }

  return (
    <div className="client-catalog client-detail">
      <PageHeader eyebrow="Clientes" title={data ? displayName(data.client.name) : "Detalle del cliente"}
        description="Referencias y fichas técnicas del cliente."
        actions={<>
          <IconLink icon="previous" label="Volver a clientes" href="/clientes" />
          {data && writable && <>
            <IconButton icon="edit" label="Editar nombre" onClick={() => setEditor({ kind: "client" })} />
            <IconButton icon="plus" label="Nueva referencia" className="primary" onClick={() => setEditor({ kind: "reference" })} />
          </>}
        </>} />
      {error && <div className="banner" role="alert">{error} <IconButton icon="refresh" label="Reintentar" onClick={reload} /></div>}
      {actionError && <p className="banner" role="alert">{actionError}</p>}
      {!data && loading && <p className="muted" role="status">Cargando cliente…</p>}
      {data && <>
        <FilterBar results={`${units(references.length)} ${references.length === 1 ? "referencia" : "referencias"}`}>
          <label className="field">Buscar referencia
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre de la referencia" />
          </label>
          <label className="field">Ficha técnica
            <select value={sheetFilter} onChange={(event) => setSheetFilter(event.target.value)}>
              <option value="all">Todas</option><option value="with">Con ficha</option><option value="without">Sin ficha</option>
            </select>
          </label>
          <label className="access-check catalog-switch">
            <input type="checkbox" role="switch" checked={inactive} onChange={(event) => setInactive(event.target.checked)} />
            Mostrar inactivas
          </label>
        </FilterBar>
        {references.length ? <div className="reference-grid">
          {references.map((reference) => <ReferenceCard key={reference.id} reference={reference} writable={writable}
            edit={setEditor} busy={Boolean(busy)} toggle={() => void toggle(reference)} />)}
        </div> : <Panel title="Referencias">
          <p className="muted">{data.references.length ? "Ninguna referencia coincide con estos filtros." : "Este cliente todavía no tiene referencias."}</p>
        </Panel>}
      </>}
      {editor?.kind === "client" && data && <ClientNameDialog client={data.client} close={close} saved={reload} />}
      {editor?.kind === "reference" && <ReferenceNameDialog clientId={id} reference={editor.reference} close={close} changed={reload} />}
      {editor?.kind === "upload" && <UploadSheetDialog reference={editor.reference} close={close} changed={reload} />}
      {editor?.kind === "view" && <SheetViewer id={editor.reference.id} editable={writable} close={close} onChanged={reload} />}
    </div>
  );
}
