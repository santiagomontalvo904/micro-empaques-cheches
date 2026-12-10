import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="heading page-header">
      <div>
        <p className="page-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="sub">{description}</p>}
      </div>
      {actions && <div className="row page-actions">{actions}</div>}
    </header>
  );
}

export function FilterBar({ children, results }: {
  children: ReactNode;
  results: string;
}) {
  return (
    <section className="panel filter-bar" aria-label="Filtros">
      <div className="filter-fields">{children}</div>
      <p className="filter-results" role="status">{results}</p>
    </section>
  );
}

export type StatusTone = "pendiente" | "proceso" | "pausada" | "terminada" | "bloqueada";

export function StatusBadge({ status, tone }: { status: string; tone: StatusTone }) {
  return <span className="status-badge" data-tone={tone}>{status}</span>;
}

export function StatCell({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat-cell">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function Chip({ priority = "Normal" }: { priority?: string }) {
  const label = priority.trim() || "Normal";
  const tone = /^(alta|urgente)$/i.test(label) ? "bloqueada"
    : /^media$/i.test(label) ? "pausada" : "pendiente";
  return <span className="priority-chip" data-tone={tone}>Prioridad {label}</span>;
}
