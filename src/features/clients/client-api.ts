"use client";

import { useCallback, useEffect, useState } from "react";

export class CatalogError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function catalogFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, { ...options, cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new CatalogError(result.error || "No se pudo completar la solicitud.", response.status);
  return result;
}

export function changeCatalog<T>(path: string, method: string, body: object) {
  return catalogFetch<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function uploadSheet(id: string, file: File) {
  const body = new FormData();
  body.set("archivo", file);
  return catalogFetch(`referencias/${id}/ficha`, { method: "POST", body });
}

export function useCatalogQuery<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    catalogFetch<T>(path, { signal: controller.signal }).then((value) => {
      if (!controller.signal.aborted) setData(value);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [path, version]);
  const reload = useCallback(() => setVersion(value => value + 1), []);
  return { data, error, loading, reload };
}
