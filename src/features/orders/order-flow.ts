import type {
  Flute,
  Group,
  Machines,
  Operation,
  Order,
  Route,
  Streams,
  Task,
} from "@/types/plant";

const machineCategories: [RegExp, string][] = [
  [/corrug/, "Corrugador"],
  [/lamin/, "Laminado"],
  [/troquel/, "Troquelado"],
  [/flexog/, "Flexográfica"],
  [/impres|la[ _]roland/, "Impresión"],
  [/convertidora/, "Convertidora"],
  [/guillotina/, "Guillotina"],
  [/cuchill|score|refil/, "Cuchillos / score"],
  [/zunch|sunch/, "Zuncho"],
  [/stretch|estres/, "Stretch"],
  [/despique/, "Despique"],
  [/pegad|pegue|cier/, "Pegadoras"],
  [/contad|conteo/, "Contada"],
  [/encajad/, "Encajada"],
  [/empaque/, "Contada"],
  [/emp[ _]caja/, "Encajada"],
  [/plastific/, "Plastificado"],
  [/despacho|estiba/, "Despacho"],
];

export const routeMachineNames: Readonly<Record<string, string>> = {
  Encajada: "EMP_CAJA",
  LA_LA_ROLAND: "LA_ROLAND",
  ESTRESADA: "Estresada",
};

export function machineKey(stage: string) {
  return (
    machineCategories.find(([pattern]) =>
      pattern.test(stage.toLocaleLowerCase("es")),
    )?.[1] ?? stage.split(" ")[0]
  );
}

export function machineOptions(
  stage: string,
  order: Order,
  machines: Machines,
  flute?: Flute,
) {
  const key = machineKey(stage);
  let available = machines[key] ?? ["Equipo por definir en planta"];
  if (key === "Corrugador" && flute) {
    return [...new Set(available.filter((machine) =>
      flute === "E" ? /^Corrugador[ _][12]\b/i.test(machine) : /^Corrugador[ _]2\b/i.test(machine),
    ))];
  }
  const routeMachine = routeMachineNames[stage] ?? stage;
  if (order.sourceId) {
    if (available.includes(stage)) return [stage];
    if (available.includes(routeMachine)) return [routeMachine];
  }
  if (key === "Corrugador" && !/micro/i.test(order.product))
    available = available.filter((machine) =>
      /^Corrugador[ _]2\b/i.test(machine),
    );
  if (key === "Impresión" && /según pedido/i.test(stage))
    available = available.filter((machine) =>
      /Aurelia|Heidelberg/i.test(machine),
    );
  return [...new Set(available)];
}

const emptyOperation = (stage: string): Operation => ({
  stage,
  produced: 0,
  passed: 0,
  defects: 0,
  machine: "",
  status: "Pendiente",
  started: false,
  history: [],
});

export function flutePasses(value?: string): Flute[] {
  const code = value?.toUpperCase().replace(/[\s/+,-]+/g, "") ?? "";
  return /^[EBC]{1,3}$/.test(code) ? [...code] as Flute[] : [];
}

export function createStreams(order: Order, steps: string[]): Streams {
  const { corr, conv, qty, reverseConversion } = order;
  const corrQty = Number(order.corrQty) || qty;
  const flutes = flutePasses(order.fluteType);
  const corrOperations = flutes.map((flute, index) => ({
    ...emptyOperation(`Corrugación · Flauta ${flute}${flutes.length > 1 ? ` (${index + 1}/${flutes.length})` : ""}`),
    flute,
  }));
  const firstCorr = steps.findIndex((stage) => machineKey(stage) === "Corrugador");
  const operations = steps.flatMap((stage, index) => {
    if (!flutes.length || machineKey(stage) !== "Corrugador") return [emptyOperation(stage)];
    return index === firstCorr ? corrOperations : [];
  });
  const mergeIndex = operations.findIndex(({ stage }) => machineKey(stage) === "Laminado");
  if (mergeIndex < 0 || !corr || (!conv && !reverseConversion))
    return { kind: "linear", main: { qty, steps: operations } };

  const preSteps = operations.slice(0, mergeIndex);
  const corrSteps = preSteps.filter(({ stage }) => machineKey(stage) === "Corrugador");
  const convSteps = preSteps.filter(({ stage }) => machineKey(stage) !== "Corrugador");
  if (!corrSteps.length)
    corrSteps.push(...(corrOperations.length ? corrOperations : [emptyOperation("Corrugador")]));
  if (!convSteps.some(({ stage }) => machineKey(stage) === "Convertidora"))
    convSteps.unshift(emptyOperation("Convertidora"));

  const reverseQty = Number(reverseConversion?.cantidad || reverseConversion?.total) || qty;
  const reverseNumber = reverseConversion?.orden == null ? undefined : String(reverseConversion.orden);
  const doubleSided = Boolean(reverseConversion && (conv || order.convQty));
  const reverseOnly = Boolean(reverseConversion && !doubleSided);
  const shared = operations.slice(mergeIndex);
  if (doubleSided) {
    shared[0].side = "Anverso";
    if (shared[1] && machineKey(shared[1].stage) === "Laminado")
      shared[1].side = "Reverso";
    else shared.splice(1, 0, { ...emptyOperation(shared[0].stage), side: "Reverso" });
  }
  const frontQty = reverseOnly ? reverseQty : Number(order.convQty) || qty;
  const cabida = Number(order.cabida);
  const boxesPerSheet = Number.isSafeInteger(cabida) && cabida > 0 ? cabida : 1;
  return {
    kind: "parallel",
    mergeQty: Math.min(corrQty, frontQty, doubleSided ? Math.ceil(qty / boxesPerSheet) : qty),
    corr: { orderNumber: corr, qty: corrQty, steps: corrSteps },
    conv: {
      orderNumber: reverseOnly ? reverseNumber : conv,
      qty: frontQty,
      steps: convSteps,
      ...(reverseConversion && { side: reverseOnly ? "Reverso" : "Anverso" }),
    },
    ...(doubleSided && {
      boxesPerSheet,
      reverse: {
        orderNumber: reverseNumber,
        qty: reverseQty,
        side: "Reverso",
        steps: convSteps.map(({ stage }) => emptyOperation(stage)),
      },
    }),
    shared: { steps: shared },
  };
}

