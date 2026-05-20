import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const url = new URL(req.url);
    const action = url.pathname.replace("/card-prices", "").replace("/", "");

    if (req.method === "GET" && action === "search") {
      const query = url.searchParams.get("q");
      if (!query) {
        return new Response(JSON.stringify({ error: "Missing query param 'q'" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: cards, error } = await supabase
        .from("cards")
        .select("*, card_variants(*), card_prices(*)")
        .or(`player_name.ilike.%${query}%,card_set.ilike.%${query}%,card_number.ilike.%${query}%`)
        .limit(20);

      if (error) throw error;
      return new Response(JSON.stringify({ cards }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "live-prices") {
      const cardId = url.searchParams.get("card_id");
      const variantId = url.searchParams.get("variant_id");

      if (!cardId) {
        return new Response(JSON.stringify({ error: "Missing card_id" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let priceQuery = supabase
        .from("card_prices")
        .select("*")
        .eq("card_id", cardId)
        .order("recorded_at", { ascending: false })
        .limit(50);

      if (variantId) {
        priceQuery = priceQuery.eq("variant_id", variantId);
      }

      const { data: prices, error } = await priceQuery;
      if (error) throw error;

      const { data: variants, error: vError } = await supabase
        .from("card_variants")
        .select("*")
        .eq("card_id", cardId);

      if (vError) throw vError;

      const { data: card, error: cError } = await supabase
        .from("cards")
        .select("*")
        .eq("id", cardId)
        .maybeSingle();

      if (cError) throw cError;

      return new Response(JSON.stringify({ card, variants, prices }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "trending") {
      const { data: trending, error } = await supabase
        .from("trending_cards")
        .select("*, cards(*, card_variants(*))")
        .eq("snapshot_date", new Date().toISOString().split("T")[0])
        .order("rank")
        .limit(100);

      if (error) throw error;

      return new Response(JSON.stringify({ trending }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "POST" && action === "fetch-prices") {
      const body = await req.json();
      const { player_name, card_year, card_set, card_number } = body;

      if (!player_name) {
        return new Response(JSON.stringify({ error: "player_name required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const searchQuery = [player_name, card_year, card_set, card_number, "fodboldkort"]
        .filter(Boolean)
        .join(" ");

      const [cardladderResults, point130Results, ebaySoldResults] = await Promise.all([
        scrapeCardLadder(searchQuery),
        scrape130Point(searchQuery),
        scrapeEbaySold(searchQuery),
      ]);

      let cardRecord;
      const { data: existingCard } = await supabase
        .from("cards")
        .select("id")
        .eq("player_name", player_name)
        .eq("card_year", card_year || 0)
        .eq("card_set", card_set || "")
        .eq("card_number", card_number || "")
        .maybeSingle();

      if (existingCard) {
        cardRecord = existingCard;
      } else {
        const { data: newCard, error: insertError } = await supabase
          .from("cards")
          .insert({
            player_name,
            card_year: card_year || 0,
            card_set: card_set || "",
            card_number: card_number || "",
          })
          .select()
          .single();
        if (insertError) throw insertError;
        cardRecord = newCard;
      }

      const allResults = [
        ...cardladderResults.map((r) => ({ ...r, source: "cardladder" as const })),
        ...point130Results.map((r) => ({ ...r, source: "130point" as const })),
        ...ebaySoldResults.map((r) => ({ ...r, source: "ebay_sold" as const })),
      ];

      const priceInserts = allResults.map((r) => ({
        card_id: cardRecord.id,
        source: r.source,
        price_cents: Math.round(r.price * 100),
        listing_url: r.url || "",
        sale_type: "sold",
      }));

      if (priceInserts.length > 0) {
        const { error: priceError } = await supabase
          .from("card_prices")
          .insert(priceInserts);
        if (priceError) throw priceError;
      }

      const { data: allPrices } = await supabase
        .from("card_prices")
        .select("*")
        .eq("card_id", cardRecord.id)
        .order("recorded_at", { ascending: false })
        .limit(50);

      const { data: allVariants } = await supabase
        .from("card_variants")
        .select("*")
        .eq("card_id", cardRecord.id);

      return new Response(
        JSON.stringify({
          card: cardRecord,
          variants: allVariants || [],
          prices: allPrices || [],
          cardladder_results: cardladderResults,
          "130point_results": point130Results,
          ebay_sold_results: ebaySoldResults,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (req.method === "POST" && action === "add-variant") {
      const body = await req.json();
      const { card_id, variant_name, variant_type, print_run, is_numbered } = body;

      if (!card_id || !variant_name) {
        return new Response(JSON.stringify({ error: "card_id and variant_name required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: variant, error } = await supabase
        .from("card_variants")
        .insert({ card_id, variant_name, variant_type: variant_type || "parallel", print_run, is_numbered: is_numbered || false })
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ variant }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// ─── CardLadder scraper ────────────────────────────────────────────
// CardLadder exposes a public search endpoint and card pages with
// recent sale data in the HTML. We fetch the search page and parse
// results from the JSON embedded in the page or the API response.
async function scrapeCardLadder(query: string): Promise<CompResult[]> {
  try {
    const res = await fetch(
      `https://www.cardladder.com/api/search?q=${encodeURIComponent(query)}&limit=10`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "application/json",
        },
      }
    );

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.results)) {
        return data.results.slice(0, 8).map((item: any) => ({
          price: parseFloat(item.lastSale ?? item.price ?? "0"),
          url: item.url ?? `https://www.cardladder.com/card/${item.id}`,
          title: item.title ?? item.name ?? "",
          date: item.lastSaleDate ?? "",
        }));
      }
    }

    // Fallback: scrape the card page HTML for embedded sale data
    const pageRes = await fetch(
      `https://www.cardladder.com/search?q=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html",
        },
      }
    );

    if (pageRes.ok) {
      const html = await pageRes.text();
      return parseCardLadderHTML(html, query);
    }

    return [];
  } catch {
    return [];
  }
}

function parseCardLadderHTML(html: string, query: string): CompResult[] {
  const results: CompResult[] = [];
  // Try to extract JSON-LD or __NEXT_DATA__ from the page
  const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (nextDataMatch) {
    try {
      const json = JSON.parse(nextDataMatch[1]);
      const items = json?.props?.pageProps?.results ?? json?.props?.pageProps?.cards ?? [];
      for (const item of items.slice(0, 8)) {
        results.push({
          price: parseFloat(item.lastSale ?? item.price ?? "0"),
          url: `https://www.cardladder.com/card/${item.id ?? item.slug}`,
          title: item.title ?? item.name ?? "",
          date: item.lastSaleDate ?? "",
        });
      }
    } catch { /* ignore parse errors */ }
  }

  // Fallback: regex for price patterns in the HTML
  if (results.length === 0) {
    const priceRegex = /\$(\d+[\d,.]*)/g;
    let match;
    const seen = new Set<number>();
    while ((match = priceRegex.exec(html)) !== null && results.length < 8) {
      const price = parseFloat(match[1].replace(/,/g, ""));
      const key = Math.round(price * 100);
      if (!seen.has(key) && price > 0) {
        seen.add(key);
        results.push({
          price,
          url: `https://www.cardladder.com/search?q=${encodeURIComponent(query)}`,
          title: query,
          date: "",
        });
      }
    }
  }

  return results;
}

// ─── 130point scraper ─────────────────────────────────────────────
// 130point.com/sales/ is a publicly accessible sold-listings
// aggregator. We fetch the sales page and parse the results.
async function scrape130Point(query: string): Promise<CompResult[]> {
  try {
    const res = await fetch(
      `https://130point.com/sales/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml",
        },
        redirect: "follow",
      }
    );

    if (!res.ok) return [];

    const html = await res.text();
    return parse130PointHTML(html, query);
  } catch {
    return [];
  }
}

function parse130PointHTML(html: string, query: string): CompResult[] {
  const results: CompResult[] = [];

  // 130point embeds results in a JSON structure or table rows
  // Try __NEXT_DATA__ first
  const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (nextDataMatch) {
    try {
      const json = JSON.parse(nextDataMatch[1]);
      const items = json?.props?.pageProps?.sales ?? json?.props?.pageProps?.results ?? [];
      for (const item of items.slice(0, 8)) {
        results.push({
          price: parseFloat(item.price ?? item.salePrice ?? "0"),
          url: item.url ?? `https://130point.com/sales/?q=${encodeURIComponent(query)}`,
          title: item.title ?? "",
          date: item.date ?? item.saleDate ?? "",
        });
      }
    } catch { /* ignore */ }
  }

  // Fallback: parse sale rows from the HTML table
  if (results.length === 0) {
    // Match patterns like "$45.00" in sale result rows
    const rowRegex = /<tr[^>]*>[\s\S]*?\$(\d+[\d,.]*)[\s\S]*?<\/tr>/gi;
    let match;
    const seen = new Set<number>();
    while ((match = rowRegex.exec(html)) !== null && results.length < 8) {
      const price = parseFloat(match[1].replace(/,/g, ""));
      const key = Math.round(price * 100);
      if (!seen.has(key) && price > 0) {
        seen.add(key);
        results.push({
          price,
          url: `https://130point.com/sales/?q=${encodeURIComponent(query)}`,
          title: query,
          date: "",
        });
      }
    }
  }

  // Last fallback: any dollar amounts on the page
  if (results.length === 0) {
    const priceRegex = /\$(\d+[\d,.]*)/g;
    let match;
    const seen = new Set<number>();
    while ((match = priceRegex.exec(html)) !== null && results.length < 8) {
      const price = parseFloat(match[1].replace(/,/g, ""));
      const key = Math.round(price * 100);
      if (!seen.has(key) && price > 0) {
        seen.add(key);
        results.push({
          price,
          url: `https://130point.com/sales/?q=${encodeURIComponent(query)}`,
          title: query,
          date: "",
        });
      }
    }
  }

  return results;
}

// ─── eBay Sold scraper ─────────────────────────────────────────────
// eBay sold listings are publicly viewable at the /sch/ endpoint
// with LH_Sold=1. No API key required — just a standard web request
// with a browser User-Agent.
async function scrapeEbaySold(query: string): Promise<CompResult[]> {
  try {
    // Use ebay.de for the Danish/European market
    const ebayUrl = `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(query)}&LH_Sold=1&LH_Complete=1&_sop=12`;

    const res = await fetch(ebayUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "da-DK,da;q=0.9,de;q=0.8,en;q=0.7",
      },
      redirect: "follow",
    });

    if (!res.ok) return [];

    const html = await res.text();
    return parseEbaySoldHTML(html, query);
  } catch {
    return [];
  }
}

function parseEbaySoldHTML(html: string, query: string): CompResult[] {
  const results: CompResult[] = [];

  // eBay renders listing data as JSON in a script tag with id "__NEXT_DATA__"
  const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (nextDataMatch) {
    try {
      const json = JSON.parse(nextDataMatch[1]);
      const items = json?.props?.pageProps?.searchResult?.items ??
                    json?.props?.pageProps?.results ?? [];
      for (const item of items.slice(0, 8)) {
        const price = parseFloat(
          item?.price?.value ?? item?.sellingStatus?.currentPrice?.value ?? "0"
        );
        results.push({
          price,
          url: item?.itemWebUrl ?? item?.viewItemURL ?? "",
          title: item?.title ?? "",
          date: item?.sellingStatus?.sellingState ?? "",
        });
      }
    } catch { /* ignore */ }
  }

  // Fallback: parse sr-river-item or s-item blocks from the classic HTML
  if (results.length === 0) {
    // Classic eBay listing blocks: class="s-item__price"
    const itemRegex = /class="s-item[^"]*"[\s\S]*?class="s-item__price"[^>]*>\s*\$(\d+[\d,.]*)[\s\S]*?class="s-item__link"[^>]*href="([^"]*)"/gi;
    let match;
    const seen = new Set<number>();
    while ((match = itemRegex.exec(html)) !== null && results.length < 8) {
      const price = parseFloat(match[1].replace(/,/g, ""));
      const key = Math.round(price * 100);
      const url = match[2] ?? "";
      if (!seen.has(key) && price > 0) {
        seen.add(key);
        results.push({ price, url, title: query, date: "" });
      }
    }
  }

  // Last fallback: find any dollar amounts in sold-item containers
  if (results.length === 0) {
    const priceRegex = /class="s-item__price"[^>]*>\s*\$(\d+[\d,.]*)/gi;
    let match;
    const seen = new Set<number>();
    while ((match = priceRegex.exec(html)) !== null && results.length < 8) {
      const price = parseFloat(match[1].replace(/,/g, ""));
      const key = Math.round(price * 100);
      if (!seen.has(key) && price > 0) {
        seen.add(key);
        results.push({
          price,
          url: `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(query)}&LH_Sold=1`,
          title: query,
          date: "",
        });
      }
    }
  }

  return results;
}

interface CompResult {
  price: number;
  url: string;
  title: string;
  date: string;
}
