"use client";

import { IconButton } from "@/components/ui/icon-action";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { PlantIcon, type PlantIconName } from "@/components/plant-icon";
import { PlantProvider, usePlant } from "@/features/plant/plant-context";
import { useAccess } from "@/features/access/access-context";
import { OrderSheetIndex } from "@/features/clients/order-sheet-link";
import type { Permission } from "@/features/access/permissions";

type NavigationItem = {
  href: string;
  label: string;
  icon: PlantIconName;
  kiosk?: boolean;
  permission?: Permission;
};

const navigation: { label: string; items: NavigationItem[] }[] = [
  {
    label: "General",
    items: [{ href: "/", label: "Resumen de planta", icon: "home" }],
  },
  {
    label: "Operación",
    items: [
      { href: "/planeacion", label: "Planeación", icon: "calendar" },
      { href: "/rutas-produccion", label: "Rutas de producción", icon: "routes" },
      { href: "/asignacion", label: "Asignación de máquinas", icon: "machines" },
      { href: "/estaciones", label: "Tablero de estaciones", icon: "stations", kiosk: true },
      { href: "/operario", label: "Vista de operario", icon: "operator", kiosk: true },
      { href: "/datos-supabase", label: "Datos de Supabase", icon: "orders" },
    ],
  },
  {
    label: "Administración",
    items: [
      { href: "/operarios", label: "Operarios", icon: "operator" },
      { href: "/maquinas-por-proceso", label: "Máquinas por proceso", icon: "machines" },
      { href: "/clientes", label: "Clientes", icon: "users" },
      { href: "/usuarios", label: "Usuarios", icon: "users", permission: "users.read" },
      { href: "/roles-permisos", label: "Roles y permisos", icon: "shield", permission: "roles.read" },
    ],
  },
  {
    label: "Cuenta",
    items: [{ href: "/mi-cuenta", label: "Mi cuenta", icon: "operator" }],
  },
];

const statusLabels = {
  loading: "Conectando con el servidor de planta…",
  online: "Servidor confirmado",
  saving: "Guardando · pendiente de confirmación…",
  offline: "Servidor de planta desconectado",
  pending: "Cambio pendiente de confirmación",
  conflict: "Conflicto de sincronización",
};

