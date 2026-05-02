import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { searchProductAcrossStores, searchMultipleProductsAcrossStores } from "./webSearchPricing";

vi.mock("../_core/env", () => ({
  ENV: { tavilyApiKey: "test-key-placeholder" },
}));

function tavilyPayloadFor(
  includeDomain: string | undefined,
  excludeDomain: string | undefined,
  query?: string,
) {
  const priceByDomain: Record<string, { shelf: number; label: string }> = {
    "woolworths.com.au": { shelf: 3.5, label: "Woolworths" },
    "coles.com.au": { shelf: 3.6, label: "Coles" },
    "aldi.com.au": { shelf: 2.99, label: "ALDI" },
  };

  if (includeDomain && priceByDomain[includeDomain]) {
    const { shelf, label } = priceByDomain[includeDomain]!;
    const isChicken = /\bchicken\b/i.test(query ?? "");
    if (isChicken) {
      return {
        answer: `${label} chicken breast tray $${(shelf + 9).toFixed(2)} per kg today.`,
        results: [
          {
            title: `${label} poultry`,
            url: `https://www.${includeDomain}/product/chicken`,
            content: `${label} fresh chicken breast boneless tray $${(shelf + 9).toFixed(2)} for 1 kg pack — ${label} Australia.`,
          },
        ],
      };
    }
    return {
      answer: `${label} full cream milk 2 litre shelf price $${shelf.toFixed(2)} AUD today.`,
      results: [
        {
          title: `${label} milk`,
          url: `https://www.${includeDomain}/product/milk`,
          content: `${label} Australia Dairy 2 Litre ${label.toLowerCase()} everyday milk only $${shelf.toFixed(2)} (2 pack size 2 L).`,
        },
      ],
    };
  }

  if (excludeDomain) {
    return {
      answer: `Comparison pricing: Woolworths $4, Coles $4.10, ALDI about $3.20 for similar milk.`,
      results: [
        {
          title: "Grocery watchdog",
          url: "https://example.com/article",
          content: excludeDomain.includes("aldi")
            ? "In May 2025 Woolworths milk 2L $3.50, Coles 2L milk $3.60, Aldi 2 litre milk shelf $2.99."
            : "Australian supermarket roundup — milk 2L prices mentioned for major chains.",
        },
      ],
    };
  }

  return { answer: "", results: [] };
}

describe("webSearchPricing", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo, init?: RequestInit) => {
        const raw = typeof init?.body === "string" ? init.body : "{}";
        const body = JSON.parse(raw) as {
          include_domains?: string[];
          exclude_domains?: string[];
          query?: string;
        };
        const inc = body.include_domains?.[0];
        const exc = body.exclude_domains?.[0];
        const payload = tavilyPayloadFor(inc, exc, body.query);
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("searches for a product across all stores", async () => {
    const result = await searchProductAcrossStores("milk");

    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({
      store: "woolworths",
      found: true,
      price: 3.5,
    });
    expect(result[0]?.quantity).not.toBeNull();
    expect(result[0]?.unit).not.toBeNull();
  });

  it("returns rows for unknown items (may mark not found when snippets lack scored prices)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          answer: "",
          results: [{ title: "Forum", url: "https://forum.example.invalid/t/123", content: "No groceries here." }],
        }),
      ),
    );

    const result = await searchProductAcrossStores("tiptop bread");

    expect(result).toHaveLength(3);
    expect(result.every(p => typeof p.store === "string")).toBe(true);
  });

  it("computes unit prices when pack size present in snippets", async () => {
    const result = await searchProductAcrossStores("chicken breast");

    const foundRows = result.filter(p => p.found && (p.unitPrice ?? 0) > 0);
    expect(foundRows.length).toBeGreaterThanOrEqual(1);
    foundRows.forEach(row => expect(row.unitPrice).toBeGreaterThan(0));
  });

  it("searches multiple products across stores", async () => {
    const items = [
      { name: "milk", quantity: 2, unit: "L" },
      { name: "bread", quantity: 1, unit: "loaf" },
    ];

    const result = await searchMultipleProductsAcrossStores(items);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      itemName: "milk",
      prices: expect.any(Array),
      cheapestStore: expect.stringMatching(/woolworths|coles|aldi/),
    });
  });

  it("prefers Aldi when its unit shelf price is lowest in comparison snippets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo, init?: RequestInit) => {
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
        const payload = tavilyPayloadFor(body.include_domains?.[0], body.exclude_domains?.[0], body.query);
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const result = await searchProductAcrossStores("milk");

    const cheapestResult = result.reduce((best, row) => {
      if (
        row.found &&
        row.unitPrice !== null &&
        row.unitPrice > 0 &&
        (best.unitPrice == null || row.unitPrice < best.unitPrice)
      ) {
        return row;
      }
      return best;
    });

    expect(cheapestResult.store).toBe("aldi");
  });
});
