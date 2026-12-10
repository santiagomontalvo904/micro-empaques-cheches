"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useEffect, useId, useState } from "react";
import { PlantIcon } from "@/components/plant-icon";
import { sheetExtension, sheetLimit } from "./types";

export function FichaTecnicaUploader({ file, onFile, replaces, busy }: {
  file?: File;
  onFile: (file?: File) => void;
  replaces?: boolean;
  busy?: boolean;
}) {
  const title = useId();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(next?: File) {
    if (!next || busy) return;
    setError("");
    if (!sheetExtension(next.type)) {
      setError("Usa una imagen JPG, PNG o WebP.");
      return;
    }
    if (!next.size || next.size > sheetLimit) {
      setError(next.size ? "La ficha debe pesar máximo 5 MB." : "El archivo está vacío.");
      return;
    }
    onFile(next);
  }

  return (
    <div className="sheet-uploader" aria-busy={busy}>
      {replaces && <p className="muted">Esta imagen reemplazará la ficha actual</p>}
      <label className="sheet-drop" data-over={over}
        onDragOver={(event) => { event.preventDefault(); if (!busy) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          if (event.dataTransfer.files.length > 1) { setError("Selecciona una sola imagen."); return; }
          choose(event.dataTransfer.files[0]);
        }}>
        <PlantIcon name="image" />
        <strong id={title}>Arrastra una imagen o elige un archivo</strong>
        <span>JPG, PNG o WebP · Máximo 5 MB</span>
        <input type="file" aria-labelledby={title} accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }} />
      </label>
      {preview && file && (
        <div className="sheet-preview">
          <img src={preview} alt="Vista previa de la ficha" />
          <span>{file.name}</span>
          <IconButton icon="close" label="Quitar archivo"
            type="button" disabled={busy}
            onClick={() => { setError(""); onFile(undefined); }} />
        </div>
      )}
      {busy && file && <p className="sheet-progress muted" role="status"><span aria-hidden="true" /> Subiendo ficha…</p>}
      {error && <p className="catalog-error" role="alert">{error}</p>}
    </div>
  );
}
