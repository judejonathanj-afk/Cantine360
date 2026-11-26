import type { NextResponse } from "next/server";
import { secondsUntilJwtExpiry } from "@/server/establishmentSessionJwt";

/** @deprecated Ancien cookie unique — migré automatiquement vers les cookies dédiés. */
export const LEGACY_SESSION_COOKIE_NAME = "c360_session";

export const PLATFORM_SESSION_COOKIE_NAME = "c360_platform_session";
/** @deprecated Combiné admin+cuisine — lu en fallback, plus écrit. */
export const ESTABLISHMENT_SESSIONS_COOKIE_NAME = "c360_establishment_sessions";
export const ESTABLISHMENT_ADMIN_COOKIE_NAME = "c360_est_admin";
export const ESTABLISHMENT_KITCHEN_COOKIE_NAME = "c360_est_kitchen";
export const ACTIVE_ESTABLISHMENT_COOKIE_NAME = "c360_active_establishment";

/** Alias historique — préférer les constantes dédiées ci-dessus. */
export const SESSION_COOKIE_NAME = LEGACY_SESSION_COOKIE_NAME;

export type EstablishmentSessionsMap = Record<string, string>;

export type EstablishmentRole = "ADMIN" | "KITCHEN";

/** Clé de session : un jeton admin et un jeton cuisine par établissement. */
export function establishmentSessionSlotKey(
  establishmentId: string,
  role: EstablishmentRole,
): string {
  return `${establishmentId}:${role}`;
}

export function parseEstablishmentSessionSlotKey(key: string): {
  establishmentId: string;
  role: EstablishmentRole | null;
} {
  const sep = key.lastIndexOf(":");
  if (sep <= 0) return { establishmentId: key, role: null };
  const establishmentId = key.slice(0, sep);
  const suffix = key.slice(sep + 1);
  if (suffix === "ADMIN" || suffix === "KITCHEN") {
    return { establishmentId, role: suffix };
  }
  return { establishmentId: key, role: null };
}

function sessionRoleForApiPath(pathname: string): EstablishmentRole | null {
  if (
    pathname.startsWith("/api/groups") ||
    pathname.startsWith("/api/students") ||
    pathname.startsWith("/api/schools") ||
    pathname.startsWith("/api/exports") ||
    pathname.startsWith("/api/establishment/eco") ||
    pathname.startsWith("/api/establishment/anti-waste")
  ) {
    return "ADMIN";
  }
  if (pathname.includes("/attendance/import")) {
    return "ADMIN";
  }
  if (pathname.startsWith("/api/services")) {
    return "KITCHEN";
  }
  return null;
}

/** Rôle attendu pour la page — permet admin + cuisine en parallèle (onglets). */
export function sessionRoleForPath(pathname: string): EstablishmentRole | null {
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/antigaspillage") ||
    pathname.startsWith("/exports")
  ) {
    return "ADMIN";
  }
  if (pathname === "/service" || pathname.startsWith("/service/")) {
    return "KITCHEN";
  }
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    return "KITCHEN";
  }
  const apiRole = sessionRoleForApiPath(pathname);
  if (apiRole) return apiRole;
  return null;
}

export function pickEstablishmentSessionCandidate(
  map: EstablishmentSessionsMap,
  pathname: string,
  activeSlot: string | null,
): { establishmentId: string; token: string; slotKey: string } | null {
  const wantRole = sessionRoleForPath(pathname);

  if (wantRole) {
    const candidates = Object.entries(map)
      .filter(([, token]) => token.length > 0)
      .filter(([key]) => {
        const { role: keyRole } = parseEstablishmentSessionSlotKey(key);
        return keyRole == null || keyRole === wantRole;
      })
      .sort(([a], [b]) => {
        if (activeSlot) {
          if (a === activeSlot) return -1;
          if (b === activeSlot) return 1;
        }
        return a.localeCompare(b);
      });
    for (const [key, token] of candidates) {
      const { establishmentId } = parseEstablishmentSessionSlotKey(key);
      return { establishmentId, token, slotKey: key };
    }
    return null;
  }

  if (activeSlot && map[activeSlot]) {
    const { establishmentId } = parseEstablishmentSessionSlotKey(activeSlot);
    return {
      establishmentId,
      token: map[activeSlot]!,
      slotKey: activeSlot,
    };
  }

  const first = Object.entries(map).find(([, token]) => token.length > 0);
  if (!first) return null;
  const [slotKey, token] = first;
  const { establishmentId } = parseEstablishmentSessionSlotKey(slotKey);
  return { establishmentId, token, slotKey };
}

