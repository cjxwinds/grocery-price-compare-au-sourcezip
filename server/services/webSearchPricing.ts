import { ENV } from "../_core/env";
import { PriceResult, calculateUnitPrice } from "./priceSearch";

/**
 * Web search-based price lookup for Australian grocery stores.
 *
 * Strategy:
 *  1. Use Tavily (https://tavily.com) to perform live web search (optionally scoped by domain).
 *  2. Use Tavily's optional answer plus result snippets to detect AUD shelf prices via heuristics.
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

const STORE_HINTS: Record<StoreName, readonly string[]> = {
  woolworths: ["woolworths", "woolies"],
  coles: ["coles"],
  aldi: ["aldi"],
};

const DOMAIN_STUB: Record<StoreName, string> = {
  woolworths: "woolworths",
  coles: "coles.com.au",
  aldi: "aldi",
};

type StoreName = "woolworths" | "coles" | "aldi";

interface TavilySearchResult {
  title?: string;
  url?: string;
  content?: string;
  /** Expanded page text when `include_raw_content` is requested (often richer than summaries). */
  raw_content?: string;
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
  const apiKey = ENV.tavilyApiKey;
  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not configured");
  }

  const body: Record<string, unknown> = {
    query,
    search_depth: "advanced",
    max_results: 6,
    chunks_per_source: 3,
    /** More reliable natural-language synthesis; retailer pages often omit "$" in raw HTML. */
    include_answer: "advanced",
    include_raw_content: "text",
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

function normalizeUnitFromSnippet(u: string): string | null {
  const x = u.replace(/\.$/, "").toLowerCase().trim();
  if (x === "l" || x.startsWith("litre") || x.startsWith("liter")) return "L";
  if (x === "ml" || x.includes("millilit")) return "ml";
  if (x === "kg" || x.startsWith("kilo")) return "kg";
  if (x === "g" || x.startsWith("gram")) return "g";
  if (/^pack|^pkt/.test(x)) return "pack";
  if (/\beggs?\b/i.test(u)) return "pack";
  if (/loaf|^loaves/.test(x)) return "loaf";
  if (/^each|^unit|^dozen/.test(x)) return "unit";
  return null;
}

/** Nutritional panels (Woolworths raw HTML dumps) resemble prices but lack currency — still filter kj/protein tails on `$` OCR errors nearby. */
function isNutritionNoiseWindow(win: string): boolean {
  const w = win.toLowerCase();
  return (
    /\bk?j\s*per\b|\b kj\b|\bkjper\b/.test(w) ||
    /\bprotein\b.*\bper serving\b/.test(w) ||
    /\bcarbohydrate\b.*\bper serving\b/.test(w) ||
    /\bsodium\b.*\bmgper\b/.test(w) ||
    /\bservings per pack\b/.test(w) ||
    /\bquantity per serving\b/.test(w) ||
    /\bquantity per 100g\b|\bquantity per 100 ?ml\b/.test(w) ||
    /\bper 100 ?g\b|\bper 100 ?ml\b|\bper 100 grams\b/.test(w)
  );
}

/** Easter / confectionery listings often overlap the token "egg" and pollute grocer intent. */
function isNoveltyEggListing(itemName: string, windowText: string): boolean {
  if (!/\beggs?\b/i.test(itemName)) return false;
  const w = windowText.toLowerCase();
  return /\b(?:chocolate|coco[ao]|cadbury|easter|novelty|candy\b|sweet\b|bunny|bunny\b|gift\s*bucket|celebrations)\b/i.test(w);
}

function isStaleOrPromoPricePrefix(chunk: string, dollarIndex: number): boolean {
  const head = chunk.slice(Math.max(0, dollarIndex - 28), dollarIndex).toLowerCase();
  return /\bwas\b|\bwas price\b|\bcompare at\b|\bsave\b\s+catalogue\b|\bdelivery from\b|\bmin\.?\s+spend\b/.test(head);
}

function inferPackFromWindow(win: string): { qty: number; unit: string } | null {
  const w = win.toLowerCase();

  let m = w.match(/\b(\d+)\s*[-‑]?\s*(?:egg|eggs)\b/);
  if (m && parseInt(m[1], 10) <= 48) return { qty: parseInt(m[1], 10), unit: "pack" };

  m = w.match(/\b(\d+)\s*[-‑]?\s*pack\b/);
  /** Avoid matching accidental large vendor/SKU blobs (prefer explicit egg lines below). */
  if (m) {
    const n = parseInt(m[1], 10);
    if (n > 2 && n <= 36) return { qty: n, unit: "pack" };
  }

  if (/\bdozen\b/.test(w)) return { qty: 12, unit: "pack" };

  const gramCarton = w.match(/\b(600|650|660|670|680|690|700|720|750)\s*[-‑]?\s*g\b/);
  if (gramCarton && (/\bcarton\b/.test(w) || /\begg\b/.test(w)))
    return { qty: parseInt(gramCarton[1]!, 10), unit: "g" };

  return null;
}

function stripMarketingParamsFromUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    for (const k of [...parsed.searchParams.keys()]) {
      if (/^utm_/i.test(k) || /^fbclid$|^gclid$|^srsltid$|^campaign_/i.test(k)) parsed.searchParams.delete(k);
    }
    return parsed.toString();
  } catch {
    const q = raw.indexOf("?");
    return q === -1 ? raw : raw.slice(0, q);
  }
}

