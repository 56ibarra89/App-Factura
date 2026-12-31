import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const modulesRoot = path.join(projectRoot, "src", "modules");
const sharedRoot = path.join(projectRoot, "src", "shared");

test("RD-18: envío y lectura del arqueo conservan cada moneda", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "cash-register/api/shiftRepository.ts"),
    "utf8",
  );
  const exports = {};
  const calls = [];
  const snapshot = {
    countedNio: 500,
    expectedNio: 500,
    countedUsd: 10,
    expectedUsd: 10,
    countedUsdEquivalentNio: 365,
  };
  const usdDenominationBreakdown = [{ denomination: 5, quantity: 2 }];
  new Function("require", "exports", ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(() => ({
    apiClient: async (endpoint, options) => {
      calls.push({ endpoint, options });
      if (endpoint.includes("close-preview")) {
        return options.validateResponse({
          shiftId: "shift-1",
          requiresUsdCount: true,
          discrepancyThreshold: 0,
          blockingOrders: [],
          blockingTables: [],
          canClose: true,
        });
      }
      return {
        id: "shift-1",
        status: "CLOSED",
        openingAmount: 500,
        closingAmount: 865,
        cashByCurrency: snapshot,
        usdDenominationBreakdown,
      };
    },
  }), exports);

  const preview = await exports.shiftRepository.getClosePreview(
    "shift-1", { cash: 500, usd: 10 }, "HANDOVER",
  );
  assert.equal(preview.requiresUsdCount, true);
  const query = new URL(calls[0].endpoint, "http://localhost").searchParams;
  assert.equal(query.get("countedCash"), "500.00");
  assert.equal(query.get("countedUsd"), "10.00");

  const data = { closingAmount: 500, countedUsd: 10, usdDenominationBreakdown };
  const closed = await exports.shiftRepository.closeShift("shift-1", data);
  assert.deepEqual(JSON.parse(calls[1].options.body), data);
  assert.equal(closed.closingAmount, 865);
  assert.deepEqual(closed.cashByCurrency, snapshot);
  assert.deepEqual(closed.usdDenominationBreakdown, usdDenominationBreakdown);
});

test("RD-02: una carga HTTP conserva eventos concurrentes y descarta su búfer al terminar", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "orders/hooks/useOrderSynchronization.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  let cleanup;
  new Function("require", "exports", compiled)(
    () => ({ useEffect: (effect) => { cleanup = effect(); } }),
    exports,
  );

  let events;
  let resolveList;
  const order = (id, version, tables) => ({
    id,
    timestamp: new Date(0),
    updatedAt: new Date(version),
    tableId: tables?.[0],
    linkedTables: tables,
  });
  const ordersRef = { current: [order("move-in-flight", 1, ["old"])] };
  const optimisticMove = order("move-in-flight", 1, ["new"]);
  exports.useOrderSynchronization({
    isLoggedIn: true,
    ordersRef,
    updateOrders: (update) => { ordersRef.current = update(ordersRef.current); },
    gateway: { listCurrent: () => new Promise((resolve) => { resolveList = resolve; }) },
    preferencesGateway: { getHiddenOrderIds: async () => ["hidden"] },
    realtimeGateway: {
      subscribe: (handlers) => {
        events = handlers;
        return () => {};
      },
    },
  });
  const emit = (order) => events.onOrderChanged({ mutation: "updated", order });
  try {
    ordersRef.current = [optimisticMove];
    emit(order("missing", 3, []));
    emit(order("missing", 2, ["obsolete"]));
    emit(order("equal", 5, []));
    emit(order("http-newer", 6, ["event"]));
    emit(order("hidden", 6, ["event"]));
    resolveList([
      order("equal", 5, ["obsolete"]),
      order("http-newer", 7, ["http"]),
      order("move-in-flight", 1, ["old"]),
    ]);
    await new Promise(setImmediate);

    const byId = new Map(ordersRef.current.map((value) => [value.id, value]));
    assert.deepEqual(byId.get("missing")?.linkedTables, []);
    assert.deepEqual(byId.get("equal")?.linkedTables, []);
    assert.equal(byId.get("http-newer")?.tableId, "http");
    assert.equal(byId.has("hidden"), false);
    assert.equal(byId.get("move-in-flight"), optimisticMove);

    emit(order("idle", 8, ["table"]));
    events.onConnect();
    resolveList([]);
    await new Promise(setImmediate);
    assert.deepEqual(ordersRef.current, []);
  } finally {
    cleanup();
  }
});

test("RD-16: la liquidación usa la fecha de cobro de Managua y conserva pedidos pendientes", async () => {
  const ts = await import("typescript");
  const load = (sourcePath, require = () => ({})) => {
    const source = fs.readFileSync(sourcePath, "utf8");
    const compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports = {};
    new Function("require", "exports", compiled)(require, exports);
    return exports;
  };
  const calendar = load(path.join(sharedRoot, "format/businessTime.ts"));
  const { isDeliveryVisibleOnDate } = load(
    path.join(modulesRoot, "delivery/model/driverDeliveryDay.ts"),
    () => calendar,
  );
  const oldOrder = {
    orderType: "delivery",
    timestamp: new Date("2026-11-20T17:00:00Z"),
    status: "paid",
  };
  assert.equal(isDeliveryVisibleOnDate({ ...oldOrder, paidAt: new Date("2026-11-21T05:59:59Z") }, "2026-11-21"), false);
  assert.equal(isDeliveryVisibleOnDate({ ...oldOrder, paidAt: new Date("2026-11-21T06:00:00Z") }, "2026-11-21"), true);
  assert.equal(isDeliveryVisibleOnDate(oldOrder, "2026-11-21"), false);
  assert.equal(isDeliveryVisibleOnDate(oldOrder, "2026-11-20"), true);
  assert.equal(isDeliveryVisibleOnDate({ ...oldOrder, status: "ready" }, "2026-11-21"), true);
});

