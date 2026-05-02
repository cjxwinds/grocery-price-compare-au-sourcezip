export interface ExtractedItem {
  name: string;
  quantity?: number;
  unit?: string;
}

const UNIT_ALIASES: Record<string, string> = {
  l: "L",
  litre: "L",
  litres: "L",
  liter: "L",
  liters: "L",
  ml: "ml",
  millilitre: "ml",
  millilitres: "ml",
  milliliter: "ml",
  milliliters: "ml",
  kg: "kg",
  kilogram: "kg",
  kilograms: "kg",
  g: "g",
  gram: "g",
  grams: "g",
  pack: "pack",
  packs: "pack",
  pkt: "pack",
  pkts: "pack",
  loaf: "loaf",
  loaves: "loaf",
  each: "unit",
  unit: "unit",
  units: "unit",
  dozen: "pack",
};

function normalizeUnit(raw: string): string {
  const key = raw.toLowerCase().trim();
  return UNIT_ALIASES[key] ?? raw;
}

/**
 * Lightweight line-based parsing (comma / newline separated).
 * Tavily-backed flows do not rely on OpenAI for list parsing.
 */
function parseShoppingSegment(segment: string): ExtractedItem | null {
  const s = segment.trim().replace(/\s+/g, " ");
  if (!s) return null;

  let m = s.match(
    /^(.+?)\s+(\d+(?:\.\d+)?)\s*(kg|kgs|g|L|l|ml|pack|packs|pkt|pkts|loaf|loaves|each|unit|units|dozen)\s*$/i,
  );
  if (m) {
    return { name: m[1].trim(), quantity: parseFloat(m[2]), unit: normalizeUnit(m[3]) };
  }

  m = s.match(/^(\d+(?:\.\d+)?)\s*(kg|kgs|g|L|l|ml|pack|packs|loaf|loaves)\s+(.+)$/i);
  if (m) {
    return { name: m[3].trim(), quantity: parseFloat(m[1]), unit: normalizeUnit(m[2]) };
  }

  m = s.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*$/);
  if (m && m[1].length >= 2) {
    return { name: m[1].trim(), quantity: parseFloat(m[2]), unit: "unit" };
  }

  return { name: s };
}

function splitShoppingList(rawInput: string): string[] {
  return rawInput
    .replace(/^[\-\*\u2022]\s*/gm, "")
    .split(/[,;\n]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * Parses free-form shopping list text without calling an LLM.
 */
export async function extractGroceryItems(rawInput: string): Promise<ExtractedItem[]> {
  const segments = splitShoppingList(rawInput);
  const items: ExtractedItem[] = [];
  for (const seg of segments) {
    const parsed = parseShoppingSegment(seg);
    if (parsed) items.push(parsed);
  }

  if (items.length === 0) {
    throw new Error("No items could be extracted from the shopping list");
  }
  return items;
}
