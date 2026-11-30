const BERLINSKI_HOST_RE = /(^|\.)modellbau-berlinski\.de$/i;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Proxy voor Berlinski-productfoto's die Discord niet rechtstreeks kan ophalen. */
export async function GET(request: Request) {
  const rawUrl = new URL(request.url).searchParams.get("url");
  if (!rawUrl) return new Response("Bad request", { status: 400 });

  let imageUrl: URL;
  try {
    imageUrl = new URL(rawUrl);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (imageUrl.protocol !== "https:" || !BERLINSKI_HOST_RE.test(imageUrl.hostname)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const upstream = await fetch(imageUrl, {
      headers: {
        accept: "image/*",
        "user-agent":
          "Mozilla/5.0 (compatible; ModelbouwkortingenBot/1.0; +https://modelbouwkortingen.nl)",
      },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok || !upstream.body) {
      return new Response("Image unavailable", { status: 502 });
    }

    const contentType = upstream.headers.get("content-type")?.split(";")[0].trim();
    if (!contentType?.startsWith("image/")) {
      return new Response("Unsupported media type", { status: 502 });
    }
    const declaredLength = Number(upstream.headers.get("content-length"));
    if (declaredLength > MAX_IMAGE_BYTES) {
      return new Response("Image too large", { status: 413 });
    }

    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        return new Response("Image too large", { status: 413 });
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new Response(bytes, {
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 502 });
  }
}