/** Cookie cuisine : 30 j. */
export const ESTABLISHMENT_SESSION_MAX_AGE = 60 * 60 * 24 * 30;
/** Cookie admin : 24 h depuis la connexion. */
export const ESTABLISHMENT_ADMIN_SESSION_MAX_AGE = 60 * 60 * 24;
export const PLATFORM_SESSION_MAX_AGE = 60 * 60 * 12;

export function establishmentSessionMaxAge(role: EstablishmentRole): number {
  return role === "ADMIN"
    ? ESTABLISHMENT_ADMIN_SESSION_MAX_AGE
    : ESTABLISHMENT_SESSION_MAX_AGE;
}

/** Plafond de sessions établissement dans le cookie (évite dépassement ~4 Ko navigateur). */
export const MAX_ESTABLISHMENT_SESSIONS = 5;

/**
 * Garde au plus `max` sessions ; `keepId` est toujours conservé.
 * Les autres sont évincées dans l’ordre d’insertion (les plus anciennes d’abord).
 */
export function pruneEstablishmentSessionsMap(
  map: EstablishmentSessionsMap,
  keepId: string,
  max: number = MAX_ESTABLISHMENT_SESSIONS,
): EstablishmentSessionsMap {
  const next: EstablishmentSessionsMap = { ...map };
  if (!keepId || max < 1) return next;

  const others = Object.keys(next).filter((id) => id !== keepId);
  while (others.length >= max) {
    const drop = others.shift();
    if (!drop) break;
    delete next[drop];
  }
  return next;
}

export function cookieBaseOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

export function persistCookieOptions(maxAge: number) {
  return {
    ...cookieBaseOptions(),
    maxAge,
    expires: new Date(Date.now() + maxAge * 1000),
  };
}

export function parseCookieHeader(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header.trim()) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (name) out[name] = decodeURIComponent(value);
  }
  return out;
}

export function parseEstablishmentSessionsCookie(
  value: string | undefined,
): EstablishmentSessionsMap {
  if (!value) return {};
  const attempts = [value];
  try {
    const decoded = decodeURIComponent(value);
    if (decoded !== value) attempts.push(decoded);
  } catch {
    /* cookie déjà décodé */
  }
  for (const raw of attempts) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        continue;
      }
      const result: EstablishmentSessionsMap = {};
      for (const [key, token] of Object.entries(parsed)) {
        if (typeof key === "string" && typeof token === "string" && token.length > 0) {
          result[key] = token;
        }
      }
      if (Object.keys(result).length > 0) return result;
    } catch {
      continue;
    }
  }
  return {};
}

export function serializeEstablishmentSessionsCookie(
  map: EstablishmentSessionsMap,
): string {
  return JSON.stringify(map);
}

export function roleSessionCookieName(role: EstablishmentRole): string {
  return role === "ADMIN"
    ? ESTABLISHMENT_ADMIN_COOKIE_NAME
    : ESTABLISHMENT_KITCHEN_COOKIE_NAME;
}

function mergeRoleCookieIntoMap(
  map: EstablishmentSessionsMap,
  raw: string | undefined,
  role: EstablishmentRole,
): void {
  const roleMap = parseEstablishmentSessionsCookie(raw);
  for (const [key, token] of Object.entries(roleMap)) {
    const parsed = parseEstablishmentSessionSlotKey(key);
    const establishmentId =
      parsed.role == null ? key : parsed.establishmentId;
    if (!establishmentId || !token) continue;
    map[establishmentSessionSlotKey(establishmentId, role)] = token;
  }
}

export function readEstablishmentSessionsFromCookies(
  getCookie: (name: string) => string | undefined,
): { map: EstablishmentSessionsMap; activeEstablishmentId: string | null } {
  const map = parseEstablishmentSessionsCookie(
    getCookie(ESTABLISHMENT_SESSIONS_COOKIE_NAME),
  );
  mergeRoleCookieIntoMap(map, getCookie(ESTABLISHMENT_ADMIN_COOKIE_NAME), "ADMIN");
  mergeRoleCookieIntoMap(
    map,
    getCookie(ESTABLISHMENT_KITCHEN_COOKIE_NAME),
    "KITCHEN",
  );
  const activeEstablishmentId =
    getCookie(ACTIVE_ESTABLISHMENT_COOKIE_NAME) ?? null;
  return { map, activeEstablishmentId };
}

export function readActiveEstablishmentToken(
  getCookie: (name: string) => string | undefined,
  pathname = "",
): { establishmentId: string; token: string } | null {
  const { map, activeEstablishmentId: activeSlot } =
    readEstablishmentSessionsFromCookies(getCookie);
  const picked = pickEstablishmentSessionCandidate(
    map,
    pathname,
    activeSlot,
  );
  if (!picked) return null;
  return { establishmentId: picked.establishmentId, token: picked.token };
}

