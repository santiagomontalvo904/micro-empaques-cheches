import { IconButton } from "@/components/ui/icon-action";
import type { ReactNode } from "react";
import { Chip, StatCell, StatusBadge, units, type StatusTone } from "@/components/ui";
import { OrderDetails } from "@/features/orders/order-details";
import { OrderSheetLink } from "@/features/clients/order-sheet-link";
import { formatPlantDate } from "@/features/plant/normalize";
import type { Order } from "@/types/plant";

const calendarDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function DispatchDate({ order }: { order: Order }) {
  const label = formatPlantDate(order.dispatchDate || order.dueDate);
  const iso = /^\d{2}\/\d{2}\/\d{4}$/.test(label)
    ? label.split("/").reverse().join("-")
    : undefined;
  const dispatch = iso ? Date.parse(iso) : NaN;
  const days = (dispatch - Date.parse(calendarDate.format(new Date()))) / 86_400_000;
  if (!iso || !Number.isFinite(days))
    return <span className="dispatch-date">Despacho {label || "sin fecha"}</span>;

  return (
    <span className="dispatch-date" data-tone={days < 0 ? "bloqueada" : days <= 2 ? "pausada" : undefined}>
      {days < 0 ? "Despacho vencido" : days === 0 ? "Despacho hoy" : days <= 2 ? "Despacho próximo" : "Despacho"}{" "}
      <time dateTime={iso}>{label}</time>
    </span>
  );
}

export function OperatorCard({ order, status, tone, process, step, available, recorded, released, children }: {
  order: Order;
  status: string;
  tone: StatusTone;
  process: string;
  step?: number;
  available: number;
  recorded: number;
  released?: number;
  children: ReactNode;
}) {
  const name = [order.customer || "Sin cliente", order.product]
    .map((part) => part.replace(/^DEMO\s*·\s*/i, ""))
    .join(" · ");
  const summary = [
    `OC ${order.corr}`,
    order.conv && `OV ${order.conv}`,
    order.reverseConversion?.orden && `OV reverso ${order.reverseConversion.orden}`,
    step && `Paso ${step}`,
    process,
  ].filter(Boolean).join(" · ");
  return (
    <article className="operator-card panel">
      <header className="operator-card-head">
        <h2><OrderDetails order={order}>{name}</OrderDetails></h2>
        <StatusBadge status={status} tone={tone} />
      </header>
      <p className="operator-card-summary">{summary}</p>
      <dl className="operator-stats">
        <StatCell label="Disponible" value={units(available)} />
        <StatCell label="Registrado" value={units(recorded)} />
        <StatCell label="Liberado" value={released === undefined ? "—" : units(released)} />
      </dl>
      <div className="operator-card-tags">
        <Chip priority={order.priority} />
        <DispatchDate order={order} />
        <OrderSheetLink sourceId={order.sourceId} />
      </div>
      {children}
    </article>
  );
}

export function PauseControl() {
  return (
    <IconButton icon="pause" label="Pausar"
      type="button"
      disabled
      title="Esta operación no admite una pausa independiente." />
  );
}