function inferPackCountFromProductUrl(url: string | null): number | null {
  if (!url) return null;
  const path = url.toLowerCase();
  let m = path.match(/(?:^|[/-])(\d{1,2})-pack(?:[/-]|$)/);
  if (m) return parseInt(m[1]!, 10);
  m = path.match(/(\d{1,2})-pack-/);
  if (m) return parseInt(m[1]!, 10);
  return null;
}

function snippetPriceHints(price: number): string[] {
  const rounded = Math.round(price * 100) / 100;
  const variants = [
    `$${rounded.toFixed(2)}`,
    `$${rounded.toFixed(1)}`,
    `$${price.toFixed(2)}`,
    `AU$${rounded.toFixed(2)}`,
    `AU $${rounded.toFixed(2)}`,
  ].filter(Boolean);
  return [...new Set(variants)];
}

function attachProductPageUrl(candidate: PriceCandidate, store: StoreName, results: TavilySearchResult[]): PriceCandidate {
  if (candidate.url && /\/shop\/productdetails\/|\/product\//i.test(candidate.url)) {
    return { ...candidate, url: stripMarketingParamsFromUrl(candidate.url) };
  }

  const dom = (STORE_DOMAINS[store].split(".")[0] ?? "").toLowerCase();
  const ranked = [...results].sort((a, b) => {
    const as = Number(a.score ?? 0);
    const bs = Number(b.score ?? 0);
    return bs - as;
  });
  const looksLikeRedirectBoilerplate = (u: string): boolean =>
    /googleusercontent|shopping\.google|google\.com\/url/i.test(u);

  const pool = ranked.filter(r => !looksLikeRedirectBoilerplate(r.url ?? ""));
  const source = pool.length > 0 ? pool : ranked;

  const hints = snippetPriceHints(candidate.price);
  const textBlob = (r: TavilySearchResult) =>
    `${r.title ?? ""}\n${r.content ?? ""}\n${r.raw_content ?? ""}`.toLowerCase();

  const hinted = [...source].sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0)).find(r => {
    const u = (r.url ?? "").toLowerCase();
    const blob = textBlob(r);
    if (!dom || !u.includes(dom)) return false;
    return hints.some(h => blob.includes(h.toLowerCase())) && /\/shop\/productdetails\/|\/product\//.test(u);
  });

  const preferred =
    hinted ||
    source.find(r => {
      const u = (r.url ?? "").toLowerCase();
      return Boolean(dom && u.includes(dom) && (u.includes("/shop/productdetails/") || u.includes("/product/")));
    });
  const anyDom = source.find(r => dom && (r.url ?? "").toLowerCase().includes(dom));

  return {
    ...candidate,
    url: stripMarketingParamsFromUrl(preferred?.url ?? candidate.url ?? anyDom?.url ?? null),
  };
}