export function readPlatformTokenFromCookies(
  getCookie: (name: string) => string | undefined,
): string | null {
  const token = getCookie(PLATFORM_SESSION_COOKIE_NAME);
  return token && token.length > 0 ? token : null;
}

export function keepOnlyEstablishmentRole(
  map: EstablishmentSessionsMap,
  role: EstablishmentRole,
): EstablishmentSessionsMap {
  const next: EstablishmentSessionsMap = {};
  for (const [key, token] of Object.entries(map)) {
    const { role: keyRole } = parseEstablishmentSessionSlotKey(key);
    if (keyRole === role && token.length > 0) next[key] = token;
  }
  return next;
}

export function buildEstablishmentSessionCookieWrites(
  establishmentId: string,
  role: EstablishmentRole,
  token: string,
  priorMap: EstablishmentSessionsMap = {},
): {
  map: EstablishmentSessionsMap;
  activeSlot: string;
  maxAge: number;
} {
  const slot = establishmentSessionSlotKey(establishmentId, role);
  const merged: EstablishmentSessionsMap = { ...priorMap, [slot]: token };
  delete merged[establishmentId];
  const map = pruneEstablishmentSessionsMap(merged, slot);
  map[slot] = token;
  return {
    map,
    activeSlot: slot,
    maxAge: establishmentSessionMaxAge(role),
  };
}

function roleMapFromSessions(
  map: EstablishmentSessionsMap,
  role: EstablishmentRole,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, token] of Object.entries(map)) {
    const parsed = parseEstablishmentSessionSlotKey(key);
    if (parsed.role === role && token) {
      out[parsed.establishmentId] = token;
    }
  }
  return out;
}

type CookieWriter = (
  name: string,
  value: string,
  options: ReturnType<typeof persistCookieOptions>,
) => void;

export function writeEstablishmentSessionCookies(
  write: CookieWriter,
  establishmentId: string,
  role: EstablishmentRole,
  token: string,
  priorMap: EstablishmentSessionsMap = {},
): void {
  const { map, activeSlot, maxAge } = buildEstablishmentSessionCookieWrites(
    establishmentId,
    role,
    token,
    priorMap,
  );
  const persist = persistCookieOptions(maxAge);
  const roleMap = roleMapFromSessions(map, role);
  write(
    roleSessionCookieName(role),
    serializeEstablishmentSessionsCookie(roleMap),
    persist,
  );
  write(ACTIVE_ESTABLISHMENT_COOKIE_NAME, activeSlot, persist);
}

/** Recolle le cookie sur chaque requête, sans prolonger le JWT au-delà de son exp. */
export function touchEstablishmentSessionCookies(
  getCookie: (name: string) => string | undefined,
  write: CookieWriter,
): void {
  const { map, activeEstablishmentId } = readEstablishmentSessionsFromCookies(getCookie);
  if (Object.keys(map).length === 0) return;
  const roles: EstablishmentRole[] = ["ADMIN", "KITCHEN"];
  for (const role of roles) {
    const roleMap = roleMapFromSessions(map, role);
    if (Object.keys(roleMap).length === 0) continue;
    let remain = establishmentSessionMaxAge(role);
    let readable = false;
    for (const token of Object.values(roleMap)) {
      const sec = secondsUntilJwtExpiry(token);
      if (sec == null) continue;
      readable = true;
      remain = Math.min(remain, Math.max(sec, 0));
    }
    if (!readable || remain <= 0) continue;
    write(
      roleSessionCookieName(role),
      serializeEstablishmentSessionsCookie(roleMap),
      persistCookieOptions(remain),
    );
  }
  if (activeEstablishmentId) {
    write(
      ACTIVE_ESTABLISHMENT_COOKIE_NAME,
      activeEstablishmentId,
      persistCookieOptions(ESTABLISHMENT_SESSION_MAX_AGE),
    );
  }
}

export function applyEstablishmentLoginCookies(
  res: NextResponse,
  establishmentId: string,
  role: EstablishmentRole,
  token: string,
  priorMap: EstablishmentSessionsMap = {},
): void {
  writeEstablishmentSessionCookies(
    (name, value, options) => res.cookies.set(name, value, options),
    establishmentId,
    role,
    token,
    priorMap,
  );
  clearLegacySessionCookie(res);
}

