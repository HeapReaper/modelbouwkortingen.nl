import Link from "next/link";
import { getI18n } from "@/i18n/server";

/** Extra uitleg voor Nederlandse bezoekers van onze eigen zoektools. */
export async function ComparisonGuide({ kind }: { kind: "price" | "parts" }) {
  const { lang, href } = await getI18n();
  if (lang !== "nl") return null;

  const isParts = kind === "parts";
  return (
    <section className="mx-auto w-full max-w-5xl rounded-2xl border bg-card p-6 sm:p-8">
      <h2 className="text-xl font-black">
        {isParts ? "Zo vind je het juiste RC-onderdeel" : "Zo vergelijk je RC-prijzen"}
      </h2>
      <div className="mt-3 flex max-w-3xl flex-col gap-3 text-muted-foreground">
        {isParts ? (
          <>
            <p>
              Begin bij voorkeur met het artikelnummer van de fabrikant. Dat is
              meestal nauwkeuriger dan alleen een modelnaam. Heb je dat niet,
              zoek dan op merk en model en voeg daarna een onderdeelnaam toe,
              bijvoorbeeld “Losi Mini-T tandwiel”.
            </p>
            <p>
              Gebruik de filters om resultaten per categorie of webshop te
              bekijken. Met “Alleen op voorraad” en “Alleen aanbiedingen” kun
              je het aanbod verder beperken. Een onbekende voorraadstatus
              betekent dat de webshop die informatie niet duidelijk meegaf.
            </p>
          </>
        ) : (
          <>
            <p>
              Zoek op merk, model of artikelnummer. De vergelijking groepeert
              vermeldingen op artikelnummer waar dat beschikbaar is; controleer
              altijd ook de productnaam, uitvoering en inhoud van de verpakking.
              Producten met vergelijkbare namen zijn niet per se hetzelfde.
            </p>
            <p>
              Sorteer op laagste productprijs of op het aantal webshops en
              filter desgewenst op voorraad. Verzendkosten tellen alleen mee
              wanneer we die kennen. Controleer daarom vóór je bestelt de
              totaalprijs en actuele voorraad op de website van de winkel.
            </p>
          </>
        )}
        <p>
          Onze prijzen en kortingen komen uit eigen waarnemingen bij de winkels.
          Lees hoe we gegevens verzamelen en kortingen berekenen op de pagina{" "}
          <Link href={href("/over")} className="font-semibold text-primary underline">
            Hoe werkt het?
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