export function configureOrderRoute(order: Order, route: Route, index: number) {
  if (order.reverseConversion && !route.steps.some((stage) => machineKey(stage) === "Laminado"))
    throw new Error("Selecciona una ruta con laminado para la etiqueta del reverso.");
  if (flutePasses(order.fluteType).length > 1 && !route.steps.some((stage) => machineKey(stage) === "Corrugador"))
    throw new Error("Selecciona una ruta con corrugación para preparar todas las flautas.");
  Object.assign(order, {
    route: index,
    routeName: route.name,
    routeSteps: [...route.steps],
    stage: route.steps[0],
    machine: "",
    streams: createStreams(order, route.steps),
  });
}

export function allOperations(order: Order): Task[] {
  const streams = order.streams;
  if (!streams) return [];
  if (streams.kind === "linear")
    return streams.main.steps.map((op, index) => ({
      group: "main",
      index,
      op,
      lane: "Ruta",
    }));
  return [
    ...streams.corr.steps.map((op, index): Task => ({
      group: "corr",
      index,
      op,
      lane: "Corrugación",
    })),
    ...streams.conv.steps.map((op, index): Task => ({
      group: "conv",
      index,
      op,
      lane: streams.conv.side ? `Convertidora · ${streams.conv.side}` : "Convertidora",
      side: streams.conv.side,
    })),
    ...(streams.reverse?.steps ?? []).map((op, index): Task => ({
      group: "reverse",
      index,
      op,
      lane: "Convertidora · Reverso",
      side: "Reverso",
    })),
    ...streams.shared.steps.map((op, index): Task => ({
      group: "shared",
      index,
      op,
      lane: op.side ? `Laminado · ${op.side}` : index === 0 ? "Unión · Laminado" : "Después de laminado",
      side: op.side,
    })),
  ];
}

function lastPassed(steps: Operation[]) {
  return steps.at(-1)?.passed ?? 0;
}

function mergeCapacity(streams: Extract<Streams, { kind: "parallel" }>) {
  return Math.min(
    lastPassed(streams.corr.steps),
    lastPassed(streams.conv.steps),
    streams.mergeQty,
  );
}

export function capacity(order: Order, group: Group, index: number) {
  const streams = order.streams;
  if (!streams) return 0;
  if (streams.kind === "linear") {
    const previous = streams.main.steps[index - 1];
    if (!streams.main.steps[index]?.flute)
      return index === 0 ? streams.main.qty : previous?.passed ?? 0;
    const sheets = Number(order.corrQty) || streams.main.qty;
    if (index === 0) return sheets;
    if (previous?.flute) return previous.started || previous.passed < sheets ? 0 : sheets;
    return Math.min(sheets, previous?.passed ?? 0);
  }
  if (group === "main") return 0;
  if (group === "reverse") {
    const lane = streams.reverse;
    if (!lane) return 0;
    return index === 0 ? lane.qty : lane.steps[index - 1]?.passed ?? 0;
  }
  if (group === "shared" && streams.reverse && streams.shared.steps[index]?.side === "Reverso")
    return Math.min(lastPassed(streams.reverse.steps), streams.shared.steps[index - 1]?.passed ?? 0);
  if (group === "shared" && index === 2 && streams.shared.steps[index - 1]?.side === "Reverso")
    return Math.min(order.qty, streams.shared.steps[index - 1].passed * (streams.boxesPerSheet ?? 1));
  if (group === "corr" && index > 0 && streams.corr.steps[index]?.flute) {
    const previous = streams.corr.steps[index - 1];
    return previous?.started || (previous?.passed ?? 0) < streams.corr.qty ? 0 : streams.corr.qty;
  }
  if (index > 0) return streams[group].steps[index - 1]?.passed ?? 0;
  return group === "shared" ? mergeCapacity(streams) : streams[group].qty;
}

