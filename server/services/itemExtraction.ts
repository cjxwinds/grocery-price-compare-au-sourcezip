import { invokeLLM } from "../_core/llm";

export interface ExtractedItem {
  name: string;
  quantity?: number;
  unit?: string;
}

/**
 * Uses LLM to extract individual grocery items from free-form shopping list text
 * Handles various formats and normalizes quantities and units
 */
export async function extractGroceryItems(rawInput: string): Promise<ExtractedItem[]> {
  const systemPrompt = `You are a grocery shopping list parser. Extract individual items from the user's shopping list.
For each item, identify:
1. The product name (e.g., "milk", "eggs", "chicken breast")
2. The quantity (if specified, e.g., 2, 12, 1)
3. The unit (if specified, e.g., "L", "pack", "kg")

Return a JSON array of objects with keys: name, quantity (number or null), unit (string or null).
Be smart about common grocery items and their typical units:
- Milk: liters (L)
- Eggs: pack or count
- Bread: unit or loaf
- Meat: kilograms (kg)
- Vegetables: kilograms (kg) or units

Examples:
- "milk 2L" -> {name: "milk", quantity: 2, unit: "L"}
- "eggs 12 pack" -> {name: "eggs", quantity: 12, unit: "pack"}
- "bread" -> {name: "bread", quantity: null, unit: null}
- "chicken breast 1kg" -> {name: "chicken breast", quantity: 1, unit: "kg"}`;

  const response = await invokeLLM({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Extract items from this shopping list:\n${rawInput}` },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "grocery_items",
        strict: true,
        schema: {
          type: "object",
          properties: {
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string", description: "Product name" },
                  quantity: { type: ["number", "null"], description: "Quantity value" },
                  unit: { type: ["string", "null"], description: "Unit of measurement" },
                },
                required: ["name", "quantity", "unit"],
                additionalProperties: false,
              },
            },
          },
          required: ["items"],
          additionalProperties: false,
        },
      },
    },
  });

  try {
    const content = response.choices[0]?.message.content;
    if (!content) throw new Error("No response from LLM");
    
    const contentStr = typeof content === 'string' ? content : JSON.stringify(content);
    const parsed = JSON.parse(contentStr);
    return parsed.items || [];
  } catch (error) {
    console.error("[ItemExtraction] Failed to parse LLM response:", error);
    throw new Error("Failed to extract items from shopping list");
  }
}
