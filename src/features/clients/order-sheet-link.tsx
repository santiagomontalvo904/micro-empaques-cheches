"use client";

import { IconButton } from "@/components/ui/icon-action";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { PlantIcon } from "@/components/plant-icon";
import { catalogFetch } from "./client-api";
import { SheetViewer } from "./sheet-viewer";
import type { OrderReference } from "./types";

type Index = Record<string, OrderReference>;
const context = createContext({
  index: {} as Index,
  enabled: false,
  ready: false,
  error: "",
  reload: () => {},
});

export function OrderSheetIndex({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const [index, setIndex] = useState<Index>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let controller: AbortController | undefined;
    function load() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      void catalogFetch<Index>("referencias/fichas", { signal: request.signal }).then((data) => {
        if (!request.signal.aborted) {
          setIndex(data);
          setError("");
        }
      }).catch((failure) => {
        if (!request.signal.aborted)
          setError(failure instanceof Error ? failure.message : "No se pudieron consultar las fichas.");
      });
    }
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener("focus", load);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [enabled, version]);

  return <context.Provider value={{ index: enabled ? index ?? {} : {}, enabled, ready: Boolean(index), error, reload }}>
    {children}
  </context.Provider>;
}

export function useOrderSheetIndex() {
  return useContext(context);
}

export function OrderSheetLink({ sourceId, thumbnail = false, large = false, editable = false }: {
  sourceId?: string;
  thumbnail?: boolean;
  large?: boolean;
  editable?: boolean;
}) {
  const { index, reload } = useOrderSheetIndex();
  const reference = sourceId ? index[sourceId] : undefined;
  const [open, setOpen] = useState(false);
  const [brokenImage, setBrokenImage] = useState("");
  if (!reference?.hasSheet) return null;
  const imageUrl = `/api/referencias/${reference.id}/ficha?${new URLSearchParams({
    image: "1", v: reference.sheetUpdatedAt ?? "",
  })}`;
  const label = `Ver ficha técnica de ${reference.name}`;

  return (
    <>
      {thumbnail || large ? (
        <button type="button" className={large ? "order-sheet-preview" : "planning-sheet-preview"}
          aria-label={label} title={label} onClick={() => setOpen(true)}>
          {brokenImage === imageUrl ? <PlantIcon name="image" /> : (
            <img src={imageUrl} alt={large ? `Ficha técnica de ${reference.name}` : ""}
              loading={large ? "eager" : "lazy"} onError={() => setBrokenImage(imageUrl)} />
          )}
          {large && <span className="order-sheet-zoom"><PlantIcon name="fullscreen" /></span>}
        </button>
      ) : (
        <IconButton icon="image" label={label} onClick={() => setOpen(true)} />
      )}
      {open && <SheetViewer id={reference.id} close={() => setOpen(false)} editable={editable} onChanged={reload} />}
    </>
  );
}
