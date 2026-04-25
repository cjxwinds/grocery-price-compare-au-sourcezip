import { describe, it, expect, vi, beforeEach } from "vitest";
import { extractGroceryItems } from "./itemExtraction";
import { invokeLLM } from "../_core/llm";

// Mock the LLM service
vi.mock("../_core/llm", () => ({
  invokeLLM: vi.fn(),
}));

describe("itemExtraction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should extract items from a simple shopping list", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [
                { name: "milk", quantity: 2, unit: "L" },
                { name: "eggs", quantity: 12, unit: "pack" },
                { name: "bread", quantity: null, unit: null },
              ],
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValueOnce(mockResponse as any);

    const result = await extractGroceryItems("milk 2L, eggs 12 pack, bread");

    expect(result).toEqual([
      { name: "milk", quantity: 2, unit: "L" },
      { name: "eggs", quantity: 12, unit: "pack" },
      { name: "bread", quantity: null, unit: null },
    ]);
  });

  it("should handle items with quantities and units", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [
                { name: "chicken breast", quantity: 1, unit: "kg" },
                { name: "tomatoes", quantity: 5, unit: "units" },
              ],
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValueOnce(mockResponse as any);

    const result = await extractGroceryItems("chicken breast 1kg, tomatoes 5");

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ name: "chicken breast", quantity: 1, unit: "kg" });
  });

  it("should handle items without quantities", async () => {
    const mockResponse = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [
                { name: "salt", quantity: null, unit: null },
                { name: "pepper", quantity: null, unit: null },
              ],
            }),
          },
        },
      ],
    };

    vi.mocked(invokeLLM).mockResolvedValueOnce(mockResponse as any);

    const result = await extractGroceryItems("salt, pepper");

    expect(result).toHaveLength(2);
    expect(result[0].quantity).toBeNull();
    expect(result[0].unit).toBeNull();
  });

  it("should throw error when LLM response is invalid", async () => {
    vi.mocked(invokeLLM).mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "invalid json",
          },
        },
      ],
    } as any);

    await expect(extractGroceryItems("milk, eggs")).rejects.toThrow(
      "Failed to extract items from shopping list"
    );
  });

  it("should throw error when LLM returns no response", async () => {
    vi.mocked(invokeLLM).mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: null,
          },
        },
      ],
    } as any);

    await expect(extractGroceryItems("milk, eggs")).rejects.toThrow(
      "Failed to extract items from shopping list"
    );
  });
});