/** AU supermarkets sell shell eggs predominately per carton; SKU pages encode pack counts in URLs like `…12-pack…`. */
function normalizeEggCartonSizing(
  itemName: string,
  quantity: number | null,
  unit: string | null,
  window: string,
  productUrl: string | null
): { quantity: number | null; unit: string | null } {
  if (!/\beggs?\b/i.test(itemName)) return { quantity, unit };

  let q = quantity ?? 1;
  let u = unit ?? "unit";
  const cleanUrl = productUrl ? stripMarketingParamsFromUrl(productUrl) : null;
  const urlPack = inferPackCountFromProductUrl(cleanUrl);
  if (urlPack !== null && urlPack >= 1 && urlPack <= 36) {
    return { quantity: urlPack, unit: "pack" };
  }

  const w = window.toLowerCase();

  const explicit = w.match(/\b(\d{1,2})\s*[-‑]?\s*eggs?\b/i);
  if (explicit) {
    const n = parseInt(explicit[1]!, 10);
    if (n >= 1 && n <= 36) return { quantity: n, unit: "pack" };
  }

  if (/\bhalf\s+dozen\b|\b6\s*p(?:ack|kt)\b/.test(w)) return { quantity: 6, unit: "pack" };
  if (/\bdozen\b/.test(w) && /\begg\b/.test(w)) return { quantity: 12, unit: "pack" };
  if (/\bcarton\b/.test(w) && /\begg\b/.test(w) && !explicit) return { quantity: 12, unit: "pack" };

  /** Product weight bands for standard cartons (600–760 g typical for 12 large eggs). */
  if (
    u === "g" &&
    q >= 500 &&
    q <= 920 &&
    (/\bg\b|\bgram/.test(w) || /\bcarton\b/.test(w) || /\begg\b/.test(w))
  ) {
    return { quantity: 12, unit: "pack" };
  }

  /** Stray `\d+ pack` matches (SKU noise) → fall back when carton wording exists. */
  if (u === "pack" && q > 0 && ![6, 10, 12, 15, 18].includes(q) && (/\bcarton\b/.test(w) || /\bg\b|\begg\b/.test(w))) {
    return { quantity: 12, unit: "pack" };
  }

  /** 18-tray wholesale exists, but SKU noise commonly yields `pack=18`; require explicit wording when URL is ambiguous. */
  const urlHints18 = !!(cleanUrl && /(^|[/-])18-pack/i.test(cleanUrl));
  if (
    u === "pack" &&
    q === 18 &&
    !urlHints18 &&
    !/\b18\s*[-‑]?\s*eggs?\b/i.test(window) &&
    !/\b(?:tray|flat)\s+of\s+18\b/i.test(w)
  ) {
    return { quantity: 12, unit: "pack" };
  }

  return { quantity: q, unit: u };
}

function scoreSnippetWindow(win: string, itemName: string, storeLabel: string, hints: readonly string[]): number {
  const lw = win.toLowerCase();
  let score = 0;

  const words = itemName
    .toLowerCase()
    .split(/\s+/)
    .filter(w => w.length > 1);
  for (const w of words) {
    if (lw.includes(w)) score += 2;
  }

  if (lw.includes(storeLabel.toLowerCase())) score += 4;

  for (const h of hints) {
    if (lw.includes(h)) score += 3;
  }

  if (/\b12\b|\bdozen\b|\bpack\b/.test(lw)) score += 2;
  if (/\bps\b|\brecommended retail\b|\bssp\b|\bprice\b|\bcurrently\b|\bretails\b/.test(lw)) score += 2;
  /** Fresh shell eggs are usually sold per carton vs chocolate “eggs”; boost real grocery wording. */
  const itemLw = itemName.toLowerCase();
  if (
    /\beggs?\b/i.test(itemLw) &&
    (/\bcarton\b|\b700\s*g\b|\b600\s*g\b|\bfree[-\u2011\s]?range\b|\bcage\b.*\beggs?\b|\b(?:large|xlarge|xl)\s*[-\u2011]?\s*eggs?\b/).test(
      lw,
    )
  ) {
    score += 9;
  }

  return score;
}

