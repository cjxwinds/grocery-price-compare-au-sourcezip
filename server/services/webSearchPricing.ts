import { invokeLLM } from "../_core/llm";
import { PriceResult, calculateUnitPrice } from "./priceSearch";

/**
 * Web search-based price lookup for Australian grocery stores.
 *
 * Strategy:
 *  1. Use Tavily (https://tavily.com) to perform a real, live web search
 *     restricted to the grocer's domain.
 *  2. Pass the returned snippets to an LLM to extract a structured price.
 *  3. Compute unit price for cross-store comparison.
 */

const TAVILY_ENDPOINT = "https://api.tavily.com/search";

const STORE_DOMAINS: Record<StoreName, string> = {
  woolworths: "woolworths.com.au",
  coles: "coles.com.au",
  aldi: "aldi.com.au",
};

const STORE_LABEL: Record<StoreName, string> = {
  woolworths: "Woolworths",
  coles: "Coles",
  aldi: "ALDI",
};

type StoreName = "woolworths" | "coles" | "aldi";

interface TavilySearchResult {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
}

interface TavilyResponse {
  results?: TavilySearchResult[];
  answer?: string | null;
}

interface ExtractedPrice {
  found: boolean;
  price: number | null;
  quantity: number | null;
  unit: string | null;
  productUrl: string | null;
  error: string | null;
}

interface SearchResult extends ExtractedPrice {
  store: StoreName;
}

async function searchTavily(
  query: string,
  opts: { includeDomain?: string; excludeDomain?: string } = {}
): Promise<TavilyResponse> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not configured");
  }

  const body: Record<string, unknown> = {
    query,
    search_depth: "advanced",
    max_results: 6,
    include_answer: false,
  };
  if (opts.includeDomain) body.include_domains = [opts.includeDomain];
  if (opts.excludeDomain) body.exclude_domains = [opts.excludeDomain];

  const response = await fetch(TAVILY_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`Tavily search failed: ${response.status} ${response.statusText} ${errBody}`);
  }

  return (await response.json()) as TavilyResponse;
}