function Shell({ children, supabaseData }: { children: ReactNode; supabaseData: boolean }) {
  const { kiosk, snapshot, status, error, message, discardConflict } =
    usePlant();
  const { session, enabled, can, logout } = useAccess();
  const [logoutError, setLogoutError] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const [compact, setCompact] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [serverInfoOpen, setServerInfoOpen] = useState(false);
  const active = navigation.flatMap(({ items }) => items).find(
    (item) => item.href === pathname || (item.href === "/clientes" && pathname.startsWith("/clientes/")),
  );
  function visible(item: NavigationItem) {
    if (item.href === "/datos-supabase" && !supabaseData) return false;
    if (item.href === "/mi-cuenta") return enabled;
    if (!enabled) return true;
    return can(item.permission ?? "plant.read");
  }
  const restricted = kiosk && can("plant.read") && Boolean(active && !active.kiosk && active.href !== "/mi-cuenta");
  const forbidden = Boolean(active && !visible(active));
  useEffect(() => {
    if (restricted) router.replace("/estaciones");
  }, [restricted, router]);
  return (
    <div className="shell" data-compact={compact} data-mobile-menu={mobileMenuOpen} data-kiosk={kiosk}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">
            <PlantIcon name="brand" />
          </div>
          <div className="brand-copy">
            <strong>Micro Empaques</strong>
            <span>Cheches</span>
          </div>
          <button
            type="button"
            className="sidebar-toggle desktop-menu-toggle"
            aria-controls="plant-navigation"
            aria-expanded={!compact}
            title={compact ? "Ampliar menú" : "Contraer menú"}
            aria-label={compact ? "Ampliar menú" : "Contraer menú"}
            onClick={() => setCompact((value) => !value)}
          >
            <PlantIcon name={compact ? "expand" : "collapse"} />
          </button>
          <button
            type="button"
            className="sidebar-toggle mobile-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls="plant-navigation"
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <PlantIcon name={mobileMenuOpen ? "close" : "menu"} />
          </button>
        </div>
        <nav className="nav" id="plant-navigation" aria-label="Secciones de planta">
          {navigation.map(({ label, items }) => {
            const visibleItems = items.filter((item) =>
              visible(item) && (!kiosk || !can("plant.read") || item.kiosk || item.href === "/mi-cuenta"));
            if (!visibleItems.length) return null;
            return (
              <ul className="nav-group" key={label} aria-label={label}>
                <li className="nav-group-label" aria-hidden="true">{label}</li>
                {visibleItems.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={item.label}
                      aria-label={item.label}
                      aria-current={item === active ? "page" : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <PlantIcon name={item.icon} />
                      <span className="nav-link-label">{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            );
          })}
        </nav>
        {session && (
          <div className="sidebar-account">
            <div className="nav-link-label">
              <strong>{session.name}</strong>
              <small>{session.role}</small>
            </div>
            <button
              className="sidebar-toggle"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              onClick={() => {
                setLogoutError("");
                void logout().catch((error: Error) => setLogoutError(error.message));
              }}
            >
              <PlantIcon name="arrow" />
            </button>
          </div>
        )}
      </aside>
      <main className="plant-main">
        <header className="topbar">
          <span className="topbar-title">Control de producción</span>
          <div className="topbar-account">
            {can("plant.read") && (
              <button
                type="button"
                className="storage-label"
                data-kind={status}
                data-open={serverInfoOpen}
                aria-label="Estado del servidor"
                aria-describedby="server-status-tooltip"
                onClick={() => setServerInfoOpen((open) => !open)}
                onBlur={() => setServerInfoOpen(false)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setServerInfoOpen(false);
                    event.currentTarget.blur();
                  }
                }}
              >
                <PlantIcon name="connection" />
                <span id="server-status-tooltip" className="storage-tooltip" role="tooltip">
                  {statusLabels[status]}
                  {snapshot && ` · Revisión ${snapshot.revision}`}
                  {status === "online" && snapshot?.lastBackupAt
                    ? ` · Respaldo ${new Date(snapshot.lastBackupAt).toLocaleString("es-CO", { timeZone: "America/Bogota" })}`
                    : ""}
                </span>
              </button>
            )}
            <span className="session-label" data-active={Boolean(session)}>
              {session ? "Sesión activa" : "Acceso local"}
            </span>
            {session
              ? <Link className="session-avatar" href="/mi-cuenta" aria-label={`Mi cuenta · ${session.name}`} title={`Mi cuenta · ${session.name}`}><PlantIcon name="operator" /></Link>
              : <span className="session-avatar session-avatar-local" aria-hidden="true"><PlantIcon name="operator" /></span>}
          </div>
        </header>
        <div className="plant-content">
          {logoutError && <p className="banner" role="alert">{logoutError}</p>}
          {error && (
            <div className="banner" role="alert">
              {error}
              {status === "conflict" && (
                <IconButton icon="close" label="Descartar cambio pendiente"
                  onClick={() => {
                    if (
                      window.confirm(
                        "¿Descartar el cambio pendiente de este navegador y cargar la revisión del servidor?",
                      )
                    )
                      void discardConflict();
                  }} />
              )}
            </div>
          )}
          {message && (
            <div className="banner plant-notice" role="status">
              {message}
            </div>
          )}
          {forbidden
            ? <div className="banner" role="alert">Tu rol no permite consultar esta sección.</div>
            : !restricted && (
              <OrderSheetIndex enabled={supabaseData && can("plant.read") &&
                ["/", "/planeacion", "/operario", "/asignacion", "/estaciones"].includes(pathname)}>
                {children}
              </OrderSheetIndex>
            )}
        </div>
      </main>
    </div>
  );
}

export function PlantShell({ children, supabaseData }: { children: ReactNode; supabaseData: boolean }) {
  const { session } = useAccess();
  return (
    <PlantProvider key={session?.id ?? "local"} scope={supabaseData ? "-supabase" : ""}>
      <Shell supabaseData={supabaseData}>{children}</Shell>
    </PlantProvider>
  );
}
