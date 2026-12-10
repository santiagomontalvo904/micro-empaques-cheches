"use client";

import { IconButton, IconLink } from "@/components/ui/icon-action";
import { useEffect, useState, type FormEvent } from "react";
import { AccessDialog } from "@/features/access/access-dialog";
import { catalogFetch, uploadSheet, useCatalogQuery } from "./client-api";
import { FichaTecnicaUploader } from "./ficha-tecnica-uploader";
import { displayName, type Sheet } from "./types";

export function sheetDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("es-CO", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Bogota",
  }).format(new Date(value)) : "";
}

export function SheetViewer({ id, close, editable = false, onChanged }: {
  id: string;
  close: () => void;
  editable?: boolean;
  onChanged?: () => void;
}) {
  const { data, error, loading, reload } = useCatalogQuery<Sheet>(`referencias/${id}/ficha`);
  const [file, setFile] = useState<File>();
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState<"upload" | "delete">();
  const [localError, setLocalError] = useState("");
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
    if (!data?.url) return;
    const timer = window.setInterval(reload, 9 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [data?.url, reload]);

  async function replace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy("upload");
    setLocalError("");
    try {
      await uploadSheet(id, file);
      setFile(undefined);
      setReplacing(false);
      reload();
      onChanged?.();
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : "No se pudo reemplazar la ficha.");
    } finally { setBusy(undefined); }
  }

  async function remove() {
    if (busy || !window.confirm("¿Eliminar la ficha técnica de esta referencia?")) return;
    setBusy("delete");
    setLocalError("");
    try {
      await catalogFetch(`referencias/${id}/ficha`, { method: "DELETE" });
      onChanged?.();
      close();
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : "No se pudo eliminar la ficha.");
    } finally { setBusy(undefined); }
  }

  return (
    <AccessDialog title={data ? displayName(data.name) : "Ficha técnica"} close={close} wide>
      {data && <p className="muted sheet-caption">{displayName(data.clientName)}{data.updatedAt && ` · Actualizada el ${sheetDate(data.updatedAt)}`}</p>}
      {loading ? <p role="status">Abriendo ficha técnica…</p> : error || imageError ? (
        <div className="row"><p role="alert" className="catalog-error">{error || "No se pudo cargar la imagen."}</p>
          <IconButton icon="refresh" label="Reintentar" onClick={() => { setImageError(false); reload(); }} /></div>
      ) : data && (
        <div className="sheet-image-frame">
          <img src={data.url} alt={`Ficha técnica de ${displayName(data.name)}`} onError={() => setImageError(true)} />
        </div>
      )}
      {data && !loading && !error && <div className="row sheet-actions">
        <IconLink icon="download" label="Descargar ficha" prefetch={false} download href={`/api/referencias/${id}/ficha?download=1`} />
        {editable && <>
          <IconButton icon="refresh" label="Reemplazar" disabled={Boolean(busy)} onClick={() => { setLocalError(""); setReplacing(!replacing); }} />
          <IconButton icon="trash" label={busy === "delete" ? "Eliminando…" : "Eliminar ficha"} disabled={Boolean(busy)} onClick={() => void remove()} />
        </>}
      </div>}
      {replacing && (
        <form className="catalog-form" onSubmit={(event) => void replace(event)}>
          <FichaTecnicaUploader file={file} onFile={setFile} replaces busy={busy === "upload"} />
          <IconButton icon="check" label="Confirmar reemplazo" className="primary" type="submit" disabled={!file || Boolean(busy)} />
        </form>
      )}
      {localError && <p className="catalog-error" role="alert">{localError}</p>}
    </AccessDialog>
  );
}