/** Prolonge le jeton courant sans toucher à l’autre rôle (admin / cuisine). */
export function refreshEstablishmentSessionCookies(
  res: NextResponse,
  establishmentId: string,
  role: EstablishmentRole,
  token: string,
  priorMap: EstablishmentSessionsMap,
): void {
  applyEstablishmentLoginCookies(res, establishmentId, role, token, priorMap);
}

export function applyEstablishmentRoleLogoutCookies(
  res: NextResponse,
  priorMap: EstablishmentSessionsMap,
  establishmentId: string,
  role: EstablishmentRole,
  activeSlot: string | null,
): void {
  const slot = establishmentSessionSlotKey(establishmentId, role);
  const next: EstablishmentSessionsMap = { ...priorMap };
  delete next[slot];
  delete next[establishmentId];

  const base = cookieBaseOptions();
  if (Object.keys(next).length === 0) {
    clearEstablishmentSessionCookies(res);
    clearLegacySessionCookie(res);
    return;
  }

  let newActive = activeSlot;
  if (!newActive || !next[newActive]) {
    newActive = Object.keys(next)[0] ?? null;
  }

  const leftoverRole =
    parseEstablishmentSessionSlotKey(newActive ?? "").role ?? "KITCHEN";
  const persist = persistCookieOptions(establishmentSessionMaxAge(leftoverRole));
  const remainingRoleMap = roleMapFromSessions(next, leftoverRole);
  res.cookies.set(
    roleSessionCookieName(role),
    "",
    { ...base, maxAge: 0 },
  );
  if (Object.keys(remainingRoleMap).length > 0) {
    res.cookies.set(
      roleSessionCookieName(leftoverRole),
      serializeEstablishmentSessionsCookie(remainingRoleMap),
      persist,
    );
  }
  res.cookies.set(ESTABLISHMENT_SESSIONS_COOKIE_NAME, "", { ...base, maxAge: 0 });
  if (newActive) {
    res.cookies.set(ACTIVE_ESTABLISHMENT_COOKIE_NAME, newActive, persist);
  } else {
    res.cookies.set(ACTIVE_ESTABLISHMENT_COOKIE_NAME, "", { ...base, maxAge: 0 });
  }
  clearLegacySessionCookie(res);
}

export function applyEstablishmentLogoutCookies(res: NextResponse): void {
  clearEstablishmentSessionCookies(res);
  clearLegacySessionCookie(res);
}

/**
 * Ne pas réutiliser l’ancien cookie `c360_session` s’il reste un pointeur
 * de session établissement : cet ancien cookie est souvent un admin.
 */
export function hasEstablishmentSessionPointer(
  getCookie: (name: string) => string | undefined,
): boolean {
  return Boolean(
    getCookie(ACTIVE_ESTABLISHMENT_COOKIE_NAME) ||
      getCookie(ESTABLISHMENT_SESSIONS_COOKIE_NAME) ||
      getCookie(ESTABLISHMENT_ADMIN_COOKIE_NAME) ||
      getCookie(ESTABLISHMENT_KITCHEN_COOKIE_NAME),
  );
}

export function establishmentSessionCookiesPresent(
  getCookie: (name: string) => string | undefined,
): boolean {
  const { map } = readEstablishmentSessionsFromCookies(getCookie);
  return Object.keys(map).length > 0 || hasEstablishmentSessionPointer(getCookie);
}

export function clearEstablishmentSessionCookies(res: NextResponse): void {
  const base = cookieBaseOptions();
  res.cookies.set(ESTABLISHMENT_SESSIONS_COOKIE_NAME, "", { ...base, maxAge: 0 });
  res.cookies.set(ESTABLISHMENT_ADMIN_COOKIE_NAME, "", { ...base, maxAge: 0 });
  res.cookies.set(ESTABLISHMENT_KITCHEN_COOKIE_NAME, "", { ...base, maxAge: 0 });
  res.cookies.set(ACTIVE_ESTABLISHMENT_COOKIE_NAME, "", { ...base, maxAge: 0 });
}

export function applyPlatformLoginCookies(res: NextResponse, token: string): void {
  const base = cookieBaseOptions();
  res.cookies.set(PLATFORM_SESSION_COOKIE_NAME, token, {
    ...base,
    maxAge: PLATFORM_SESSION_MAX_AGE,
  });
  clearLegacySessionCookie(res);
}

export function applyPlatformLogoutCookies(res: NextResponse): void {
  const base = cookieBaseOptions();
  res.cookies.set(PLATFORM_SESSION_COOKIE_NAME, "", { ...base, maxAge: 0 });
}

export function clearLegacySessionCookie(res: NextResponse): void {
  const base = cookieBaseOptions();
  res.cookies.set(LEGACY_SESSION_COOKIE_NAME, "", { ...base, maxAge: 0 });
}
