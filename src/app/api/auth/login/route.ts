import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { signEstablishmentSession } from "@/server/auth";
import {
  applyEstablishmentLoginCookies,
  parseCookieHeader,
  readEstablishmentSessionsFromCookies,
} from "@/server/auth-cookies";
import { normalizeEstablishmentPin } from "@/lib/platformEstablishment";
import {
  hashEstablishmentPin,
  isHashedPin,
  verifyEstablishmentPin,
} from "@/lib/pinHash";
import { normalizeEstablishmentSlug } from "@/lib/establishmentSlug";
import { db } from "@/server/db";
import { runDbWrite } from "@/server/runDbWrite";
import {
  clearLoginAttempts,
  clientIpFromRequest,
  consumeLoginAttempt,
} from "@/server/loginRateLimit";
import { z } from "zod";
import { loginRedirectTo } from "@/lib/loginRedirect";
import { loginRoleFromPinMatch } from "@/lib/loginRole";

const BodySchema = z.object({
  pin: z.string().min(1),
  slug: z.string().min(1).max(64),
  next: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    if (!process.env.SESSION_SECRET?.trim()) {
      return NextResponse.json(
        {
          error:
            "SESSION_SECRET manquant dans .env : ajoutez une chaîne longue et aléatoire, enregistrez le fichier puis redémarrez « npm run dev ».",
        },
        { status: 500 },
      );
    }

    const json = await req.json().catch(() => null);
    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Code ou établissement invalide." },
        { status: 400 },
      );
    }

    const slug = normalizeEstablishmentSlug(parsed.data.slug);
    if (slug.length < 2) {
      return NextResponse.json(
        { error: "Code établissement invalide." },
        { status: 400 },
      );
    }

    const rateKey = `${clientIpFromRequest(req)}:est:${slug}`;
    const rate = consumeLoginAttempt(rateKey);
    if (!rate.ok) {
      return NextResponse.json(
        {
          error:
            "Trop de tentatives. Réessayez dans quelques minutes.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        },
      );
    }

    const establishment = await runDbWrite(() =>
      db.establishment.findUnique({
        where: { slug },
        select: {
          id: true,
          adminPin: true,
          kitchenPin: true,
          accessCredentialRevision: true,
        },
      }),
    );
    if (!establishment) {
      return NextResponse.json(
        { error: "Établissement inconnu (vérifiez le code)." },
        { status: 401 },
      );
    }

    const pin = normalizeEstablishmentPin(parsed.data.pin);
    if (pin.length === 0) {
      return NextResponse.json(
        { error: "Le code accès doit contenir des chiffres." },
        { status: 400 },
      );
    }

    const [adminOk, kitchenOk] = await Promise.all([
      verifyEstablishmentPin(pin, establishment.adminPin),
      verifyEstablishmentPin(pin, establishment.kitchenPin),
    ]);

    const role = loginRoleFromPinMatch(adminOk, kitchenOk, parsed.data.next);
    const matchedField: "adminPin" | "kitchenPin" | null =
      role === "ADMIN" ? "adminPin" : role === "KITCHEN" ? "kitchenPin" : null;

    if (!role || !matchedField) {
      return NextResponse.json({ error: "Code incorrect." }, { status: 401 });
    }

    clearLoginAttempts(rateKey);

    // Migration transparente : ancien PIN en clair → hash scrypt au premier login réussi.
    const stored =
      matchedField === "adminPin"
        ? establishment.adminPin
        : establishment.kitchenPin;
    if (!isHashedPin(stored)) {
      try {
        const hashed = await hashEstablishmentPin(pin);
        await runDbWrite(() =>
          db.establishment.update({
            where: { id: establishment.id },
            data: { [matchedField]: hashed },
          }),
        );
      } catch (upgradeErr) {
        console.error("[auth/login] pin upgrade", upgradeErr);
      }
    }

    const token = await signEstablishmentSession({
      kind: "establishment",
      role,
      establishmentId: establishment.id,
      accessCredentialRevision: establishment.accessCredentialRevision,
    });

    const redirectTo = loginRedirectTo(role, parsed.data.next);

    const cookieHeader = req.headers.get("cookie") ?? "";
    const cookieMap = parseCookieHeader(cookieHeader);
    const jar = await cookies();
    const getCookie = (name: string) =>
      jar.get(name)?.value ?? cookieMap[name];
    const { map: priorSessions } = readEstablishmentSessionsFromCookies(getCookie);

    const res = NextResponse.json({ redirectTo });
    applyEstablishmentLoginCookies(
      res,
      establishment.id,
      role,
      token,
      priorSessions,
    );
    return res;
  } catch (e) {
    console.error("[auth/login]", e);
    const dev = process.env.NODE_ENV === "development";

    if (e instanceof Error && e.message.includes("SESSION_SECRET")) {
      return NextResponse.json(
        {
          error:
            "SESSION_SECRET invalide côté serveur — vérifiez .env et redémarrez le serveur.",
        },
        { status: 500 },
      );
    }

    if (e instanceof Prisma.PrismaClientInitializationError) {
      return NextResponse.json(
        {
          error: dev
            ? `Base inaccessible : ${e.message.slice(0, 200)}`
            : "Impossible de joindre la base de données (DATABASE_URL).",
        },
        { status: 500 },
      );
    }

    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json(
        {
          error: dev
            ? `Erreur Prisma ${e.code} : ${e.message}`
            : "Erreur base de données à la connexion.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        error: dev
          ? `Erreur serveur : ${e instanceof Error ? e.message : String(e)}`
          : "Erreur serveur à la connexion. Vérifiez DATABASE_URL et SESSION_SECRET.",
      },
      { status: 500 },
    );
  }
}
