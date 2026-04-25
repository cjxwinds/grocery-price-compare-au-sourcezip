import { invokeLLM } from "../_core/llm";
import { PriceResult, calculateUnitPrice } from "./priceSearch";

/**
 * Web search-based price lookup for Australian grocery stores
 * Uses LLM to search and parse real product prices from web results
 */

interface SearchResult {
  store: "woolworths" | "coles" | "aldi";
  price: number | null;
  quantity: number | null;
  unit: string | null;
  productUrl: string | null;
  found: boolean;
  error?: string;
}

/**
 * Search for a product at a specific Australian grocery store
 */
async function searchStoreForProduct(
  itemName: string,
  storeName: "woolworths" | "coles" | "aldi"
): Promise<SearchResult> {
  try {
    const storeUrls = {
      woolworths: "site:woolworths.com.au",
      coles: "site:coles.com.au",
      aldi: "site:aldi.com.au",
    };

    const searchQuery = `${itemName} price AUD ${storeUrls[storeName]}`;

    // Use LLM to search and extract price information
    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `You are a price lookup assistant. Search for the product "${itemName}" at ${storeName} in Australia and extract the current price. 
          
Return a JSON object with this structure:
{
  "found": boolean,
  "price": number or null (in AUD),
  "quantity": number or null (e.g., 2 for "2L", 12 for "12 pack"),
  "unit": string or null (e.g., "L", "kg", "pack", "unit"),
  "productUrl": string or null,
  "error": string or null
}

If the product is not found at this store, set found to false and price/quantity/unit to null.
Only return the JSON object, no other text.`,
        },
        {
          role: "user",
          content: `Find the current price for "${itemName}" at ${storeName} in Australia. Search online if needed.`,
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "price_result",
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
        store: storeName,
        price: null,
        quantity: null,
        unit: null,
        productUrl: null,
        found: false,
        error: "No response from search",
      };
    }

    const parsed = typeof content === 'string' ? JSON.parse(content) : content;
    return {
      store: storeName,
      price: parsed.price,
      quantity: parsed.quantity,
      unit: parsed.unit,
      productUrl: parsed.productUrl,
      found: parsed.found,
      error: parsed.error,
    };
  } catch (error) {
    console.error(`[WebSearch] Error searching ${storeName} for "${itemName}":`, error);
    return {
      store: storeName,
      price: null,
      quantity: null,
      unit: null,
      productUrl: null,
      found: false,
      error: error instanceof Error ? error.message : "Search failed",
    };
  }
}

/**
 * Search for a product across all three Australian grocery stores
 */
export async function searchProductAcrossStores(
  itemName: string,
  userQuantity?: number,
  userUnit?: string
): Promise<PriceResult[]> {
  const stores: Array<"woolworths" | "coles" | "aldi"> = ["woolworths", "coles", "aldi"];

  // Search all stores in parallel
  const searchPromises = stores.map((store) => searchStoreForProduct(itemName, store));
  const searchResults = await Promise.all(searchPromises);

  // Convert search results to PriceResult format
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
      error: result.error,
    };
  });
}

/**
 * Search for multiple items across stores
 */
export async function searchMultipleProductsAcrossStores(
  items: Array<{ name: string; quantity?: number; unit?: string }>
): Promise<
  Array<{
    itemName: string;
    quantity?: number;
    unit?: string;
    prices: PriceResult[];
    cheapestStore: "woolworths" | "coles" | "aldi" | null;
  }>
> {
  const results = await Promise.all(
    items.map(async (item) => {
      const prices = await searchProductAcrossStores(item.name, item.quantity, item.unit);
      
      // Find cheapest store based on unit price
      const foundPrices = prices.filter(
        (p) => p.found && p.unitPrice !== null && p.unitPrice > 0
      );
      
      let cheapestStore: "woolworths" | "coles" | "aldi" | null = null;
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

  return results;
}
