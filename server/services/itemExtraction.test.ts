import { describe, it, expect } from "vitest";
import { extractGroceryItems } from "./itemExtraction";

describe("itemExtraction", () => {
  it("extracts items from a simple comma-separated list", async () => {
    const result = await extractGroceryItems("milk 2L, eggs 12 pack, bread");

    expect(result).toEqual([
      { name: "milk", quantity: 2, unit: "L" },
      { name: "eggs", quantity: 12, unit: "pack" },
      { name: "bread" },
    ]);
  });

  it("handles quantities and kg / count forms", async () => {
    const result = await extractGroceryItems("chicken breast 1kg, tomatoes 5");

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ name: "chicken breast", quantity: 1, unit: "kg" });
    expect(result[1]).toEqual({ name: "tomatoes", quantity: 5, unit: "unit" });
  });

  it("handles items without quantities", async () => {
    const result = await extractGroceryItems("salt, pepper");

    expect(result).toHaveLength(2);
    expect(result[0]?.name).toBe("salt");
    expect(result[1]?.name).toBe("pepper");
  });

  it("supports quantity-before-unit wording", async () => {
    const result = await extractGroceryItems("500ml cream");
    expect(result[0]).toMatchObject({ name: "cream", quantity: 500, unit: "ml" });
  });

  it("throws when nothing can be extracted", async () => {
    await expect(extractGroceryItems("   ,,,   ")).rejects.toThrow(
      "No items could be extracted from the shopping list",
    );
  });
});
