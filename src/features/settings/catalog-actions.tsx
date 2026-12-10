"use client";

import { IconButton } from "@/components/ui/icon-action";

export function CatalogActions({ add, addLabel, edited, saving, online, discard, persist }: {
  add: () => void;
  addLabel: string;
  edited: boolean;
  saving: boolean;
  online: boolean;
  discard: () => void;
  persist: () => Promise<void>;
}) {
  return (
    <div className="row">
      <IconButton icon="plus" label={addLabel} disabled={saving} onClick={add} />
      {edited && <IconButton icon="close" label="Descartar borrador" disabled={saving} onClick={discard} />}
      <IconButton icon="save" label={saving ? "Guardando…" : "Guardar cambios"} className="primary"
        disabled={!online || !edited} onClick={() => void persist()} />
    </div>
  );
}
