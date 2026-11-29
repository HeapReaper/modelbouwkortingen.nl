import { connection, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, hasLocale } from "@/i18n/config";
import { isApiAuthorized } from "@/lib/admin-auth";
import { getCategory } from "@/lib/categories";
import {
  DEFAULT_PRODUCT_LIMIT,
  MAX_PRODUCT_LIMIT,
  PRODUCT_SORTS,
  type ProductSearchFilters,
  type ProductSort,
  searchProducts,
} from "@/lib/products";
import { getShop } from "@/lib/shops";

type RawInput = Record<string, unknown>;

function pick(input: RawInput, ...keys: string[]): unknown {
  for (const key of keys) {
    if (input[key] !== undefined && input[key] !== null && input[key] !== "") {
      return input[key];
    }
  }
  return undefined;
}

function asString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asBool(v: unknown): boolean | undefined {
  if (typeof v === "boolean") return v;
  if (typeof v === "number")
    return v === 1 ? true : v === 0 ? false : undefined;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "1" || s === "true" || s === "ja") return true;
    if (s === "0" || s === "false" || s === "nee") return false;
  }
  return undefined;
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string") {
    const n = Number(v.trim().replace(",", "."));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

type ParseResult =
  | { ok: true; filters: ProductSearchFilters }
  | { ok: false; error: string; message: string };

function parseInput(input: RawInput): ParseResult {
  const q = asString(pick(input, "q", "query"))?.slice(0, 100);

  const rawCategory = asString(pick(input, "categorie", "category"));
  let category: string | undefined;
  if (rawCategory) {
    const cat = getCategory(rawCategory);
    if (!cat) {
      return {
        ok: false,
        error: "invalid_category",
        message: `Onbekende categorie: ${rawCategory}`,
      };
    }
    category = cat.slug;
  }

  const rawShop = asString(pick(input, "shop", "leverancier", "supplier"));
  let shop: string | undefined;
  if (rawShop) {
    const found = getShop(rawShop);
    if (!found) {
      return {
        ok: false,
        error: "invalid_shop",
        message: `Onbekende leverancier: ${rawShop}`,
      };
    }
    shop = found.slug;
  }

  const brand = asString(pick(input, "merk", "brand"))?.slice(0, 100);

  const rawSort = asString(pick(input, "sort"));
  let sort: ProductSort | undefined;
  if (rawSort) {
    if (!(PRODUCT_SORTS as readonly string[]).includes(rawSort)) {
      return {
        ok: false,
        error: "invalid_sort",
        message: `Ongeldige sortering. Kies uit: ${PRODUCT_SORTS.join(", ")}.`,
      };
    }
    sort = rawSort as ProductSort;
  }

  const rawLang = asString(pick(input, "lang"));
  let lang = DEFAULT_LOCALE;
  if (rawLang) {
    if (!hasLocale(rawLang)) {
      return {
        ok: false,
        error: "invalid_lang",
        message: "Ongeldige taal. Kies uit: nl, en, de.",
      };
    }
    lang = rawLang;
  }

  const rawPage = asNumber(pick(input, "pagina", "page"));
  const page = rawPage !== undefined ? Math.max(1, Math.floor(rawPage)) : 1;

  const rawLimit = asNumber(pick(input, "limit"));
  const limit =
    rawLimit !== undefined
      ? Math.min(MAX_PRODUCT_LIMIT, Math.max(1, Math.floor(rawLimit)))
      : DEFAULT_PRODUCT_LIMIT;

  const minDiscount = asNumber(pick(input, "korting", "minDiscount"));
  const minPrice = asNumber(pick(input, "min", "minPrijs", "minPrice"));
  const maxPrice = asNumber(pick(input, "max", "maxPrijs", "maxPrice"));

  return {
    ok: true,
    filters: {
      q,
      category,
      shop,
      brand,
      inStock: asBool(pick(input, "voorraad", "inStock")),
      dealsOnly: asBool(pick(input, "deals", "dealsOnly")),
      minDiscount:
        minDiscount !== undefined && minDiscount > 0 ? minDiscount : undefined,
      minPrice: minPrice !== undefined && minPrice >= 0 ? minPrice : undefined,
      maxPrice: maxPrice !== undefined && maxPrice > 0 ? maxPrice : undefined,
      sort,
      page,
      limit,
      lang,
    },
  };
}

function searchParamsToRecord(sp: URLSearchParams): RawInput {
  const out: RawInput = {};
  for (const [key, value] of sp.entries()) {
    if (!(key in out)) out[key] = value;
  }
  return out;
}

async function handleSearch(request: NextRequest, input: RawInput) {
  if (!isApiAuthorized(request.headers.get("authorization"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const parsed = parseInput(input);
  if (!parsed.ok) {
    return Response.json(
      { error: parsed.error, message: parsed.message },
      { status: 400 },
    );
  }

  try {
    const result = await searchProducts(parsed.filters);
    if (result.tooShort) {
      return Response.json(
        {
          error: "query_too_short",
          message: "Zoekterm moet minstens 3 tekens bevatten.",
        },
        { status: 400 },
      );
    }
    return Response.json(
      {
        query: result.query,
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
        truncated: result.truncated,
        products: result.products,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[api/producten] zoeken mislukt", err);
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}

/**
 * Zoekt producten in het volledige assortiment en geeft JSON terug.
 * Beveiligd met `Authorization: Bearer <INTERNAL_API_TOKEN>` (of admin-login).
 */
export async function GET(request: NextRequest) {
  await connection();
  return handleSearch(
    request,
    searchParamsToRecord(request.nextUrl.searchParams),
  );
}

/**
 * Zelfde zoekopdracht als GET, maar met filters in de JSON-body (aangevuld vanuit query-params).
 */
export async function POST(request: NextRequest) {
  await connection();
  const queryInput = searchParamsToRecord(request.nextUrl.searchParams);
  let bodyInput: RawInput = {};
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return Response.json(
          { error: "invalid_json", message: "JSON-body moet een object zijn." },
          { status: 400 },
        );
      }
      bodyInput = parsed as RawInput;
    } catch {
      return Response.json(
        { error: "invalid_json", message: "Ongeldige JSON-body." },
        { status: 400 },
      );
    }
  }
  return handleSearch(request, { ...queryInput, ...bodyInput });
}
