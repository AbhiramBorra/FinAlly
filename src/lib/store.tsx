"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  FinancialProfile,
  JourneyStage,
  LifeEvent,
  Locale,
  Plan,
  ReadinessDimension,
} from "@/lib/types";
import { LOCALE_HEADER, USER_HEADER } from "@/lib/session";
import { getSnapshot as currentLocale } from "@/lib/i18n/localeStore";

const UID_KEY = "landing.uid";
const API_TIMEOUT_MS = 30_000;

function getUserId(): string {
  if (typeof window === "undefined") return "demo-user";
  let id = window.localStorage.getItem(UID_KEY);
  if (!id || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) {
    id = `u-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    window.localStorage.setItem(UID_KEY, id);
  }
  return id;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  init?.signal?.addEventListener("abort", abortFromCaller, { once: true });

  let res: Response;
  try {
    const isFormData = init?.body instanceof FormData;
    res = await fetch(path, {
      ...init,
      signal: controller.signal,
      headers: {
        // The browser must generate the multipart boundary for FormData.
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        [USER_HEADER]: getUserId(),
        // The UI language is the source of truth — the server follows it, so the
        // chrome and the AI's own words can never drift apart.
        [LOCALE_HEADER]: currentLocale(),
        ...(init?.headers ?? {}),
      },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      throw new Error("This is taking longer than expected. Please try again.");
    }
    throw new Error("We couldn't reach the app service. Please try again.");
  } finally {
    window.clearTimeout(timeout);
    init?.signal?.removeEventListener("abort", abortFromCaller);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    throw new Error("The server sent an unexpected response.");
  }
  const body = json as { ok?: boolean; error?: string };
  if (!res.ok || body?.ok === false) {
    throw new Error(body?.error ?? "Something went wrong. Please try again.");
  }
  return json as T;
}

export type AppState = {
  ready: boolean;
  onboarded: boolean;
  profile: FinancialProfile | null;
  plan: Plan | null;
  readiness: ReadinessDimension[];
  overall: number;
  journey: JourneyStage[];
  events: LifeEvent[];
  engine: "featherless" | "local";
};

type Ctx = AppState & {
  refresh: () => Promise<void>;
  patch: (next: Partial<AppState>) => void;
  setLocaleRemote: (locale: Locale) => Promise<void>;
  regeneratePlan: () => Promise<void>;
  resetDemo: (mode: "clear" | "seed", locale: Locale) => Promise<void>;
};

const AppContext = createContext<Ctx | null>(null);

const EMPTY: AppState = {
  ready: false,
  onboarded: false,
  profile: null,
  plan: null,
  readiness: [],
  overall: 0,
  journey: [],
  events: [],
  engine: "local",
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY);

  const patch = useCallback((next: Partial<AppState>) => {
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  const refresh = useCallback(async () => {
    const data = await api<{
      onboarded: boolean;
      profile: FinancialProfile;
      plan: Plan | null;
      readiness: ReadinessDimension[];
      overall: number;
      journey: JourneyStage[];
      events: LifeEvent[];
      engine: "featherless" | "local";
    }>("/api/state");
    setState({
      ready: true,
      onboarded: data.onboarded,
      profile: data.profile,
      plan: data.plan,
      readiness: data.readiness,
      overall: data.overall,
      journey: data.journey,
      events: data.events,
      engine: data.engine,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await refresh();
      } catch {
        // A failed bootstrap must still let the UI render — the user lands on
        // onboarding rather than an infinite spinner.
        if (!cancelled) setState((s) => ({ ...s, ready: true }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const setLocaleRemote = useCallback(async (locale: Locale) => {
    await api("/api/state", { method: "PATCH", body: JSON.stringify({ locale }) });
    setState((s) =>
      s.profile ? { ...s, profile: { ...s.profile, preferredLanguage: locale } } : s,
    );
  }, []);

  const regeneratePlan = useCallback(async () => {
    const data = await api<{
      plan: Plan;
      readiness: ReadinessDimension[];
      overall: number;
      journey: JourneyStage[];
    }>("/api/plan", { method: "POST" });
    patch(data);
  }, [patch]);

  const resetDemo = useCallback(
    async (mode: "clear" | "seed", locale: Locale) => {
      await api("/api/demo", { method: "POST", body: JSON.stringify({ mode, locale }) });
      await refresh();
    },
    [refresh],
  );

  const value = useMemo<Ctx>(
    () => ({ ...state, refresh, patch, setLocaleRemote, regeneratePlan, resetDemo }),
    [state, refresh, patch, setLocaleRemote, regeneratePlan, resetDemo],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
