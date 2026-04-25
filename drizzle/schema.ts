import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, decimal, boolean } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Shopping list searches - stores user's search history and results
 */
export const shoppingSearches = mysqlTable("shopping_searches", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  rawInput: text("rawInput").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ShoppingSearch = typeof shoppingSearches.$inferSelect;
export type InsertShoppingSearch = typeof shoppingSearches.$inferInsert;

/**
 * Extracted grocery items from a shopping search
 */
export const groceryItems = mysqlTable("grocery_items", {
  id: int("id").autoincrement().primaryKey(),
  searchId: int("searchId").notNull(),
  itemName: varchar("itemName", { length: 255 }).notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 2 }),
  unit: varchar("unit", { length: 50 }), // e.g., "kg", "L", "pack", "unit"
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type GroceryItem = typeof groceryItems.$inferSelect;
export type InsertGroceryItem = typeof groceryItems.$inferInsert;

/**
 * Price data for each item at each store
 */
export const itemPrices = mysqlTable("item_prices", {
  id: int("id").autoincrement().primaryKey(),
  itemId: int("itemId").notNull(),
  store: mysqlEnum("store", ["woolworths", "coles", "aldi"]).notNull(),
  price: decimal("price", { precision: 10, scale: 2 }), // shelf price in AUD
  quantity: decimal("quantity", { precision: 10, scale: 2 }), // quantity for this price
  unit: varchar("unit", { length: 50 }), // unit of measurement
  unitPrice: decimal("unitPrice", { precision: 10, scale: 4 }), // normalized unit price
  productUrl: text("productUrl"), // link to product page
  found: boolean("found").default(true).notNull(), // whether price was found
  searchedAt: timestamp("searchedAt").defaultNow().notNull(),
  expiresAt: timestamp("expiresAt"), // cache expiry
});

export type ItemPrice = typeof itemPrices.$inferSelect;
export type InsertItemPrice = typeof itemPrices.$inferInsert;
