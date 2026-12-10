import { useId, useState, type KeyboardEvent } from "react";
import { PlantIcon, type PlantIconName } from "@/components/plant-icon";
import { RowNumber, RowNumberHeader, units } from "@/components/ui";
import type { Cell, Order } from "@/types/plant";
import { flutePasses } from "./order-flow";

type TechnicalField = { header: string; value: Cell | undefined };

function TechnicalFields({ fields, label }: { fields: TechnicalField[]; label: string }) {
  const available = fields.filter(({ value }) => value !== undefined && value !== "");
  return available.length ? (
    <div className="tablewrap" role="region" aria-label={label} tabIndex={0}>
      <table className="technical-fields-table">
        <thead><tr><RowNumberHeader /><th scope="col">Campo</th><th scope="col">Valor</th></tr></thead>
        <tbody>
          {available.map(({ header, value }, index) => (
            <tr key={header}>
              <RowNumber value={index + 1} />
              <th scope="row">{header}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : <p className="muted">Sin datos registrados.</p>;
}

const reverseLabels: [string, string][] = [
  ["orden", "Orden convertidora"], ["material", "Material del papel"],
  ["gramaje", "Gramaje del papel (g/m²)"], ["kg", "Peso de papel (kg)"],
  ["cabida", "Cabidad de convertidora"], ["cantidad", "Láminas convertidas"],
  ["ancho", "Ancho del papel (cm)"], ["largo", "Largo del papel (cm)"],
  ["macula", "Mácula"], ["total", "Total de láminas"],
  ["ancho_refile", "Ancho de refile (cm)"], ["largo_refile", "Largo de refile (cm)"],
  ["troquel", "Número de troquel"], ["tarjeta", "Número de tarjeta"],
  ["tintas", "Número de tintas"], ["plastificada", "Plastificada"], ["barniz", "Tipo de barniz"],
];

const sections = [
  { key: "corrugacion", label: "Corrugación", icon: "progress" },
  { key: "convertidora", label: "Convertidora", icon: "machines" },
  { key: "meta", label: "Meta de cajas", icon: "partial" },
] as const satisfies readonly { key: string; label: string; icon: PlantIconName }[];

type SectionKey = (typeof sections)[number]["key"];

export function OrderTechnicalData({ order, fields }: { order: Order; fields: TechnicalField[] }) {
  const [active, setActive] = useState<SectionKey>("corrugacion");
  const id = useId();

  function selectOnKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const length = sections.length;
    const next = {
      ArrowLeft: (index + length - 1) % length,
      ArrowRight: (index + 1) % length,
      Home: 0,
      End: length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(sections[next].key);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  const data = new Map(fields.map(({ header, value }) => [header, value]));
  const pick = (header: string, label = header) => ({ header: label, value: data.get(header) });

  const fluteType = order.fluteType ?? String(data.get("Tipo de flauta") ?? "");
  const flutes = flutePasses(fluteType);
  const corrugated = [
    pick("Clave"), { header: "Tipo de flauta", value: fluteType },
    pick("Ancho del rollo (cm)"), pick("Ancho corrugador", "Ancho corrugado (cm)"),
    pick("Largo corrugado (cm)"), pick("Gramaje liner", "Gramaje liner (g/m²)"),
    pick("Kg liner estimados", "Peso estimado de liner (kg)"),
    pick("Gramaje medio", "Gramaje medio (g/m²)"), pick("Kg medio estimados", "Peso estimado de medio (kg)"),
    { header: "Láminas por proceso", value: data.get("Cantidad láminas corrugadas") ?? order.corrQty },
    pick("Cantidad real corrugador"),
  ];
  const front = [
    { header: "Orden convertidora", value: order.conv },
    pick("Material del papel"), pick("Gramaje del papel", "Gramaje del papel (g/m²)"),
    pick("Kg papel convertidor", "Peso de papel (kg)"), pick("Cavidad convertidora", "Cabidad de convertidora"),
    { header: "Láminas convertidas", value: data.get("Cantidad láminas convertidas") ?? order.convQty },
    pick("Ancho papel convertidor", "Ancho del papel (cm)"), pick("Largo papel convertidor", "Largo del papel (cm)"),
    pick("Mácula"), pick("Total láminas", "Total de láminas"),
    pick("Ancho refile guillotina", "Ancho de refile (cm)"), pick("Largo refile guillotina", "Largo de refile (cm)"),
    pick("Número de troquel"), pick("Número de tarjeta"), pick("Número de tintas"), pick("Plastificada"),
    pick("Terminado", "Tipo de barniz"), pick("Impresora asignada"), pick("Ruta La Roland"),
  ];
  const reverse = order.reverseConversion;
  const doubleSided = Boolean(reverse && (order.conv || order.convQty));

  return (
    <div className="technical-production">
      <div className="technical-production-tabs" role="tablist" aria-label="Datos técnicos">
        {sections.map(({ key, label, icon }, index) => (
          <button key={key} type="button" role="tab" id={`${id}-tab-${key}`}
            aria-selected={active === key} aria-controls={`${id}-panel-${key}`}
            tabIndex={active === key ? 0 : -1} onClick={() => setActive(key)}
            onKeyDown={(event) => selectOnKey(event, index)}>
            <PlantIcon name={icon} />
            {label}
          </button>
        ))}
      </div>
      <section className="technical-production-section" role="tabpanel" id={`${id}-panel-corrugacion`}
        aria-labelledby={`${id}-tab-corrugacion`} hidden={active !== "corrugacion"}>
        <div className="technical-production-heading">
          <h4>Corrugación</h4>
          {flutes.length > 0 && <span className="status">{units(flutes.length)} {flutes.length === 1 ? "proceso" : "procesos"}</span>}
        </div>
        <div className="technical-production-content">
          {!!flutes.length && (
            <div className="tablewrap" role="region" aria-label="Secuencia de corrugación" tabIndex={0}>
              <table className="technical-fields-table">
                <thead><tr><RowNumberHeader /><th scope="col">Flauta</th><th scope="col">Equipo compatible</th></tr></thead>
                <tbody>{flutes.map((flute, index) => (
                  <tr key={index}>
                    <RowNumber value={index + 1} />
                    <th scope="row">{flute}</th>
                    <td>{flute === "E" ? "Corrugador 1 o 2" : "Corrugador 2"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <TechnicalFields fields={corrugated} label="Medidas y materiales de corrugación" />
        </div>
      </section>
      <section className="technical-production-section" role="tabpanel" id={`${id}-panel-convertidora`}
        aria-labelledby={`${id}-tab-convertidora`} hidden={active !== "convertidora"}>
        <div className="technical-production-heading">
          <h4>Convertidora</h4>
          {doubleSided && <span className="status">Doble laminado</span>}
        </div>
        <div className="technical-production-cards" data-double={Boolean(reverse)}>
          <section aria-label="Anverso">
            <h5>Anverso</h5>
            <TechnicalFields fields={front} label="Datos de convertidora del anverso" />
          </section>
          <section aria-label="Reverso">
            <h5>Reverso</h5>
            {reverse ? <TechnicalFields fields={reverseLabels.map(([key, header]) => ({ header, value: reverse[key] }))}
              label="Datos de convertidora del reverso" /> : <p className="muted">Sin etiqueta de reverso registrada.</p>}
          </section>
        </div>
      </section>
      <section className="technical-production-section" role="tabpanel" id={`${id}-panel-meta`}
        aria-labelledby={`${id}-tab-meta`} hidden={active !== "meta"}>
        <div className="technical-production-content">
          <TechnicalFields fields={[
            { header: "Cabidad por lámina para caja", value: data.get("Cabida") ?? order.cabida },
            pick("Meta original de cajas"), pick("Golpes reales a producir"), pick("Origen"),
          ]} label="Datos de meta de cajas" />
        </div>
      </section>
    </div>
  );
}
