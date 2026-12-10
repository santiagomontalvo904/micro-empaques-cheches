export type ClientSummary = {
  id: string;
  name: string;
  references: number;
  withSheet: number;
  orders: number;
};

export type ClientReference = {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  active: boolean;
  hasSheet: boolean;
  sheetUpdatedAt: string | null;
  orders: number;
  thumbnail?: string;
};

export type ClientDetail = {
  client: { id: string; name: string };
  references: ClientReference[];
};

export type OrderReference = Pick<ClientReference, "id" | "name" | "hasSheet" | "sheetUpdatedAt">;

export type Sheet = {
  url: string;
  referenceId: string;
  name: string;
  clientName: string;
  updatedAt: string | null;
};

export const sheetLimit = 5 * 1024 * 1024;
export const sheetExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export function sheetExtension(type: string) {
  return Object.hasOwn(sheetExtensions, type) ? sheetExtensions[type as keyof typeof sheetExtensions] : undefined;
}

export function displayName(name: string) {
  return name.replaceAll("_", " ");
}
