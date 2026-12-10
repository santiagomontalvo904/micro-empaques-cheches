export const dataViews = {
  production: { label: "Producción diaria", singular: "registro", plural: "registros" },
  summary: { label: "Resumen diario", singular: "resumen", plural: "resúmenes" },
  catalog: { label: "Clientes y referencias", singular: "registro", plural: "registros" },
  machines: { label: "Parámetros de máquinas", singular: "máquina", plural: "máquinas" },
} as const;

export type DataView = keyof typeof dataViews;
export type DataRecord = Record<string, string | number | null>;
export const dataPageSize = 50;
