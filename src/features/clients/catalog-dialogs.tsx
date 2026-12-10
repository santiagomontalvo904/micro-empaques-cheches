"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useState, type FormEvent } from "react";
import { AccessDialog } from "@/features/access/access-dialog";
import { changeCatalog, uploadSheet, CatalogError } from "./client-api";
import { FichaTecnicaUploader } from "./ficha-tecnica-uploader";
import { displayName, type ClientDetail, type ClientReference, type OrderReference } from "./types";

type Client = ClientDetail["client"];

export function ClientNameDialog({ client, close, saved }: {
  client?: Client;
  close: () => void;
  saved: (client: Client) => void;
}) {
  const [name, setName] = useState(client?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      saved(await changeCatalog<Client>(client ? `clientes/${client.id}` : "clientes",
        client ? "PATCH" : "POST", { nombre: name.trim() }));
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar el cliente.");
    } finally { setBusy(false); }
  }

  return (
    <AccessDialog title={client ? "Editar nombre" : "Nuevo cliente"} close={close}>
      <form className="catalog-form" onSubmit={(event) => void submit(event)}>
        <label className="field">Nombre
          <input required maxLength={250} value={name} aria-invalid={Boolean(error)}
            aria-describedby={error ? "client-name-error" : undefined}
            onChange={(event) => { setName(event.target.value); setError(""); }} />
        </label>
        {error && <p id="client-name-error" className="catalog-error" role="alert">{error}</p>}
        <IconButton icon="save" label={busy ? "Guardando…" : "Guardar cliente"} className="primary" type="submit" disabled={busy || !name.trim()} />
      </form>
    </AccessDialog>
  );
}

export function ReferenceNameDialog({ clientId, reference, close, changed }: {
  clientId: string;
  reference?: ClientReference;
  close: () => void;
  changed: () => void;
}) {
  const [name, setName] = useState(reference?.name ?? "");
  const [file, setFile] = useState<File>();
  const [createdId, setCreatedId] = useState<string>();
  const [busy, setBusy] = useState<"save" | "upload">();
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim() || (createdId && !file)) return;
    setBusy("save");
    setError("");
    setFieldError("");
    let id = createdId;
    try {
      if (!id) {
        const saved = await changeCatalog<{ id: string }>(
          reference ? `referencias/${reference.id}` : `clientes/${clientId}/referencias`,
          reference ? "PATCH" : "POST", { nombre: name.trim() });
        id = saved.id;
        if (!reference) setCreatedId(id);
        changed();
      }
      if (file) {
        setBusy("upload");
        await uploadSheet(id, file);
        changed();
      }
      close();
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo guardar la referencia.";
      if (!id && error instanceof CatalogError && error.status === 409) setFieldError(message);
      else setError(id && !reference ? `La referencia se creó. ${message}` : message);
    } finally { setBusy(undefined); }
  }

  return (
    <AccessDialog title={reference ? "Editar referencia" : "Nueva referencia"} close={close}>
      <form className="catalog-form" onSubmit={(event) => void submit(event)}>
        <label className="field">Nombre
          <input required maxLength={250} value={name} readOnly={Boolean(createdId)}
            aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "reference-name-error" : undefined}
            onChange={(event) => { setName(event.target.value); setFieldError(""); }} />
        </label>
        {fieldError && <p id="reference-name-error" className="catalog-error" role="alert">{fieldError}</p>}
        {!reference && <>
          <p className="muted">Ficha técnica opcional</p>
          <FichaTecnicaUploader file={file} onFile={setFile} busy={Boolean(busy)} />
        </>}
        {error && <p className="catalog-error" role="alert">{error}</p>}
        <IconButton icon="save" label={busy ? "Guardando…" : createdId ? "Reintentar carga" : "Guardar referencia"} className="primary" type="submit" disabled={Boolean(busy) || !name.trim() || Boolean(createdId && !file)} />
      </form>
    </AccessDialog>
  );
}

export function UploadSheetDialog({ reference, close, changed }: {
  reference: OrderReference;
  close: () => void;
  changed: () => void;
}) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      await uploadSheet(reference.id, file);
      changed();
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo subir la ficha.");
    } finally { setBusy(false); }
  }

  return (
    <AccessDialog title={`${reference.hasSheet ? "Reemplazar" : "Subir"} ficha · ${displayName(reference.name)}`} close={close}>
      <form className="catalog-form" onSubmit={(event) => void submit(event)}>
        <FichaTecnicaUploader file={file} onFile={setFile} replaces={reference.hasSheet} busy={busy} />
        {error && <p className="catalog-error" role="alert">{error}</p>}
        <IconButton icon="save" label="Guardar ficha" className="primary" type="submit" disabled={!file || busy} />
      </form>
    </AccessDialog>
  );
}
