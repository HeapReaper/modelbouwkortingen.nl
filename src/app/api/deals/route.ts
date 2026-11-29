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

const CATEGORY_ALIASES: Record<string, string> = {
  auto: "rc-autos",
  autos: "rc-autos",
  drone: "drones",
  heli: "helicopters",
  helicopter: "helicopters",
  vliegtuig: "vliegtuigen",
  vliegtuigjes: "vliegtuigen",
  boot: "boten",
};

function pick(input: RawInput, ...keys: string[]): unknown {
  for (const key of keys) {
    if (input[key] !== undefined && input[key] !== null && input[key] !== "") {
      return input[key];
    }
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asBool(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "number")
    return value === 1 ? true : value === 0 ? false : undefined;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["1", "true", "ja"].includes(normalized)) return true;
    if (["0", "false", "nee"].includes(normalized)) return false;
  }
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number")
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") {
    const number = Number(value.trim().replace(",", "."));
    return Number.isFinite(number) ? number : undefined;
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
    const normalizedCategory = rawCategory.toLowerCase();
    const cat = getCategory(
      CATEGORY_ALIASES[normalizedCategory] ?? normalizedCategory,
    );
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
      dealsOnly: true,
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

function searchParamsToRecord(params: URLSearchParams): RawInput {
  const input: RawInput = {};
  for (const [key, value] of params.entries()) {
    if (!(key in input)) input[key] = value;
  }
  return input;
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
        deals: result.products,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[api/deals] zoeken mislukt", err);
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}

/** Dealzoek-API; gebruikt dezelfde filters als /api/producten maar beperkt tot actieve deals. */
export async function GET(request: NextRequest) {
  await connection();
  return handleSearch(
    request,
    searchParamsToRecord(request.nextUrl.searchParams),
  );
}

/** Zelfde als GET, met filters in de JSON-body en queryparameters als aanvulling. */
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
