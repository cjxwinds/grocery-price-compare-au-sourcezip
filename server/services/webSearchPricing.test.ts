import { describe, it, expect, vi, beforeEach } from "vitest";
import { searchProductAcrossStores, searchMultipleProductsAcrossStores } from "./webSearchPricing";
import { invokeLLM } from "../_core/llm";

// Mock the LLM service
vi.mock("../_core/llm", () => ({
  invokeLLM: vi.fn(),
}));

describe("webSearchPricing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should search for a product across all stores", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              found: true,
              price: 3.50,
              quantity: 2,
              unit: "L",
              productUrl: "https://example.com",
              error: null,
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValue(mockResponse as any);

    const result = await searchProductAcrossStores("milk");

    expect(result).toHaveLength(3); // woolworths, coles, aldi
    expect(result[0]).toMatchObject({
      store: "woolworths",
      found: true,
      price: 3.50,
      quantity: 2,
      unit: "L",
    });
  });

  it("should handle product not found at a store", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              found: false,
              price: null,
              quantity: null,
              unit: null,
              productUrl: null,
              error: "Product not found",
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValue(mockResponse as any);

    const result = await searchProductAcrossStores("tiptop bread");

    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({
      found: false,
      price: null,
      unitPrice: null,
    });
  });

  it("should calculate unit prices for found products", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              found: true,
              price: 12.99,
              quantity: 1,
              unit: "kg",
              productUrl: "https://example.com",
              error: null,
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValue(mockResponse as any);

    const result = await searchProductAcrossStores("chicken breast");

    expect(result[0]).toMatchObject({
      found: true,
      price: 12.99,
      unitPrice: 12.99, // per kg
    });
  });

  it("should search multiple products across stores", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              found: true,
              price: 3.50,
              quantity: 2,
              unit: "L",
              productUrl: "https://example.com",
              error: null,
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValue(mockResponse as any);

    const items = [
      { name: "milk", quantity: 2, unit: "L" },
      { name: "bread", quantity: 1, unit: "loaf" },
    ];

    const result = await searchMultipleProductsAcrossStores(items);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      itemName: "milk",
      prices: expect.any(Array),
      cheapestStore: "woolworths",
    });
  });

  it("should identify cheapest store based on unit price", async () => {
    const mockResponses = [
      // Woolworths - $3.50/2L = $1.75/L
      {
        choices: [
          {
            message: {
              content: JSON.stringify({
                found: true,
                price: 3.50,
                quantity: 2,
                unit: "L",
                productUrl: "https://example.com",
                error: null,
              }),
            },
          },
        ],
      },
      // Coles - $3.60/2L = $1.80/L
      {
        choices: [
          {
            message: {
              content: JSON.stringify({
                found: true,
                price: 3.60,
                quantity: 2,
                unit: "L",
                productUrl: "https://example.com",
                error: null,
              }),
            },
          },
        ],
      },
      // Aldi - $2.99/2L = $1.495/L (cheapest)
      {
        choices: [
          {
            message: {
              content: JSON.stringify({
                found: true,
                price: 2.99,
                quantity: 2,
                unit: "L",
                productUrl: "https://example.com",
                error: null,
              }),
            },
          },
        ],
      },
    ];

    let callCount = 0;
    vi.mocked(invokeLLM).mockImplementation(async () => {
      const response = mockResponses[callCount % mockResponses.length];
      callCount++;
      return response as any;
    });

    const result = await searchProductAcrossStores("milk");

    // Find which store has the cheapest unit price
    const cheapestResult = result.reduce((cheapest, current) => {
      if (current.found && current.unitPrice && current.unitPrice < (cheapest.unitPrice || Infinity)) {
        return current;
      }
      return cheapest;
    });

    expect(cheapestResult.store).toBe("aldi");
  });
});
