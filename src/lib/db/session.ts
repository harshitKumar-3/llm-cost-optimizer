import { uuidParamSchema } from "@/lib/db/validation";

/**
 * Anonymous browser-session cookie used strictly to scope saved workload profiles
 * to the originating browser without impersonating authenticated user accounts.
 */
export const WORKLOAD_SESSION_COOKIE_NAME = "llm_optimizer_session";
export const WORKLOAD_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) {
    return map;
  }

  for (const part of cookieHeader.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const name = part.slice(0, separatorIndex).trim();
    const rawValue = part.slice(separatorIndex + 1).trim();
    try {
      map.set(name, decodeURIComponent(rawValue));
    } catch {
      map.set(name, rawValue);
    }
  }

  return map;
}

export function readSessionIdFromRequest(request: Request): string | null {
  const cookiesMap = parseCookieHeader(request.headers.get("cookie"));
  const candidate = cookiesMap.get(WORKLOAD_SESSION_COOKIE_NAME);
  if (!candidate) {
    return null;
  }

  const parsed = uuidParamSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export function generateAnonymousSessionId(): string {
  return crypto.randomUUID();
}

export function isSecureRequest(request?: Request): boolean {
  if (!request) {
    return process.env.NODE_ENV === "production";
  }
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim().toLowerCase() === "https";
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export function getSessionCookieAttributes(request?: Request) {
  return {
    name: WORKLOAD_SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureRequest(request),
    path: "/",
    maxAge: WORKLOAD_SESSION_MAX_AGE_SECONDS,
  };
}