/** AU retail amounts in prose: AU$6.50, $4.99, 5.49 AUD — retailer JS often omits $ in scraped body text. */
const AUD_AMOUNT_RE = /\bAU\$\s*(\d+(?:\.\d{1,2})?)\b|\$\s*(\d+(?:\.\d{1,2})?)\b|\b(\d+(?:\.\d{1,2})?)\s*AUD\b/gi;

function forEachAudAmount(chunk: string, visit: (price: number, index: number, matchLen: number) => void): void {
  let m: RegExpExecArray | null;
  AUD_AMOUNT_RE.lastIndex = 0;
  while ((m = AUD_AMOUNT_RE.exec(chunk)) !== null) {
    const price = parseFloat(m[1] ?? m[2] ?? m[3] ?? "");
    if (Number.isNaN(price) || price < 0.03 || price > 999) continue;
    if (price >= 1990 && price <= 2035) continue;
    visit(price, m.index, m[0].length);
  }
}

type PriceCandidate = {
  price: number;
  quantity: number | null;
  unit: string | null;
  score: number;
  url: string | null;
  window: string;
};

function buildCandidate(
  price: number,
  idx: number,
  matchLen: number,
  chunk: string,
  url: string | null,
  itemName: string,
  storeLabel: string,
  store: StoreName,
  hints: readonly string[],
  domainNeedle: string,
  mode: "strict" | "lenient",
  answerBoost: number
): PriceCandidate | null {
  if (isStaleOrPromoPricePrefix(chunk, idx)) return null;

  const start = Math.max(0, idx - 230);
  const win = chunk.slice(start, idx + Math.max(200, matchLen + 40));

  if (isNutritionNoiseWindow(win)) return null;

  if (isNoveltyEggListing(itemName, win)) return null;

  const qtyMatch = [
    ...win.matchAll(
      /(\d+(?:\.\d+)?)\s*(kg|kilograms?|g|grams?|L|litres?|liters?|ml|millilitres?|milliliters?|pack|packs|pkt|pkts?|loaf|loaves|each|units?|egg|eggs)\b/gi,
    ),
  ];
  let quantity: number | null = null;
  let unit: string | null = null;
  if (qtyMatch.length > 0) {
    const last = qtyMatch[qtyMatch.length - 1]!;
    quantity = parseFloat(last[1]!);
    const nu = normalizeUnitFromSnippet(last[2] ?? "");
    if (nu) unit = nu;
  }

  const inferred = inferPackFromWindow(win);
  if (inferred && (!quantity || unit === "g" || unit === "unit")) {
    quantity = inferred.qty;
    unit = inferred.unit;
  }

  const eggAdj = normalizeEggCartonSizing(itemName, quantity, unit, win, stripMarketingParamsFromUrl(url));
  quantity = eggAdj.quantity;
  unit = eggAdj.unit;

  let score = answerBoost + scoreSnippetWindow(win, itemName, storeLabel, hints);
  const urlLc = (url ?? "").toLowerCase();
  if (urlLc.includes(domainNeedle)) score += 7;
  if (/\/shop\/productdetails\//i.test(urlLc)) score += 4;

  const winLc = win.toLowerCase();
  if (/per\s+kg\b/.test(winLc)) {
    quantity = quantity ?? 1;
    unit = unit ?? "kg";
    score += 2;
  }
  if (mode === "lenient") score += 2;

  const minAccept = mode === "strict" ? 5 : 2;
  if (score < minAccept) return null;

  return {
    price,
    quantity: quantity ?? 1,
    unit: unit ?? "unit",
    score,
    url,
    window: win,
  };
}

function scanChunkForPrices(
  chunk: string,
  url: string | null,
  itemName: string,
  storeLabel: string,
  store: StoreName,
  hints: readonly string[],
  domainNeedle: string,
  mode: "strict" | "lenient",
  answerBoost: number
): PriceCandidate[] {
  const out: PriceCandidate[] = [];
  forEachAudAmount(chunk, (price, index, len) => {
    const c = buildCandidate(
      price,
      index,
      len,
      chunk,
      url,
      itemName,
      storeLabel,
      store,
      hints,
      domainNeedle,
      mode,
      answerBoost
    );
    if (c) out.push(c);
  });
  return out;
}

/**
 * When Tavily returns several dollar amounts in one answer (e.g. 600 g vs 700 g SKUs),
 * prefer the line that best matches the item wording, then the lower shelf price among tied lines.
 */
function narrowAnswerCandidates(cands: PriceCandidate[], itemName: string): PriceCandidate[] {
  if (cands.length <= 1) return cands;

  const itemLc = itemName.toLowerCase();
  const words = itemLc.split(/\s+/).filter(w => w.length > 2);

  const scored = cands.map(c => {
    const w = c.window.toLowerCase();
    let spec = 0;
    for (const word of words) {
      if (w.includes(word)) spec += 3;
    }
    if (/\b12\b|\bdozen\b/.test(w) && /\begg/.test(itemLc)) spec += 4;
    if (/\b600\s*g\b|\b600g\b/.test(w)) spec += 2;
    if (/\b700\s*g\b|\b700g\b/.test(w)) spec += 2;
    return { c, spec };
  });

  scored.sort((a, b) => b.spec - a.spec || a.c.price - b.c.price);
  const topSpec = scored[0]?.spec ?? 0;
  const tier = scored.filter(s => s.spec >= topSpec - 1).map(s => s.c);
  tier.sort((a, b) => a.price - b.price);
  return tier.length > 0 ? [tier[0]!] : [scored[0]!.c];
}

function extractPricesFromChunks(
  itemName: string,
  storeLabel: string,
  store: StoreName,
  results: TavilySearchResult[],
  answer: string | null | undefined,
  mode: "strict" | "lenient"
): ExtractedPrice {
  const hints = STORE_HINTS[store];
  const domainNeedle = DOMAIN_STUB[store];

  let all: PriceCandidate[] = [];

  if (answer?.trim()) {
    const fromAnswer = scanChunkForPrices(answer, null, itemName, storeLabel, store, hints, domainNeedle, mode, 22);
    let ansPick = narrowAnswerCandidates(fromAnswer, itemName);
    if (ansPick.length === 0 && fromAnswer.length > 0) ansPick = fromAnswer;
    if (ansPick.length > 0) {
      /**
       * When Tavily’s advanced `answer` includes dollar amounts they’re usually synthesized from snippets
       * and outperform fragile HTML scraping (Woolworths product pages omit currency in extracted text).
       * Mining the same blobs again tends to confuse chocolate “eggs”, delivery promos and macro tables.
       */
      all.push(...ansPick.map(c => attachProductPageUrl(c, store, results)));
    }
  }

  if (all.length === 0) {
    for (const r of results) {
      const chunk = [r.raw_content, r.title, r.content].filter(Boolean).join("\n\n");
      all.push(...scanChunkForPrices(chunk, r.url ?? null, itemName, storeLabel, store, hints, domainNeedle, mode, 0));
    }
  }

  if (all.length === 0 && mode === "lenient") {
    const corpse = [
      answer ?? "",
      ...results.map(r => [r.raw_content, r.title, r.content].filter(Boolean).join("\n")),
    ].join("\n\n");
    forEachAudAmount(corpse, (price, index, len) => {
      const c = buildCandidate(
        price,
        index,
        len,
        corpse,
        results[0]?.url ?? null,
        itemName,
        storeLabel,
        store,
        hints,
        domainNeedle,
        "lenient",
        3
      );
      if (c && scoreSnippetWindow(c.window, itemName, storeLabel, hints) >= 4) all.push(c);
    });
  }

  if (all.length === 0) {
    return {
      found: false,
      price: null,
      quantity: null,
      unit: null,
      productUrl: null,
      error: mode === "strict" ? "No attributable price in domain search" : "No price matched in Tavily results",
    };
  }

  all.sort((a, b) => b.score - a.score || a.price - b.price);
  const best = all[0]!;

  const eggFinal = normalizeEggCartonSizing(itemName, best.quantity, best.unit, `${answer ?? ""}\n${best.window}`, best.url);
  best.quantity = eggFinal.quantity;
  best.unit = eggFinal.unit;

  let productUrl: string | null = null;
  const domain = STORE_DOMAINS[store];
  const domainPrefix = domain.split(".")[0] ?? "";

  if (best.url) productUrl = best.url;
  if (!productUrl) {
    for (const r of results) {
      if (r.url?.toLowerCase().includes(domainPrefix)) {
        productUrl = r.url;
        break;
      }
    }
  }
  if (!productUrl && results[0]?.url) productUrl = results[0].url;

  productUrl = stripMarketingParamsFromUrl(productUrl);

  return {
    found: true,
    price: best.price,
    quantity: best.quantity,
    unit: best.unit,
    productUrl,
    error: null,
  };
}

async function extractPriceFromResults(
  itemName: string,
  storeLabel: string,
  store: StoreName,
  results: TavilySearchResult[],
  answer: string | null | undefined,
  mode: "strict" | "lenient"
): Promise<ExtractedPrice> {
  if (results.length === 0 && !answer?.trim()) {
    return {
      found: false,
      price: null,
      quantity: null,
      unit: null,
      productUrl: null,
      error: "No search results",
    };
  }

  return extractPricesFromChunks(itemName, storeLabel, store, results, answer, mode);
}

async function searchStoreForProduct(itemName: string, store: StoreName): Promise<SearchResult> {
  const domain = STORE_DOMAINS[store];
  const label = STORE_LABEL[store];

  try {
    const primaryQuery = `${itemName} buy ${label} Australia supermarket shelf price AUD today`;
    const primary = await searchTavily(primaryQuery, { includeDomain: domain });
    const primaryResults = primary.results ?? [];
    let primaryExtract = await extractPriceFromResults(
      itemName,
      label,
      store,
      primaryResults,
      primary.answer ?? null,
      "strict"
    );

    // Domain-only pages sometimes omit store wording; retry same results in lenient mode.
    if (!primaryExtract.found || !primaryExtract.price) {
      primaryExtract = await extractPriceFromResults(
        itemName,
        label,
        store,
        primaryResults,
        primary.answer ?? null,
        "lenient"
      );
    }

    if (primaryExtract.found && primaryExtract.price) {
      return { store, ...primaryExtract };
    }

    const directQuery = `${label} ${itemName} supermarket price Australia AUD`;
    const compareQuery = `${itemName} Woolworths Coles Aldi price Australia comparison`;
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

    const mergedAnswers = [direct.answer, compare.answer].filter(Boolean).join("\n");
    const extract = await extractPriceFromResults(
      itemName,
      label,
      store,
      merged,
      mergedAnswers || null,
      "lenient"
    );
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
  const searchResults = await Promise.all(stores.map(s => searchStoreForProduct(itemName, s)));

  return searchResults.map(result => {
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
    items.map(async item => {
      const prices = await searchProductAcrossStores(item.name, item.quantity, item.unit);
      const foundPrices = prices.filter(p => p.found && p.unitPrice !== null && p.unitPrice > 0);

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
