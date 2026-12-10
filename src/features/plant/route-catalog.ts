import type { Order, Route } from "@/types/plant";
import { routeCode } from "./catalog";

export function reindexOrderRoutes(orders: Order[], previous: Route[], next: Route[]) {
  const indexes = new Map(next.map((route, index) => [routeCode(route, index), index]));
  for (const order of orders) {
    const current = previous[order.route];
    if (!current) continue;
    order.routeName ||= current.name;
    if (!order.routeSteps?.length) order.routeSteps = [...current.steps];
    order.route = indexes.get(routeCode(current, order.route)) ?? -1;
  }
}