export function orderStatus(order: Order) {
  if (order.requiresPlanning) return order.route < 0 ? "Sin ruta asignada" : "Por revisar";
  if (order.delivery?.status === "Entregado") return "Completada";
  if (order.delivery?.active)
    return order.delivery.status || "Pendiente de entrega";
  const streams = order.streams;
  if (!streams) return order.status ?? "Pendiente";
  if (streams.kind === "parallel") {
    const done = lastPassed(streams.shared.steps) *
      (streams.shared.steps.at(-1)?.side === "Reverso" ? streams.boxesPerSheet ?? 1 : 1);
    if (done >= order.qty) return "Completada";
    if (mergeCapacity(streams) > (streams.shared.steps[0]?.passed ?? 0) ||
        (streams.reverse && capacity(order, "shared", 1) > (streams.shared.steps[1]?.passed ?? 0)))
      return "Lista para avanzar";
  } else if (lastPassed(streams.main.steps) >= streams.main.qty)
    return "Lista para despacho";
  return allOperations(order).some((task) => task.op.produced > 0)
    ? "Parcial"
    : "Pendiente";
}

export function orderProgress(order: Order) {
  const streams = order.streams;
  if (!streams) return { done: order.done ?? 0, qty: order.qty };
  if (streams.kind === "parallel")
    return {
      done: streams.reverse
        ? Math.min(order.qty, lastPassed(streams.shared.steps) *
          (streams.shared.steps.at(-1)?.side === "Reverso" ? streams.boxesPerSheet ?? 1 : 1))
        : streams.shared.steps[0]?.produced ?? 0,
      qty: order.qty,
    };
  return { done: lastPassed(streams.main.steps), qty: streams.main.qty };
}

export function hasProgress(order: Order) {
  return Boolean(
    order.done ||
    order.started ||
    order.finished ||
    order.delivery?.active ||
    allOperations(order).some(
      ({ op }) => op.produced || op.passed || op.started || op.history?.length,
    ),
  );
}

export function upgradeLegacyOrder(order: Order, routes: Route[]) {
  if (order.streams) return;
  const route = routes[order.route];
  const steps = order.routeSteps?.length ? order.routeSteps : route?.steps;
  if (!steps?.length) return;
  order.routeSteps = [...steps];
  order.routeName ||= route?.name || `Ruta ${Number(order.route) + 1}`;
  order.streams = createStreams(order, steps);
  const tasks = allOperations(order);
  const task =
    tasks.find(({ op }) => op.stage === order.stage) ??
    tasks.find(
      ({ op }) => machineKey(op.stage) === machineKey(order.stage || ""),
    );
  if (!task) {
    order.streams = null;
    return;
  }
  const upstream = order.streams.kind === "parallel" && task.group === "shared";
  for (const previous of tasks) {
    const priorLane =
      upstream && (previous.group === "corr" || previous.group === "conv" || previous.group === "reverse");
    if (
      !priorLane &&
      (previous.group !== task.group || previous.index >= task.index)
    )
      continue;
    const available = capacity(order, previous.group, previous.index);
    const limit =
      priorLane || previous.group === "corr" || previous.group === "conv" || previous.group === "reverse"
        ? available
        : Number(order.availableQty) || order.qty;
    previous.op.produced = previous.op.passed = Math.min(available, limit);
    previous.op.status = "Completa";
  }
  const { op } = task;
  op.produced = Number(order.done) || 0;
  if (
    order.status === "Lista para avanzar" ||
    op.produced >= capacity(order, task.group, task.index)
  )
    op.passed = op.produced;
  op.machine = order.machine || "";
  op.started = Boolean(order.started);
  op.startedBy =
    order.operatorCode ||
    order.history?.findLast((event) => event.operatorCode)?.operatorCode;
  op.status =
    op.passed === op.produced && op.produced
      ? "Completa"
      : op.produced
        ? "Parcial"
        : op.started
          ? "En proceso"
          : "Pendiente";
  op.history = [...(order.history ?? [])];
}

export function normalizeOrderSearch(value: string) {
  return value.replaceAll("_", " ").toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export const orderKey = (order: Order) =>
  JSON.stringify([order.corr, order.conv || ""]);
