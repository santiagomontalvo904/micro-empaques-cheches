"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useEffect, useState, type FormEvent } from "react";
import { Heading, Panel, RowNumber, RowNumberHeader } from "@/components/ui";
import { accessFetch, useAccess } from "./access-context";
import { permissionResources, permissions, reservedPermissions, type AccessRole, type Permission } from "./permissions";

export function Roles() {
  const { enabled, can } = useAccess();
  const writable = can("roles.write");
  const [roles, setRoles] = useState<AccessRole[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState<AccessRole>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    accessFetch<{ roles: AccessRole[] }>("roles", { signal: abort.signal })
      .then(result => { if (!abort.signal.aborted) setRoles(result.roles); })
      .catch((error: Error) => { if (!abort.signal.aborted) setError(error.message); });
    return () => abort.abort();
  }, [enabled]);

  const current = roles.find(role => role.id === selected) ?? roles[0];
  const active = draft ?? current;
  const editing = writable && Boolean(active && !active.systemAdmin);

  function select(role: AccessRole) {
    setSelected(role.id);
    setDraft(undefined);
    setError("");
    setNotice("");
  }

  function toggle(permission: Permission) {
    if (!active) return;
    const next = new Set(active.permissions);
    if (next.has(permission)) {
      next.delete(permission);
      if (permission === "plant.read")
        for (const value of ["plant.write", "routes.write", "settings.write"] as const) next.delete(value);
    } else {
      next.add(permission);
      if (permission === "plant.write" || permission === "routes.write" || permission === "settings.write")
        next.add("plant.read");
    }
    setDraft({ ...active, permissions: [...next] });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !editing) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { id } = await accessFetch<{ id: string }>("roles", {
        method: "POST", body: JSON.stringify({ ...draft, id: draft.id || null }),
      });
      const result = await accessFetch<{ roles: AccessRole[] }>("roles");
      setRoles(result.roles);
      setSelected(id);
      setDraft(undefined);
      setNotice("Rol guardado.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar el rol.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Heading title="Roles y permisos" description="Define qué puede consultar y modificar cada equipo."
        actions={writable && <IconButton icon="plus" label="Nuevo rol" className="primary"
                               disabled={Boolean(draft)} onClick={() => {
          setNotice(""); setError("");
          setDraft({ id: "", name: "", description: "", permissions: [], systemAdmin: false });
        }} />} />
      {!enabled && <p className="banner">Activa Supabase Auth y configura el primer administrador para gestionar permisos.</p>}
      {error && <p className="banner" role="alert">{error}</p>}
      {notice && <p className="banner" role="status">{notice}</p>}
      {enabled && <div className="access-roles-layout">
        <Panel title="Roles">
          <label className="field">Buscar rol
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <div className="access-role-list">
            {roles.filter(role => role.name.toLowerCase().includes(search.toLowerCase())).map(role =>
              <div className="access-role-item" key={role.id} data-selected={active?.id === role.id}>
                <div>
                  <strong>{role.name}</strong>
                  {role.description && <p>{role.description}</p>}
                  <small>{role.systemAdmin ? "Rol del sistema" : `${role.permissions.length} permisos`}</small>
                </div>
                <IconButton icon={writable && !role.systemAdmin ? "edit" : "eye"}
                  label={`${writable && !role.systemAdmin ? "Editar" : "Ver"} rol ${role.name}`}
                  disabled={Boolean(draft)} aria-pressed={active?.id === role.id} onClick={() => select(role)} />
              </div>)}
          </div>
        </Panel>
        <Panel title={active?.name ? `Permisos de ${active.name}` : "Permisos del rol"}>
          {active ? <form className="access-form" onSubmit={save}>
            {editing ? <div className="form-grid">
              <label className="field">Nombre del rol
                <input value={active.name} maxLength={80} required onChange={event => setDraft({ ...active, name: event.target.value })} />
              </label>
              <label className="field">Descripción
                <input value={active.description} maxLength={300} onChange={event => setDraft({ ...active, description: event.target.value })} />
              </label>
            </div> : <p className="muted">{active.description}</p>}
            <div className="tablewrap"><table className="access-table permission-table">
              <thead><tr><RowNumberHeader /><th>Recurso</th><th>Consultar</th><th>Modificar</th></tr></thead>
              <tbody>{permissionResources.map((resource, index) => <tr key={resource.label}>
                <RowNumber value={index + 1} />
                <th scope="row"><strong>{resource.label}</strong><small>{resource.detail}</small></th>
                {([["Consultar", resource.read], ["Modificar", resource.write]] as const).map(([label, permission]) =>
                  <td key={permission}><input type="checkbox"
                    aria-label={`${label} ${resource.label}`}
                    checked={active.permissions.includes(permission)}
                    disabled={!editing || saving || reservedPermissions.includes(permission)}
                    onChange={() => toggle(permission)} /></td>)}
              </tr>)}</tbody>
            </table></div>
            <p className="muted">{active.permissions.length} de {permissions.length} permisos disponibles. La administración de cuentas y roles se reserva a los administradores.</p>
            {draft && <div className="row">
              <IconButton icon="close" label="Descartar cambios" type="button" disabled={saving} onClick={() => setDraft(undefined)} />
              <IconButton icon="save" label={saving ? "Guardando…" : "Guardar cambios"} className="primary" type="submit" disabled={saving} />
            </div>}
          </form> : <p className="muted">Selecciona un rol para consultar sus permisos.</p>}
        </Panel>
      </div>}
    </>
  );
}
