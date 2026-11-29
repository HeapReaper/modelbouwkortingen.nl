import { ExternalLink, MessagesSquare } from "lucide-react";
import { getI18n } from "@/i18n/server";

const DISCORD_INVITE = "https://discord.gg/CxN5UhBCjb";

export async function DiscordCommunity() {
  const { dict } = await getI18n();

  return (
    <section className="mx-auto w-full max-w-7xl px-4">
      <div className="flex flex-col gap-6 rounded-3xl border bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-10">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <MessagesSquare className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
              {dict.home.discordTitle}
            </h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              {dict.home.discordText}
            </p>
          </div>
        </div>
        <a
          href={DISCORD_INVITE}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground transition hover:bg-primary/90"
        >
          {dict.home.discordButton}
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
