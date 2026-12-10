"use client";

import { useState } from "react";
import { useAccess } from "@/features/access/access-context";
import { usePlant } from "@/features/plant/plant-context";
import type { PlantState } from "@/types/plant";

type Catalog = "machines" | "operators";

export function searchCatalog(text: string) {
  return text.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function useCatalogDraft<Key extends Catalog>(
  key: Key,
  empty: NonNullable<PlantState[Key]>,
  confirmation: string,
  prepare?: (value: NonNullable<PlantState[Key]>) => NonNullable<PlantState[Key]>,
) {
  type Value = NonNullable<PlantState[Key]>;
  const { snapshot, status, save } = usePlant();
  const writable = useAccess().can("settings.write");
  const [draft, setDraft] = useState<{ base: Value; value: Value }>();
  const current = snapshot?.state[key] ?? empty;

  function change(value: Value, base = current) {
    setDraft((previous) => ({ base: previous?.base ?? base, value }));
  }

  async function persist() {
    if (!draft) return;
    const confirmed = await save((state) => {
      if (JSON.stringify(draft.base) !== JSON.stringify(state[key] ?? empty))
        throw new Error("El catálogo cambió en el servidor. Descarta el borrador y vuelve a editar.");
      state[key] = prepare ? prepare(draft.value) : draft.value;
    }, confirmation);
    if (confirmed) setDraft(undefined);
  }

  return {
    value: draft?.value ?? current,
    edited: Boolean(draft),
    ready: Boolean(snapshot),
    writable,
    saving: status === "saving",
    online: status === "online",
    change,
    discard: () => setDraft(undefined),
    persist,
  };
}
