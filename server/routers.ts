import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { extractGroceryItems } from "./services/itemExtraction";
import { searchMultipleProductsAcrossStores } from "./services/webSearchPricing";
import { createShoppingSearch, createGroceryItem, createItemPrice, getGroceryItemsBySearchId, getPricesByItemId } from "./db";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  grocery: router({
    /**
     * Extract items from a shopping list and search for prices
     */
    analyzeShoppingList: publicProcedure
      .input(z.object({
        shoppingList: z.string().min(1, "Shopping list cannot be empty"),
      }))
      .mutation(async ({ input }) => {
        try {
          // Extract items using LLM
          const extractedItems = await extractGroceryItems(input.shoppingList);

          if (extractedItems.length === 0) {
            throw new Error("No items could be extracted from the shopping list");
          }

          // Search for prices for each item using web search
          const results = await searchMultipleProductsAcrossStores(extractedItems);

          // Calculate overall best store (most items at best price)
          const storeCounts: Record<string, number> = {
            woolworths: 0,
            coles: 0,
            aldi: 0,
          };

          results.forEach(result => {
            if (result.cheapestStore) {
              storeCounts[result.cheapestStore]++;
            }
          });

          const overallBestStore = Object.entries(storeCounts).reduce((best, [store, count]) => {
            return count > best.count ? { store, count } : best;
          }, { store: null as string | null, count: 0 }).store;

          return {
            items: results,
            overallBestStore: overallBestStore as "woolworths" | "coles" | "aldi" | null,
          };
        } catch (error) {
          console.error("[Grocery Router] Error analyzing shopping list:", error);
          throw new Error(
            error instanceof Error ? error.message : "Failed to analyze shopping list"
          );
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
