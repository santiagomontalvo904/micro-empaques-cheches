"use client";

import { IconButton, IconLink } from "@/components/ui/icon-action";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FilterBar, PageHeader, Panel, units, RowNumber, RowNumberHeader } from "@/components/ui";
import { useAccess } from "@/features/access/access-context";
import { ClientNameDialog } from "./catalog-dialogs";
import { useCatalogQuery } from "./client-api";
import { displayName, type ClientSummary } from "./types";

const limit = 25;

export function ClientList() {
  const router = useRouter();
  const writable = useAccess().can("settings.write");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(false);
  const params = new URLSearchParams({ search, page: String(page), limit: String(limit) });
  const { data, error, loading, reload } = useCatalogQuery<{ clients: ClientSummary[]; total: number }>(`clientes?${params}`);

  return (
    <div className="client-catalog">
      <PageHeader eyebrow="Configuración" title="Clientes" description="Clientes, sus referencias y fichas técnicas."
        actions={writable && <IconButton icon="plus" label="Nuevo cliente" className="primary" onClick={() => setEditing(true)} />} />
      <FilterBar results={error ? "Consulta no disponible" : loading ? "Consultando clientes…" : `${units(data?.total ?? 0)} ${data?.total === 1 ? "cliente" : "clientes"}`}>
        <label className="field">Buscar cliente
          <input type="search" placeholder="Nombre del cliente" maxLength={250} value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
      </FilterBar>
      <Panel title="Directorio de clientes">
        {error ? <div className="row"><p className="catalog-error" role="alert">{error}</p><IconButton icon="refresh" label="Reintentar" onClick={reload} /></div>
          : loading ? <p className="muted" role="status">Cargando clientes…</p>
          : data?.clients.length ? (
            <div className="tablewrap" tabIndex={0} role="region" aria-label="Directorio de clientes">
              <table className="client-table"><thead><tr>
                <RowNumberHeader />
                <th scope="col">Cliente</th><th scope="col">Referencias</th><th scope="col">Con ficha</th><th scope="col">Órdenes</th>
                <th scope="col">Acciones</th>
              </tr></thead><tbody>{data.clients.map((client, index) => {
                const path = `/clientes/${client.id}`;
                return (
                  <tr key={client.id}>
                    <RowNumber value={(page - 1) * limit + index + 1} />
                    <th scope="row">{displayName(client.name)}</th>
                    <td>{units(client.references)}</td>
                    <td><div className="sheet-coverage">
                      <span>{units(client.withSheet)} / {units(client.references)}</span>
                      <progress value={client.withSheet} max={Math.max(1, client.references)} aria-label={`Fichas de ${displayName(client.name)}`} />
                    </div></td>
                    <td>{units(client.orders)}</td>
                    <td><IconLink icon="eye" label={`Ver cliente ${displayName(client.name)}`} href={path} /></td>
                  </tr>
                );
              })}</tbody></table>
            </div>
          ) : <p className="muted">No hay clientes que coincidan con la búsqueda.</p>}
        {data && !error && (page > 1 || data.total > limit) && (
          <div className="row data-pagination">
            <IconButton icon="previous" label="Página anterior" disabled={page === 1 || loading} onClick={() => setPage(page - 1)} />
            <span>Página {page} de {Math.max(1, Math.ceil(data.total / limit))}</span>
            <IconButton icon="next" label="Página siguiente" disabled={page * limit >= data.total || loading} onClick={() => setPage(page + 1)} />
          </div>
        )}
      </Panel>
      {editing && <ClientNameDialog close={() => setEditing(false)} saved={(client) => router.push(`/clientes/${client.id}`)} />}
    </div>
  );
}
