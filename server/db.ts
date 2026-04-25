import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, shoppingSearches, groceryItems, itemPrices } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// Grocery-specific query helpers

export async function createShoppingSearch(userId: number, rawInput: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(shoppingSearches).values({
    userId,
    rawInput,
  });
  
  return result[0];
}

export async function createGroceryItem(searchId: number, itemName: string, quantity?: number, unit?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(groceryItems).values({
    searchId,
    itemName,
    quantity: quantity ? String(quantity) : null,
    unit,
  });
  
  return result[0];
}

export async function createItemPrice(
  itemId: number,
  store: "woolworths" | "coles" | "aldi",
  price?: number,
  quantity?: number,
  unit?: string,
  unitPrice?: number,
  productUrl?: string,
  found: boolean = true
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(itemPrices).values({
    itemId,
    store,
    price: price ? String(price) : null,
    quantity: quantity ? String(quantity) : null,
    unit,
    unitPrice: unitPrice ? String(unitPrice) : null,
    productUrl,
    found,
  });
  
  return result[0];
}

export async function getGroceryItemsBySearchId(searchId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  return db.select().from(groceryItems).where(eq(groceryItems.searchId, searchId));
}

export async function getPricesByItemId(itemId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  return db.select().from(itemPrices).where(eq(itemPrices.itemId, itemId));
}
