import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { LOCALES, localePath } from "@/i18n/config";
import { getPrisma, isDbConfigured } from "@/lib/db";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://modelbouwkortingen.nl";

// Three locale URLs per product; 16,000 products keeps each sitemap below 50,000 URLs.
const PRODUCTS_PER_SITEMAP = 16_000;

const VISIBLE_PRODUCTS = {
  hidden: false,
  shop: { enabled: true },
};

export async function generateSitemaps() {
  await connection();
  if (!isDbConfigured()) return [];

  const count = await getPrisma().product.count({ where: VISIBLE_PRODUCTS });
  return Array.from(
    { length: Math.ceil(count / PRODUCTS_PER_SITEMAP) },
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
