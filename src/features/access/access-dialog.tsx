"use client";

import { IconButton } from "@/components/ui/icon-action";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function AccessDialog({ title, close, children, wide }: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog className={`access-dialog${wide ? " access-dialog-wide" : ""}`} aria-labelledby={id} ref={ref} onClose={close}>
      <div className="panelhead route-entry-header">
        <h2 id={id}>{title}</h2>
        <IconButton icon="close" label="Cerrar" onClick={() => ref.current?.close()} />
      </div>
      <div className="panelbody">{children}</div>
    </dialog>
  );
}
