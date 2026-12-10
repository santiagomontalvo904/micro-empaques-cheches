"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useEffect, useState, type FormEvent } from "react";
import { Heading, Panel, RowNumber, RowNumberHeader } from "@/components/ui";
import { accessFetch, useAccess } from "./access-context";
import { AccessDialog } from "./access-dialog";
import type { AccessAccount, AccessRole } from "./permissions";

type Editor = { kind: "create" } | { kind: "profile" | "password"; account: AccessAccount };
const lastSignIn = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota",
});

export function Users() {
  const { enabled, session, can } = useAccess();
  const writable = can("users.write");
  const [search, setSearch] = useState("");
  const [inactive, setInactive] = useState(false);
  const [limit, setLimit] = useState(50);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<{ users: AccessAccount[]; more: boolean }>();
  const [roles, setRoles] = useState<AccessRole[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<Editor>();
  const [editorError, setEditorError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: search, inactive: inactive ? "1" : "0", limit: String(limit) });
      accessFetch<{ users: AccessAccount[]; more: boolean }>(`users?${params}`, { signal: abort.signal })
        .then(result => { if (!abort.signal.aborted) { setData(result); setError(""); } })
        .catch((error: Error) => { if (!abort.signal.aborted) setError(error.message); });
    }, 180);
    return () => { abort.abort(); window.clearTimeout(timer); };
  }, [enabled, search, inactive, limit, version]);

  async function openEditor(next: Editor) {
    setEditorError("");
    setError("");
    if (next.kind !== "password") {
      try {
        const result = await accessFetch<{ roles: AccessRole[] }>("roles");
        setRoles(result.roles);
      } catch (error) {
        setError(error instanceof Error ? error.message : "No se pudieron cargar los roles.");
        return;
      }
    }
    setEditor(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const account = editor.kind === "create" ? undefined : editor.account;
    const payload = editor.kind === "password"
      ? { id: editor.account.id, password: form.get("password") }
      : {
        id: account?.id,
        name: form.get("name"), jobTitle: form.get("jobTitle"),
        roleId: form.get("roleId") ?? account?.roleId,
        active: form.has("active") || Boolean(account && roles.find(role => role.id === account.roleId)?.systemAdmin),
        ...(editor.kind === "create" && { email: form.get("email"), password: form.get("password") }),
      };
    setSaving(true);
    setEditorError("");
    try {
      await accessFetch("users", { method: editor.kind === "create" ? "POST" : "PATCH", body: JSON.stringify(payload) });
      setNotice(editor.kind === "password" ? "Contraseña actualizada. Se cerraron las sesiones de esta cuenta." : "Usuario guardado.");
      setEditor(undefined);
      setVersion(value => value + 1);
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  const selected = editor && editor.kind !== "create" ? editor.account : undefined;
  const protectedRole = Boolean(selected && roles.find(role => role.id === selected.roleId)?.systemAdmin);

  return (
    <>
      <Heading title="Usuarios" description="Administra el acceso de las personas que usan el sistema de planta."
        actions={writable && <IconButton icon="plus" label="Nuevo usuario" className="primary" onClick={() => void openEditor({ kind: "create" })} />} />
      {!enabled && <p className="banner">Activa Supabase Auth y configura el primer administrador para gestionar usuarios.</p>}
      {error && <p className="banner" role="alert">{error}</p>}
      {notice && <p className="banner" role="status">{notice}</p>}
      {enabled && <Panel title="Cuentas de planta">
        <div className="access-filters">
          <label className="field">
            Buscar usuario
            <input type="search" placeholder="Nombre o correo" maxLength={120} value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <label className="access-check">
            <input type="checkbox" checked={inactive} onChange={event => setInactive(event.target.checked)} />
            Mostrar inactivos
          </label>
          <label className="field">
            Límite
            <select value={limit} onChange={event => setLimit(Number(event.target.value))}>
              {[25, 50, 100].map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
        </div>
        {data?.users.length ? <div className="tablewrap">
          <table className="access-table">
            <thead><tr>
              <RowNumberHeader />
              <th>Nombre</th><th>Correo</th><th>Rol</th><th>Cargo</th><th>Último ingreso</th><th>Estado</th>
              {writable && <th>Acciones</th>}
            </tr></thead>
            <tbody>{data.users.map((account, index) => <tr key={account.id}>
              <RowNumber value={index + 1} />
              <td><strong>{account.name}</strong>{account.id === session?.id && <div className="muted">Tu cuenta</div>}</td>
              <td>{account.email}</td><td>{account.roleName}</td><td>{account.jobTitle || "—"}</td>
              <td>{account.lastSignIn ? lastSignIn.format(new Date(account.lastSignIn)) : "—"}</td>
              <td><span className={`status ${account.active ? "" : "gray"}`}>{account.active ? "Activo" : "Inactivo"}</span></td>
              {writable && <td><div className="row order-actions">
                <IconButton icon="edit" label={`Editar usuario ${account.name}`} onClick={() => void openEditor({ kind: "profile", account })} />
                {account.id !== session?.id && <IconButton icon="key" label={`Cambiar contraseña de ${account.name}`} onClick={() => void openEditor({ kind: "password", account })} />}
              </div></td>}
            </tr>)}</tbody>
          </table>
        </div> : <p className="muted">{data ? "No hay usuarios que coincidan con los filtros." : "Consultando usuarios…"}</p>}
        {data?.more && <p className="muted">Ajusta los filtros o aumenta el límite para mostrar más cuentas.</p>}
      </Panel>}
      {editor && <AccessDialog title={editor.kind === "create" ? "Nuevo usuario" : editor.kind === "profile" ? "Editar usuario" : "Cambiar contraseña"} close={() => setEditor(undefined)}>
        <form className="access-form" onSubmit={submit}>
          {editor.kind === "password" ? <p>{editor.account.email}</p> : <>
            <label className="field">Nombre<input name="name" defaultValue={selected?.name} maxLength={120} required /></label>
            {editor.kind === "create" && <label className="field">Correo<input name="email" type="email" required maxLength={254} /></label>}
            <label className="field">Cargo<input name="jobTitle" defaultValue={selected?.jobTitle} maxLength={120} /></label>
            <label className="field">Rol
              <select name="roleId" defaultValue={selected?.roleId ?? ""} required disabled={protectedRole}>
                <option value="" disabled>Selecciona un rol</option>
                {roles.map(role => <option value={role.id} key={role.id}>{role.name}</option>)}
              </select>
            </label>
            {editor.kind === "profile" && <label className="access-check">
              <input name="active" type="checkbox" defaultChecked={selected?.active} disabled={protectedRole} /> Acceso activo
            </label>}
          </>}
          {editor.kind !== "profile" && <label className="field">Nueva contraseña
            <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
            <small className="muted">Mínimo 12 caracteres.</small>
          </label>}
          {editorError && <p className="banner" role="alert">{editorError}</p>}
          <IconButton icon="save" label={saving ? "Guardando…" : "Guardar"} className="primary" type="submit" disabled={saving} />
        </form>
      </AccessDialog>}
    </>
  );
}
