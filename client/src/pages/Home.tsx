import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, TrendingDown, ShoppingCart } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { PriceComparisonCard } from "@/components/PriceComparisonCard";
import { SummaryTable } from "@/components/SummaryTable";

interface ItemResult {
  itemName: string;
  quantity?: number;
  unit?: string;
  prices: Array<{
    store: "woolworths" | "coles" | "aldi";
    price: number | null;
    quantity: number | null;
    unit: string | null;
    unitPrice: number | null;
    productUrl: string | null;
    found: boolean;
  }>;
  cheapestStore: "woolworths" | "coles" | "aldi" | null;
}



export default function Home() {
  const [shoppingList, setShoppingList] = useState("");
  const [results, setResults] = useState<ItemResult[] | null>(null);
  const [overallBestStore, setOverallBestStore] = useState<string | null>(null);

  const analyzeShoppingList = trpc.grocery.analyzeShoppingList.useMutation({
    onSuccess: (data) => {
      setResults(data.items);
      setOverallBestStore(data.overallBestStore);
      toast.success("Shopping list analyzed successfully!");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to analyze shopping list");
    },
  });

  const handleAnalyze = () => {
    if (!shoppingList.trim()) {
      toast.error("Please enter a shopping list");
      return;
    }
    analyzeShoppingList.mutate({ shoppingList });
  };



  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 py-8 md:py-12">
      <div className="container max-w-4xl">
        {/* Header */}
        <div className="mb-8 text-center md:mb-12">
          <div className="mb-4 flex justify-center">
            <div className="rounded-full bg-white p-3 shadow-elegant dark:bg-slate-800">
              <ShoppingCart className="h-8 w-8 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white md:text-5xl">
            Australian Grocery Price Compare
          </h1>
          <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
            Find the cheapest store for each item on your shopping list. Compare prices across Woolworths, Coles, and Aldi.
          </p>
        </div>

        {/* Input Section */}
        <Card className="mb-8 shadow-card">
          <CardHeader>
            <CardTitle>Paste Your Shopping List</CardTitle>
            <CardDescription>
              Enter items in any format (e.g., "milk 2L, eggs 12 pack, bread, chicken breast 1kg")
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              placeholder="milk 2L, eggs 12 pack, bread, chicken breast 1kg, tomatoes, cheddar cheese..."
              value={shoppingList}
              onChange={(e) => setShoppingList(e.target.value)}
              className="min-h-32 resize-none"
            />
            <Button
              onClick={handleAnalyze}
              disabled={analyzeShoppingList.isPending || !shoppingList.trim()}
              className="w-full"
              size="lg"
            >
              {analyzeShoppingList.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <TrendingDown className="mr-2 h-4 w-4" />
                  Find Best Prices
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Results Section */}
        {results && results.length > 0 && (
          <div className="space-y-6">
            {/* Overall Best Store Summary */}
            {overallBestStore && (
              <Card className="border-green-200 bg-gradient-to-r from-green-50 to-emerald-50 shadow-card dark:border-green-900 dark:from-green-950 dark:to-emerald-950">
                <CardHeader>
                  <CardTitle className="text-green-900 dark:text-green-100">
                    💡 Best Overall Store: {overallBestStore.charAt(0).toUpperCase() + overallBestStore.slice(1)}
                  </CardTitle>
                  <CardDescription className="text-green-800 dark:text-green-200">
                    This store has the cheapest prices for most items on your list
                  </CardDescription>
                </CardHeader>
              </Card>
            )}

            {/* Items Results */}
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Price Comparison</h2>
              {results.map((item, idx) => (
                <PriceComparisonCard
                  key={idx}
                  itemName={item.itemName}
                  quantity={item.quantity}
                  unit={item.unit}
                  prices={item.prices}
                  cheapestStore={item.cheapestStore}
                />
              ))}
            </div>

            {/* Summary Table */}
            <SummaryTable
              items={results.map((item) => {
                const cheapestPrice = item.prices.find(p => p.store === item.cheapestStore);
                return {
                  itemName: item.itemName,
                  cheapestStore: item.cheapestStore,
                  unitPrice: cheapestPrice?.unitPrice ?? null,
                  unit: cheapestPrice?.unit ?? null,
                };
              })}
            />

            {/* New Search Button */}
            <Button
              onClick={() => {
                setShoppingList("");
                setResults(null);
                setOverallBestStore(null);
              }}
              variant="outline"
              className="w-full"
              size="lg"
            >
              Start New Search
            </Button>
          </div>
        )}

        {/* Empty State */}
        {!results && !analyzeShoppingList.isPending && (
          <Card className="border-dashed shadow-card">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <ShoppingCart className="mb-4 h-12 w-12 text-slate-400 dark:text-slate-600" />
              <p className="text-center text-slate-600 dark:text-slate-400">
                Enter your shopping list above to get started
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
