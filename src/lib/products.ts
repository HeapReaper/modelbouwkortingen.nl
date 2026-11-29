import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { MODEL_CATEGORIES, normalizeSku, searchBase } from "@/lib/compare";
import { getPrisma, isDbConfigured, num } from "@/lib/db";
import {
  hasSearchableTerm,
  searchNorm,
  searchTerms,
  termWhere,
} from "@/lib/deals";
import { demoDeals } from "@/lib/demo-data";
import { siteUrl } from "@/lib/newsletter-mail";
import { getShop, productLink } from "@/lib/shops";
import { localizeDeals } from "@/lib/translate";

export const PRODUCT_SORTS = [
  "relevantie",
  "prijs-laag",
  "prijs-hoog",
  "korting",
  "nieuw",
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const DEFAULT_PRODUCT_LIMIT = 24;
export const MAX_PRODUCT_LIMIT = 100;
const MAX_RELEVANCE_CANDIDATES = 500;

export type ProductSearchFilters = {
  q?: string;
  category?: string;
  shop?: string;
  brand?: string;
  inStock?: boolean;
  dealsOnly?: boolean;
  minDiscount?: number;
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
  page?: number;
  limit?: number;
  lang?: Locale;
};

export type ApiProduct = {
  id: number;
  name: string;
  originalName: string | null;
  brand: string | null;
  sku: string | null;
  price: number;
  oldPrice: number | null;
  referencePrice: number | null;
  discountAmount: number;
  discountPercent: number;
  isDeal: boolean;
  inStock: boolean | null;
  imageUrl: string | null;
  url: string;
  siteUrl: string;
  category: {
    slug: string;
    name: string;
  };
  shopCategory: string | null;
  supplier: {
    slug: string;
    name: string;
    url: string | null;
    country: string | null;
  };
  dealSince: string | null;
  lastSeenAt: string;
};

export type ProductSearchResult = {
  query: string | null;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  truncated: boolean;
  tooShort: boolean;
  products: ApiProduct[];
};

const PRODUCT_SELECT = {
  id: true,
  name: true,
  brand: true,
  sku: true,
  url: true,
  imageUrl: true,
  price: true,
  oldPrice: true,
  referencePrice: true,
  discountAmount: true,
  discountPercent: true,
  isDeal: true,
  inStock: true,
  categorySlug: true,
  shopCategory: true,
  dealSince: true,
  lastSeenAt: true,
  shop: { select: { slug: true, name: true } },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>;

type RawProductItem = {
  id: number;
  name: string;
  brand: string | null;
  sku: string | null;
  url: string;
  imageUrl: string | null;
  price: number;
  oldPrice: number | null;
  referencePrice: number | null;
  discountAmount: number;
  discountPercent: number;
  isDeal: boolean;
  inStock: boolean | null;
  categorySlug: string;
  shopCategory: string | null;
  shopSlug: string;
  shopName: string;
  dealSince: string | null;
  lastSeenAt: string;
  originalName?: string;
};

const DB_ORDER_BY: Record<
  Exclude<ProductSort, "relevantie">,
  Prisma.ProductOrderByWithRelationInput[]
> = {
  "prijs-laag": [{ price: "asc" }, { id: "asc" }],
  "prijs-hoog": [{ price: "desc" }, { id: "asc" }],
  korting: [
    { discountPercent: "desc" },
    { discountAmount: "desc" },
    { id: "asc" },
  ],
  nieuw: [
    { dealSince: { sort: "desc", nulls: "last" } },
    { lastSeenAt: "desc" },
    { id: "desc" },
  ],
};

function toRawItem(r: ProductRow): RawProductItem {
  return {
    id: num(r.id),
    name: r.name,
    brand: r.brand,
    sku: r.sku,
    url: r.url,
    imageUrl: r.imageUrl,
    price: num(r.price),
    oldPrice: num(r.oldPrice),
    referencePrice: num(r.referencePrice),
    discountAmount: num(r.discountAmount),
    discountPercent: num(r.discountPercent),
    isDeal: r.isDeal,
    inStock: r.inStock,
    categorySlug: r.categorySlug,
    shopCategory: r.shopCategory,
    shopSlug: r.shop.slug,
    shopName: r.shop.name,
    dealSince: r.dealSince?.toISOString() ?? null,
    lastSeenAt: r.lastSeenAt.toISOString(),
  };
}

function toApiProduct(
  item: RawProductItem,
  lang: Locale,
  dict: ReturnType<typeof getDictionary>,
): ApiProduct {
  const shopInfo = getShop(item.shopSlug);
  return {
    id: item.id,
    name: item.name,
    originalName: item.originalName ?? null,
    brand: item.brand,
    sku: item.sku,
    price: item.price,
    oldPrice: item.oldPrice,
    referencePrice: item.referencePrice,
    discountAmount: item.discountAmount,
    discountPercent: item.discountPercent,
    isDeal: item.isDeal,
    inStock: item.inStock,
    imageUrl: item.imageUrl,
    url: productLink({
      url: item.url,
      shopSlug: item.shopSlug,
      categorySlug: item.categorySlug,
    }).href,
    siteUrl: siteUrl(lang, `/product/${item.id}`),
    category: {
      slug: item.categorySlug,
      name: dict.categories[item.categorySlug]?.name ?? item.categorySlug,
    },
    shopCategory: item.shopCategory,
    supplier: {
      slug: item.shopSlug,
      name: item.shopName,
      url: shopInfo?.url ?? null,
      country: shopInfo?.country ?? null,
    },
    dealSince: item.dealSince,
    lastSeenAt: item.lastSeenAt,
  };
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function relevanceScore(
  q: string,
  terms: string[],
  item: Pick<
    RawProductItem,
    "name" | "brand" | "sku" | "categorySlug" | "isDeal" | "inStock"
  >,
): number {
  const skus = new Set(
    [q, ...terms].map(normalizeSku).filter((s): s is string => s !== null),
  );
  const name = item.name.toLowerCase();
  const brand = item.brand?.toLowerCase() ?? "";
  let score = 0;
  if (item.sku && skus.has(normalizeSku(item.sku) ?? "")) score += 1000;
  for (const t of terms) {
    if (name.startsWith(t)) score += 15;
    else if (new RegExp(`\\b${escapeRegExp(t)}\\b`).test(name)) score += 10;
    else if (name.includes(t)) score += 5;
    if (brand === t) score += 12;
  }
  if (MODEL_CATEGORIES.includes(item.categorySlug)) score += 20;
  if (item.isDeal) score += 8;
  if (item.inStock !== false) score += 4;
  return score;
}

function sortRawItems(
  items: RawProductItem[],
  sort: ProductSort,
  q: string,
  terms: string[],
) {
  if (sort === "prijs-laag") {
    items.sort((a, b) => a.price - b.price || a.id - b.id);
  } else if (sort === "prijs-hoog") {
    items.sort((a, b) => b.price - a.price || a.id - b.id);
  } else if (sort === "korting") {
    items.sort(
      (a, b) =>
        b.discountPercent - a.discountPercent ||
        b.discountAmount - a.discountAmount ||
        a.id - b.id,
    );
  } else if (sort === "nieuw") {
    items.sort(
      (a, b) =>
        (b.dealSince ?? "").localeCompare(a.dealSince ?? "") || b.id - a.id,
    );
  } else {
    const scores = new Map(
      items.map((item) => [item.id, relevanceScore(q, terms, item)]),
    );
    items.sort(
      (a, b) =>
        (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) ||
        a.price - b.price ||
        a.id - b.id,
    );
  }
}

function buildWhere(
  f: ProductSearchFilters,
  terms: string[],
): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [searchBase(f.inStock)];
  if (f.category) and.push({ categorySlug: f.category });
  if (f.shop) and.push({ shop: { enabled: true, slug: f.shop } });
  if (f.brand) and.push({ brand: { equals: f.brand, mode: "insensitive" } });
  if (f.dealsOnly) and.push({ isDeal: true });
  if (f.minDiscount) and.push({ discountPercent: { gte: f.minDiscount } });
  if (f.minPrice !== undefined) and.push({ price: { gte: f.minPrice } });
  if (f.maxPrice !== undefined) and.push({ price: { lte: f.maxPrice } });
  for (const term of terms) and.push(termWhere(term));
  return { AND: and };
}

async function queryProductsByRelevance(
  f: ProductSearchFilters,
  terms: string[],
  page: number,
  limit: number,
): Promise<{ items: RawProductItem[]; total: number; truncated: boolean }> {
  const prisma = getPrisma();
  const baseWhere = buildWhere(f, terms);
  const fetchBucket = (catFilter?: Prisma.ProductWhereInput) =>
    prisma.product.findMany({
      select: PRODUCT_SELECT,
      where: catFilter ? { AND: [baseWhere, catFilter] } : baseWhere,
      orderBy: [{ isDeal: "desc" }, { price: "asc" }, { id: "asc" }],
      take: MAX_RELEVANCE_CANDIDATES + 1,
    });

  // Modellen apart ophalen zodat goedkope onderdelen complete modellen niet verdringen.
  const buckets = f.category
    ? [await fetchBucket()]
    : await Promise.all([
        fetchBucket({ categorySlug: { in: MODEL_CATEGORIES } }),
        fetchBucket({ categorySlug: { notIn: MODEL_CATEGORIES } }),
      ]);
  const truncated = buckets.some((b) => b.length > MAX_RELEVANCE_CANDIDATES);
  const candidates = buckets
    .flatMap((b) => b.slice(0, MAX_RELEVANCE_CANDIDATES))
    .map(toRawItem);

  sortRawItems(candidates, "relevantie", f.q ?? "", terms);
  const total = candidates.length;
  const start = (page - 1) * limit;
  return {
    items: candidates.slice(start, start + limit),
    total,
    truncated,
  };
}

function queryDemoProducts(
  f: ProductSearchFilters,
  terms: string[],
  sort: ProductSort,
  page: number,
  limit: number,
): { items: RawProductItem[]; total: number; truncated: boolean } {
  const now = new Date().toISOString();
  const items: RawProductItem[] = demoDeals()
    .filter(
      (d) =>
        (!f.category || d.categorySlug === f.category) &&
        (!f.shop || d.shopSlug === f.shop) &&
        (!f.brand ||
          (d.brand !== null &&
            d.brand.toLowerCase() === f.brand.toLowerCase())) &&
        (!f.inStock || d.inStock !== false) &&
        (!f.minDiscount || d.discountPercent >= f.minDiscount) &&
        (f.minPrice === undefined || d.price >= f.minPrice) &&
        (f.maxPrice === undefined || d.price <= f.maxPrice) &&
        terms.every((t) =>
          searchNorm(`${d.name} ${d.brand ?? ""}`).includes(searchNorm(t)),
        ),
    )
    .map((d) => ({
      id: d.id,
      name: d.name,
      brand: d.brand,
      sku: d.sku,
      url: d.url,
      imageUrl: d.imageUrl,
      price: d.price,
      oldPrice: d.oldPrice,
      referencePrice: d.referencePrice,
      discountAmount: d.discountAmount,
      discountPercent: d.discountPercent,
      isDeal: d.isDeal,
      inStock: d.inStock,
      categorySlug: d.categorySlug,
      shopCategory: d.shopCategory,
      shopSlug: d.shopSlug,
      shopName: d.shopName,
      dealSince: d.dealSince,
      lastSeenAt: now,
    }));

  sortRawItems(items, sort, f.q ?? "", terms);
  const total = items.length;
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    total,
    truncated: false,
  };
}

export async function searchProducts(
  filters: ProductSearchFilters,
): Promise<ProductSearchResult> {
  const query = filters.q?.trim() || null;
  const terms = searchTerms(query ?? undefined);
  const limit = Math.min(
    MAX_PRODUCT_LIMIT,
    Math.max(1, Math.floor(filters.limit ?? DEFAULT_PRODUCT_LIMIT)),
  );
  const requestedPage = Math.max(1, Math.floor(filters.page ?? 1));
  const lang = filters.lang ?? DEFAULT_LOCALE;
  const sort: ProductSort = filters.sort ?? (query ? "relevantie" : "nieuw");

  if (query !== null && !hasSearchableTerm(terms)) {
    return {
      query,
      page: 1,
      limit,
      total: 0,
      totalPages: 0,
      truncated: false,
      tooShort: true,
      products: [],
    };
  }

  let items: RawProductItem[];
  let total: number;
  let truncated = false;

  if (!isDbConfigured()) {
    const demo = queryDemoProducts(filters, terms, sort, requestedPage, limit);
    items = demo.items;
    total = demo.total;
  } else if (sort === "relevantie" && query !== null) {
    const res = await queryProductsByRelevance(
      filters,
      terms,
      requestedPage,
      limit,
    );
    items = res.items;
    total = res.total;
    truncated = res.truncated;
  } else {
    const prisma = getPrisma();
    const where = buildWhere(filters, terms);
    const dbSort = sort === "relevantie" ? "nieuw" : sort;
    const [rows, count] = await Promise.all([
      prisma.product.findMany({
        select: PRODUCT_SELECT,
        where,
        orderBy: DB_ORDER_BY[dbSort],
        take: limit,
        skip: (requestedPage - 1) * limit,
      }),
      prisma.product.count({ where }),
    ]);
    items = rows.map(toRawItem);
    total = count;
  }

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const localized = await localizeDeals(items, lang, { waitMs: 800 });
  const dict = getDictionary(lang);

  return {
    query,
    page: requestedPage,
    limit,
    total,
    totalPages,
    truncated,
    tooShort: false,
    products: localized.map((item) => toApiProduct(item, lang, dict)),
  };
}
