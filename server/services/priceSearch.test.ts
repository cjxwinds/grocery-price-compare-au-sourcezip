import { describe, it, expect } from "vitest";
import { calculateUnitPrice, findCheapestStore, searchPricesForItem } from "./priceSearch";

describe("priceSearch", () => {
  describe("calculateUnitPrice", () => {
    it("should calculate unit price for kg items", () => {
      const unitPrice = calculateUnitPrice(12.99, 1, "kg");
      expect(unitPrice).toBe(12.99);
    });

    it("should calculate unit price for litre items", () => {
      const unitPrice = calculateUnitPrice(3.50, 2, "L");
      expect(unitPrice).toBe(1.75);
    });

    it("should convert grams to kg", () => {
      const unitPrice = calculateUnitPrice(5.00, 500, "g");
      expect(unitPrice).toBe(10.0);
    });

    it("should convert millilitres to litres", () => {
      const unitPrice = calculateUnitPrice(2.00, 500, "ml");
      expect(unitPrice).toBe(4.0);
    });

    it("should handle pack units", () => {
      const unitPrice = calculateUnitPrice(4.50, 12, "pack");
      expect(unitPrice).toBeCloseTo(0.375, 1);
    });

    it("should handle unit/each items", () => {
      const unitPrice = calculateUnitPrice(2.50, 1, "unit");
      expect(unitPrice).toBe(2.5);
    });

    it("should return 0 for invalid inputs", () => {
      expect(calculateUnitPrice(0, 1, "kg")).toBe(0);
      expect(calculateUnitPrice(10, 0, "kg")).toBe(0);
    });

    it("should handle case-insensitive units", () => {
      const unitPrice1 = calculateUnitPrice(12.99, 1, "KG");
      const unitPrice2 = calculateUnitPrice(12.99, 1, "kg");
      expect(unitPrice1).toBe(unitPrice2);
    });
  });

  describe("findCheapestStore", () => {
    it("should find the cheapest store", () => {
      const prices = [
        {
          store: "woolworths" as const,
          price: 3.50,
          quantity: 2,
          unit: "L",
          unitPrice: 1.75,
          productUrl: null,
          found: true,
        },
        {
          store: "coles" as const,
          price: 3.60,
          quantity: 2,
          unit: "L",
          unitPrice: 1.80,
          productUrl: null,
          found: true,
        },
        {
          store: "aldi" as const,
          price: 2.99,
          quantity: 2,
          unit: "L",
          unitPrice: 1.495,
          productUrl: null,
          found: true,
        },
      ];

      const cheapest = findCheapestStore(prices);
      expect(cheapest).toBe("aldi");
    });

    it("should ignore items not found", () => {
      const prices = [
        {
          store: "woolworths" as const,
          price: null,
          quantity: null,
          unit: null,
          unitPrice: null,
          productUrl: null,
          found: false,
        },
        {
          store: "coles" as const,
          price: 3.60,
          quantity: 2,
          unit: "L",
          unitPrice: 1.80,
          productUrl: null,
          found: true,
        },
        {
          store: "aldi" as const,
          price: 2.99,
          quantity: 2,
          unit: "L",
          unitPrice: 1.495,
          productUrl: null,
          found: true,
        },
      ];

      const cheapest = findCheapestStore(prices);
      expect(cheapest).toBe("aldi");
    });

    it("should return null when no prices found", () => {
      const prices = [
        {
          store: "woolworths" as const,
          price: null,
          quantity: null,
          unit: null,
          unitPrice: null,
          productUrl: null,
          found: false,
        },
        {
          store: "coles" as const,
          price: null,
          quantity: null,
          unit: null,
          unitPrice: null,
          productUrl: null,
          found: false,
        },
        {
          store: "aldi" as const,
          price: null,
          quantity: null,
          unit: null,
          unitPrice: null,
          productUrl: null,
          found: false,
        },
      ];

      const cheapest = findCheapestStore(prices);
      expect(cheapest).toBeNull();
    });

    it("should handle zero unit prices", () => {
      const prices = [
        {
          store: "woolworths" as const,
          price: 3.50,
          quantity: 2,
          unit: "L",
          unitPrice: 1.75,
          productUrl: null,
          found: true,
        },
        {
          store: "coles" as const,
          price: 0,
          quantity: 0,
          unit: "L",
          unitPrice: 0,
          productUrl: null,
          found: true,
        },
      ];

      const cheapest = findCheapestStore(prices);
      expect(cheapest).toBe("woolworths");
    });
  });

  describe("searchPricesForItem", () => {
    it("should return prices for known items", async () => {
      const prices = await searchPricesForItem("milk", 2, "L");

      expect(prices).toHaveLength(3);
      expect(prices.every(p => p.store)).toBe(true);
      expect(prices.every(p => p.found)).toBe(true);
    });

    it("should return not found for unknown items", async () => {
      const prices = await searchPricesForItem("unknown product");

      expect(prices).toHaveLength(3);
      expect(prices.every(p => !p.found)).toBe(true);
    });

    it("should calculate unit prices correctly", async () => {
      const prices = await searchPricesForItem("milk", 2, "L");
      const foundPrices = prices.filter(p => p.found);

      foundPrices.forEach(price => {
        expect(price.unitPrice).toBeGreaterThan(0);
      });
    });

    it("should be case-insensitive for item names", async () => {
      const prices1 = await searchPricesForItem("MILK");
      const prices2 = await searchPricesForItem("milk");

      expect(prices1.every(p => p.found)).toBe(prices2.every(p => p.found));
    });
  });
});
