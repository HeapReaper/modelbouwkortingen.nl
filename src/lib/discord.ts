import "server-only";

import { randomBytes } from "node:crypto";
import { DEFAULT_LOCALE, hasLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { t } from "@/i18n/translate";
import { getPrisma } from "@/lib/db";
import { type Deal, getDealsAfter } from "@/lib/deals";
import { formatters } from "@/lib/format";
import { SITE_URL, siteUrl } from "@/lib/newsletter-mail";
import type { DealPreferences } from "@/lib/preferences";
import { outLink } from "@/lib/shops";
import { BACKGROUND, localizeDeals } from "@/lib/translate";

/**
 * Discord-meldingen: abonnees geven een webhook-URL op en krijgen elke nieuwe deal als embed.
 * Discord staat per webhook ongeveer 5 berichten per 2 seconden toe en 10 embeds per bericht.
 */

// Alleen voor lokaal testen te overschrijven; in productie altijd discord.com.
const API_ORIGIN = process.env.DISCORD_API_ORIGIN ?? "https://discord.com";
const BRAND_COLOR = 0xd2161e; // --primary uit globals.css
const EMBEDS_PER_MESSAGE = 10;
/** Maximaal zoveel deals per abonnee per ronde (5 minuten); de rest volgt in de volgende ronde. */
const DEALS_PER_RUN = 50;
const BERLINSKI_HOST_RE = /(^|\.)modellbau-berlinski\.de$/i;

/** Discord kan Berlinski-foto's niet altijd ophalen; serveer ze via onze eigen host. */
function discordImageUrl(imageUrl: string): string {
  try {
    const image = new URL(imageUrl);
    if (image.protocol === "https:" && BERLINSKI_HOST_RE.test(image.hostname)) {
      return `${SITE_URL}/api/afbeelding/berlinski?url=${encodeURIComponent(image.href)}`;
    }
  } catch {
    // Laat ongeldige URL's zoals voorheen ongemoeid; Discord negeert die dan.
  }
  return imageUrl;
}

const WEBHOOK_RE =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{17,20})\/([\w-]{50,100})\/?$/;

/** Normaliseert een webhook-URL naar discord.com, of null als het geen Discord-webhook is. */
export function parseWebhookUrl(
  raw: string,
): { id: string; url: string } | null {
  const value = raw.trim();
  let m = WEBHOOK_RE.exec(value);
  if (
    !m &&
    API_ORIGIN !== "https://discord.com" &&
    value.startsWith(API_ORIGIN)
  ) {
    m = WEBHOOK_RE.exec(`https://discord.com${value.slice(API_ORIGIN.length)}`);
  }
  if (!m) return null;
  return { id: m[1], url: `${API_ORIGIN}/api/webhooks/${m[1]}/${m[2]}` };
}

type DiscordEmbed = {
  title: string;
  url?: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  thumbnail?: { url: string };
  footer?: { text: string };
  timestamp?: string;
};

type PostResult =
  | { ok: true }
  | { ok: false; gone: boolean; retryAfterMs?: number; error: string };

