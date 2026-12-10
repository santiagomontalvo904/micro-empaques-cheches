import { isDeepStrictEqual } from "node:util";
import type { AccessSession, Permission } from "@/features/access/permissions";
import { routeCode } from "@/features/plant/catalog";
import { normalizeState } from "@/features/plant/normalize";
import { reindexOrderRoutes } from "@/features/plant/route-catalog";
import type { PlantState } from "@/types/plant";
import { RequestError } from "./http";

const compare = isDeepStrictEqual;

function requireWrite(session: AccessSession, permission: Permission) {
  if (!session.permissions.includes(permission))
    throw new RequestError("Tu rol no permite guardar estos cambios.", 403);
}

export function authorizePlantWrite(session: AccessSession, current: PlantState, next: PlantState) {
  const {
    orders, routes, nextRouteCode, machines, operators, lastImportAt, ...metadata
  } = JSON.parse(JSON.stringify(normalizeState(current))) as PlantState;
  const {
    orders: newOrders, routes: newRoutes, nextRouteCode: newCode,
    machines: newMachines, operators: newOperators, lastImportAt: newImport, ...newMetadata
  } = next;
  if (!compare(metadata, newMetadata))
    throw new RequestError("La solicitud incluye campos de planta fuera del formulario.", 400);
  if (!compare(machines, newMachines) || !compare(operators, newOperators)) {
    requireWrite(session, "settings.write");
    if (Object.values(newMachines).some(items =>
      !Array.isArray(items) || items.some(item => typeof item !== "string"),
    ) || !Array.isArray(newOperators) || newOperators.some(operator =>
      !operator || typeof operator.code !== "string" || typeof operator.name !== "string",
    )) throw new RequestError("La configuración incluye máquinas u operarios inválidos.", 400);
  }
  if (!compare(routes, newRoutes) || nextRouteCode !== newCode) {
    requireWrite(session, "routes.write");
    if (newRoutes.some(route => !route || typeof route.name !== "string" || !route.name.trim() ||
      !Array.isArray(route.steps) || !route.steps.length ||
      route.steps.some(step => typeof step !== "string" || !step.trim())))
      throw new RequestError("El catálogo contiene una ruta inválida.", 400);
    const codes = newRoutes.map(routeCode);
    if (codes.some(code => !Number.isSafeInteger(code) || code < 1) ||
      new Set(codes).size !== codes.length ||
      (nextRouteCode !== undefined && newCode === undefined) ||
      (newCode !== undefined && (!Number.isSafeInteger(newCode) || newCode < (nextRouteCode ?? 1) ||
        codes.some(code => code >= newCode))))
      throw new RequestError("El catálogo contiene códigos de planeación inválidos.", 400);
    reindexOrderRoutes(orders, routes, newRoutes);
  }
  if (!compare(orders, newOrders) || lastImportAt !== newImport) {
    requireWrite(session, "plant.write");
    if (newOrders.some(order => !order || typeof order.corr !== "string" ||
      typeof order.product !== "string" || !Number.isFinite(order.qty) ||
      !Number.isInteger(order.route)))
      throw new RequestError("La solicitud incluye órdenes de planta inválidas.", 400);
  }
}
