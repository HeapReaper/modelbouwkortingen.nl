import { Flame, Sparkles } from "lucide-react";
import { Suspense } from "react";
import { DealGridSkeleton } from "@/components/deals/DealGrid";
import { DealRow } from "@/components/deals/DealRow";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { DiscordCommunity } from "@/components/home/DiscordCommunity";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { NewsletterSignup } from "@/components/newsletter/NewsletterSignup";
import { FeaturedDeals } from "@/components/promo/FeaturedDeals";
import { FeaturedShops } from "@/components/promo/FeaturedShops";
import { getI18n } from "@/i18n/server";
import { getCategory, RC_MODEL_CATEGORIES } from "@/lib/categories";
import { getNewestDeals, getTopDeals } from "@/lib/deals";
import { localizeDeals } from "@/lib/translate";

export default function Home() {
  return (
    <div className="flex flex-col gap-14 pb-4 sm:gap-20">
      <Hero />

      {/* Betaalde plaatsingen; zonder lopende promoties rendert dit niets. */}
      <Suspense fallback={null}>
        <FeaturedDeals />
      </Suspense>

      {RC_MODEL_CATEGORIES.map((slug) => (
        <Suspense key={slug} fallback={<RowSkeleton />}>
          <CategoryDealsRow slug={slug} />
        </Suspense>
      ))}

      <Suspense fallback={<RowSkeleton />}>
        <TopDealsRow />
      </Suspense>

      <Suspense fallback={<RowSkeleton />}>
        <NewestDealsRow />
      </Suspense>

      <NewsletterSignup />
      <DiscordCommunity />

      <CategoryGrid />
      <Suspense fallback={null}>
        <FeaturedShops />
      </Suspense>
      <HowItWorks />
    </div>
  );
}

async function CategoryDealsRow({ slug }: { slug: string }) {
  const { lang, dict } = await getI18n();
  const deals = await localizeDeals(await getTopDeals(12, [slug], true), lang);
  const category = getCategory(slug);
  const Icon = category?.icon ?? Flame;
  return (
    <DealRow
      title={`${dict.categories[slug].name} ${dict.home.dealsSuffix}`}
      subtitle={dict.categories[slug].description}
      href={`/categorie/${slug}`}
      deals={deals}
      icon={<Icon className="size-7 text-primary" />}
    />
  );
}

async function TopDealsRow() {
  const { lang, dict } = await getI18n();
  const deals = await localizeDeals(await getTopDeals(12), lang);
  return (
    <DealRow
      title={dict.home.topTitle}
      subtitle={dict.home.topSubtitle}
      href="/aanbiedingen?sort=korting"
      deals={deals}
      icon={<Flame className="size-7 text-primary" />}
    />
  );
}

async function NewestDealsRow() {
  const { lang, dict } = await getI18n();
  const deals = await localizeDeals(await getNewestDeals(12), lang);
  return (
    <DealRow
      title={dict.home.newTitle}
      subtitle={dict.home.newSubtitle}
      href="/aanbiedingen?sort=nieuw"
      deals={deals}
      icon={<Sparkles className="size-7 text-primary" />}
    />
  );
}

function RowSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4">
      <div className="mb-4 h-9 w-64 animate-pulse rounded bg-muted" />
      <DealGridSkeleton count={4} />
    </div>
  );
}