async function extractPriceFromResults(
  itemName: string,
  storeLabel: string,
  results: TavilySearchResult[],
  mode: "strict" | "lenient" = "strict"
): Promise<ExtractedPrice> {
  if (results.length === 0) {
    return {
      found: false,
      price: null,
      quantity: null,
      unit: null,
      productUrl: null,
      error: "No search results",
    };
  }

  const snippetText = results
    .map((r, i) => {
      const parts = [
        `[${i + 1}] Title: ${r.title ?? ""}`,
        `URL: ${r.url ?? ""}`,
        `Snippet: ${(r.content ?? "").slice(0, 800)}`,
      ];
      return parts.join("\n");
    })
    .join("\n\n");

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You extract product prices from web search snippets for Australian grocery stores.

You will receive several search snippets for the query "${itemName}" at ${storeLabel}.
Some snippets may be from ${storeLabel}'s own website; others may be from comparison sites, news articles, or social posts that explicitly mention a ${storeLabel} price.
Pick the snippet that best matches the requested item and extract the current shelf price in AUD that is explicitly attributed to ${storeLabel}.

Rules:
- Only return prices that explicitly appear in the snippets. Do NOT invent or estimate.
- The price MUST be attributed to ${storeLabel} (either from ${storeLabel}'s own page, or a snippet that says "${storeLabel} - $X" or similar). Do NOT use a price that belongs to a different store (e.g. don't use a Coles price for ${storeLabel}).
- "price" is the dollar amount the customer pays for the listed pack/quantity (not unit price).
- "quantity" + "unit" describe the pack size. Examples: 2 + "L", 12 + "pack", 1 + "kg", 500 + "g", 1 + "loaf", 1 + "each".
- For per-kg fresh produce (loose apples, bananas, etc.) where price is shown as "$X per kg", use price=X, quantity=1, unit="kg".
- If multiple matching products are listed (e.g. several brands of milk, several varieties of apple), and the user query is GENERIC (no specific brand or variety mentioned), pick the CHEAPEST per-unit option (lowest $ per kg / per L / per 100g / per each). Compute unit price mentally if needed to compare.
- If the user query is SPECIFIC (mentions a brand, variety, or attribute like "organic", "free range", "Tip Top", "full cream"), pick the closest match instead of the cheapest.
- Skip clearly irrelevant items (e.g. "garlic bread" when the query is "bread", "apple juice" when the query is "apple", "almond milk" when the query is "milk") unless the user explicitly asked for them.
- If you cannot find a clear price clearly attributed to ${storeLabel}, set found=false and price/quantity/unit to null.
- Prefer a productUrl from ${storeLabel}'s own domain when available; otherwise return the URL of the snippet you used.
${
  mode === "lenient"
    ? `\nIMPORTANT (lenient mode): These snippets come from third-party sources (news, social media, blogs, comparison sites) because ${storeLabel}'s own page does not expose its price in indexed text. You SHOULD accept a price that:
  • is explicitly stated for ${storeLabel} (e.g. "Woolworths 2L milk $3.10", "Woolies — 78c each", "at Woolworths it's about $4.50")
  • appears in a snippet dated within the last ~2 years, or where no date is given but the price seems contemporary
  • is the most recently mentioned of multiple prices for the same product
  • appears in a comparison table that lists prices for several supermarkets in chronological rows — in this case, identify the column for ${storeLabel} (it may be inferable from context, surrounding text, or column position consistent with "Coles | Woolworths | Aldi" ordering) and pick the MOST RECENT row's price.
Approximate phrasing like "about $X" or "around $X" is acceptable — round to the stated value. Only set found=false if NO snippet attributes any price to ${storeLabel} for an item resembling "${itemName}". When in doubt between extracting an approximate price vs returning nothing, PREFER to extract — the user can click the productUrl to verify.`
    : ""
}`,
      },
      {
        role: "user",
        content: `Requested item: "${itemName}"\nStore: ${storeLabel}\n\nSearch snippets:\n${snippetText}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "price_extraction",
        strict: true,
        schema: {
          type: "object",
          properties: {
            found: { type: "boolean" },
            price: { type: ["number", "null"] },
            quantity: { type: ["number", "null"] },
            unit: { type: ["string", "null"] },
            productUrl: { type: ["string", "null"] },
            error: { type: ["string", "null"] },
          },
          required: ["found", "price", "quantity", "unit", "productUrl", "error"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    return {
      found: false,
      price: null,
      quantity: null,
      unit: null,
      productUrl: null,
      error: "Extractor returned no content",
    };
  }

  const parsed = typeof content === "string" ? JSON.parse(content) : (content as ExtractedPrice);
  return {
    found: Boolean(parsed.found),
    price: typeof parsed.price === "number" ? parsed.price : null,
    quantity: typeof parsed.quantity === "number" ? parsed.quantity : null,
    unit: typeof parsed.unit === "string" ? parsed.unit : null,
    productUrl: typeof parsed.productUrl === "string" ? parsed.productUrl : null,
    error: typeof parsed.error === "string" ? parsed.error : null,
  };
}

async function searchStoreForProduct(itemName: string, store: StoreName): Promise<SearchResult> {
  const domain = STORE_DOMAINS[store];
  const label = STORE_LABEL[store];

  try {
    // Pass 1: search restricted to the store's official domain (preferred — canonical price).
    const primaryQuery = `${itemName} price ${label} Australia`;
    const primary = await searchTavily(primaryQuery, { includeDomain: domain });
    const primaryResults = primary.results ?? [];
    const primaryExtract = await extractPriceFromResults(itemName, label, primaryResults);
    if (primaryExtract.found && primaryExtract.price) {
      return { store, ...primaryExtract };
    }

    // Pass 2: open-web fallback that EXCLUDES the store's own domain. The store's
    // own pages often don't expose prices in indexed text (JS-rendered), so we
    // force Tavily to surface third-party sources (news, comparison sites, social
    // posts) that explicitly mention a price at this store. Run two complementary
    // queries in parallel — one direct, one comparison-focused — then merge and
    // de-duplicate snippets for richer context.
    const directQuery = `${label} ${itemName} price Australia`;
    const compareQuery = `${itemName} price comparison Coles Woolworths Aldi Australia`;
    const [direct, compare] = await Promise.all([
      searchTavily(directQuery, { excludeDomain: domain }),
      searchTavily(compareQuery, { excludeDomain: domain }),
    ]);
    const seen = new Set<string>();
    const merged: TavilySearchResult[] = [];
    for (const r of [...(direct.results ?? []), ...(compare.results ?? [])]) {
      const key = r.url ?? `${r.title}|${(r.content ?? "").slice(0, 80)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(r);
    }

    // First lenient extraction attempt
    let extract = await extractPriceFromResults(itemName, label, merged, "lenient");
    // If empty, retry once — LLM is non-deterministic and a second pass with the
    // same snippets often succeeds.
    if (!extract.found || !extract.price) {
      extract = await extractPriceFromResults(itemName, label, merged, "lenient");
    }
    return { store, ...extract };
  } catch (error) {
    console.error(`[WebSearch] Error searching ${store} for "${itemName}":`, error);
    return {
      store,
      found: false,
      price: null,
      quantity: null,
      unit: null,
      productUrl: null,
      error: error instanceof Error ? error.message : "Search failed",
    };
  }
}

export async function searchProductAcrossStores(
  itemName: string,
  _userQuantity?: number,
  _userUnit?: string
): Promise<PriceResult[]> {
  const stores: StoreName[] = ["woolworths", "coles", "aldi"];
  const searchResults = await Promise.all(stores.map((s) => searchStoreForProduct(itemName, s)));

  return searchResults.map((result) => {
    let unitPrice: number | null = null;
    if (result.found && result.price && result.quantity && result.unit) {
      unitPrice = calculateUnitPrice(result.price, result.quantity, result.unit);
    }
    return {
      store: result.store,
      price: result.price,
      quantity: result.quantity,
      unit: result.unit,
      unitPrice,
      productUrl: result.productUrl,
      found: result.found,
      error: result.error ?? undefined,
    };
  });
}

export async function searchMultipleProductsAcrossStores(
  items: Array<{ name: string; quantity?: number; unit?: string }>
): Promise<
  Array<{
    itemName: string;
    quantity?: number;
    unit?: string;
    prices: PriceResult[];
    cheapestStore: StoreName | null;
  }>
> {
  return Promise.all(
    items.map(async (item) => {
      const prices = await searchProductAcrossStores(item.name, item.quantity, item.unit);
      const foundPrices = prices.filter((p) => p.found && p.unitPrice !== null && p.unitPrice > 0);

      let cheapestStore: StoreName | null = null;
      if (foundPrices.length > 0) {
        cheapestStore = foundPrices.reduce((cheapest, current) => {
          if (!cheapest.unitPrice || (current.unitPrice && current.unitPrice < cheapest.unitPrice)) {
            return current;
          }
          return cheapest;
        }).store;
      }

      return {
        itemName: item.name,
        quantity: item.quantity,
        unit: item.unit,
        prices,
        cheapestStore,
      };
    })
  );
}