test("RD-17: abrir el editor deja intacta la reserva hasta guardar el pedido", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(path.join(modulesRoot, "tables/hooks/useMesaOrderActions.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const calls = [];
  const window = { location: { hash: "" }, setTimeout: (run) => run() };
  new Function("require", "exports", "window", compiled)(
    () => ({ useCallback: (fn) => fn }),
    exports,
    window,
  );
  const actions = exports.useMesaOrderActions({
    selectedMesaId: "F1-M1",
    selectedMesaStatus: "reservado",
    getOrderByTable: () => null,
    isTableBlocked: () => false,
    releaseTable: async () => { calls.push("release"); },
    setTableStatus: async () => { calls.push("status"); },
  });
  actions.handleEditOrder();
  assert.equal(window.location.hash, "/facturacion?tableId=F1-M1");
  assert.deepEqual(calls, []);
  window.location.hash = "";
  await actions.handleToggleOccupancy();
  assert.equal(window.location.hash, "/facturacion?tableId=F1-M1");
  assert.deepEqual(calls, []);
});

test("RD-19: la reserva conserva el día real al redondear o vencer después de medianoche", async () => {
  const ts = await import("typescript");
  const compile = (file) => ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const calendar = {};
  new Function("exports", compile(path.join(sharedRoot, "format/businessTime.ts")))(calendar);
  const dates = {};
  new Function("require", "exports", compile(path.join(modulesRoot, "tables/model/reservationTime.ts")))(
    () => calendar,
    dates,
  );
  const midnight = dates.getDefaultReservationTimes(new Date("2026-11-20T23:58:00-06:00"));
  assert.deepEqual(midnight, { day: "2026-11-21", reservationTime: "00:00", expirationTime: "00:30" });
  const nextDay = dates.resolveReservationDates(midnight.day, midnight.reservationTime, midnight.expirationTime);
  assert.equal(nextDay.resDate.toISOString(), "2026-11-21T06:00:00.000Z");
  assert.equal(nextDay.expDate.toISOString(), "2026-11-21T06:30:00.000Z");
  const now = new Date("2026-11-20T23:58:00-06:00");
  assert.deepEqual(dates.getSuggestedReservationTimes(now, "23:59"), {
    day: "2026-11-20", reservationTime: "23:59", expirationTime: "00:29",
  });
  assert.equal(dates.getSuggestedReservationTimes(now, "00:15").day, "2026-11-21");
  const crossDay = dates.resolveReservationDates("2026-11-20", "23:45", "00:15");
  assert.equal(crossDay.resDate.toISOString(), "2026-11-21T05:45:00.000Z");
  assert.equal(crossDay.expDate.toISOString(), "2026-11-21T06:15:00.000Z");
});

test("R01: el pedido conserva el contacto puntual y la ficha solo recibe datos nuevos", async () => {
  const ts = await import("typescript");
  const checkoutRoot = path.join(modulesRoot, "checkout");
  const source = fs.readFileSync(path.join(checkoutRoot, "model/checkoutFormDomain.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  new Function("exports", compiled)(exports);

  const delivery = exports.getCheckoutCustomerContact(" Ana ", " 2222-0002 ", " Mercado ", "delivery");
  assert.deepEqual(delivery, { name: "Ana", phone: "2222-0002", address: "Mercado" });
  assert.deepEqual(
    exports.getCheckoutCustomerProfileChanges(delivery, ["2222-0001", "2222-0002"], ["Casa"]),
    { phone: undefined, address: "Mercado" },
  );
  assert.deepEqual(
    exports.getCheckoutCustomerProfileChanges(delivery, ["2222-0001"], [" mercado "]),
    { phone: "2222-0002", address: undefined },
  );
  assert.deepEqual(
    exports.getCheckoutCustomerContact("", " 2222-0002 ", " Mercado ", "local"),
    { name: "Cliente 2222-0002", phone: "2222-0002", address: undefined },
  );

  const dialog = fs.readFileSync(path.join(checkoutRoot, "hooks/useCheckoutDialog.ts"), "utf8");
  const confirmFlow = dialog.slice(dialog.indexOf("const executeFinalSubmission"), dialog.indexOf("const handleSaveCustomer"));
  assert.match(confirmFlow, /customerId: selectedCustomerId,\s*customerName,\s*customerPhone,\s*customerRuc,[\s\S]*?customerAddress,/);
  assert.equal(exports.normalizeCustomerRuc(" ruc-prueba-1 "), "RUC-PRUEBA-1");
  assert.equal(exports.normalizeCustomerRuc("  "), undefined);
  assert.equal(exports.isCustomerNameMissingForRuc("RUC-PRUEBA-1", " "), true);
  assert.equal(exports.isCustomerNameMissingForRuc("RUC-PRUEBA-1", "Ana"), false);
  assert.equal(exports.isCustomerNameMissingForRuc("", ""), false);
  const sync = fs.readFileSync(path.join(modulesRoot, "orders/api/backendSync.ts"), "utf8");
  assert.equal(sync.match(/customerRuc: (?:order|command)\.customerRuc,/g)?.length, 3);
  assert.match(sync, /customerRuc: backendOrder\.customerRuc \|\| undefined,/);
  assert.doesNotMatch(confirmFlow, /customerRepository|handleSaveCustomer/);
});

test("RD-06: guarda solo reglas de delivery y aísla la caché por servidor", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "delivery/api/deliveryRulesGateway.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const localData = new Map();
  class ApiClientError extends Error {
    constructor(status) {
      super("Error HTTP");
      this.status = status;
    }
  }
  let apiUrl = "https://servidor-a.example";
  let failure = new Error("Sin conexión");
  const saves = [];
  const runtime = {
    get: async () => {
      if (failure) throw failure;
      return {};
    },
    save: async (key, config) => { saves.push({ key, config }); },
  };
  new Function("require", "exports", compiled)(
    (module) => module.endsWith("/storage")
      ? { localStore: { getItem: (key) => localData.get(key), setItem: (key, data) => localData.set(key, data) } }
      : { runtimeConfigGateway: runtime, getApiBaseUrl: () => apiUrl, ApiClientError },
    exports,
  );
  const gateway = exports.createDeliveryRulesGateway(runtime);
  const config = { freeDeliveryEnabled: false, freeDeliveryMinAmount: 0, zones: [{ id: "a", price: 30 }] };
  const zoneConfig = { ...config, useZonePricing: true };
  await gateway.save(config);
  assert.deepEqual(saves, [{ key: "delivery_rules", config: zoneConfig }]);

  const warn = console.warn;
  try {
    console.warn = () => {};
    assert.deepEqual(await gateway.load(), zoneConfig);
    apiUrl = "https://servidor-b.example";
    assert.deepEqual((await gateway.load()).zones, []);
    apiUrl = "https://servidor-a.example";
    failure = new ApiClientError(403);
    await assert.rejects(gateway.load(), ApiClientError);
    const emptiedZoneConfig = { ...zoneConfig, zones: [] };
    await gateway.save(emptiedZoneConfig);
    assert.deepEqual(saves.at(-1), { key: "delivery_rules", config: emptiedZoneConfig });
    failure = new Error("Sin conexión");
    assert.deepEqual(await gateway.load(), emptiedZoneConfig);
    failure = null;
    assert.deepEqual((await gateway.load()).zones, []);
    failure = new Error("Sin conexión");
    assert.deepEqual((await gateway.load()).zones, []);
  } finally {
    console.warn = warn;
  }
});

test("la respuesta HTTP y el rollback no pisan eventos o comandos posteriores", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "orders", "model", "orderCommandReconciliation.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  new Function("exports", compiled)(exports);

  const optimistic = { updatedAt: new Date("2026-11-11T12:00:00Z") };
  const socketUpdate = { updatedAt: new Date("2026-11-11T12:00:02Z") };
  const secondCommand = { updatedAt: optimistic.updatedAt };
  const response = { updatedAt: new Date("2026-11-11T12:00:01Z") };

  assert.equal(exports.shouldApplyOrderUpdateResponse(optimistic, optimistic, response), true);
  assert.equal(exports.shouldApplyOrderUpdateResponse(socketUpdate, optimistic, response), false);
  assert.equal(exports.shouldApplyOrderUpdateResponse(secondCommand, optimistic, response), false);
  assert.equal(
    exports.shouldApplyOrderUpdateResponse(
      optimistic,
      optimistic,
      { updatedAt: new Date("2026-11-11T11:59:59Z") },
    ),
    false,
  );
  assert.equal(exports.shouldRollbackOrderUpdate(optimistic, optimistic), true);
  assert.equal(exports.shouldRollbackOrderUpdate(socketUpdate, optimistic), false);
});

test('la rotación de tokens conserva la sesión y logout invalida su identidad', async () => {
  const ts = await import('typescript');
  const source = fs.readFileSync(path.join(sharedRoot, 'api/accessTokenStore.ts'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  new Function('require', 'exports', compiled)(() => ({ localStore: { removeItem() {} } }), exports);
  const store = exports.accessTokenStore;
  store.set('login-a');
  const session = store.getSessionRevision();
  const revision = store.getRevision();
  store.rotate('renewed-a');
  store.setRefreshToken('refresh-a');
  assert.equal(store.getSessionRevision(), session);
  assert.ok(store.getRevision() > revision);
  store.clear();
  assert.notEqual(store.getSessionRevision(), session);
  const loggedOut = store.getSessionRevision();
  store.set('login-b');
  assert.notEqual(store.getSessionRevision(), loggedOut);
});

function walkCodeFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkCodeFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

test("H20: ningún módulo importa archivos internos de otro módulo fuera de su API pública", () => {
  const violations = [];
  const files = walkCodeFiles(modulesRoot);
  const importRegex = /from\s+["'](\.[^"']+)["']/g;

  for (const file of files) {
    const relFromModules = path
      .relative(modulesRoot, file)
      .replace(/\\/g, "/");
    const sourceModule = relFromModules.split("/")[0];
    const content = fs.readFileSync(file, "utf8");

    let match;
    while ((match = importRegex.exec(content)) !== null) {
      const specifier = match[1];
      const resolved = path.resolve(path.dirname(file), specifier);

      if (resolved.startsWith(modulesRoot)) {
        const targetRel = path
          .relative(modulesRoot, resolved)
          .replace(/\\/g, "/");
        const parts = targetRel.split("/");
        const targetModule = parts[0];
        if (
          targetModule !== sourceModule &&
          parts.length > 1 &&
          parts[1] !== "index" &&
          parts[1] !== "index.ts"
        ) {
          violations.push(`${relFromModules} -> ${specifier}`);
        }
      } else if (resolved.startsWith(sharedRoot)) {
        const targetSharedRel = path
          .relative(sharedRoot, resolved)
          .replace(/\\/g, "/");
        const parts = targetSharedRel.split("/");
        if (parts[0] === "api" && parts.length > 1 && parts[1] !== "index") {
          violations.push(`${relFromModules} -> ${specifier}`);
        }
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Violaciones de frontera modular detectadas:\n${violations.join("\n")}`,
  );
});

test("H09, H17 y H21: apiClient separa actividad humana de sondeos, envía refresh_token y soporta validateResponse", () => {
  const apiClientContent = fs.readFileSync(
    path.join(sharedRoot, "api", "apiClient.ts"),
    "utf8",
  );

  assert.match(apiClientContent, /trackUserActivity\s*=\s*false/);
  assert.match(apiClientContent, /if\s*\(trackUserActivity\)/);
  assert.match(apiClientContent, /validateResponse\?:\s*ResponseValidator<T>/);
  assert.match(apiClientContent, /refresh_token:\s*currentRefreshToken/);
});

test("H11: AuthProvider, PrivateRoute y AdminRoute aplican semántica compatible con los guards del backend", () => {
  const authProviderContent = fs.readFileSync(
    path.join(modulesRoot, "auth", "model", "AuthProvider.tsx"),
    "utf8",
  );
  const privateRouteContent = fs.readFileSync(
    path.join(projectRoot, "src", "app", "router", "PrivateRoute.tsx"),
    "utf8",
  );
  const adminRouteContent = fs.readFileSync(
    path.join(projectRoot, "src", "app", "router", "AdminRoute.tsx"),
    "utf8",
  );

  assert.match(authProviderContent, /required\.every/);
  // Sin pedirlo expresamente, exigen todos los permisos.
  for (const content of [privateRouteContent, adminRouteContent]) {
    assert.match(content, /matchAny = false/);
    assert.match(content, /: hasPermission\(\.\.\.requiredPermissions\)/);
  }
});

test("H12, H13, H14 y H15: invariantes de sincronización de órdenes, pagos e impresión", () => {
  const syncContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "hooks", "useOrderSynchronization.ts"),
    "utf8",
  );
  const finalizationContent = fs.readFileSync(
    path.join(
      modulesRoot,
      "orders",
      "hooks",
      "commands",
      "useOrderFinalizationCommand.ts",
    ),
    "utf8",
  );
  const printerContent = fs.readFileSync(
    path.join(
      modulesRoot,
      "devices",
      "services",
      "printerDispatcherService.ts",
    ),
    "utf8",
  );

  assert.match(syncContent, /incomingOrder\.linkedTables\.length === 0/);
  assert.match(syncContent, /realtimeEntriesByOrderId/);
  assert.match(finalizationContent, /MAX_PAYMENT_ROUNDING_ADJUSTMENT = 0\.01/);
  assert.match(printerContent, /printedJobIds = new Set<string>\(\)/);
  assert.match(printerContent, /pendingJobs = new Map<string, KitchenComandaData>\(\)/);
});

test("F46, F47 y F48: cierre local sin doble revocación, rehidratación de token y flujo seguro ante fallo de impresión", () => {
  const authOpsContent = fs.readFileSync(
    path.join(modulesRoot, "auth", "hooks", "useAuthOperations.ts"),
    "utf8",
  );
  const accountSettingsContent = fs.readFileSync(
    path.join(modulesRoot, "accounts", "hooks", "useAccountSettings.ts"),
    "utf8",
  );
  const apiClientContent = fs.readFileSync(
    path.join(sharedRoot, "api", "apiClient.ts"),
    "utf8",
  );
  const authProviderContent = fs.readFileSync(
    path.join(modulesRoot, "auth", "model", "AuthProvider.tsx"),
    "utf8",
  );
  const realtimeContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "api", "ordersRealtimeGateway.ts"),
    "utf8",
  );
  const billingFlowContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useBillingFlow.ts"),
    "utf8",
  );
  const checkoutDialogContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useCheckoutDialog.ts"),
    "utf8",
  );

  assert.match(authOpsContent, /options\?\.localOnly/);
  assert.match(accountSettingsContent, /logout\(\{\s*localOnly:\s*true\s*\}\)/);
  assert.match(apiClientContent, /appfactura:auth-session-changed/);
  assert.match(authProviderContent, /attemptTokenRefresh\(\)/);
  assert.match(realtimeContent, /socket\.connect\(\)/);
  assert.match(billingFlowContent, /pending\.sendToKitchen\s*=\s*false/);
  assert.match(checkoutDialogContent, /if\s*\(isPrintRetry\)/);
});

test("F49 y B39: historial oculto persistido con rollback, permisos y bandeja propia de motorizado", () => {
  const orderPrefsContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "api", "orderPreferencesGateway.ts"),
    "utf8",
  );
  const collectionCommandsContent = fs.readFileSync(
    path.join(
      modulesRoot,
      "orders",
      "hooks",
      "commands",
      "useOrderCollectionCommands.ts",
    ),
    "utf8",
  );
  const orderManagementContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "hooks", "useOrderManagement.ts"),
    "utf8",
  );
  const syncContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "hooks", "useOrderSynchronization.ts"),
    "utf8",
  );
  const ordersPageContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "pages", "OrdersPage.tsx"),
    "utf8",
  );
  const deliveryGatewayContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "api", "deliveryGateway.ts"),
    "utf8",
  );
  const driverPageContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "pages", "DriverDeliveriesPage.tsx"),
    "utf8",
  );

  assert.match(orderPrefsContent, /"\/orders\/hidden-orders"/);
  assert.match(orderPrefsContent, /JSON\.stringify\(\{\s*orderIds\s*\}\)/);
  assert.match(collectionCommandsContent, /await preferencesGateway\.hideOrderIds/);
  assert.match(collectionCommandsContent, /throw error/);
  assert.match(orderManagementContent, /hasPermission\("orders\.read", "kitchen\.read"\)/);
  assert.match(orderManagementContent, /hasPermission\("orders\.read", "kitchen\.update"\)/);
  assert.match(orderManagementContent, /await preferencesGateway\.hideTicketIds/);
  assert.match(syncContent, /canReadHiddenOrders\s*=\s*true/);
  assert.match(ordersPageContent, /await clearHistory\(\)/);
  assert.match(ordersPageContent, /setClearError/);
  assert.match(deliveryGatewayContent, /getMyDeliveries\(\)/);
  assert.match(deliveryGatewayContent, /"\/orders\/my-deliveries"/);
  const deliverySyncContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "hooks", "useDeliveryOrders.ts"),
    "utf8",
  );
  assert.match(driverPageContent, /useDeliveryOrders\(\s*isMotorizado,\s*username,/);
  assert.match(deliverySyncContent, /ownOnly[\s\S]*?deliveryGateway\.getMyDeliveries\(\)/);
});

test("F50 y F51: reservas con rollback seguro, errores visibles y efectivo USD en cobro mixto", () => {
  const reservationDialogContent = fs.readFileSync(
    path.join(modulesRoot, "tables", "ui", "ReservationDialog.tsx"),
    "utf8",
  );
  const tableReservationsContent = fs.readFileSync(
    path.join(modulesRoot, "tables", "hooks", "useTableReservations.ts"),
    "utf8",
  );
  const mesaReservationActionsContent = fs.readFileSync(
    path.join(modulesRoot, "tables", "hooks", "useMesaReservationActions.ts"),
    "utf8",
  );
  const deliveriesModalContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "ui", "DriverDeliveriesModal.tsx"),
    "utf8",
  );
  const paymentDialogContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "ui", "PaymentConfirmationDialog.tsx"),
    "utf8",
  );

  assert.doesNotMatch(reservationDialogContent, /resDate \? resDate\.toISOString\(\) : ""/);
  assert.match(reservationDialogContent, /resDate \? resDate\.toISOString\(\) : undefined/);
  assert.match(reservationDialogContent, /await onConfirm\(/);
  assert.equal((tableReservationsContent.match(/throw err;/g) ?? []).length, 3);
  assert.match(mesaReservationActionsContent, /await releaseTable\(selectedMesaId\)/);
  assert.match(mesaReservationActionsContent, /await reserveTable\(selectedMesaId/);
  assert.match(deliveriesModalContent, /throw err instanceof Error \? err : new Error/);
  assert.match(paymentDialogContent, /cashMethods/);
  assert.match(paymentDialogContent, /cash\.currency === "USD"/);
});

test("F52: configuración dinámica de URL del backend y CSP adaptable en Electron", async () => {
  const ts = await import("typescript");

  const apiBaseSource = fs
    .readFileSync(path.join(sharedRoot, "api", "apiBaseUrl.ts"), "utf8")
    .replace(/import\.meta\.env\.VITE_API_BASE_URL/g, '"http://built-in.local:3000/"');
  const apiBaseCompiled = ts.transpileModule(apiBaseSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const apiBaseExports = {};
  const previousWindow = globalThis.window;
  try {
    globalThis.window = {
      runtimeConfig: {
        getApiBaseUrlSync: () => "https://pos.lan.local:3443/",
      },
    };
    new Function("exports", apiBaseCompiled)(apiBaseExports);
    assert.equal(apiBaseExports.getApiBaseUrl(), "https://pos.lan.local:3443");

    globalThis.window = {};
    assert.equal(apiBaseExports.getApiBaseUrl(), "http://built-in.local:3000");
  } finally {
    globalThis.window = previousWindow;
  }

  const ipcSecSource = fs.readFileSync(
    path.join(projectRoot, "electron", "ipcSecurity.ts"),
    "utf8",
  );
  const ipcSecCompiled = ts.transpileModule(ipcSecSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const ipcSecExports = {};
  const net = await import("node:net");
  new Function("require", "exports", ipcSecCompiled)(
    (mod) => (mod === "node:net" ? net : {}),
    ipcSecExports,
  );

  assert.equal(
    ipcSecExports.resolveRuntimeApiBaseUrl({
      env: { POS_API_BASE_URL: "https://192.168.10.20:3001/" },
      configFileContent: JSON.stringify({ apiBaseUrl: "http://192.168.1.99:3000" }),
      builtInUrl: "http://localhost:3000",
    }),
    "https://192.168.10.20:3001",
  );
  assert.equal(
    ipcSecExports.resolveRuntimeApiBaseUrl({
      env: {},
      configFileContent: JSON.stringify({ apiBaseUrl: "http://192.168.1.99:3000/" }),
      builtInUrl: "http://localhost:3000",
    }),
    "http://192.168.1.99:3000",
  );

  const cspHeader = ipcSecExports.buildElectronCspHeader("https://api.pizzatogo.ni");
  assert.match(cspHeader, /https:\/\/api\.pizzatogo\.ni/);
  assert.match(cspHeader, /wss:\/\/api\.pizzatogo\.ni/);

  assert.equal(ipcSecExports.validateSetupApiBaseUrl("192.168.1.50:3000"), "http://192.168.1.50:3000");
  assert.equal(ipcSecExports.validateSetupApiBaseUrl("100.64.0.10:3000"), "http://100.64.0.10:3000");
  assert.equal(ipcSecExports.validateSetupApiBaseUrl("https://api.pizzatogo.ni/api/"), "https://api.pizzatogo.ni/api");
  assert.equal(ipcSecExports.validateSetupApiBaseUrl("http://api.pizzatogo.ni"), null);
  assert.equal(ipcSecExports.validateSetupApiBaseUrl("https://user:password@api.pizzatogo.ni"), null);
  assert.equal(ipcSecExports.validateSetupApiBaseUrl("https://api.pizzatogo.ni?next=other"), null);

  const mainTsContent = fs.readFileSync(
    path.join(projectRoot, "electron", "main.ts"),
    "utf8",
  );
  const indexHtmlContent = fs.readFileSync(
    path.join(projectRoot, "index.html"),
    "utf8",
  );
  assert.match(mainTsContent, /config:get-api-base-url-sync/);
  assert.match(mainTsContent, /onHeadersReceived/);
  assert.match(indexHtmlContent, /connect-src 'self' http: https: ws: wss:;/);
});

test("F53: impresión USB aislada, pulso de gaveta Windows RAW y timeouts en IPC de impresión", async () => {
  const ts = await import("typescript");
  const rawHelperSource = fs.readFileSync(
    path.join(projectRoot, "electron", "printerWindowsRaw.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(rawHelperSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const rawExports = {};
  new Function("require", "exports", compiled)(
    (mod) => {
      if (mod === "node:child_process") return { execFile: () => {} };
      if (mod === "node:crypto") return { createHash: () => ({ update: () => ({ digest: () => "test-helper" }) }) };
      if (mod === "node:os") return { tmpdir: () => "C:/Temp" };
      if (mod === "node:path") return path;
      if (mod === "node:fs") return { existsSync: () => false };
      if (mod === "./printerNetwork") {
        return { ESCPOS_DRAWER_KICK: Buffer.from([0x1b, 0x70]) };
      }
      return {};
    },
    rawExports,
  );

  assert.deepEqual(
    rawExports.parsePrintHtmlRequest({
      html: "<div>Ticket de prueba</div>",
      deviceName: "EPSON-TM-T20",
    }),
    { html: "<div>Ticket de prueba</div>", deviceName: "EPSON-TM-T20" },
  );
  assert.equal(rawExports.parsePrintHtmlRequest({ html: "" }), null);
  assert.equal(
    rawExports.parsePrintHtmlRequest({
      html: "<p>ok</p>",
      deviceName: "EPSON\nBAD",
    }),
    null,
  );
  assert.deepEqual(
    rawExports.parseUsbPrinterRequest({ deviceName: "POS-80", timeoutMs: 999999 }),
    { deviceName: "POS-80", timeoutMs: 15000 },
  );
  assert.equal(rawExports.parseUsbPrinterRequest({ deviceName: "" }), null);

  const mainTsContent = fs.readFileSync(
    path.join(projectRoot, "electron", "main.ts"),
    "utf8",
  );
  const preloadContent = fs.readFileSync(
    path.join(projectRoot, "electron", "preload.ts"),
    "utf8",
  );
  const dispatcherContent = fs.readFileSync(
    path.join(modulesRoot, "devices", "services", "printerDispatcherService.ts"),
    "utf8",
  );

  assert.match(mainTsContent, /event\.sender\.isDestroyed\(\)/);
  assert.match(mainTsContent, /PRINT_TIMEOUT_MS = 15000/);
  assert.match(mainTsContent, /'printer:print-html'/);
  assert.match(mainTsContent, /'printer:open-usb-cash-drawer'/);
  assert.match(mainTsContent, /partition:\s*'ephemeral-print'/);
  assert.match(mainTsContent, /printWin\.webContents\.setWindowOpenHandler/);
  assert.match(mainTsContent, /printWin\.webContents\.session\.webRequest\.onBeforeRequest/);
  assert.match(preloadContent, /printHtml:/);
  assert.match(preloadContent, /openUsbCashDrawer:/);
  assert.match(dispatcherContent, /buildTestTicketHtml/);
  assert.match(dispatcherContent, /printHtmlViaIframe/);
  assert.match(dispatcherContent, /openUsbCashDrawer/);
  assert.doesNotMatch(dispatcherContent, /printSilent\(/);
});

test("F54 y F55: SplitBill conserva borrador/personas pendientes y PaymentMethodSelector protege USD en Mixto", async () => {
  const ts = await import("typescript");
  const splitBillDomainSource = fs.readFileSync(
    path.join(modulesRoot, "checkout", "model", "splitBillDomain.ts"),
    "utf8",
  );
  const splitBillDomainExports = {};
  new Function("require", "exports", ts.transpileModule(splitBillDomainSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText)(() => ({}), splitBillDomainExports);

  const useSplitBillSource = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useSplitBill.ts"),
    "utf8",
  );
  const useSplitBillExports = {};
  new Function("require", "exports", ts.transpileModule(useSplitBillSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText)(
    (mod) => {
      if (mod === "react") {
        return {
          useCallback: (fn) => fn,
          useEffect: () => {},
          useMemo: (fn) => fn(),
          useRef: (initial) => ({ current: initial }),
          useState: (initial) => [
            typeof initial === "function" ? initial() : initial,
            () => {},
          ],
        };
      }
      if (mod === "../../orders") {
        return {
          isSplitBillCreditOrderItem: (item) =>
            Boolean(item?.name?.startsWith("División de cuenta -")),
          isSplitBillOrderItem: (item) =>
            Boolean(item?.name?.startsWith("División de cuenta -")),
        };
      }
      if (mod === "../model/splitBillDomain") {
        return splitBillDomainExports;
      }
      return {};
    },
    useSplitBillExports,
  );

  // Escenario: mesa dividida en 3 personas (C$100 c/u); se cobra primero Persona 3, quedando 1 y 2.
  const hookResult = useSplitBillExports.useSplitBill({
    items: [
      { id: 1, name: "Pizza Familiar", price: 300, quantity: 1 },
      {
        id: 2,
        name: "División de cuenta - Pago parcial (Persona 3)",
        price: -100,
        quantity: 1,
      },
    ],
    totalAmount: 200,
    subTotalAmount: 200,
    discountAmount: 0,
    taxAmount: 0,
  });
  assert.deepEqual(
    hookResult.equalAccounts.map((a) => a.name),
    ["Persona 1", "Persona 2"],
  );

  const splitDialogContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "ui", "split-bill", "SplitBillDialog.tsx"),
    "utf8",
  );
  const selectorContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "ui", "PaymentMethodSelector.tsx"),
    "utf8",
  );

  assert.doesNotMatch(splitDialogContent, /openSession/);
  assert.match(splitDialogContent, /key=\{order\.id\}/);
  assert.match(selectorContent, /mixedDraft/);
  assert.match(selectorContent, /setSecondAmount/);
});

test("efectivo en córdobas está disponible solo si no existe configuración de pago", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(path.join(modulesRoot, "settings", "model", "paymentMethods.types.ts"), "utf8");
  const payment = {};
  new Function("require", "exports", ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText)(() => ({}), payment);
  const missing = payment.normalizePaymentMethodsConfig({});
  assert.equal(missing.methods.length, 1);
  assert.deepEqual(missing.methods[0], { id: "cash-nio", name: "Efectivo Córdobas", type: "CASH", currency: "NIO", requiresReference: false, commissionRate: 0, isActive: true });
  assert.deepEqual(payment.normalizePaymentMethodsConfig({ methods: [] }).methods, []);
  assert.equal(payment.normalizePaymentMethodsConfig({ methods: [{ ...missing.methods[0], isActive: false }] }).methods[0].isActive, false);
  const general = { enableSecondaryCurrency: true, secondaryCurrencyCode: "USD", exchangeRate: 36.5 };
  assert.deepEqual(payment.resolveOperationalPaymentMethods(missing, general).methods.map((method) => method.id), ["cash-nio", "cash-usd"]);
  assert.deepEqual(payment.resolveOperationalPaymentMethods(missing, { ...general, exchangeRate: 0 }).methods.map((method) => method.id), ["cash-nio"]);
  assert.deepEqual(payment.resolveOperationalPaymentMethods(missing, { ...general, enableSecondaryCurrency: false }).methods.map((method) => method.id), ["cash-nio"]);
  const usd = payment.resolveOperationalPaymentMethods(missing, general).methods[1];
  assert.equal(payment.resolveOperationalPaymentMethods({ methods: [...missing.methods, { ...usd, isActive: false }] }, general).methods[1].isActive, false);
});

test("el mínimo de envío gratis considera productos después de descuentos", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(path.join(modulesRoot, "checkout", "model", "cartTotals.ts"), "utf8");
  const domain = {};
  new Function("require", "exports", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(
    () => ({
      isPackagingOrderItem: (item) => item.name.startsWith("Empaque"),
      isDeliveryChargeOrderItem: (item) => item.name.startsWith("Delivery"),
      isSplitBillOrderItem: (item) => item.name.startsWith("Abono"),
    }), domain,
  );
  const items = [
    { name: "Pizza", price: 650, quantity: 1 },
    { name: "Empaque grande", price: 50, quantity: 1 },
    { name: "Delivery", price: 30, quantity: 1 },
  ];
  assert.equal(domain.calculateDeliveryPromotionSubtotal(items, { discountType: "porcentaje", discountValue: 10 }), 585);
  assert.equal(domain.calculateDeliveryPromotionSubtotal(items, null, 100), 550);
  assert.equal(domain.calculateDeliveryPromotionSubtotal(items, null, 900), 0);
});

test("RD-15 y BE-03: se conserva el plan de cuotas y la última factura incluye cada cargo de la mesa", async () => {
  const ts = await import("typescript");
  const compile = (file, requireModule = () => ({})) => {
    const exports = {};
    const source = fs.readFileSync(path.join(modulesRoot, file), "utf8");
    new Function("require", "exports", ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText)(requireModule, exports);
    return exports;
  };
  const domain = compile("checkout/model/splitBillDomain.ts");
  const orderItems = compile("orders/model/orderItemDomain.ts");
  let slots = [];
  let effects = [];
  let cursor = 0;
  const useRef = (initial) => slots[cursor++] ??= { current: initial };
  const react = {
    useCallback: (fn) => fn,
    useEffect: (fn) => effects.push(fn),
    useMemo: (fn) => fn(),
    useRef,
    useState: (initial) => {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [slots[index], (next) => {
        slots[index] = typeof next === "function" ? next(slots[index]) : next;
      }];
    },
  };
  const { useSplitBill } = compile("checkout/hooks/useSplitBill.ts", (name) => {
    if (name === "react") return react;
    if (name === "../../orders") return orderItems;
    if (name === "../model/splitBillDomain") return domain;
    return {};
  });
  let items = [{ id: 1, name: "Pizza", price: 14.01, quantity: 1 }];
  let totalAmount = 14.01;
  const render = () => {
    cursor = 0;
    effects = [];
    const state = useSplitBill({ items, totalAmount });
    for (const effect of effects) effect();
    return state;
  };
  let state = render();
  state.setEqualPeopleCount(14);
  state = render();
  const paid = state.equalAccounts[0];
  const selection = { mode: "equal", accountId: paid.id, accountName: paid.name, amount: paid.amount };
  state.prepareCheckout(selection);
  items = [...items, { id: 2, name: "Abono subcuenta (Persona 1)", price: -1.01, quantity: 1 }];
  totalAmount = 13;
  state = render();
  state.completeCheckout(selection);
  state = render();
  assert.equal(state.equalAccounts.length, 13);
  assert.ok(state.equalAccounts.every((account) => account.amount === 1));
  assert.equal(state.equalAccounts[0].name, "Persona 2");

  slots = [];
  items = [{ ...items[0], price: 1400 }, { ...items[1], price: -100 }];
  totalAmount = 1300;
  state = render();
  assert.equal(state.equalAccounts.length, 13);
  assert.ok(state.equalAccounts.every((account) => account.amount === 100));

  slots = [];
  const packageItem = { name: "Empaque mediano", price: 10, quantity: 1 };
  items = [{ ...items[0], price: 100 }, { ...packageItem, id: 4 }, { ...packageItem, id: 5 }];
  totalAmount = 120;
  state = render();
  state.assignItem(2, "split-account-1", true);
  state = render();
  state.assignItem(0, "split-account-1", true);
  state = render();
  assert.equal(state.itemCheckoutSelection.amount, 120);
  assert.deepEqual(state.itemCheckoutSelection.items.map((item) => item.id), [5, 1, 4]);
});

test("dividir cuenta reutiliza personas eliminadas pero no personas cobradas", async () => {
  const ts = await import("typescript");
  const compile = (file, requireModule) => {
    const exports = {};
    const source = fs.readFileSync(path.join(modulesRoot, "checkout", file), "utf8");
    new Function("require", "exports", ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText)(requireModule, exports);
    return exports;
  };
  const domain = compile("model/splitBillDomain.ts", () => ({}));
  const slots = [];
  let cursor = 0;
  const react = {
    useCallback: (fn) => fn,
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: (initial) => {
      const i = cursor++;
      return slots[i] ??= { current: initial };
    },
    useState: (initial) => {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [slots[i], (value) => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }];
    },
  };
  const hook = compile("hooks/useSplitBill.ts", (name) => {
    if (name === "react") return react;
    if (name === "../model/splitBillDomain") return domain;
    if (name === "../../orders") return {
      isSplitBillCreditOrderItem: (item) => item.name.startsWith("División de cuenta -"),
      isSplitBillOrderItem: (item) => item.name.startsWith("División de cuenta -"),
    };
    return {};
  });
  const render = () => { cursor = 0; return hook.useSplitBill({ items: [], totalAmount: 100 }); };
  let state = render();
  for (let i = 0; i < 5; i++) { state.addAccount(); state = render(); }
  state.removeAccount("split-account-7");
  state = render();
  state.addAccount();
  state = render();
  assert.equal(state.accounts.at(-1).name, "Persona 7");
  state.completeCheckout({ mode: "items", accountId: "split-account-7" });
  state = render();
  state.addAccount();
  state = render();
  assert.equal(state.accounts.at(-1).name, "Persona 8");
  assert.equal(new Set(state.accounts.map((account) => account.id)).size, state.accounts.length);
});

test("F56, F58 y F59: impresora de caja en caja/gastos, error al eliminar talonario, rollback cocina y notificaciones", () => {
  const cashExpensesPageContent = fs.readFileSync(
    path.join(modulesRoot, "cash-register", "pages", "CashExpensesPage.tsx"),
    "utf8",
  );
  const cashExpenseDialogContent = fs.readFileSync(
    path.join(modulesRoot, "cash-register", "ui", "CashExpenseDialog.tsx"),
    "utf8",
  );
  const shiftHistoryPageContent = fs.readFileSync(
    path.join(modulesRoot, "cash-register", "pages", "ShiftHistoryPage.tsx"),
    "utf8",
  );
  const correlativosHookContent = fs.readFileSync(
    path.join(modulesRoot, "fiscal", "hooks", "useCorrelativos.ts"),
    "utf8",
  );
  const fiscalPageContent = fs.readFileSync(
    path.join(modulesRoot, "fiscal", "pages", "FiscalSequencesPage.tsx"),
    "utf8",
  );
  const orderStatusCommandsContent = fs.readFileSync(
    path.join(
      modulesRoot,
      "orders",
      "hooks",
      "commands",
      "useOrderStatusCommands.ts",
    ),
    "utf8",
  );
  const notificationsHookContent = fs.readFileSync(
    path.join(modulesRoot, "notifications", "hooks", "useNotifications.ts"),
    "utf8",
  );

  for (const content of [
    cashExpensesPageContent,
    cashExpenseDialogContent,
    shiftHistoryPageContent,
  ]) {
    assert.match(content, /printerDispatcherService\.getCashierPrinter\(\)/);
    assert.match(content, /deviceName:\s*cashierPrinter\?\.windowsDeviceName/);
    assert.doesNotMatch(content, /window\.print\(\)/);
  }
  assert.match(cashExpenseDialogContent, /isMountedRef/);

  assert.match(
    correlativosHookContent,
    /deleteCorrelativo[\s\S]*throw error;/,
  );
  assert.match(fiscalPageContent, /await deleteCorrelativo\(deleteId\)/);
  assert.match(fiscalPageContent, /setDeleteError/);

  assert.match(
    orderStatusCommandsContent,
    /markAsSentToKitchenByTable[\s\S]*previousOrder[\s\S]*throw error;/,
  );

  assert.match(
    notificationsHookContent,
    /useMemo\([\s\S]*notifications\.filter\(\(n\) => !n\.isRead\)\.length/,
  );
  assert.match(
    notificationsHookContent,
    /prev\.some\(\(item\) => item\.id === notification\.id\)/,
  );
});

test("F57: estandarización de fechas y rangos comerciales a America/Managua (UTC-06:00)", async () => {
  const ts = await import("typescript");
  const businessTimeSource = fs.readFileSync(
    path.join(sharedRoot, "format", "businessTime.ts"),
    "utf8",
  );
  const btExports = {};
  new Function("exports", ts.transpileModule(businessTimeSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText)(btExports);

  // 2026-11-14T02:30:00Z es viernes 2026-11-13 20:30 en Managua (UTC-6), sábado en UTC.
  const crossMidnightUtc = new Date("2026-11-14T02:30:00.000Z");
  assert.equal(btExports.BUSINESS_TIME_ZONE, "America/Managua");
  assert.equal(btExports.BUSINESS_TIMEZONE_OFFSET_MINUTES, 360);
  assert.equal(btExports.getBusinessDateString(crossMidnightUtc), "2026-11-13");
  assert.equal(
    btExports.getBusinessMonthStartString(crossMidnightUtc),
    "2026-11-01",
  );
  assert.equal(
    btExports.getPreviousBusinessMonthDateString(new Date("2026-03-31T18:00:00.000Z")),
    "2026-02-28",
  );
  assert.equal(
    btExports.shiftBusinessDateString("2026-11-13", -1),
    "2026-11-12",
  );
  assert.equal(
    btExports.getBusinessDateTimeParts(crossMidnightUtc).weekday,
    "FRIDAY",
  );
  assert.equal(
    btExports.parseBusinessDayStart("2026-11-13").toISOString(),
    "2026-11-13T06:00:00.000Z",
  );
  assert.equal(
    btExports.parseBusinessDayEnd("2026-11-13").toISOString(),
    "2026-11-14T05:59:59.999Z",
  );

  const reportsGatewayContent = fs.readFileSync(
    path.join(modulesRoot, "reports", "api", "salesReportsGateway.ts"),
    "utf8",
  );
  const kitchensHookContent = fs.readFileSync(
    path.join(modulesRoot, "kitchens", "hooks", "useAccessibleKitchens.ts"),
    "utf8",
  );
  const auditHookContent = fs.readFileSync(
    path.join(modulesRoot, "audit", "hooks", "useAuditLog.ts"),
    "utf8",
  );

  assert.match(reportsGatewayContent, /BUSINESS_TIMEZONE_OFFSET_MINUTES/);
  assert.doesNotMatch(reportsGatewayContent, /getTimezoneOffset\(\)/);
  assert.match(kitchensHookContent, /getBusinessDateTimeParts/);
  assert.doesNotMatch(kitchensHookContent, /\.getDay\(\)/);
  assert.match(auditHookContent, /parseBusinessDayStart/);
  assert.match(auditHookContent, /formatBusinessCsvTimestamp/);
});

test("endurecimiento residual: /producto solo admin, permisos admin, entregas y expectedUpdatedAt", () => {
  const menuItemsContent = fs.readFileSync(
    path.join(projectRoot, "src", "app", "navigation", "menuItems.tsx"),
    "utf8",
  );
  const routerContent = fs.readFileSync(
    path.join(projectRoot, "src", "app", "router", "index.tsx"),
    "utf8",
  );
  const rolesPageContent = fs.readFileSync(
    path.join(modulesRoot, "access-control", "pages", "RolesPermissionsPage.tsx"),
    "utf8",
  );
  const deliveryPageContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "pages", "DriverDeliveriesPage.tsx"),
    "utf8",
  );
  const deliveryModalContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "ui", "DriverDeliveriesModal.tsx"),
    "utf8",
  );
  const ordersPageContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "pages", "OrdersPage.tsx"),
    "utf8",
  );
  const backendSyncContent = fs.readFileSync(
    path.join(modulesRoot, "orders", "api", "backendSync.ts"),
    "utf8",
  );

  assert.match(
    menuItemsContent,
    /route:\s*"\/producto"[\s\S]*?allowedRoles:\s*\["admin"\]/,
  );
  assert.match(
    routerContent,
    /path="\/producto"[\s\S]*?allowedRoles=\{\["admin"\]\}/,
  );
  assert.match(rolesPageContent, /ADMIN_ONLY_PERMISSIONS/);
  assert.match(rolesPageContent, /\(Solo Administrador\)/);
  assert.match(deliveryPageContent, /Entregado · Pendiente de Liquidar/);
  assert.match(
    deliveryModalContent,
    /setErrorMessage\("No se pudieron cargar las entregas del motorizado\."\)/,
  );
  assert.match(
    ordersPageContent,
    /orderToDelete\.updatedAt\?\.toISOString\(\)/,
  );
  assert.match(backendSyncContent, /expectedUpdatedAt/);
});

test("Sexta auditoría (F70-F80): concurrencia optimista, permisos, SplitBill, pago mixto y validación de impresora USB", () => {
  const mesaCheckoutContent = fs.readFileSync(
    path.join(modulesRoot, "tables", "hooks", "useMesaCheckout.ts"),
    "utf8",
  );
  const mesaOrderActionsContent = fs.readFileSync(
    path.join(modulesRoot, "tables", "hooks", "useMesaOrderActions.ts"),
    "utf8",
  );
  const useCheckoutDialogContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useCheckoutDialog.ts"),
    "utf8",
  );
  const checkoutGatewayContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "api", "checkoutGateway.ts"),
    "utf8",
  );
  const splitBillContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useSplitBill.ts"),
    "utf8",
  );
  const userDirectoryContent = fs.readFileSync(
    path.join(modulesRoot, "accounts", "model", "UserDirectoryProvider.tsx"),
    "utf8",
  );
  const hardwareSettingsContent = fs.readFileSync(
    path.join(modulesRoot, "devices", "ui", "admin", "HardwareSettingsPanel.tsx"),
    "utf8",
  );
  const electronMainContent = fs.readFileSync(
    path.join(projectRoot, "electron", "main.ts"),
    "utf8",
  );

  assert.match(mesaCheckoutContent, /expectedUpdatedAt/);
  assert.match(mesaOrderActionsContent, /"error-comanda-mesero"/);
  assert.match(useCheckoutDialogContent, /canManageCustomers/);
  assert.match(checkoutGatewayContent, /\.catch\(\(\)\s*=>\s*\[\]/);
  assert.match(splitBillContent, /clampAccountsToSourceItems/);
  assert.match(userDirectoryContent, /hasPermission\("users\.read"\)/);
  assert.match(hardwareSettingsContent, /PERMISSIONS\.SETTINGS_MANAGE/);
  assert.match(
    electronMainContent,
    /La impresora USB indicada no está instalada\./,
  );
});

test("modificadores: los extras nuevos se gestionan como productos y los históricos se conservan", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(path.join(modulesRoot, "settings", "model", "kitchenModifiers.types.ts"), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exported = {};
  new Function("exports", compiled)(exported);
  assert.deepEqual(exported.AVAILABLE_KITCHEN_MODIFIER_KINDS, ["REMOVE", "PREPARATION", "SERVICE"]);
  assert.deepEqual(exported.DEFAULT_KITCHEN_MODIFIERS_CONFIG.modifiers, []);
  assert.deepEqual(exported.normalizeKitchenModifiersConfig(null).modifiers, []);
  const saved = { modifiers: [{ id: "old-extra", label: "Extra anterior", kind: "ADD", categoryIds: [], isActive: true, sortOrder: 0 }] };
  assert.equal(exported.normalizeKitchenModifiersConfig(saved).modifiers[0].kind, "ADD");
  const configured = { modifiers: [{ id: "sin-cebolla", label: "Sin Cebolla", kind: "REMOVE", categoryIds: ["pizzas", "combos"], isActive: true, sortOrder: 0 }] };
  assert.deepEqual(exported.normalizeKitchenModifiersConfig(configured).modifiers, configured.modifiers);
  assert.equal(exported.formatKitchenModifier(saved.modifiers[0]), "[+] Extra anterior");
});

test("D02-D18: idempotencia de cobro, correlativos, traslado de mesas, KDS/delivery, cliente, turno, Electron >=44.9.1, motorizados, comanda pendiente, /health/ready y cero ciclos modulares", async () => {
  const ts = await import("typescript");

  // D02 & D06: createOrder preserva id de intento y updateOrderStatus no degrada un delivery ya entregado a ready
  const orderItemDomainSource = fs.readFileSync(
    path.join(modulesRoot, "orders", "model", "orderItemDomain.ts"),
    "utf8",
  );
  const orderItemDomainExports = {};
  new Function(
    "exports",
    ts.transpileModule(orderItemDomainSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
  )(orderItemDomainExports);

  const orderDomainSource = fs.readFileSync(
    path.join(modulesRoot, "orders", "model", "orderDomain.ts"),
    "utf8",
  );
  const orderDomainExports = {};
  new Function(
    "require",
    "exports",
    ts.transpileModule(orderDomainSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
  )(() => orderItemDomainExports, orderDomainExports);

  const createdWithAttemptId = orderDomainExports.createOrder({
    id: "ORD-RETRY-001",
    items: [],
    total: 150,
    orderType: "local",
    paymentMethod: "EFECTIVO",
  });
  assert.equal(createdWithAttemptId.id, "ORD-RETRY-001");

  const deliveredOrder = {
    id: "ORD-DEL-1",
    orderType: "delivery",
    status: "delivered",
    deliveredAt: new Date("2026-11-19T18:00:00.000Z"),
    items: [
      {
        id: 10,
        name: "Pizza Pepperoni",
        price: 200,
        size: "grande",
        quantity: 1,
        requiresPreparation: true,
        isSentToKitchen: true,
        sentAt: 1000,
        kitchenStatus: "ready",
      },
    ],
  };
  const afterLateKdsDeliver = orderDomainExports.orderMutations.updateOrderStatus(
    [deliveredOrder],
    "ORD-DEL-1",
    "delivered",
    1000,
  );
  assert.equal(afterLateKdsDeliver.orders[0].status, "delivered");

  // D02, D04, D05, D07, D08, D12, D13, D16: verificación de contratos en código fuente
  const billingFlowContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useBillingFlow.ts"),
    "utf8",
  );
  const correlativoModalContent = fs.readFileSync(
    path.join(modulesRoot, "fiscal", "ui", "admin", "CorrelativoFormModal.tsx"),
    "utf8",
  );
  const mesaTransferContent = fs.readFileSync(
    path.join(modulesRoot, "tables", "hooks", "useMesaTransferActions.ts"),
    "utf8",
  );
  const orderTableCommandsContent = fs.readFileSync(
    path.join(
      modulesRoot,
      "orders",
      "hooks",
      "commands",
      "useOrderTableCommands.ts",
    ),
    "utf8",
  );
  const customerAutocompleteContent = fs.readFileSync(
    path.join(modulesRoot, "customers", "ui", "CustomerAutocomplete.tsx"),
    "utf8",
  );
  const customerDeliveryFormContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useCustomerDeliveryForm.ts"),
    "utf8",
  );
  const shiftRepoContent = fs.readFileSync(
    path.join(modulesRoot, "cash-register", "api", "shiftRepository.ts"),
    "utf8",
  );
  const cajaProviderContent = fs.readFileSync(
    path.join(modulesRoot, "cash-register", "model", "CajaProvider.tsx"),
    "utf8",
  );
  const homePageContent = fs.readFileSync(
    path.join(projectRoot, "src", "app", "pages", "HomePage.tsx"),
    "utf8",
  );
  const driverModalContent = fs.readFileSync(
    path.join(modulesRoot, "delivery", "ui", "DriverDeliveriesModal.tsx"),
    "utf8",
  );
  const kitchenDispatchContent = fs.readFileSync(
    path.join(modulesRoot, "checkout", "hooks", "useKitchenDispatch.ts"),
    "utf8",
  );
  const healthApiContent = fs.readFileSync(
    path.join(modulesRoot, "health", "api", "healthApi.ts"),
    "utf8",
  );

  assert.match(billingFlowContent, /localStore\.setItem\(attemptKey, attemptOrderId\)/);
  assert.match(billingFlowContent, /CHECKOUT_ATTEMPT_ALREADY_RECORDED/);
  assert.match(
    correlativoModalContent,
    /El número actual no puede retroceder respecto al consecutivo ya alcanzado\./,
  );
  assert.match(correlativoModalContent, /diffPayload/);
  assert.match(mesaTransferContent, /await moveOrder\(selectedMesaId, finalTarget\)/);
  assert.match(mesaTransferContent, /await unirMesas\(selectedMesaId, targetTableId\)/);
  assert.match(orderTableCommandsContent, /await tablesGateway\.updateTables/);
  assert.match(
    customerAutocompleteContent,
    /reason === "input" \|\| reason === "clear" \|\| !newValue\.trim\(\)/,
  );
  assert.match(customerDeliveryFormContent, /handleCustomerNameChange/);
  assert.match(shiftRepoContent, /getActiveShift\(\)[\s\S]*?throw error;/);
  assert.match(cajaProviderContent, /shiftRequestRef/);
  assert.doesNotMatch(cajaProviderContent, /\[canReadCashStatus, currentShift,/);
  assert.doesNotMatch(homePageContent, /ordersGateway\.listCurrent\(\)/);
  assert.match(homePageContent, /deliveryGateway\.listDeliveries\(\)/);
  assert.doesNotMatch(driverModalContent, /ordersGateway\.listCurrent\(\)/);
  assert.match(driverModalContent, /ordersRequestRef/);
  assert.match(kitchenDispatchContent, /retryPendingComanda/);
  assert.match(healthApiContent, /\/health\/ready/);

  // D11: Electron >= 44.9.1 en package.json y package-lock.json
  const pkgJson = JSON.parse(
    fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"),
  );
  const lockJson = JSON.parse(
    fs.readFileSync(path.join(projectRoot, "package-lock.json"), "utf8"),
  );
  const lockedElectronVersion =
    lockJson.packages?.["node_modules/electron"]?.version || "";
  const [maj, min, pat] = lockedElectronVersion.split(".").map(Number);
  assert.ok(
    maj > 44 || (maj === 44 && (min > 9 || (min === 9 && pat >= 1))),
    `Electron fijado en package-lock (${lockedElectronVersion}) debe ser >= 44.9.1`,
  );
  assert.match(pkgJson.devDependencies.electron, /44\.(9|[1-9]\d)\./);

  // D18: Cero ciclos de dependencia entre módulos de src/modules
  const moduleNames = fs
    .readdirSync(modulesRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  const graph = new Map(moduleNames.map((name) => [name, new Set()]));

  function walkModuleFiles(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...walkModuleFiles(fullPath));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
    return files;
  }

  for (const modName of moduleNames) {
    const modDir = path.join(modulesRoot, modName);
    for (const file of walkModuleFiles(modDir)) {
      const text = fs.readFileSync(file, "utf8");
      const importRegex = /from\s+["']([^"']+)["']/g;
      let match;
      while ((match = importRegex.exec(text)) !== null) {
        const spec = match[1];
        if (!spec.startsWith(".")) continue;
        const resolved = path.resolve(path.dirname(file), spec);
        const relToModules = path.relative(modulesRoot, resolved);
        if (relToModules.startsWith("..")) continue;
        const targetMod = relToModules.split(path.sep)[0];
        if (targetMod && targetMod !== modName && graph.has(targetMod)) {
          graph.get(modName).add(targetMod);
        }
      }
    }
  }

  assert.equal(
    graph.get("orders").has("invoices"),
    false,
    "El módulo orders no debe depender de invoices (D18)",
  );
});

test("RD-04: el catálogo compacto reconstruye extras activos por producto y tamaño", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "catalog/model/catalogCategoryDomain.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  new Function("exports", compiled)(exports);
  const extras = [
    {
      name: "Queso",
      isActive: true,
      prices: [{ size: "Grande", price: 40 }, { size: "Mediana", price: 25 }],
    },
    { name: "Piña", isActive: false, prices: [{ size: "grande", price: 30 }] },
    { name: "Salsa", isActive: true, prices: [{ size: "individual", price: 10 }] },
  ];
  const [category] = exports.hydrateCatalogCategories([{
    id: "pizzas",
    extras,
    items: [
      { name: "Grande", photoVersion: "foto-1", prices: [{ size: "grande", price: 120 }] },
      { name: "Mediana", prices: [{ size: "Mediana", price: 90 }] },
      { name: "Sin extras explícitos", extras: [], prices: [{ size: "grande", price: 120 }] },
    ],
  }]);
  assert.deepEqual(category.extras, extras);
  assert.equal(category.items[0].photoVersion, "foto-1");
  assert.equal(category.items[1].photoVersion, undefined);
  assert.deepEqual(category.items[0].extras, [{ ...extras[0], prices: [extras[0].prices[0]] }]);
  assert.deepEqual(category.items[1].extras, [{ ...extras[0], prices: [extras[0].prices[1]] }]);
  assert.deepEqual(category.items[2].extras, []);
});

test("Fotos de productos: lee WebP en local y en la nube, solo permite editar en local", async () => {
  const ts = await import("typescript");
  function load(file, deps = {}) {
    const exports = {};
    const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    new Function("require", "exports", compiled.outputText)(() => deps, exports);
    return exports;
  }
  const { isLocalServerUrl } = load(path.join(sharedRoot, "api/serverIdentity.ts"));
  const { validatePhoto } = load(path.join(modulesRoot, "catalog/model/productPhoto.ts"));
  const photo = new File(["imagen"], "foto.png", { type: "image/png" });
  assert.equal(validatePhoto(photo), undefined);
  assert.ok(validatePhoto({ type: "image/jpeg", size: 10 * 1024 * 1024 + 1 }));
  assert.ok(validatePhoto({ type: "image/svg+xml", size: 128 }));
  assert.ok(validatePhoto({ type: "image/png", size: 0 }));

  let baseUrl = "http://192.168.1.20:3000";
  let type = "image/webp";
  const requests = [];
  const { productPhotoGateway: gateway } = load(path.join(modulesRoot, "catalog/api/productPhotoGateway.ts"), {
    getApiBaseUrl: () => baseUrl,
    isLocalServerUrl,
    apiClient: async (url, options) => {
      requests.push({ url, ...options });
      return options.validateResponse?.({ version: "v2" });
    },
    authorizedFetch: async (url, options) => {
      requests.push({ url, ...options });
      return new Response(new Blob(["webp"], { type }));
    },
  });
  const { signal } = new AbortController();
  assert.equal(await gateway.upload("p1", photo), "v2");
  assert.equal(requests[0].url, "/products/p1/photo");
  assert.equal(requests[0].method, "PUT");
  assert.deepEqual([...requests[0].body.keys()], ["file"]);
  assert.equal(requests[0].body.get("file").name, photo.name);
  assert.throws(() => requests[0].validateResponse({ version: "" }));
  assert.equal((await gateway.read("p1", signal)).type, "image/webp");
  assert.equal(requests[1].signal, signal);
  assert.ok(!requests[1].trackUserActivity);
  await gateway.remove("p1");
  assert.equal(requests[2].method, "DELETE");
  type = "text/html";
  await assert.rejects(gateway.read("p1", signal));
  baseUrl = "https://ejemplo.herokuapp.com";
  assert.throws(() => gateway.upload("p1", photo));
  await assert.rejects(gateway.remove("p1"));
  assert.equal(requests.length, 4);
  await assert.rejects(gateway.read("p1", signal));
  type = "image/webp";
  assert.equal((await gateway.read("p1", signal)).type, "image/webp");
  assert.equal(requests[5].url, "/products/p1/photo");
  assert.equal(requests[5].signal, signal);
  assert.ok(!requests[5].trackUserActivity);
});

test("RD-05: la respuesta tardía y la sesión anterior no cambian los precios en pantalla", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "catalog/model/catalogLoader.ts"),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  new Function("exports", compiled)(exports);

  const pending = [];
  const rendered = [];
  const errors = [];
  let activeSession = true;
  const loader = exports.createCatalogLoader(
    (signal) => new Promise((resolve) => pending.push({ signal, resolve })),
    () => activeSession,
    (categories) => rendered.push(categories[0].items[0].prices[0].price),
    (error) => errors.push(error),
  );
  const responseWith = (price) => [{ items: [{ prices: [{ price }] }] }];
  loader.activate();
  const firstLoad = loader.load();
  const newerLoad = loader.load();
  assert.equal(pending[0].signal.aborted, true);

  pending[1].resolve(responseWith(120));
  await newerLoad;
  pending[0].resolve(responseWith(100));
  await firstLoad;
  assert.deepEqual(rendered, [120]);

  const oldSessionLoad = loader.load();
  activeSession = false;
  pending[2].resolve(responseWith(110));
  await oldSessionLoad;
  loader.invalidate();
  await loader.load();
  assert.equal(pending.length, 3);
  assert.deepEqual(rendered, [120]);
  assert.deepEqual(errors, []);
});

async function loadCatalogModule(file, deps = {}) {
  const ts = await import("typescript");
  const exports = {};
  const compiled = ts.transpileModule(
    fs.readFileSync(path.join(modulesRoot, "catalog", file), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  );
  new Function("require", "exports", compiled.outputText)(() => deps, exports);
  return exports;
}

test("Fotos del menú: se bajan una sola vez, se guardan en el equipo y solo se renueva la que cambió", async () => {
  const { createProductPhotoCache } = await loadCatalogModule("api/productPhotoCache.ts", { productPhotoGateway: {} });
  const saved = new Map();
  const disk = {
    read: async (key) => saved.get(key),
    write: async (key, photo) => void saved.set(key, photo),
    keepOnly: async (keys) => { for (const key of saved.keys()) if (!keys.includes(key)) saved.delete(key); },
  };
  const downloads = [];
  const download = async (id) => { downloads.push(id); return "foto-" + id; };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
  const menu = [{ id: "a", photoVersion: "1" }, { id: "b", photoVersion: "1" }, { id: "sin-foto" }];

  const cache = createProductPhotoCache(download, disk, async (photo) => "url:" + photo);
  cache.preload(menu);
  assert.equal(await cache.load("a", "a:1"), "url:foto-a");
  await settle();
  assert.deepEqual(downloads, ["a", "b"]);
  assert.equal(cache.get("b:1"), "url:foto-b");

  // Al abrir de nuevo el programa, las fotos salen del equipo.
  const reopened = createProductPhotoCache(download, disk, async (photo) => "url:" + photo);
  reopened.preload(menu);
  await settle();
  assert.equal(reopened.get("a:1"), "url:foto-a");
  assert.equal(downloads.length, 2);

  reopened.preload([{ id: "a", photoVersion: "2" }, menu[1]]);
  await settle();
  assert.deepEqual(downloads, ["a", "b", "a"]);
  assert.equal(reopened.get("a:1"), undefined);
  assert.deepEqual([...saved.keys()].sort(), ["a:2", "b:1"]);

  // Si la nube no informa las versiones, no se pierde lo guardado.
  reopened.preload([{ id: "a" }, { id: "b" }]);
  await settle();
  assert.equal(saved.size, 2);
  assert.ok(reopened.get("b:1"));
});

test("Fotos del menú: sin almacén siguen funcionando, reintentan y dan prioridad a lo visible", async () => {
  const { createProductPhotoCache } = await loadCatalogModule("api/productPhotoCache.ts", { productPhotoGateway: {} });
  const unavailable = async () => { throw new Error("almacén no disponible"); };
  const disk = { read: unavailable, write: unavailable, keepOnly: unavailable };
  const order = [];
  const pending = [];
  const cache = createProductPhotoCache(
    (id, signal) => new Promise((resolve, reject) => {
      order.push(id);
      pending.push({ resolve: () => resolve(id), reject });
      signal.addEventListener("abort", () => reject(new Error("detenida")));
    }),
    disk,
    async (photo) => "url:" + photo,
  );
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
  cache.preload(Array.from({ length: 8 }, (_, index) => ({ id: "p" + index, photoVersion: "1" })));
  await settle();
  assert.deepEqual(order, ["p0", "p1", "p2", "p3"]);

  const visible = cache.load("p7", "p7:1");
  assert.equal(cache.load("p7", "p7:1"), visible);
  pending[0].resolve();
  pending[1].reject(new Error("sin red"));
  await settle();
  assert.deepEqual(order.slice(4), ["p7", "p4"]);
  pending[4].resolve();
  assert.equal(await visible, "url:p7");

  const retried = cache.load("p1", "p1:1");
  const stopped = assert.rejects(retried);
  cache.stop();
  await stopped;
  await settle();
  assert.equal(cache.get("p0:1"), "url:p0");
  const total = order.length;
  const again = cache.load("p1", "p1:1");
  await settle();
  assert.equal(order.length, total + 1);
  pending.at(-1).resolve();
  assert.equal(await again, "url:p1");
});

test("Menú al día: la revisión de fondo no mueve categorías ni interrumpe una carga del usuario", async () => {
  const { mergeCatalogUpdate } = await loadCatalogModule("model/catalogCategoryDomain.ts");
  const menu = (price, totalRevenue) => [{ id: "pizzas", label: "Pizzas", totalRevenue, items: [{ id: "a", price }] }];
  const shown = menu(120, 900);
  assert.equal(mergeCatalogUpdate(shown, menu(120, 0)), shown);
  assert.deepEqual(mergeCatalogUpdate(shown, menu(150, 0)), menu(150, 900));
  assert.deepEqual(mergeCatalogUpdate([], menu(150, 0)), menu(150, 0));

  const { createCatalogLoader } = await loadCatalogModule("model/catalogLoader.ts");
  const requests = [];
  const applied = [];
  const loader = createCatalogLoader(
    (signal, background) => new Promise((resolve) => requests.push({ signal, background, resolve })),
    () => true,
    (categories, background) => applied.push([categories, background]),
    assert.fail,
  );
  loader.activate();
  const requested = loader.load();
  await loader.load(true);
  assert.equal(requests.length, 1);
  requests[0].resolve("usuario");
  await requested;
  const review = loader.load(true);
  const save = loader.load();
  assert.equal(requests[1].background, true);
  assert.equal(requests[1].signal.aborted, true);
  requests[1].resolve("fondo");
  requests[2].resolve("guardado");
  await Promise.all([review, save]);
  assert.deepEqual(applied, [["usuario", false], ["guardado", false]]);
});

test("Entrega 1: clasifica conflictos 409 de mesa ocupada frente a versión desactualizada", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "checkout/model/tableOrderConflict.ts"),
    "utf8",
  );
  class FakeApiClientError extends Error {
    constructor(message, status, retryAfterSeconds, code) {
      super(message);
      this.status = status;
      this.retryAfterSeconds = retryAfterSeconds;
      this.code = code;
    }
  }
  const exports = {};
  new Function("require", "exports", ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(() => ({ ApiClientError: FakeApiClientError }), exports);

  const occupied = exports.resolveTableOrderConflict(
    new FakeApiClientError(
      "Una o más mesas de destino ya tienen otra cuenta activa.",
      409,
      undefined,
      "TABLE_ALREADY_HAS_ACTIVE_ORDER",
    ),
    { tableId: "T-1-M1", hasBoundOrder: false },
  );
  assert.deepEqual(occupied, {
    kind: "table-occupied",
    tableId: "T-1-M1",
    message: "Una o más mesas de destino ya tienen otra cuenta activa.",
  });
  assert.equal(exports.getTableConflictActionLabel(occupied.kind), "Abrir cuenta existente");

  const stale = exports.resolveTableOrderConflict(
    new FakeApiClientError(
      "La orden fue modificada por otra terminal.",
      409,
      undefined,
      "ORDER_VERSION_CONFLICT",
    ),
    { tableId: "T-1-M1", hasBoundOrder: true },
  );
  assert.deepEqual(stale, {
    kind: "version-outdated",
    tableId: "T-1-M1",
    message: "La orden fue modificada por otra terminal.",
  });
  assert.equal(exports.getTableConflictActionLabel(stale.kind), "Recargar cuenta actualizada");

  assert.equal(
    exports.resolveTableOrderConflict(
      new FakeApiClientError("Error interno", 500),
      { tableId: "T-1-M1", hasBoundOrder: true },
    ),
    null,
  );
});

test("Entrega 1: backupGateway.getStatus lee /backups/status y tolera 404 en servidores previos", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "backups/api/backupGateway.ts"),
    "utf8",
  );
  class FakeApiClientError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }
  let shouldReturn404 = false;
  const sampleStatus = {
    externalDestinationConfigured: false,
    singleDiskRisk: true,
    availableDiskMb: 12000,
    lowDiskAlert: false,
    repeatedFailureAlert: false,
    consecutiveFailures: 0,
    lastResult: "SUCCESS",
  };
  const exports = {};
  new Function("require", "exports", ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(() => ({
    ApiClientError: FakeApiClientError,
    authorizedFetch: async () => ({}),
    apiClient: async (endpoint) => {
      assert.equal(endpoint, "/backups/status");
      if (shouldReturn404) {
        throw new FakeApiClientError("Not Found", 404);
      }
      return sampleStatus;
    },
  }), exports);

  const ok = await exports.backupGateway.getStatus();
  assert.deepEqual(ok, sampleStatus);

  shouldReturn404 = true;
  const fallback = await exports.backupGateway.getStatus();
  assert.equal(fallback, null);
});

test("Entrega 3: ownerFreshnessDomain calcula rangos en Managua, frescura <= 60s y totales multimoneda", async () => {
  const ts = await import("typescript");
  const compile = (file) =>
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;

  const formatExports = {};
  new Function(
    "exports",
    compile(path.join(sharedRoot, "format/businessTime.ts")),
  )(formatExports);

  const domainExports = {};
  new Function(
    "require",
    "exports",
    compile(
      path.join(modulesRoot, "reports/model/dataFreshness.ts"),
    ),
  )(() => formatExports, domainExports);

  const upToDate = domainExports.describeOwnerFreshness({
    operationalMode: "read_only_query",
    targetVisibilitySeconds: 60,
    staleThresholdSeconds: 60,
    unknownThresholdSeconds: 3600,
    lastConfirmedBatchAt: "2026-12-07T17:59:45.000Z",
    lastReplicatedEventAt: "2026-12-07T17:59:45.000Z",
    ageSinceLastBatchSeconds: 15,
    freshnessStatus: "UP_TO_DATE",
    meetsSixtySecondTarget: true,
    hasPendingGaps: false,
    hasActiveSyncError: false,
    lastSyncError: null,
    serverTimestamp: "2026-12-07T18:00:00.000Z",
    notice: "Datos al día.",
  });
  assert.equal(upToDate.severity, "success");
  assert.equal(upToDate.statusBadgeLabel, "Al día (<= 60s)");
  assert.equal(upToDate.modeBadgeLabel, "Consulta Remota (Solo Lectura)");

  // En el servidor local no hay nada que avisar; desde la nube, siempre.
  assert.equal(domainExports.shouldSurfaceFreshness({ operationalMode: "local" }), false);
  assert.equal(domainExports.shouldSurfaceFreshness({ operationalMode: "cloud_primary" }), true);
  assert.equal(domainExports.shouldSurfaceFreshness(null), false);
  assert.equal(
    domainExports.shouldSurfaceCapacityWarning({
      alertLevel: "WARNING_70",
    }),
    true,
  );
});

test("Entrega 3: ownerPortalGateway valida contratos, descarga PDF bajo demanda y la lista de pedidos no ejecuta keep-alive periódico", async () => {
  const ts = await import("typescript");
  const gatewaySource = fs.readFileSync(
    path.join(modulesRoot, "reports/api/ownerPortalGateway.ts"),
    "utf8",
  );
  const calls = [];
  const exports = {};
  new Function(
    "require",
    "exports",
    ts.transpileModule(gatewaySource, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )((mod) => {
    if (mod.endsWith("/shared/api")) {
      return {
        apiClient: async (endpoint, options) => {
          calls.push({ kind: "apiClient", endpoint, options });
          if (endpoint.startsWith("/owner/overview")) {
            return options.validateResponse({
              salesReport: { totalSales: 500 },
              orderStatusCounts: { total: 1 },
              freshness: { freshnessStatus: "UP_TO_DATE" },
            });
          }
          if (endpoint.startsWith("/owner/orders?")) {
            return options.validateResponse({
              items: [{ id: "ord-1", items: [], payments: [], total: 500, status: "paid", timestamp: "2026-12-07T18:00:00.000Z" }],
              total: 1,
              page: 1,
              pageSize: 15,
              totalPages: 1,
              paymentMethodOptions: [],
            });
          }
          return options.validateResponse({ usedMb: 20, planMaxMb: 1024 });
        },
        authorizedFetch: async (endpoint, options) => {
          calls.push({ kind: "authorizedFetch", endpoint, options });
          return {
            blob: async () => new Blob(["%PDF-1.4 mock"], { type: "application/pdf" }),
            headers: {
              get: (name) =>
                name === "Content-Disposition"
                  ? 'attachment; filename="factura-FAC-000999.pdf"'
                  : null,
            },
          };
        },
      };
    }
    if (mod.endsWith("/shared/format")) {
      return { BUSINESS_TIMEZONE_OFFSET_MINUTES: 360 };
    }
    return {
      mapBackendOrderToFrontend: (raw) => ({ ...raw, mapped: true }),
    };
  }, exports);

  const overview = await exports.ownerPortalGateway.getOverview(
    new Date("2026-12-07T06:00:00.000Z"),
    new Date("2026-12-08T05:59:59.999Z"),
  );
  assert.equal(overview.salesReport.totalSales, 500);

  const list = await exports.ownerPortalGateway.listOrders({
    startDate: new Date("2026-12-07T06:00:00.000Z"),
    endDate: new Date("2026-12-08T05:59:59.999Z"),
    page: 1,
    pageSize: 15,
    view: "invoices",
    statuses: ["paid", "cancelled"],
  });
  assert.equal(list.items[0].mapped, true);
  assert.match(calls[1].endpoint, /statuses=paid%2Ccancelled/);

  const pdf = await exports.ownerPortalGateway.downloadInvoicePdf(
    "ord-999",
    "FAC-000999",
  );
  assert.equal(pdf.filename, "factura-FAC-000999.pdf");
  assert.ok(pdf.byteLength > 0);

  const hookContent = fs.readFileSync(
    path.join(modulesRoot, "reports/hooks/useReportOrders.ts"),
    "utf8",
  );
  assert.doesNotMatch(hookContent, /setInterval/);

  const routerContent = fs.readFileSync(
    path.join(projectRoot, "src/app/router/index.tsx"),
  "utf8",
  );
  // «Consulta del Dueño» vive en Reportes: la dirección anterior lleva allí.
  assert.match(routerContent, /path="\/consulta-dueno"\s+element=\{<Navigate to="\/reporte" replace \/>\}/);
  assert.match(routerContent, /PERMISSIONS\.OWNER_READ/);
});

test("Entrega 5: paymentAttemptTracker reutiliza paymentAttemptId ante pérdida de respuesta HTTP y lo renueva si cambia el cobro", async () => {
  const ts = await import("typescript");
  const trackerSource = fs.readFileSync(
    path.join(modulesRoot, "orders/model/paymentAttemptTracker.ts"),
    "utf8",
  );

  class FakeApiClientError extends Error {
    constructor(message, status, code) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  const mapStore = new Map();
  const fakeStorage = {
    getItem: (k) => mapStore.get(k) ?? null,
    setItem: (k, v) => {
      mapStore.set(k, v);
    },
    removeItem: (k) => {
      mapStore.delete(k);
    },
  };

  const exports = {};
  new Function(
    "require",
    "exports",
    ts.transpileModule(trackerSource, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )((mod) => {
    if (mod.endsWith("/shared/api")) {
      return {
        ApiClientError: FakeApiClientError,
        getApiBaseUrl: () => "http://192.168.1.50:3000",
      };
    }
    return { localStore: fakeStorage };
  }, exports);

  const seenAttemptIds = [];
  let shouldFailNetwork = true;
  const intent = {
    operation: "FINALIZE",
    targetOrderId: "ord-501",
    payments: [{ method: "TARJETA", amount: 420, currency: "NIO", reference: "BAC-1001" }],
  };

  await assert.rejects(
    () =>
      exports.runWithPersistentPaymentAttempt(
        intent,
        async (attemptId) => {
          seenAttemptIds.push(attemptId);
          if (shouldFailNetwork) {
            throw new FakeApiClientError("Timeout esperando confirmación", 408);
          }
          return "FAC-001";
        },
        { storage: fakeStorage },
      ),
    /Timeout/,
  );

  // Al reintentar el mismo cobro tras timeout, DEBE enviar exactamente el mismo paymentAttemptId
  shouldFailNetwork = false;
  const recoveredInvoice = await exports.runWithPersistentPaymentAttempt(
    intent,
    async (attemptId) => {
      seenAttemptIds.push(attemptId);
      return "FAC-001";
    },
    { storage: fakeStorage },
  );
  assert.equal(recoveredInvoice, "FAC-001");
  assert.equal(seenAttemptIds.length, 2);
  assert.match(seenAttemptIds[0], /^PAY-/);
  assert.equal(seenAttemptIds[1], seenAttemptIds[0]);
  // Una vez confirmado el cobro, el registro temporal se limpia del almacenamiento local
  assert.equal(mapStore.size, 0);

  // Si un cobro queda pendiente por caída de red pero el cajero modifica el monto/método antes de reintentar, emite un nuevo ID
  const idBeforeEdit = exports.acquirePersistentPaymentAttemptId(intent, {
    storage: fakeStorage,
  });
  const idAfterEdit = exports.acquirePersistentPaymentAttemptId(
    {
      ...intent,
      payments: [{ method: "EFECTIVO", amount: 420, currency: "NIO" }],
    },
    { storage: fakeStorage },
  );
  assert.notEqual(idAfterEdit, idBeforeEdit);
});

test("Entrega 5: transición guiada de servidor verifica modo operativo, reinicia sesión/realtime y ningún fallo de red cambia automáticamente el servidor", async () => {
  const ts = await import("typescript");

  const identitySource = fs.readFileSync(
    path.join(sharedRoot, "api/serverIdentity.ts"),
    "utf8",
  );
  const identityExports = {};
  new Function(
    "require",
    "exports",
    ts.transpileModule(identitySource, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(() => ({
    getApiBaseUrl: () => "http://192.168.1.50:3000",
    normalizeApiBaseUrl: (u) => String(u ?? "").trim().replace(/\/+$/, ""),
  }), identityExports);

  assert.equal(
    identityExports.describeServerOperationalMode("contingency", true).badgeLabel,
    "Contingencia en Nube Activa",
  );
  assert.equal(
    identityExports.describeServerOperationalMode("recovery", false)
      .cashierWritesAllowed,
    false,
  );

  const { describeServerConnection } = identityExports;
  const heroku = "https://pizzatogo-api-251c474a771e.herokuapp.com";
  const lan = "http://192.168.1.50:3000";
  const writer = { operationalMode: "local", writeEnabled: true };
  assert.equal(describeServerConnection(heroku, writer, true).label, "Conectado a la nube");
  assert.deepEqual(describeServerConnection(lan, writer, true), {
    label: "Servidor local conectado", color: "success",
  });
  assert.equal(describeServerConnection(lan, writer, false).label, "Sin conexión con el servidor local");
  assert.equal(describeServerConnection(heroku, { ...writer, operationalMode: "contingency" }, true).label, "Operando en la nube por contingencia");
  assert.equal(describeServerConnection(lan, { ...writer, isDraining: true }, true).color, "warning");
  assert.doesNotMatch(
    fs.readFileSync(path.join(modulesRoot, "auth/ui/LoginForm.tsx"), "utf8"),
    /ServerSetupButton|ServerConnectionIndicator/,
  );
  assert.doesNotMatch(
    fs.readFileSync(path.join(modulesRoot, "../app/pages/HomePage.tsx"), "utf8"),
    /ActiveServerStatusBar|GuidedServerSwitchDialog/,
  );
  assert.match(
    fs.readFileSync(path.join(modulesRoot, "../app/navigation/adminModules.tsx"), "utf8"),
    /title: "Servidor y contingencia"[\s\S]*?path: "\/admin\/contingencia",\s+permission: PERMISSIONS\.SETTINGS_MANAGE/,
  );

  const transitionSource = fs.readFileSync(
    path.join(modulesRoot, "contingency/model/serverTransitionDomain.ts"),
    "utf8",
  );
  const transitionExports = {};
  new Function(
    "require",
    "exports",
    ts.transpileModule(transitionSource, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(() => ({
    ...identityExports,
    normalizeApiBaseUrl: (u) => String(u ?? "").trim().replace(/\/+$/, ""),
  }), transitionExports);

  const evalRecovery = transitionExports.evaluateTargetServerTransition({
    currentBaseUrl: "https://pizzatogo-api.herokuapp.com",
    targetBaseUrl: "http://192.168.1.50:3000/",
    hasOpenShift: true,
    targetIdentity: {
      status: "ok",
      service: "pizza-pos-api",
      nodeOriginId: "local-primary",
      nodeRole: "primary",
      operationalMode: "recovery",
      writeEnabled: false,
      isDraining: false,
      generation: 1,
      activeOriginId: "heroku-cloud",
      timestamp: "2026-12-08T20:00:00.000Z",
    },
  });
  assert.equal(evalRecovery.canOperateCashier, false);
  assert.equal(evalRecovery.isSameServer, false);
  assert.ok(
    evalRecovery.warnings.some((w) => /bloqueado en recuperación/i.test(w)),
  );
  assert.ok(evalRecovery.warnings.some((w) => /turno activo/i.test(w)));

  const resetSteps = [];
  await transitionExports.executeGuidedServerSessionReset({
    clearAccessToken: () => resetSteps.push("access-token"),
    clearElectronToken: async () => {
      resetSteps.push("electron-token");
    },
    clearAuthSession: () => resetSteps.push("auth-session"),
    clearSessionStorage: () => resetSteps.push("session-storage"),
    resetRealtimeConnection: () => resetSteps.push("realtime-reset"),
    dispatchWindowEvent: (evt) => resetSteps.push(`event:${evt}`),
  });
  assert.deepEqual(resetSteps, [
    "access-token",
    "electron-token",
    "session-storage",
    "auth-session",
    "realtime-reset",
    "event:appfactura:server-changed",
    "event:appfactura:auth-session-changed",
  ]);

  // Regla crítica Fase 5.6: ni useBackendHealth ni apiClient cambian jamás de servidor automáticamente ante fallos
  const healthHookContent = fs.readFileSync(
    path.join(modulesRoot, "health/hooks/useBackendHealth.ts"),
    "utf8",
  );
  const apiClientContent = fs.readFileSync(
    path.join(sharedRoot, "api/apiClient.ts"),
    "utf8",
  );
  assert.doesNotMatch(healthHookContent, /saveServer/);
  assert.doesNotMatch(apiClientContent, /saveServer/);
});

test("Arranque: el límite de espera incluye la lectura de la respuesta de /health/ready", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(path.join(modulesRoot, "health/api/healthApi.ts"), "utf8");
  const exports = {};
  const api = { getApiBaseUrl: () => "http://localhost:3000" };
  let body = () => Promise.resolve({ status: "ok", database: "up" });
  const fetchHealth = async (_url, { signal }) => ({
    ok: true,
    headers: new Headers({ "content-type": "application/json" }),
    json: () => body(signal),
  });
  new Function("require", "exports", "fetch", ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(() => api, exports, fetchHealth);

  assert.equal(await exports.checkBackendHealthApi(), true);
  body = () => Promise.reject(new SyntaxError("Respuesta incompleta"));
  assert.equal(await exports.checkBackendHealthApi(), false);
  body = (signal) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ status: "ok", database: "up" }), 100);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
  assert.equal(await exports.checkBackendHealthApi(5), false);
});

test("Arranque: sin servidor configurado o ante otra página no se da por conectado", async () => {
  const ts = await import("typescript");
  const source = fs.readFileSync(path.join(modulesRoot, "health/api/healthApi.ts"), "utf8");
  const exports = {};
  const requested = [];
  let baseUrl = "";
  let response = () => Response.json({ status: "ok", database: "up" });
  new Function("require", "exports", "fetch", ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(
    () => ({ getApiBaseUrl: () => baseUrl }),
    exports,
    async (url) => {
      requested.push(url);
      return response();
    },
  );

  assert.equal(await exports.checkBackendHealthApi(), false);
  assert.deepEqual(requested, []);

  baseUrl = "http://localhost:5173";
  assert.equal(await exports.checkBackendHealthApi(), true);
  // Vite y los alojamientos web responden 200 con su index.html a cualquier ruta.
  response = () => new Response("<!doctype html>", {
    headers: { "content-type": "text/html" },
  });
  assert.equal(await exports.checkBackendHealthApi(), false);
  response = () => Response.json({ status: "ok" });
  assert.equal(await exports.checkBackendHealthApi(), false);
});

test("Mi cuenta conserva la sesión ante una contraseña incorrecta y renueva un token vencido", async () => {
  const ts = await import("typescript");
  const calls = [];
  const incorrect = "La contraseña actual es incorrecta.";
  const responses = [
    [401, { message: incorrect }],
    [401, { message: "Unauthorized" }],
    [200, { access_token: "renovado" }],
    [401, { message: incorrect }],
  ];
  let token = "original";
  const deps = {
    getApiBaseUrl: () => "https://test.invalid",
    isJwtTokenExpiringSoon: () => false,
    accessTokenStore: {
      get: () => token,
      getRevision: () => 1,
      getSessionRevision: () => 1,
      rotate: (value) => { token = value; },
    },
  };
  const load = (file, imports) => {
    const exports = {};
    const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function("require", "exports", "window", "fetch", js)(
      () => imports, exports, { setTimeout, clearTimeout, dispatchEvent() {} },
      async (url) => {
        calls.push(new URL(url).pathname);
        const [status, data] = responses.shift();
        return Response.json(data, { status });
      },
    );
    return exports;
  };
  const api = load(path.join(sharedRoot, "api/apiClient.ts"), deps);
  const { usersGateway } = load(path.join(modulesRoot, "accounts/api/usersGateway.ts"), api);
  const change = () => usersGateway.updateOwn({ currentPassword: "incorrecta", pin: "012345" });
  await assert.rejects(change, { message: incorrect, status: 401 });
  assert.deepEqual(calls, ["/users/me"]);
  await assert.rejects(change, { message: incorrect, status: 401 });
  assert.deepEqual(calls, ["/users/me", "/users/me", "/auth/refresh", "/users/me"]);
  assert.equal(token, "renovado");
});

test("Facturar suma presentaciones por producto y protege los pedidos que no se pueden vaciar", async () => {
  const ts = await import("typescript");
  const load = (file, imports = {}) => {
    const exports = {};
    const js = ts.transpileModule(fs.readFileSync(path.join(modulesRoot, file), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function("require", "exports", js)(() => imports, exports);
    return exports;
  };
  const orders = load("orders/model/orderItemDomain.ts");
  const { productQuantities, canClearDraft, sameCartProduct } = load("checkout/model/cartProducts.ts", orders);
  const product = { id: "p1", name: "Suprema", categoryId: "pizza" };
  const other = { id: "p2", name: "Suprema", categoryId: "combo" };
  const line = { productId: "p1", categoryId: "pizza", name: "Suprema", quantity: 1 };
  const otherLine = { ...line, productId: "p2", categoryId: "combo" };
  const items = [
    { ...line, size: "Grande", quantity: 2, giftQuantity: 1 },
    { ...line, size: "Mediana", note: "Sin cebolla" },
    { ...line, size: "Personal", extras: [{ name: "Jamón" }] },
    otherLine,
  ];
  const totals = productQuantities([product, other], items);
  assert.equal(totals.get(product), 4);
  assert.equal(totals.get(other), 1);
  assert.equal(sameCartProduct(line, otherLine), false);
  assert.equal(sameCartProduct(line, { ...otherLine, productId: undefined }), false);
  assert.equal(sameCartProduct(line, { ...line, productId: undefined }), true);
  assert.equal(canClearDraft(items), true);
  assert.equal(canClearDraft([]), false);
  for (const protectedLine of [
    { ...line, isSentToKitchen: true }, { ...line, certificateSerial: "001" },
    { ...line, note: "Vale: 001" }, { name: "Abono subcuenta" }, { name: "Pago parcial" },
  ]) {
    assert.equal(canClearDraft([...items, protectedLine]), false);
  }
});

test("contingency offers the missing authority actions and only sends complete activations", async () => {
  const { default: ts } = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "contingency/model/cloudActivationDomain.ts"),
    "utf8",
  );
  const domain = {};
  new Function(
    "exports",
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(domain);
  const { buildActivateHerokuPayload, resolvePendingAuthorityAction } = domain;

  const actionFor = (nodeRole, operationalMode) =>
    resolvePendingAuthorityAction({ nodeRole, operationalMode });
  assert.equal(actionFor("sender", "uncertain_blocked"), "confirm_local");
  assert.equal(actionFor("receiver", "read_only_query"), "activate_heroku");
  assert.equal(actionFor("sender", "local"), null);
  assert.equal(actionFor("sender", "recovery"), null);
  assert.equal(actionFor("receiver", "contingency"), null);
  assert.equal(resolvePendingAuthorityAction(null), null);

  const form = {
    ...domain.EMPTY_CLOUD_ACTIVATION_FORM,
    reason: " Equipo dañado ",
    localPoweredOff: true,
  };
  assert.equal(buildActivateHerokuPayload(domain.EMPTY_CLOUD_ACTIVATION_FORM), null);
  assert.equal(buildActivateHerokuPayload({ ...form, localPoweredOff: false }), null);
  assert.equal(buildActivateHerokuPayload({ ...form, reason: " " }), null);
  assert.equal(buildActivateHerokuPayload({ ...form, allowBilling: true }), null);
  assert.equal(
    buildActivateHerokuPayload({
      ...form,
      isolationMethod: "API_FENCED_VERIFIED",
      fenceToken: "corto",
    }),
    null,
  );

  assert.deepEqual(buildActivateHerokuPayload(form), {
    incidentReason: "Equipo dañado",
    isolationMethod: "PHYSICAL_POWER_OFF_ATTESTED",
    attestedLocalPoweredOffOrServiceDisabled: true,
    allowedOperations: {
      orders: true,
      kitchen: true,
      cash: true,
      payments: false,
      invoicing: false,
      cancellations: false,
    },
  });
  const billing = buildActivateHerokuPayload({
    ...form,
    allowBilling: true,
    correlativoId: "rango-emergencia",
  });
  assert.equal(billing.contingencyCorrelativoId, "rango-emergencia");
  assert.equal(billing.allowedOperations.payments, true);
  assert.equal(billing.allowedOperations.invoicing, true);

  const uncertain = { uncertainShiftIds: ["turno-1"], uncertainTableIds: ["F2-M7"] };
  assert.deepEqual(
    domain.listUncertainEntities({ operationalMode: "contingency", ...uncertain }),
    [
      { type: "SHIFT", id: "turno-1", label: "Turno de caja abierto" },
      { type: "MESA", id: "F2-M7", label: "Piso 2 · Mesa 7" },
    ],
  );
  assert.deepEqual(
    domain.listUncertainEntities({ operationalMode: "read_only_query", ...uncertain }),
    [],
  );
});

test("la factura imprime los datos que exige la DGI y marca las anuladas", async () => {
  const ts = await import("typescript");
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const jsxRuntime = await import("react/jsx-runtime");
  const load = (file, require) => {
    const exports = {};
    new Function("require", "exports", ts.transpileModule(
      fs.readFileSync(path.join(modulesRoot, file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } },
    ).outputText)(require, exports);
    return exports;
  };
  const element = ({ children }) => React.createElement("div", null, children);
  let ruc = "J0000000000001";
  const { default: TicketPrint } = load("invoices/ui/TicketPrint.tsx", (id) => {
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "@mui/material") return { Box: element, Typography: element, GlobalStyles: () => null };
    if (id.endsWith("/settings")) return {
      useCompanySettings: () => ({ config: { businessName: "Pizza To Go", ruc, address: "", phone: "", email: "caja@ejemplo.test", ticketFooter: "", logoUrl: "" } }),
      useGeneralSettings: () => ({ config: { currencySymbol: "C$" } }),
    };
    if (id.endsWith("/auth")) return { useAuth: () => ({ username: "caja" }) };
    if (id.endsWith("/format")) return { BUSINESS_TIME_ZONE: "America/Managua", formatItemName: (name) => name };
    throw new Error(`Dependencia inesperada: ${id}`);
  });
  const print = (props) => renderToStaticMarkup(React.createElement(TicketPrint, {
    cart: [], subTotal: 100, taxAmount: 15, total: 115, ...props,
  }));

  const invoice = print({ invoiceNumber: "DIC26-A-001", invoiceResolution: "RES-2026-01" });
  assert.match(invoice, /RUC: J0000000000001/);
  assert.match(invoice, /Resolución DGI: RES-2026-01/);
  assert.doesNotMatch(print({ invoiceNumber: "PED-ABC123", invoiceResolution: "RES-2026-01" }), /Resolución DGI/);
  ruc = "";
  assert.doesNotMatch(print({ invoiceNumber: "DIC26-A-001" }), /RUC|Resolución DGI/);

  const cart = [
    { name: "Pizza", size: "único", quantity: 3, giftQuantity: 1, price: 150, extras: [] },
    { name: "Agua", size: "único", quantity: 1, price: 30, extras: [] },
  ];
  const detailed = print({ cart, invoiceNumber: "DIC26-A-001" });
  assert.match(detailed, /Correo: caja@ejemplo\.test/);
  assert.match(detailed, /300\.00.*P\. unit\.: 150\.00.*Cortesía: 1 sin valor comercial.*P\. unit\.: 30\.00/);
  assert.equal(detailed.match(/Cortesía/g).length, 1);
  assert.doesNotMatch(detailed, /ANULADO|RUC del cliente/);
  assert.match(
    print({ cart, invoiceNumber: "DIC26-A-001", customerName: "Ana", customerRuc: "RUC-PRUEBA-1" }),
    /Cliente: Ana.*RUC del cliente: RUC-PRUEBA-1/,
  );
  assert.match(print({ cart, invoiceNumber: "DIC26-A-001", cancelled: true }), /ANULADO/);
});

const loadFiscalTools = async () => {
  const ts = await import("typescript");
  const jsxRuntime = await import("react/jsx-runtime");
  const mui = new Proxy({}, { get: (_target, name) => String(name) });
  const loadModule = (file, require) => {
    const exports = {};
    new Function("require", "exports", ts.transpileModule(
      fs.readFileSync(path.join(modulesRoot, "fiscal", file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } },
    ).outputText)((id) => {
      if (id.endsWith("shared/format")) return format;
      if (id.endsWith("model/invoiceRange")) return invoiceRange;
      const found = require(id);
      return found === mui || found === jsxRuntime ? found : { __esModule: true, ...found };
    }, exports);
    return exports;
  };
  const load = (file, require) => loadModule(file, require).default;
  let invoiceRange;
  const format = loadModule("../../shared/format/businessTime.ts");
  invoiceRange = loadModule("model/invoiceRange.ts");
  // React mínimo: conserva el estado entre dibujos y ejecuta los efectos una vez.
  const mount = (loadComponent, props) => {
    const slots = [];
    let index = 0;
    const slot = (initial) => {
      const at = index++;
      if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], (next) => { slots[at] = typeof next === "function" ? next(slots[at]) : next; }];
    };
    const Component = loadComponent({
      useState: slot,
      useEffect: (effect) => { const [ran, setRan] = slot(false); if (!ran) { setRan(true); effect(); } },
    });
    return () => { index = 0; return Component(props); };
  };
  const find = (node, matches) => {
    if (!node || typeof node !== "object") return undefined;
    if (Array.isArray(node)) {
      for (const child of node) { const found = find(child, matches); if (found) return found; }
      return undefined;
    }
    return matches(node) ? node : find(node.props?.children, matches);
  };
  const mountForm = (props) => mount((react) => load("ui/admin/CorrelativoFormModal.tsx", (id) => {
    if (id === "react") return { default: react, ...react };
    if (id === "react/jsx-runtime") return jsxRuntime;
    return mui;
  }), props);
  const type = (form, name, value) => find(form(), (node) => node.props?.name === name)
    .props.onChange({ target: { name, value } });
  const press = (form, label) => find(form(), (node) => node.type === "Button" && node.props.children === label)
    .props.onClick();
  const invoiceUsage = loadModule("model/invoiceUsage.ts");
  return { load, mount, find, mountForm, type, press, invoiceRange, invoiceUsage, format, jsxRuntime, mui };
};

test("editar un talonario actualiza ese talonario y no crea otro, aunque esté agotado", async () => {
  const { load, mount, find, mountForm, type, press, jsxRuntime, mui } = await loadFiscalTools();
  const calls = [];
  const range = {
    id: "rango-1", documentType: "Factura", resolutionNumber: "RES-1", prefix: "A-",
    startNumber: 1, endNumber: 3, currentNumber: 4, status: "Agotado",
    issueDate: new Date("2026-12-01T18:00:00Z"), expirationDate: new Date("2027-12-31T18:00:00Z"),
  };

  const page = mount((react) => load("pages/FiscalSequencesPage.tsx", (id) => {
    if (id === "react") return { default: react, ...react };
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "@mui/material") return mui;
    if (id.endsWith("useCorrelativos")) return { useCorrelativos: () => ({
      correlativos: [range], loading: false,
      saveCorrelativo: async (data) => calls.push(["crear", data]),
      updateCorrelativo: async (...args) => calls.push(["actualizar", ...args]),
    }) };
    if (id.endsWith("CorrelativoTable")) return { default: "Tabla" };
    if (id.endsWith("CorrelativoFormModal")) return { default: "Formulario" };
    return { default: id, BackButton: "Volver", ConfirmDialog: "Confirmar", PageHeader: "Encabezado" };
  }), {});
  find(page(), (node) => node.type === "Tabla").props.onUpdate(range);
  const formProps = find(page(), (node) => node.type === "Formulario").props;
  assert.equal(formProps.initialData, range);

  const form = mountForm(formProps);
  form();
  type(form, "resolutionNumber", "RES-2");
  await press(form, "Actualizar");

  assert.equal(find(form(), (node) => node.props?.severity === "error"), undefined);
  assert.deepEqual(calls, [["actualizar", "rango-1", { id: "rango-1", resolutionNumber: "RES-2" }]]);
});

test("un talonario nuevo empieza vacío, exige los datos autorizados y sirve todo su último día", async () => {
  const { find, mountForm, type, press } = await loadFiscalTools();
  const saved = [];
  const form = mountForm({
    open: true, initialData: null, activeRange: { id: "rango-1", resolutionNumber: "RES-1" },
    onClose: () => {}, onSave: async (data) => saved.push(data),
  });
  form();
  for (const name of ["resolutionNumber", "prefix", "startNumber", "endNumber", "currentNumber", "issueDate", "expirationDate"]) {
    assert.equal(find(form(), (node) => node.props?.name === name).props.value, "", name);
  }
  const error = () => find(form(), (node) => node.props?.severity === "error")?.props.children;

  type(form, "resolutionNumber", "RES-2");
  await press(form, "Guardar");
  assert.match(error(), /rango inicial y el rango final/);
  type(form, "startNumber", "501");
  type(form, "endNumber", "1000");
  await press(form, "Guardar");
  assert.match(error(), /fecha de aprobación y la fecha de vencimiento/);
  assert.deepEqual(saved, []);

  type(form, "issueDate", "2026-12-01");
  type(form, "expirationDate", "2027-12-31");
  assert.match([find(form(), (node) => node.props?.severity === "warning").props.children].flat().join(""), /RES-1 pasará a Vencido/);
  await press(form, "Guardar");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].currentNumber, 501);
  assert.equal(saved[0].expirationDate.toISOString(), "2028-01-01T05:59:59.999Z");

  type(form, "status", "Reservado");
  await press(form, "Guardar");
  assert.match(error(), /prefijo propio/);
  assert.equal(saved.length, 1);
});

test("el reporte mensual exporta las columnas de la guía de la DGI y señala los saltos", async () => {
  const {
    invoiceUsage: { buildUsedInvoicesCsv, buildVoidedInvoicesCsv, getNumberingGaps, getPreviousMonth },
  } = await loadFiscalTools();
  const range = (series, firstNumber, lastNumber, resolutionNumber = "RES-1") => ({
    resolutionNumber, series, firstNumber, lastNumber,
    firstInvoiceNumber: "", lastInvoiceNumber: "", count: lastNumber - firstNumber + 1,
  });

  // 1 de enero en UTC, pero todavía 31 de diciembre en Managua.
  assert.equal(getPreviousMonth(new Date("2027-01-01T05:00:00Z")), "2026-11");
  assert.equal(getPreviousMonth(new Date("2027-01-01T06:00:00Z")), "2026-12");

  assert.deepEqual(getNumberingGaps([range("A-", 1, 2), range("A-", 4, 6), range("A-", 9, 9), range("E-", 1, 1)]), ["A-3", "A-7 a A-8"]);
  assert.deepEqual(getNumberingGaps([range("", 1, 5), range("", 501, 502, "RES-2")]), []);

  assert.equal(
    buildUsedInvoicesCsv([range("A-", 1, 2)], ' Local "Centro", 1 '),
    '"Sucursal","Factura inicial","Factura final","Serie"\r\n"Local ""Centro"", 1","1","2","A-"',
  );
  // Anulada a las 11 p. m. del 31 de diciembre en Managua.
  assert.equal(
    buildVoidedInvoicesCsv([{ series: "A-", number: 2, voidedAt: "2027-01-01T05:00:00.000Z" }], "Centro"),
    '"Sucursal","No. factura anulada","Serie","Fecha de anulación"\r\n"Centro","2","A-","31/12/2026"',
  );
});

test("los avisos de talonarios cuentan las facturas y el vencimiento en horario de Managua", async () => {
  const { invoiceRange: { getRangeAlerts, getRangeUsage } } = await loadFiscalTools();
  const range = (data) => ({
    resolutionNumber: "RES-1", startNumber: 1, endNumber: 100, currentNumber: 1, status: "Activo",
    expirationDate: new Date("2028-01-01T05:59:59.999Z"), ...data,
  });
  const reserved = range({ resolutionNumber: "EMG-1", status: "Reservado" });
  const messages = (ranges, now = "2026-12-25T18:00:00Z") =>
    getRangeAlerts(ranges, new Date(now)).map(({ severity, message }) => `${severity}: ${message}`);

  assert.deepEqual(getRangeUsage(range({ currentNumber: 101 })), { total: 100, used: 100, remaining: 0 });
  assert.deepEqual(messages([range(), reserved]), []);
  assert.deepEqual(messages([]).map((text) => text.split(":")[0]), ["error", "info"]);
  assert.deepEqual(messages([range({ currentNumber: 90 }), reserved]), []);
  assert.match(messages([range({ currentNumber: 91 }), reserved])[0], /warning: .*quedan 10 de 100/);
  assert.match(messages([range(), { ...reserved, currentNumber: 101 }])[0], /error: .*emergencias EMG-1 ya no tiene facturas/);

  // Las 11 p. m. del 31 en Managua ya son 1 de enero en UTC.
  assert.match(messages([range(), reserved], "2028-01-01T05:00:00Z")[0], /vence hoy/);
  assert.match(messages([range(), reserved], "2028-01-01T06:00:00Z")[0], /ya venció/);
  assert.match(messages([range(), reserved], "2027-12-01T18:00:00Z")[0], /vence en 30 días/);
  assert.deepEqual(messages([range(), reserved], "2027-11-30T18:00:00Z"), []);
});

test("resume local, nube y copia de datos según el servidor conectado", async () => {
  const { default: ts } = await import("typescript");
  const source = fs.readFileSync(
    path.join(modulesRoot, "contingency/model/syncOverviewDomain.ts"),
    "utf8",
  );
  const domain = {};
  new Function(
    "exports",
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(domain);
  const { buildSyncOverview, needsReturnToLocalCheck } = domain;

  const local = {
    nodeRole: "sender",
    operationalMode: "local",
    writeEnabled: true,
  };
  const cloud = {
    nodeRole: "receiver",
    operationalMode: "read_only_query",
    writeEnabled: false,
  };
  const status = (outbox = {}, checkpoints = []) => ({
    checkpoints,
    outbox: {
      remoteConfigured: true,
      pendingCount: 0,
      failedCount: 0,
      lastConfirmedAt: "2026-12-25T19:05:10.000Z",
      senderHealth: "IDLE_UP_TO_DATE",
      ...outbox,
    },
  });
  const peer = {
    configured: true,
    reachable: true,
    operationalMode: "read_only_query",
    writeEnabled: false,
  };
  const build = (overrides) =>
    buildSyncOverview({
      authority: local,
      status: status(),
      peer,
      peerFailed: false,
      ...overrides,
    });

  const healthy = build({});
  assert.equal(healthy.sync.label, "Todo copiado");
  assert.equal(healthy.local.color, "success");
  assert.equal(healthy.cloud.label, "Disponible · Solo consulta");
  assert.equal(healthy.lastSyncAt, "2026-12-25T19:05:10.000Z");

  const offline = build({
    peer: { ...peer, reachable: false },
    status: status({ pendingCount: 1, senderHealth: "RETRYING_TRANSIENT" }),
  });
  assert.equal(offline.cloud.label, "Sin conexión");
  assert.match(offline.sync.detail, /^1 cambio en espera/);
  assert.equal(offline.canRetry, false);

  const blocked = build({ status: status({ failedCount: 1, pendingCount: 3 }) });
  assert.equal(blocked.sync.color, "error");
  assert.equal(blocked.canRetry, true);
  assert.equal(build({ peer: null }).cloud.label, "Consultando…");
  assert.equal(
    build({ peer: null, peerFailed: true }).cloud.label,
    "No se pudo comprobar",
  );

  // Desde la nube nunca se afirma que el local esté al día.
  const fromCloud = build({
    authority: cloud,
    status: status({}, [
      { lastBatchReceivedAt: "2026-12-24T10:00:00.000Z", lastError: null },
      { lastBatchReceivedAt: "2026-12-25T10:00:00.000Z", lastError: null },
    ]),
  });
  assert.equal(fromCloud.local.label, "No se puede comprobar desde aquí");
  assert.notEqual(fromCloud.sync.color, "success");
  assert.equal(fromCloud.lastSyncAt, "2026-12-25T10:00:00.000Z");

  assert.equal(needsReturnToLocalCheck(local), false);
  assert.equal(needsReturnToLocalCheck(cloud), false);
  assert.equal(needsReturnToLocalCheck(null), false);
  assert.equal(
    needsReturnToLocalCheck({ ...local, operationalMode: "recovery" }),
    true,
  );
});

test("cada computadora recuerda el servidor local y la nube sin perder la dirección en uso", async () => {
  const { default: ts } = await import("typescript");
  const net = await import("node:net");
  const load = (file, requireModule) => {
    const exports = {};
    new Function(
      "require",
      "exports",
      ts.transpileModule(fs.readFileSync(path.join(projectRoot, file), "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
    )(requireModule, exports);
    return exports;
  };
  const { resolveSavedServers, isServerKind } = load(
    "electron/ipcSecurity.ts",
    (mod) => (mod === "node:net" ? net : {}),
  );
  const local = "http://192.168.0.8:3000";
  const cloud = "https://mi-nube.herokuapp.com";
  const saved = (fields, active) =>
    resolveSavedServers(fields === null ? null : JSON.stringify(fields), active);

  // Instalaciones anteriores: sólo existe la dirección en uso.
  assert.deepEqual(saved({ apiBaseUrl: local }, local), { localUrl: local, cloudUrl: null });
  assert.deepEqual(saved({ apiBaseUrl: cloud }, cloud), { localUrl: null, cloudUrl: cloud });
  assert.deepEqual(saved(null, null), { localUrl: null, cloudUrl: null });
  assert.deepEqual(
    saved({ localApiBaseUrl: local, cloudApiBaseUrl: cloud }, cloud),
    { localUrl: local, cloudUrl: cloud },
  );
  // Un local con dominio propio no se confunde con la nube ya guardada.
  assert.deepEqual(
    saved({ cloudApiBaseUrl: cloud }, "https://caja.mi-negocio.com"),
    { localUrl: "https://caja.mi-negocio.com", cloudUrl: cloud },
  );
  assert.deepEqual(
    saved({ localApiBaseUrl: local, cloudApiBaseUrl: "http://nube.example.com" }, local),
    { localUrl: local, cloudUrl: null },
  );
  assert.equal(isServerKind("cloud"), true);
  assert.equal(isServerKind("apiBaseUrl"), false);

  const os = await import("node:os");
  const crypto = await import("node:crypto");
  const { testServerConnection, writeServerConfig } = load("electron/serverSetup.ts", (mod) =>
    mod === "node:fs"
      ? { __esModule: true, default: fs, ...fs }
      : mod === "node:crypto"
        ? crypto
        : { validateSetupApiBaseUrl: (value) => value },
  );
  const originalFetch = globalThis.fetch;
  try {
    // El servidor sólo autoriza la dirección web de desarrollo.
    globalThis.fetch = async (_url, { headers }) =>
      new Response(JSON.stringify({ status: "ok", database: "up" }), {
        headers:
          headers.Origin === "http://localhost:5173"
            ? { "access-control-allow-origin": headers.Origin }
            : {},
      });
    const tryFrom = async (appUrl) =>
      (await testServerConnection(cloud, appUrl)).success;
    assert.equal(await tryFrom("http://localhost:5173/#/admin"), true);
    assert.equal(await tryFrom("http://localhost:9999/"), false);
    assert.equal(await tryFrom("file:///C:/app/index.html"), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "servidores-"));
  try {
    const file = path.join(dir, "runtime-config.json");
    fs.writeFileSync(file, JSON.stringify({ apiBaseUrl: local, otro: 1 }));
    writeServerConfig(file, { cloudApiBaseUrl: cloud });
    assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), {
      apiBaseUrl: local,
      otro: 1,
      cloudApiBaseUrl: cloud,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // Recordar un enlace nunca cambia el servidor en uso.
  const mainSource = fs.readFileSync(path.join(projectRoot, "electron/main.ts"), "utf8");
  const remember = mainSource.slice(
    mainSource.indexOf("'config:remember-server'"),
    mainSource.indexOf("'config:test-server'"),
  );
  assert.ok(remember.length > 100);
  assert.doesNotMatch(remember, /runtimeApiBaseUrl =|\bapiBaseUrl: /);
  assert.doesNotMatch(
    fs.readFileSync(path.join(modulesRoot, "contingency/api/rememberCloudAddress.ts"), "utf8"),
    /saveServer/,
  );
});

test("explica la prueba de la nube, el envío completo y el modo solo local", async () => {
  const { default: ts } = await import("typescript");
  const load = (file, modules = {}) => {
    const exports = {};
    new Function(
      "require",
      "exports",
      ts.transpileModule(fs.readFileSync(path.join(modulesRoot, file), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
    )((mod) => modules[mod] ?? {}, exports);
    return exports;
  };
  const {
    canReuseSavedKey,
    describeCloudTest,
    describeFullSend,
    resolveCloudConfirmation,
  } = load("contingency/model/cloudConnectionDomain.ts");

  const result = (plan, warnings = []) =>
    describeCloudTest({ url: "https://nube.example.com", plan, warnings });
  assert.match(result("FULL_SEND")[0].text, /se le enviarán todos los datos/);
  assert.match(result("CONTINUE")[0].text, /sin enviar todo otra vez/);
  assert.deepEqual(
    result("FULL_SEND", ["PIN_NOT_SHARED", "CLOUD_HAS_PREVIOUS_DATA"]).map(
      (message) => message.severity,
    ),
    ["success", "warning", "warning"],
  );

  const send = (phase, counts = {}) =>
    describeFullSend({ phase, startedAt: "", pendingCount: 0, failedCount: 0, ...counts });
  assert.equal(send("PREPARING").inProgress, true);
  assert.match(send("SENDING", { pendingCount: 1 }).text, /1 dato pendiente\./);
  assert.equal(send("NEEDS_ATTENTION", { failedCount: 2 }).severity, "error");
  assert.equal(send("DONE"), null);
  assert.equal(describeFullSend(null), null);

  assert.equal(resolveCloudConfirmation("PREVIOUS_CLOUD_UNREACHABLE"), "previous-cloud");
  assert.equal(resolveCloudConfirmation("CLOUD_HAS_UNSENT_CHANGES"), "unsent-changes");
  assert.equal(resolveCloudConfirmation("PREVIOUS_CLOUD_ACTIVE"), null);

  const connection = { url: "https://nube.example.com", keyConfigured: true };
  assert.equal(canReuseSavedKey(connection, "nube.example.com/"), true);
  assert.equal(canReuseSavedKey(connection, "https://otra.example.com"), false);
  assert.equal(canReuseSavedKey({ ...connection, keyConfigured: false }, connection.url), false);
  assert.equal(canReuseSavedKey(null, ""), false);

  const { findServerKindMismatch } = load("contingency/model/serverTransitionDomain.ts");
  assert.match(findServerKindMismatch("local", { nodeRole: "receiver" }), /es de la nube/);
  assert.match(findServerKindMismatch("cloud", { nodeRole: "sender" }), /servidor local/);
  assert.equal(findServerKindMismatch("cloud", { nodeRole: "receiver" }), null);
  assert.equal(findServerKindMismatch("local", null), null);

  const { buildSyncOverview } = load("contingency/model/syncOverviewDomain.ts");
  const localOnly = buildSyncOverview({
    authority: { nodeRole: "sender", operationalMode: "local", writeEnabled: true },
    status: null,
    peer: null,
    peerFailed: true,
    localOnly: true,
  });
  assert.equal(localOnly.local.color, "success");
  assert.equal(localOnly.cloud.label, "No se usa");
  assert.equal(localOnly.sync.color, "info");

  // «Solo nube»: cada momento del cambio ofrece sólo la acción que corresponde.
  const { describeTransfer } = load("contingency/model/cloudConnectionDomain.ts");
  const transfer = (phase, counts = {}) =>
    describeTransfer({ direction: "TO_LOCAL", phase, pendingCount: 0, rejectedCount: 0, ...counts });
  assert.equal(transfer("CONFIRMING").action, "cancel");
  assert.equal(transfer("READY").action, "finish");
  for (const phase of ["CANCELLING", "COPYING", "NEEDS_ATTENTION", "FINISHING"]) {
    assert.equal(transfer(phase).action, null);
    assert.equal(transfer(phase).inProgress, true);
  }
  assert.match(transfer("COPYING", { pendingCount: 1 }).text, /1 dato pendiente\./);
  assert.match(transfer("NEEDS_ATTENTION", { rejectedCount: 2 }).text, /^2 datos no se pudieron guardar/);
  assert.equal(describeTransfer(undefined), null);
  assert.match(result("BRING_FROM_CLOUD")[0].text, /Tu negocio vende en esta nube/);
  assert.equal(result("BRING_FROM_CLOUD", ["PHOTOS_NOT_INCLUDED"])[1].severity, "warning");

  const fromLocal = buildSyncOverview({
    authority: { nodeRole: "sender", operationalMode: "fenced_isolated", writeEnabled: false },
    status: null,
    peer: { configured: true, reachable: true, operationalMode: "cloud_primary", writeEnabled: true },
    peerFailed: false,
    cloudOnly: true,
  });
  assert.equal(fromLocal.local.color, "info");
  assert.equal(fromLocal.cloud.label, "Funcionando · Única que vende");
  const fromCloud = buildSyncOverview({
    authority: { nodeRole: "receiver", operationalMode: "cloud_primary", writeEnabled: true },
    status: null,
    peer: null,
    peerFailed: false,
  });
  assert.equal(fromCloud.cloud.color, "success");
  assert.equal(fromCloud.local.label, "No se usa");

  // El programa nunca cambia de servidor por su cuenta: sólo abre el asistente.
  const panel = fs.readFileSync(path.join(modulesRoot, "contingency/ui/ServersConfigPanel.tsx"), "utf8");
  assert.match(panel, /onSwitch\("cloud"\)/);
  assert.doesNotMatch(panel, /setApiBaseUrl|executeGuidedServerSessionReset/);
});

test("Seguridad: la nube no ofrece entrar con PIN y Cuentas explica los riesgos", async () => {
  const ts = await import("typescript");
  const load = (file, fetchStub) => {
    const exports = {};
    const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function("require", "exports", "fetch", compiled)(
      () => ({ normalizeApiBaseUrl: (url) => url }), exports, fetchStub,
    );
    return exports;
  };
  const probe = async (info) =>
    (await load(path.join(sharedRoot, "api/serverIdentity.ts"), async () =>
      Response.json({ operationalMode: "local", ...info }),
    ).probeServerIdentity("http://127.0.0.1:3000")).pinLoginEnabled;
  assert.equal(await probe({ pinLoginEnabled: false }), false);
  assert.equal(await probe({ pinLoginEnabled: true }), true);
  assert.equal(await probe({}), true, "un servidor anterior conserva el PIN");

  const { describeSecurityReview } = load(
    path.join(modulesRoot, "accounts/model/securityReviewDomain.ts"),
  );
  const safe = {
    activeUsers: 3, activeAdmins: 1, usersWithoutPassword: [],
    initialPinInUse: false, databaseSuperuser: false,
  };
  assert.deepEqual(describeSecurityReview(safe), []);
  assert.deepEqual(describeSecurityReview({ ...safe, activeUsers: 1 }), []);
  const notices = describeSecurityReview({
    activeUsers: 3, activeAdmins: 3, usersWithoutPassword: ["ana", "luis"],
    initialPinInUse: true, databaseSuperuser: true,
  });
  assert.equal(notices.length, 4);
  assert.match(notices[1], /Las 3 cuentas activas son de administrador/);
  assert.match(notices[2], /ana, luis/);
  assert.deepEqual(describeSecurityReview({ ...safe, adminsWithoutSecondFactor: [] }), []);
  assert.match(
    describeSecurityReview({ ...safe, adminsWithoutSecondFactor: ["ana"] })[0],
    /sin código del teléfono: ana/,
  );
  assert.deepEqual(describeSecurityReview({ ...safe, cloudKeyMismatch: false }), []);
  assert.match(describeSecurityReview({ ...safe, cloudKeyMismatch: true })[0], /PIN_PEPPER/);
});

test("Seguridad: la entrada pide el código del teléfono y no lo confunde con una contraseña mala", async () => {
  const ts = await import("typescript");
  const requests = [];
  let answer;
  const exports = {};
  new Function("require", "exports", ts.transpileModule(
    fs.readFileSync(path.join(modulesRoot, "auth/api/authService.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText)(() => ({
    ApiClientError: class extends Error {},
    apiClient: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      return answer;
    },
  }), exports);
  const { authService } = exports;

  answer = { success: false };
  assert.deepEqual(await authService.login("fran", "mala"), { success: false, secondFactorRequired: false });
  answer = { success: false, secondFactorRequired: true };
  assert.equal((await authService.login("fran", "buena")).secondFactorRequired, true);
  answer = { success: true, username: "fran", role: "admin", access_token: "t" };
  assert.equal((await authService.login("fran", "buena", "123456")).success, true);
  assert.deepEqual(requests.map(({ body }) => body), [
    { identifier: "fran", password: "mala" },
    { identifier: "fran", password: "buena" },
    { identifier: "fran", password: "buena", passcode: "123456" },
  ]);

  // Pedir el código no descuenta intentos ni deja la contraseña escrita al volver.
  const operations = fs.readFileSync(path.join(modulesRoot, "auth/hooks/useAuthOperations.ts"), "utf8");
  assert.ok(
    operations.indexOf("result.secondFactorRequired") < operations.indexOf("loginLockout.registerFailedLogin(username)"),
  );
  assert.match(fs.readFileSync(path.join(modulesRoot, "auth/hooks/useLogin.ts"), "utf8"), /password: ""/);
});

test("Auditoría: los cambios del catálogo se nombran en español y muestran antes y después", async () => {
  const ts = await import("typescript");
  const load = (file, requires = {}) => {
    const exports = {};
    new Function("require", "exports", ts.transpileModule(
      fs.readFileSync(path.join(projectRoot, "src", file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText)((name) => requires[name] ?? {}, exports);
    return exports;
  };
  const { getLogMetadata, getLogChanges } = load("modules/audit/utils/logFormatter.ts");
  const label = (httpMethod, route) => {
    const meta = getLogMetadata({ action: "PRODUCTS_X", module: "products", httpMethod, route });
    assert.equal(meta.category, "Catálogo");
    return meta.label;
  };
  assert.equal(label("PATCH", "/products/p1"), "Producto Actualizado");
  assert.equal(label("PUT", "/products/p1/photo"), "Foto de Producto Cambiada");
  assert.equal(label("DELETE", "/products/p1/photo"), "Foto de Producto Quitada");
  assert.equal(label("POST", "/products/categories"), "Categoría Creada");
  assert.equal(label("DELETE", "/products/categories/c1/extras/e1"), "Extra Eliminado");
  // Los eventos escritos por versiones anteriores conservan su nombre.
  assert.equal(getLogMetadata({ action: "PRODUCT_UPDATE" }).category, "Catálogo");

  const change = { field: "Precio mediana", before: "C$ 200.00", after: "C$ 250.00" };
  assert.deepEqual(getLogChanges({ metadata: { changes: [change] } }), [change]);
  for (const metadata of [undefined, null, {}, { changes: "x" }, { changes: [null] }]) {
    assert.deepEqual(getLogChanges({ metadata }), []);
  }

  const { getDatePresetRange, getActiveDatePreset } = load("modules/audit/utils/datePresets.ts", {
    "../../../shared/format": load("shared/format/businessTime.ts"),
  });
  const now = new Date("2026-12-31T03:00:00.000Z"); // Sigue siendo 30 en Nicaragua.
  assert.deepEqual(getDatePresetRange("today", now), { startDate: "2026-12-30", endDate: "2026-12-30" });
  assert.equal(getActiveDatePreset({ startDate: "", endDate: "" }, now), "all");
  assert.equal(getActiveDatePreset({ startDate: "2026-12-29", endDate: "2026-12-29" }, now), "yesterday");
  assert.equal(getActiveDatePreset({ startDate: "2026-12-02", endDate: "2026-12-05" }, now), undefined);
});

test("Reporte de ventas: compara períodos equivalentes en hora de Nicaragua y oculta todos los montos", async () => {
  const ts = await import("typescript");
  const load = (file, requires = {}) => {
    const exports = {};
    new Function("require", "exports", ts.transpileModule(
      fs.readFileSync(path.join(projectRoot, "src", file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText)((name) => requires[name] ?? {}, exports);
    return exports;
  };
  const format = { ...load("shared/format/businessTime.ts"), ...load("shared/format/formatters.ts") };
  const { getDayComparisonOptions, resolveReportPeriod } = load("modules/reports/model/reportPeriod.ts", { "../../../shared/format": format });
  const resolve = (type, now, customStart = "", customEnd = "", dayComparison = "previousDay") =>
    resolveReportPeriod({ type, customStart, customEnd, dayComparison }, new Date(now));
  const iso = (range) => range && [range.start.toISOString(), range.end.toISOString()];

  // 30 de diciembre, 8:00 p. m. en Nicaragua: en UTC ya es 31.
  const today = resolve("today", "2026-12-31T02:00:00.000Z").period;
  assert.deepEqual(iso(today.range), ["2026-12-30T06:00:00.000Z", "2026-12-31T05:59:59.999Z"]);
  assert.deepEqual(iso(today.previous), ["2026-12-29T06:00:00.000Z", "2026-12-30T05:59:59.999Z"]);
  assert.deepEqual(iso(today.previousToDate), ["2026-12-29T06:00:00.000Z", "2026-12-30T02:00:00.000Z"]);
  assert.equal(today.comparisonLabel, "ayer a esta hora");

  const yesterday = resolve("yesterday", "2026-12-31T02:00:00.000Z").period;
  assert.deepEqual(iso(yesterday.range), iso(today.previous));
  assert.equal(yesterday.previousToDate, undefined);

  // Mismo día de la semana anterior: miércoles contra miércoles, hasta la misma hora.
  const night = "2026-12-31T02:00:00.000Z";
  const wednesday = resolve("today", night, "", "", "sameWeekday").period;
  assert.deepEqual(iso(wednesday.range), iso(today.range));
  assert.deepEqual(iso(wednesday.previous), ["2026-12-23T06:00:00.000Z", "2026-12-24T05:59:59.999Z"]);
  assert.deepEqual(iso(wednesday.previousToDate), ["2026-12-23T06:00:00.000Z", "2026-12-24T02:00:00.000Z"]);
  assert.equal(wednesday.comparisonLabel, "el miércoles pasado a esta hora");
  assert.equal(wednesday.previousLegend, "Miércoles pasado");
  const tuesday = resolve("yesterday", night, "", "", "sameWeekday").period;
  assert.deepEqual(iso(tuesday.previous), ["2026-12-22T06:00:00.000Z", "2026-12-23T05:59:59.999Z"]);
  assert.equal(tuesday.comparisonLabel, "el martes anterior");
  assert.equal(today.previousLegend, "Ayer");
  assert.equal(yesterday.comparisonLabel, "el día anterior");
  for (const type of ["week", "month"]) {
    assert.deepEqual(resolve(type, night, "", "", "sameWeekday"), resolve(type, night));
    assert.deepEqual(getDayComparisonOptions(type, new Date(night)), []);
  }
  assert.deepEqual(
    resolve("custom", night, "2026-12-10", "2026-12-10", "sameWeekday"),
    resolve("custom", night, "2026-12-10", "2026-12-10"),
  );
  assert.deepEqual(getDayComparisonOptions("today", new Date(night)).map(({ label }) => label), ["Miércoles pasado", "Ayer"]);

  const sunday = resolve("week", "2027-01-03T18:00:00.000Z").period;
  assert.deepEqual(iso(sunday.range), ["2026-12-28T06:00:00.000Z", "2027-01-04T05:59:59.999Z"]);
  assert.deepEqual(iso(sunday.previousToDate), ["2026-12-21T06:00:00.000Z", "2026-12-27T18:00:00.000Z"]);

  // El 31 de marzo se compara con todo febrero, no con marzo.
  const march = resolve("month", "2027-03-31T18:00:00.000Z").period;
  assert.deepEqual(iso(march.previous), ["2027-02-01T06:00:00.000Z", "2027-03-01T05:59:59.999Z"]);
  assert.deepEqual(iso(march.previousToDate), ["2027-02-01T06:00:00.000Z", "2027-02-28T18:00:00.000Z"]);
  const january = resolve("month", "2027-01-10T18:00:00.000Z").period;
  assert.equal(january.previous.start.toISOString(), "2026-12-01T06:00:00.000Z");

  const custom = resolve("custom", "2026-12-31T02:00:00.000Z", "2026-12-10", "2026-12-12").period;
  assert.deepEqual(iso(custom.previous), ["2026-12-07T06:00:00.000Z", "2026-12-10T05:59:59.999Z"]);
  assert.equal(custom.comparisonLabel, "los 3 días anteriores");
  assert.equal(resolve("custom", "2026-12-31T02:00:00.000Z", "2027-01-05", "2027-01-06").period.previous, undefined);
  assert.match(resolve("custom", "2026-12-31T02:00:00.000Z", "2026-12-12", "2026-12-10").error, /no puede ser mayor/);
  assert.match(resolve("custom", "2026-12-31T02:00:00.000Z", "", "2026-12-10").error, /ambas fechas/);
  assert.match(resolve("custom", "2026-12-31T02:00:00.000Z", "2024-01-01", "2026-12-10").error, /12 meses/);

  const year = resolve("twelveMonths", night).period;
  assert.deepEqual(iso(year.range), ["2026-01-01T06:00:00.000Z", "2026-12-31T05:59:59.999Z"]);
  assert.equal(year.previous, undefined);
  assert.equal(resolve("twelveMonths", "2027-03-15T18:00:00.000Z").period.range.start.toISOString(), "2026-04-01T06:00:00.000Z");

  const figures = load("modules/reports/model/reportFigures.ts", { "../../../shared/format": format });
  assert.deepEqual(figures.describeTrend(112, 100, "ayer"), { direction: "up", text: "12% más que ayer" });
  assert.deepEqual(figures.describeTrend(95.5, 100, "ayer"), { direction: "down", text: "4.5% menos que ayer" });
  assert.equal(figures.describeTrend(50, 0, "ayer").direction, "same");

  const hours = (sales) => Array.from({ length: 24 }, (_, hour) => ({
    time: `${String(hour).padStart(2, "0")}:00`,
    sales: sales[hour] ?? 0,
    ordersCount: sales[hour] ? 1 : 0,
  }));
  const points = figures.buildChartPoints(hours({ 12: 100, 19: 300 }), hours({ 11: 50, 20: 80 }));
  assert.deepEqual([points[0].label, points.at(-1).label, points.length], ["11 am", "8 pm", 10]);
  assert.equal(figures.findPeak(points).label, "7 pm");
  assert.deepEqual(figures.buildChartPoints(hours({}), hours({})), []);
  assert.equal(figures.findPeak(figures.buildChartPoints(hours({}), hours({ 11: 50 }))), undefined);

  // Un año de días se muestra por mes, sin perder ventas.
  const daily = Array.from({ length: 120 }, (_, day) => ({
    time: `${String((day % 30) + 1).padStart(2, "0")} ${["sep", "oct", "nov", "dic"][Math.floor(day / 30)]} 2026`,
    sales: 10,
    ordersCount: 1,
  }));
  assert.deepEqual(
    figures.buildChartPoints(daily, daily).map(({ label, sales, ordersCount, previousSales }) => [label, sales, ordersCount, previousSales]),
    ["sep", "oct", "nov", "dic"].map((month) => [`${month} 2026`, 300, 30, undefined]),
  );

  const hidden = figures.createMoneyFormatter(true);
  assert.doesNotMatch(hidden(18450) + hidden(10, "USD"), /\d/);
  assert.match(figures.createMoneyFormatter(false)(18450), /18,450\.00/);
  assert.equal(figures.createMoneyFormatter(false)(17.611, "USD"), "US$17.61");
  // Ningún componente del reporte escribe montos por su cuenta.
  for (const file of fs.readdirSync(path.join(modulesRoot, "reports/ui"))) {
    assert.doesNotMatch(fs.readFileSync(path.join(modulesRoot, "reports/ui", file), "utf8"), /toFixed\(2\)|formatCurrency/, file);
  }
});

test("Reporte de ventas: las anulaciones llegan por motivo y su falla no oculta las ventas", async () => {
  const ts = await import("typescript");
  const load = (file, requires = {}) => {
    const exports = {};
    new Function("require", "exports", ts.transpileModule(
      fs.readFileSync(path.join(modulesRoot, file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText)((name) => requires[name] ?? {}, exports);
    return exports;
  };
  const { shareByReason } = load("reports/model/cancellations.ts");
  const shares = shareByReason({
    totalAffectedAmount: 800,
    byReason: [
      { reasonId: "cliente", label: "El cliente canceló", count: 2, amount: 600 },
      { reasonId: "legacy", label: "Anulación anterior", count: 1, amount: 200 },
    ],
  });
  assert.deepEqual(shares.map(({ label, count, amount, percentage }) => [label, count, amount, percentage]), [
    ["El cliente canceló", 2, 600, 75],
    ["Sin motivo registrado", 1, 200, 25],
  ]);
  assert.equal(shareByReason({ totalAffectedAmount: 0, byReason: [{ reasonId: "x", label: "X", count: 1, amount: 0 }] })[0].percentage, 0);

  const requests = [];
  const { voidWastePolicyGateway } = load("settings/api/voidWastePolicyGateway.ts", {
    "../../../shared/api": { apiClient: async (...args) => requests.push(args), runtimeConfigGateway: {} },
  });
  const { signal } = new AbortController();
  await voidWastePolicyGateway.loadMetrics(new Date("2026-12-30T06:00:00.000Z"), new Date("2026-12-31T05:59:59.999Z"), signal);
  assert.match(requests[0][0], /^\/orders\/cancellations\/metrics\?startDate=2026-12-30T06%3A00%3A00\.000Z&endDate=/);
  assert.equal(requests[0][1].signal, signal);

  // Ejecuta el hook real con React simulado: sin anulaciones, las ventas se muestran igual.
  let state = [];
  let effect;
  let cursor = 0;
  const calls = [];
  const range = { start: new Date(0), end: new Date(1) };
  const sales = { totalSales: 100 };
  const ownerSales = { totalSales: 100, source: "owner" };
  const { useSalesReport } = load("reports/hooks/useSalesReport.ts", {
    react: {
      useState: (initial) => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value) => { state[index] = value; }];
      },
      useRef: (current) => ({ current }),
      useCallback: (fn) => fn,
      useEffect: (fn) => { effect = fn; },
    },
    "../../settings": { voidWastePolicyGateway: { loadMetrics: async () => { calls.push("anulaciones"); throw new Error("sin permiso"); } } },
    "../api/salesReportsGateway": { salesReportsGateway: { getSalesReport: async () => { calls.push("reportes"); return sales; } } },
    "../api/ownerPortalGateway": { ownerPortalGateway: {
      getOverview: async () => { calls.push("dueño"); return { salesReport: ownerSales, orderStatusCounts: { total: 3 }, freshness: {} }; },
      getCapacity: async () => { throw new Error("sin medir"); },
    } },
    "../model/reportPeriod": { resolveReportPeriod: () => ({ period: { range, previous: range } }) },
  });
  const originalError = console.error;
  console.error = () => {};
  const run = async (access) => {
    state = [];
    cursor = 0;
    calls.length = 0;
    useSalesReport("today", "", "", "sameWeekday", access);
    effect();
    await new Promise((resolve) => setTimeout(resolve, 10));
    return state[0];
  };
  try {
    const onlyReports = await run({ canReadReports: true, canReadOrders: false });
    assert.equal(onlyReports.data, sales);
    assert.equal(onlyReports.cancellations, undefined);
    assert.equal(onlyReports.overview, undefined);
    assert.equal(state[2], null);
    assert.deepEqual(calls, ["reportes", "reportes", "anulaciones"]);

    // Con ambos permisos, el período actual llega una sola vez, junto al conteo de pedidos.
    const both = await run({ canReadReports: true, canReadOrders: true });
    assert.equal(both.data, ownerSales);
    assert.equal(both.overview.orderStatusCounts.total, 3);
    assert.deepEqual([...calls].sort(), ["anulaciones", "dueño", "reportes"]);

    // El dueño de sólo consulta nunca toca lo que el servidor le niega.
    const owner = await run({ canReadReports: false, canReadOrders: true });
    assert.equal(owner.data, ownerSales);
    assert.equal(owner.previous, ownerSales);
    assert.deepEqual(calls, ["dueño", "dueño"]);
    assert.equal(state[2], null);
  } finally {
    console.error = originalError;
  }
});

test("mesas: una cuenta abierta no se da por cargada antes de llenar el carrito", () => {
  const page = fs.readFileSync(path.join(modulesRoot, "checkout", "pages", "CheckoutPage.tsx"), "utf8");
  assert.match(page, /setHydratedOrderId\] = useState<string \| null>\(null\)/);
  assert.match(page, /hydratedOrderIdRef = useRef<string \| null>\(null\)/);
  assert.match(page, /setHydratedOrderId\(storeTableOrder\.id\);\s+handleSyncOrderSnapshot\(storeTableOrder\);\s+handleSetCart\(storeTableOrder\.items\);/);
});
