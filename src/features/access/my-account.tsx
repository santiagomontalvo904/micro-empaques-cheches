"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useState, type FormEvent } from "react";
import { Heading, Panel } from "@/components/ui";
import { accessFetch, useAccess } from "./access-context";

export function MyAccount() {
  const { session, logout } = useAccess();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (fields.get("password") !== fields.get("confirm")) {
      setError("Las contraseñas nuevas deben coincidir.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await accessFetch("password", {
        method: "POST", body: JSON.stringify({ current: fields.get("current"), password: fields.get("password") }),
      });
      await logout();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo actualizar la contraseña.");
    } finally {
      setSaving(false);
    }
  }

  if (!session) return null;
  return (
    <>
      <Heading title="Mi cuenta" />
      <Panel title="Datos de acceso">
        <dl className="account-summary">
          <div><dt>Nombre</dt><dd>{session.name}</dd></div>
          <div><dt>Correo</dt><dd>{session.email}</dd></div>
          <div><dt>Rol</dt><dd>{session.role}</dd></div>
        </dl>
      </Panel>
      <Panel title="Cambiar contraseña">
        <form className="access-form account-password" onSubmit={save}>
          <label className="field">Contraseña actual<input type="password" name="current" autoComplete="current-password" required /></label>
          <label className="field">Nueva contraseña<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
          <label className="field">Confirma la contraseña<input type="password" name="confirm" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
          <p className="muted">Usa al menos 12 caracteres. Tendrás que volver a iniciar sesión.</p>
          {error && <p className="banner" role="alert">{error}</p>}
          <IconButton icon="save" label={saving ? "Guardando…" : "Cambiar contraseña"} className="primary" type="submit" disabled={saving} />
        </form>
      </Panel>
    </>
  );
}