export async function postWebhook(
  url: string,
  body: { content?: string; embeds: DiscordEmbed[] },
): Promise<PostResult> {
  const res = await fetch(`${url}?wait=true`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username: "Modelbouwkortingen.nl",
      avatar_url: `${SITE_URL}/discord-avatar.png`,
      allowed_mentions: { parse: [] },
      ...body,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return { ok: true };
  if (res.status === 429) {
    const data = (await res.json().catch(() => ({}))) as {
      retry_after?: number;
    };
    return {
      ok: false,
      gone: false,
      retryAfterMs: Math.ceil((data.retry_after ?? 5) * 1000),
      error: "rate limited",
    };
  }
  // 401/403/404: webhook verwijderd of token ongeldig; die komt niet meer terug.
  const gone = [401, 403, 404].includes(res.status);
  return { ok: false, gone, error: `HTTP ${res.status}` };
}

const truncate = (s: string, n: number) =>
  s.length > n ? `${s.slice(0, n - 1)}…` : s;

export function dealEmbed(deal: Deal, lang: Locale): DiscordEmbed {
  const d = getDictionary(lang).discord;
  const fmt = formatters(lang);
  const fields = [
    { name: d.embedPrice, value: fmt.euro(deal.price), inline: true },
    ...(deal.referencePrice
      ? [
          {
            name: d.embedWas,
            value: fmt.euro(deal.referencePrice),
            inline: true,
          },
        ]
      : []),
    {
      name: d.embedDiscount,
      value: `-${Math.round(deal.discountPercent)}% (${fmt.euro(deal.discountAmount)})`,
      inline: true,
    },
  ];
  return {
    title: truncate(deal.name, 256),
    url: outLink(deal, "discord", SITE_URL).href,
    description: `${t(d.embedAt, { shop: deal.shopName })} · [${d.embedHistory}](${siteUrl(lang, `/product/${deal.id}`)})`,
    color: BRAND_COLOR,
    fields,
    ...(deal.imageUrl?.startsWith("http")
      ? { thumbnail: { url: discordImageUrl(deal.imageUrl) } }
      : {}),
    footer: { text: "Modelbouwkortingen.nl" },
    ...(deal.dealSince ? { timestamp: deal.dealSince } : {}),
  };
}

/** Bij een fout de sleutel van de melding in dict.discord. */
export type SubscribeResult =
  | { ok: true; name: string | null }
  | { ok: false; error: "invalidUrl" | "unknownWebhook" | "cannotPost" };

/**
 * Koppelt een webhook (of zet een eerder afgemelde weer aan) en stuurt een welkomstbericht.
 * Met `userId` (ingelogd) hoort de webhook daarna bij dat account.
 */
export async function subscribeWebhook(
  raw: string,
  lang: Locale,
  userId?: number,
): Promise<SubscribeResult> {
  const parsed = parseWebhookUrl(raw);
  if (!parsed) {
    return { ok: false, error: "invalidUrl" };
  }
  // Bestaat de webhook? Discord geeft met het token de naam en het kanaal terug.
  const res = await fetch(parsed.url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    return { ok: false, error: "unknownWebhook" };
  }
  const info = (await res.json()) as {
    name?: string;
    guild_id?: string;
    channel_id?: string;
  };

  const prisma = getPrisma();
  const data = {
    webhookUrl: parsed.url,
    name: info.name ?? null,
    guildId: info.guild_id ?? null,
    channelId: info.channel_id ?? null,
    // Alleen deals vanaf nu, geen achterstand van vóór de aanmelding.
    cursorAt: new Date(),
    cursorProductId: BigInt(0),
    disabledAt: null,
    disabledReason: null,
    locale: lang,
    ...(userId ? { userId: BigInt(userId) } : {}),
  };
  const sub = await prisma.discordSubscriber.upsert({
    where: { webhookId: parsed.id },
    create: {
      webhookId: parsed.id,
      token: randomBytes(24).toString("base64url"),
      ...data,
    },
    update: data,
  });

  const d = getDictionary(lang).discord;
  const q = `?token=${encodeURIComponent(sub.token)}`;
  const unsubscribe = siteUrl(lang, "/discord/afmelden") + q;
  const preferences = siteUrl(lang, "/discord/voorkeuren") + q;
  const welcome = await postWebhook(parsed.url, {
    embeds: [
      {
        title: d.welcomeTitle,
        url: siteUrl(lang, "/aanbiedingen?sort=nieuw"),
        description: t(d.welcomeText, { url: unsubscribe, prefs: preferences }),
        color: BRAND_COLOR,
        footer: { text: "Modelbouwkortingen.nl" },
      },
    ],
  });
  if (!welcome.ok) {
    await prisma.discordSubscriber.update({
      where: { id: sub.id },
      data: { disabledAt: new Date(), disabledReason: welcome.error },
    });
    return { ok: false, error: "cannotPost" };
  }
  return { ok: true, name: info.name ?? null };
}

/** Voorkeuren van een webhook, of null bij een onbekende of uitgezette link. */
export async function getWebhookPreferences(
  token: string,
): Promise<(DealPreferences & { name: string | null }) | null> {
  const sub = await getPrisma().discordSubscriber.findUnique({
    where: { token },
    select: {
      name: true,
      categories: true,
      shops: true,
      minDiscount: true,
      disabledAt: true,
    },
  });
  if (!sub || sub.disabledAt) return null;
  return {
    name: sub.name,
    categories: sub.categories,
    shops: sub.shops,
    minDiscount: sub.minDiscount,
  };
}

export async function saveWebhookPreferences(
  token: string,
  prefs: DealPreferences,
): Promise<boolean> {
  const { count } = await getPrisma().discordSubscriber.updateMany({
    where: { token, disabledAt: null },
    data: prefs,
  });
  return count > 0;
}

export type AccountWebhook = DealPreferences & {
  /** Token van de webhook, voor het bestaande voorkeurenformulier en de afmeldlink. */
  token: string;
  name: string | null;
};

/** Actieve webhooks die bij het account horen, oudste eerst. */
export async function getAccountWebhooks(
  userId: number,
): Promise<AccountWebhook[]> {
  return getPrisma().discordSubscriber.findMany({
    where: { userId: BigInt(userId), disabledAt: null },
    orderBy: { id: "asc" },
    select: {
      token: true,
      name: true,
      categories: true,
      shops: true,
      minDiscount: true,
    },
  });
}

export async function unsubscribeWebhook(token: string): Promise<boolean> {
  const { count } = await getPrisma().discordSubscriber.updateMany({
    where: { token, disabledAt: null },
    data: { disabledAt: new Date(), disabledReason: "afgemeld" },
  });
  return count > 0;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let running = false;

export type DiscordRunResult = {
  status: "ok" | "busy";
  subscribers?: number;
  posted?: number;
  disabled?: number;
};

/**
 * Post de nieuwe deals naar alle actieve webhooks. Elke abonnee heeft een eigen cursor; die
 * schuift pas op na een geslaagd bericht, dus bij een storing gaat er niets verloren.
 */
export async function postNewDeals(): Promise<DiscordRunResult> {
  if (running) return { status: "busy" };
  running = true;
  try {
    const prisma = getPrisma();
    const subs = await prisma.discordSubscriber.findMany({
      where: { disabledAt: null },
      orderBy: { id: "asc" },
    });
    let posted = 0;
    let disabled = 0;
    for (const sub of subs) {
      const lang = hasLocale(sub.locale) ? sub.locale : DEFAULT_LOCALE;
      // In de taal van de site op het moment van koppelen.
      const deals = await localizeDeals(
        await getDealsAfter(
          sub.cursorAt,
          sub.cursorProductId,
          DEALS_PER_RUN,
          sub,
          { excludeBerlinskiTrucks: true },
        ),
        lang,
        BACKGROUND,
      );
      for (let i = 0; i < deals.length; i += EMBEDS_PER_MESSAGE) {
        const batch = deals.slice(i, i + EMBEDS_PER_MESSAGE);
        let result = await postWebhook(sub.webhookUrl, {
          embeds: batch.map((deal) => dealEmbed(deal, lang)),
        });
        if (!result.ok && result.retryAfterMs && result.retryAfterMs < 30_000) {
          await sleep(result.retryAfterMs);
          result = await postWebhook(sub.webhookUrl, {
            embeds: batch.map((deal) => dealEmbed(deal, lang)),
          });
        }
        if (!result.ok) {
          if (result.gone) {
            disabled++;
            await prisma.discordSubscriber.update({
              where: { id: sub.id },
              data: { disabledAt: new Date(), disabledReason: result.error },
            });
          } else {
            console.error(
              `[discord] webhook ${sub.webhookId}: ${result.error}, volgende ronde opnieuw`,
            );
          }
          break;
        }
        const last = batch[batch.length - 1];
        await prisma.discordSubscriber.update({
          where: { id: sub.id },
          data: {
            cursorAt: new Date(last.dealSince ?? Date.now()),
            cursorProductId: BigInt(last.id),
            lastPostedAt: new Date(),
          },
        });
        posted += batch.length;
        // Ruim binnen de limiet van ~5 berichten per 2 seconden per webhook blijven.
        await sleep(500);
      }
    }
    if (posted > 0 || disabled > 0) {
      console.info(
        `[discord] ${posted} deals gepost naar ${subs.length} webhooks (${disabled} uitgezet)`,
      );
    }
    return { status: "ok", subscribers: subs.length, posted, disabled };
  } finally {
    running = false;
  }
}
