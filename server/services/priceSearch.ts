/**
 * Price search service for Australian grocery stores
 * Searches for current prices at Woolworths, Coles, and Aldi
 */

export interface PriceResult {
  store: "woolworths" | "coles" | "aldi";
  price: number | null; // shelf price in AUD
  quantity: number | null; // quantity for this price
  unit: string | null; // unit of measurement
  unitPrice: number | null; // normalized unit price
  productUrl: string | null;
  found: boolean;
  error?: string;
}

/**
 * Normalizes unit prices for comparison
 * Converts all prices to a per-unit basis (per kg, per L, per item, etc.)
 */
export function calculateUnitPrice(
  shelfPrice: number,
  quantity: number,
  unit: string
): number {
  if (!shelfPrice || !quantity) return 0;

  // Normalize to per-unit price
  // For weight: price per kg
  // For volume: price per L
  // For count: price per item
  
  const normalizedUnit = unit.toLowerCase().trim();
  
  // Convert to base units
  let baseQuantity = quantity;
  
  if (normalizedUnit === "g" || normalizedUnit === "gram" || normalizedUnit === "grams") {
    baseQuantity = quantity / 1000; // convert to kg
  } else if (normalizedUnit === "ml" || normalizedUnit === "millilitre" || normalizedUnit === "milliliter") {
    baseQuantity = quantity / 1000; // convert to L
  } else if (normalizedUnit === "pack" || normalizedUnit === "packs" || normalizedUnit === "unit" || normalizedUnit === "units" || normalizedUnit === "each") {
    baseQuantity = quantity; // already per item
  } else if (normalizedUnit === "kg" || normalizedUnit === "kilogram" || normalizedUnit === "kilograms") {
    baseQuantity = quantity;
  } else if (normalizedUnit === "l" || normalizedUnit === "litre" || normalizedUnit === "liter" || normalizedUnit === "litres" || normalizedUnit === "liters") {
    baseQuantity = quantity;
  }
  
  return Math.round((shelfPrice / baseQuantity) * 100) / 100; // round to 2 decimal places
}

/**
 * Simulates price search for demonstration
 * In production, this would integrate with actual store APIs or web scraping
 */
export async function searchPricesForItem(
  itemName: string,
  quantity?: number,
  unit?: string
): Promise<PriceResult[]> {
  // Simulate API delay
  await new Promise(resolve => setTimeout(resolve, 500));

  // Mock data for demonstration
  // In production, this would call actual store APIs or use web scraping
  const mockPrices: Record<string, Record<string, { price: number; quantity: number; unit: string; url: string }>> = {
    "milk": {
      "woolworths": { price: 3.50, quantity: 2, unit: "L", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 3.60, quantity: 2, unit: "L", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 2.99, quantity: 2, unit: "L", url: "https://www.aldi.com.au/en/..." },
    },
    "eggs": {
      "woolworths": { price: 4.50, quantity: 12, unit: "pack", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 4.80, quantity: 12, unit: "pack", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 3.99, quantity: 12, unit: "pack", url: "https://www.aldi.com.au/en/..." },
    },
    "bread": {
      "woolworths": { price: 2.50, quantity: 1, unit: "loaf", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 2.60, quantity: 1, unit: "loaf", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 1.99, quantity: 1, unit: "loaf", url: "https://www.aldi.com.au/en/..." },
    },
    "chicken breast": {
      "woolworths": { price: 12.99, quantity: 1, unit: "kg", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 13.50, quantity: 1, unit: "kg", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 11.99, quantity: 1, unit: "kg", url: "https://www.aldi.com.au/en/..." },
    },
    "tiptop bread": {
      "woolworths": { price: 3.50, quantity: 1, unit: "loaf", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 3.60, quantity: 1, unit: "loaf", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 2.99, quantity: 1, unit: "loaf", url: "https://www.aldi.com.au/en/..." },
    },
    "sweet corn": {
      "woolworths": { price: 2.80, quantity: 1, unit: "unit", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 2.90, quantity: 1, unit: "unit", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 2.49, quantity: 1, unit: "unit", url: "https://www.aldi.com.au/en/..." },
    },
    "tomatoes gourmet": {
      "woolworths": { price: 5.99, quantity: 1, unit: "kg", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 6.50, quantity: 1, unit: "kg", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 5.49, quantity: 1, unit: "kg", url: "https://www.aldi.com.au/en/..." },
    },
    "apple royal gala": {
      "woolworths": { price: 4.99, quantity: 1, unit: "kg", url: "https://www.woolworths.com.au/shop/productdetails/..." },
      "coles": { price: 5.20, quantity: 1, unit: "kg", url: "https://www.coles.com.au/product/..." },
      "aldi": { price: 4.79, quantity: 1, unit: "kg", url: "https://www.aldi.com.au/en/..." },
    },
  };

  const normalizedItemName = itemName.toLowerCase().trim();
  const storeData = mockPrices[normalizedItemName];

  if (!storeData) {
    // Item not found in mock data - return not found results
    return [
      {
        store: "woolworths",
        price: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        productUrl: null,
        found: false,
      },
      {
        store: "coles",
        price: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        productUrl: null,
        found: false,
      },
      {
        store: "aldi",
        price: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        productUrl: null,
        found: false,
      },
    ];
  }

  return Object.entries(storeData).map(([store, data]) => {
    const unitPrice = calculateUnitPrice(data.price, data.quantity, data.unit);
    return {
      store: store as "woolworths" | "coles" | "aldi",
      price: data.price,
      quantity: data.quantity,
      unit: data.unit,
      unitPrice,
      productUrl: data.url,
      found: true,
    };
  });
}

/**
 * Finds the cheapest store for an item based on unit price
 */
export function findCheapestStore(prices: PriceResult[]): "woolworths" | "coles" | "aldi" | null {
  const foundPrices = prices.filter(p => p.found && p.unitPrice !== null && p.unitPrice > 0);
  if (foundPrices.length === 0) return null;

  return foundPrices.reduce((cheapest, current) => {
    if (!cheapest.unitPrice || (current.unitPrice && current.unitPrice < cheapest.unitPrice)) {
      return current;
    }
    return cheapest;
  }).store;
}
