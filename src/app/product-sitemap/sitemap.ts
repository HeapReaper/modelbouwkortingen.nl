import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { LOCALES, localePath } from "@/i18n/config";
import { getPrisma, isDbConfigured } from "@/lib/db";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://modelbouwkortingen.nl";

// Three locale URLs per product; 16,000 products keeps each sitemap below 50,000 URLs.
const PRODUCTS_PER_SITEMAP = 16_000;
// generateSitemaps runs during build, when this project deliberately has no database.
// Reserve enough sitemap IDs for up to 1,024,000 products; empty shards return an empty URL set.
const DEFAULT_SITEMAP_COUNT = 64;

const VISIBLE_PRODUCTS = {
  hidden: false,
  shop: { enabled: true },
};

export async function generateSitemaps() {
  const configuredCount = Number(process.env.PRODUCT_SITEMAP_COUNT);
  const count =
    Number.isSafeInteger(configuredCount) && configuredCount > 0
      ? Math.min(configuredCount, 10_000)
      : DEFAULT_SITEMAP_COUNT;
  return Array.from(
    { length: count },
    (_, id) => ({ id }),
  );
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  await connection();
  if (!isDbConfigured()) return [];

  const sitemapId = Number(await id);
  if (!Number.isSafeInteger(sitemapId) || sitemapId < 0) return [];

  const products = await getPrisma().product.findMany({
    where: VISIBLE_PRODUCTS,
    select: { id: true, updatedAt: true },
    orderBy: { id: "asc" },
    skip: sitemapId * PRODUCTS_PER_SITEMAP,
    take: PRODUCTS_PER_SITEMAP,
  });

  return products.flatMap(({ id: productId, updatedAt }) => {
    const path = `/product/${productId}`;
    const languages = Object.fromEntries(
      LOCALES.map((lang) => [lang, siteUrl + localePath(lang, path)]),
    );
    return LOCALES.map((lang) => ({
      url: siteUrl + localePath(lang, path),
      lastModified: updatedAt,
      alternates: { languages },
    }));
  });
}
