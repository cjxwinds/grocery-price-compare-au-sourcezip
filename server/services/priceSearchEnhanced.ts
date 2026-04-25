import { PriceResult, calculateUnitPrice, findCheapestStore, searchPricesForItem } from "./priceSearch";

/**
 * Enhanced price search with retry logic and error handling
 */

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 500;
const TIMEOUT_MS = 5000;

/**
 * Retry helper with exponential backoff
 */
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = MAX_RETRIES,
  delayMs: number = RETRY_DELAY_MS
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < maxRetries) {
        const delay = delayMs * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error("Failed after retries");
}

/**
 * Search prices for an item with retry logic and timeout
 */
export async function searchPricesWithRetry(
  itemName: string,
  quantity?: number,
  unit?: string
): Promise<PriceResult[]> {
  try {
    // Wrap in timeout
    const timeoutPromise = new Promise<PriceResult[]>((_, reject) =>
      setTimeout(() => reject(new Error("Price search timeout")), TIMEOUT_MS)
    );

    const searchPromise = retryWithBackoff(
      () => searchPricesForItem(itemName, quantity, unit),
      MAX_RETRIES
    );

    return await Promise.race([searchPromise, timeoutPromise]);
  } catch (error) {
    console.error(`[PriceSearch] Failed to search prices for "${itemName}":`, error);
    // Return "not found" results for all stores on error
    return [
      {
        store: "woolworths",
        price: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        productUrl: null,
        found: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      {
        store: "coles",
        price: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        productUrl: null,
        found: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      {
        store: "aldi",
        price: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        productUrl: null,
        found: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
    ];
  }
}

/**
 * Search prices for multiple items in parallel with error handling
 */
export async function searchPricesForMultipleItems(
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
      const prices = await searchPricesWithRetry(item.name, item.quantity, item.unit);
      const cheapestStore = findCheapestStore(prices);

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

/**
 * Validate price data before returning to client
 */
export function validatePriceResult(result: PriceResult): boolean {
  if (!result.found) return true; // Not found is valid

  // If found, should have price and unit price
  if (result.price === null || result.unitPrice === null) {
    console.warn("[PriceSearch] Invalid price result:", result);
    return false;
  }

  // Prices should be positive
  if (result.price < 0 || result.unitPrice < 0) {
    console.warn("[PriceSearch] Negative price detected:", result);
    return false;
  }

  return true;
}
