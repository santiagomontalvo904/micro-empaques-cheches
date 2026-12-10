"use client";

import { IconButton } from "@/components/ui/icon-action";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { AccessSession, Permission } from "./permissions";

type AccessContext = {
  enabled: boolean;
  session: AccessSession | null;
  can: (permission: Permission) => boolean;
  logout: () => Promise<void>;
};

const context = createContext<AccessContext | null>(null);

export async function accessFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/access/${path}`, {
    ...options, cache: "no-store",
    headers: options?.body ? { "Content-Type": "application/json", ...options.headers } : options?.headers,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "No se pudo completar la solicitud.");
  return data;
}

function SignIn({ login, loading, error }: {
  login: (email: string, password: string) => Promise<void>;
  loading: boolean;
  error: string;
}) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await login(String(values.get("email")), String(values.get("password")));
  }

  return (
    <main className="access-login">
      <section className="panel access-login-card">
        <p className="access-eyebrow">Micro Empaques Cheches</p>
        <h1>Iniciar sesión</h1>
        <form className="access-form" onSubmit={submit}>
          <label className="field">
            Correo
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className="field">
            Contraseña
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && <p className="banner" role="alert">{error}</p>}
          <IconButton icon="key" label={loading ? "Verificando acceso…" : "Entrar a planta"} className="primary" type="submit" disabled={loading} />
        </form>
      </section>
    </main>
  );
}

export function AccessProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [session, setSession] = useState<AccessSession | null>(null);
  const [initializing, setInitializing] = useState(enabled);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const requestVersion = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function refresh() {
      const version = requestVersion.current;
      try {
        const result = await accessFetch<{ session: AccessSession | null }>("session");
        if (active && version === requestVersion.current) setSession(result.session);
      } catch {
        // A transient network error does not end an existing session.
      } finally {
        if (active) setInitializing(false);
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [enabled]);

  async function login(email: string, password: string) {
    requestVersion.current++;
    setSubmitting(true);
    setError("");
    try {
      const result = await accessFetch<{ session: AccessSession | null }>("session", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!result.session) throw new Error("No se pudo verificar la sesión.");
      requestVersion.current++;
      setSession(result.session);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  async function logout() {
    requestVersion.current++;
    await accessFetch("session", { method: "DELETE" });
    requestVersion.current++;
    setError("");
    setSession(null);
  }

  if (initializing) return <main className="access-login"><p role="status">Verificando sesión…</p></main>;
  if (enabled && !session) return <SignIn login={login} loading={submitting} error={error} />;

  return (
    <context.Provider value={{
      enabled,
      session,
      can: (permission) => enabled
        ? Boolean(session?.permissions.includes(permission))
        : ["plant.read", "plant.write", "routes.write", "settings.write"].includes(permission),
      logout,
    }}>
      {children}
    </context.Provider>
  );
}

export function useAccess() {
  const access = useContext(context);
  if (!access) throw new Error("Falta AccessProvider.");
  return access;
}
