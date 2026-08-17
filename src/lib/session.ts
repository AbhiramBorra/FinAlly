import { isLocale, type Locale } from "@/lib/types";

export const USER_HEADER = "x-landing-user";
export const LOCALE_HEADER = "x-landing-locale";
export const DEMO_USER_ID = "demo-user";

/** The client owns its identifier (localStorage) and sends it as a header. */
export function userIdFrom(req: Request): string {
  const raw = req.headers.get(USER_HEADER)?.trim();
  if (!raw) return DEMO_USER_ID;
  // Defensive: keep it to a safe identifier shape.
  return /^[A-Za-z0-9_-]{4,64}$/.test(raw) ? raw : DEMO_USER_ID;
}

export function localeFrom(value: unknown, fallback: Locale = "en"): Locale {
  return isLocale(value) ? value : fallback;
}

/**
 * Resolve the language to answer in. The client's active UI locale wins over
 * whatever is stored on the profile: if the two disagree, the stored value is
 * stale and answering in it would produce a half-translated experience.
 */
export function requestLocale(req: Request, fallback: Locale = "en"): Locale {
  return localeFrom(req.headers.get(LOCALE_HEADER), fallback);
}

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return Response.json({ ok: false, error: message, ...extra }, { status });
}

/** Wrap a handler so an unexpected throw never reaches the user as a stack trace. */
export async function safeHandler<T>(
  fn: () => Promise<T>,
  context: string,
): Promise<Response> {
  try {
    const data = await fn();
    return Response.json({ ok: true, ...(data as object) });
  } catch (err) {
    console.error(`[${context}]`, err);
    return jsonError(
      "We couldn't complete that just now. Nothing was lost — please try again.",
      500,
      { context },
    );
  }
}
