import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import {
  clearEstablishmentSessionCookies,
  clearLegacySessionCookie,
  ESTABLISHMENT_ADMIN_COOKIE_NAME,
  ESTABLISHMENT_KITCHEN_COOKIE_NAME,
  ESTABLISHMENT_SESSIONS_COOKIE_NAME,
  hasEstablishmentSessionPointer,
  LEGACY_SESSION_COOKIE_NAME,
  PLATFORM_SESSION_COOKIE_NAME,
  readActiveEstablishmentToken,
  readPlatformTokenFromCookies,
  touchEstablishmentSessionCookies,
  type EstablishmentRole,
} from "@/server/auth-cookies";
import {
  hadEstablishmentSessionCookies,
  loginQueryForRedirect,
  unauthenticatedPathRedirect,
} from "@/lib/loginRedirect";

function getSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}

type SessionKind = "establishment" | "platform" | null;

async function verifyTokenKind(token: string): Promise<SessionKind> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { clockTolerance: 120 });
    if (payload.kind === "platform") return "platform";
    const role = payload.role;
    const establishmentId = payload.establishmentId;
    if (
      (role === "ADMIN" || role === "KITCHEN") &&
      typeof establishmentId === "string" &&
      establishmentId.length > 0
    ) {
      return "establishment";
    }
    return null;
  } catch {
    return null;
  }
}

async function verifiedRoleAt(
  req: NextRequest,
  pathname: string,
): Promise<EstablishmentRole | null> {
  const getCookie = (name: string) => req.cookies.get(name)?.value;
  const active = readActiveEstablishmentToken(getCookie, pathname);
  if (!active) return null;
  try {
    const { payload } = await jwtVerify(active.token, getSecret(), {
      clockTolerance: 120,
    });
    if (payload.kind === "platform") return null;
    const role = payload.role;
    if (role === "ADMIN" || role === "KITCHEN") return role;
  } catch {
    return null;
  }
  return null;
}

async function readEstablishmentSessionKind(
  req: NextRequest,
): Promise<SessionKind> {
  const getCookie = (name: string) => req.cookies.get(name)?.value;
  const pathname = req.nextUrl.pathname;

  const active = readActiveEstablishmentToken(getCookie, pathname);
  if (active) {
    const kind = await verifyTokenKind(active.token);
    if (kind === "establishment") return "establishment";
  }

  if (hasEstablishmentSessionPointer(getCookie)) return null;

  const legacy = getCookie(LEGACY_SESSION_COOKIE_NAME);
  if (legacy) return verifyTokenKind(legacy);

  return null;
}

async function readPlatformSessionKind(req: NextRequest): Promise<SessionKind> {
  const getCookie = (name: string) => req.cookies.get(name)?.value;
  const platformToken = readPlatformTokenFromCookies(getCookie);
  if (!platformToken) return null;
  const kind = await verifyTokenKind(platformToken);
  return kind === "platform" ? "platform" : null;
}

function isPlatformScopePath(pathname: string): boolean {
  return pathname.startsWith("/platform") || pathname.startsWith("/api/platform");
}

async function readSessionKind(req: NextRequest): Promise<SessionKind> {
  const { pathname } = req.nextUrl;

  // Plateforme Omnerys (pages + API) : jeton dédié, indépendant de la cantine.
  if (isPlatformScopePath(pathname)) {
    return readPlatformSessionKind(req);
  }

  // Cantine (admin / cuisine) : priorité établissement même si session plateforme ouverte.
  const establishment = await readEstablishmentSessionKind(req);
  if (establishment === "establishment") return "establishment";

  return null;
}

async function migrateLegacySessionCookie(
  req: NextRequest,
  res: NextResponse,
): Promise<NextResponse> {
  const legacy = req.cookies.get(LEGACY_SESSION_COOKIE_NAME)?.value;
  if (!legacy) return res;

  const hasNewSessions =
    req.cookies.get(ESTABLISHMENT_SESSIONS_COOKIE_NAME)?.value ||
    req.cookies.get(ESTABLISHMENT_ADMIN_COOKIE_NAME)?.value ||
    req.cookies.get(ESTABLISHMENT_KITCHEN_COOKIE_NAME)?.value ||
    req.cookies.get(PLATFORM_SESSION_COOKIE_NAME)?.value;

  // Ne jamais recopier l’ancien cookie (souvent admin) par-dessus la session
  // cuisine : une réponse tardive faisait basculer le rôle.
  if (hasNewSessions) clearLegacySessionCookie(res);

  return res;
}

const PUBLIC_FILE = /\.(png|jpe?g|gif|webp|svg|ico|csv|woff2?)$/i;

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/images/") ||
    PUBLIC_FILE.test(pathname) ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/cantine-guard") ||
    pathname.startsWith("/api/establishments") ||
    pathname === "/login" ||
    pathname === "/" ||
    pathname === "/parlement"
  ) {
    return NextResponse.next();
  }

  const kind = await readSessionKind(req);

  if (pathname.startsWith("/platform")) {
    if (pathname === "/platform/login") {
      if (kind === "platform") {
        const url = req.nextUrl.clone();
        url.pathname = "/platform/establishments";
        const res = NextResponse.redirect(url);
        return migrateLegacySessionCookie(req, res);
      }
      const res = NextResponse.next();
      return migrateLegacySessionCookie(req, res);
    }
    if (kind !== "platform") {
      const url = req.nextUrl.clone();
      url.pathname = "/platform/login";
      const res = NextResponse.redirect(url);
      return migrateLegacySessionCookie(req, res);
    }
    const res = NextResponse.next();
    return migrateLegacySessionCookie(req, res);
  }

  if (pathname.startsWith("/api/platform")) {
    if (kind !== "platform") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const res = NextResponse.next();
    return migrateLegacySessionCookie(req, res);
  }

  const hasAdmin = (await verifiedRoleAt(req, "/admin/groups")) === "ADMIN";
  const hasKitchen = (await verifiedRoleAt(req, "/service")) === "KITCHEN";
  const swapTo = unauthenticatedPathRedirect(pathname, hasAdmin, hasKitchen);
  if (swapTo) {
    const url = req.nextUrl.clone();
    url.pathname = swapTo;
    url.search = "";
    const res = NextResponse.redirect(url);
    return migrateLegacySessionCookie(req, res);
  }

  if (kind === "establishment") {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-pathname", pathname);
    requestHeaders.set("x-cantine-pathname", pathname);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    touchEstablishmentSessionCookies(
      (name) => req.cookies.get(name)?.value,
      (name, value, options) => res.cookies.set(name, value, options),
    );
    return migrateLegacySessionCookie(req, res);
  }

  const getCookie = (name: string) => req.cookies.get(name)?.value;
  const hadSession = hadEstablishmentSessionCookies(getCookie);
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = loginQueryForRedirect({
    next: pathname,
    hadEstablishmentSession: hadSession,
    keepKitchen: hasKitchen && !hasAdmin,
  });
  const res = NextResponse.redirect(url);
  // Ne jamais tout effacer si l’autre profil (admin / cuisine) est encore valide.
  if (hadSession && !hasAdmin && !hasKitchen) {
    clearEstablishmentSessionCookies(res);
    clearLegacySessionCookie(res);
  }
  return migrateLegacySessionCookie(req, res);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
