import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2 } from "lucide-react";

interface PriceData {
  store: "woolworths" | "coles" | "aldi";
  price: number | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  productUrl: string | null;
  found: boolean;
}

interface PriceComparisonCardProps {
  itemName: string;
  quantity?: number;
  unit?: string;
  prices: PriceData[];
  cheapestStore: "woolworths" | "coles" | "aldi" | null;
}

const storeColors = {
  woolworths: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  coles: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  aldi: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
};

const storeNames = {
  woolworths: "Woolworths",
  coles: "Coles",
  aldi: "Aldi",
};

const formatPrice = (price: number | null) => {
  if (price === null) return "N/A";
  return `$${price.toFixed(2)}`;
};

const formatUnitPrice = (unitPrice: number | null, unit: string | null) => {
  if (unitPrice === null || unitPrice === 0) return "N/A";
  const unitLabel = unit ? `/${unit}` : "/unit";
  return `$${unitPrice.toFixed(2)}${unitLabel}`;
};

export function PriceComparisonCard({
  itemName,
  quantity,
  unit,
  prices,
  cheapestStore,
}: PriceComparisonCardProps) {
  return (
    <Card className="shadow-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg">
              {itemName}
              {quantity && unit && (
                <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
                  ({quantity} {unit})
                </span>
              )}
            </CardTitle>
          </div>
          {cheapestStore && (
            <Badge className={`badge-store ${storeColors[cheapestStore]}`}>
              ✓ Cheapest
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {prices.map((priceData) => (
            <div
              key={priceData.store}
              className={`rounded-lg border-2 p-4 transition-all ${
                cheapestStore === priceData.store
                  ? "border-green-400 bg-green-50 dark:border-green-600 dark:bg-green-950"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <div className={`badge-store ${storeColors[priceData.store]} mb-3 w-fit`}>
                {storeNames[priceData.store]}
              </div>

              {priceData.found ? (
                <div className="space-y-2">
                  <div>
                    <p className="text-sm text-slate-600 dark:text-slate-400">Shelf Price</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">
                      {formatPrice(priceData.price)}
                    </p>
                    {priceData.quantity && priceData.unit && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {priceData.quantity} {priceData.unit}
                      </p>
                    )}
                  </div>

                  <div className="border-t border-slate-200 pt-2 dark:border-slate-700">
                    <p className="text-sm text-slate-600 dark:text-slate-400">Unit Price</p>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white">
                      {formatUnitPrice(priceData.unitPrice, priceData.unit)}
                    </p>
                  </div>

                  {cheapestStore === priceData.store && (
                    <div className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-green-100 px-3 py-2 text-sm font-semibold text-green-800 dark:bg-green-900 dark:text-green-100">
                      <CheckCircle2 className="h-4 w-4" />
                      Best Price
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex h-32 items-center justify-center">
                  <p className="price-unavailable">Price not available</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
