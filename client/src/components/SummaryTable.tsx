import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface SummaryItem {
  itemName: string;
  cheapestStore: "woolworths" | "coles" | "aldi" | null;
  unitPrice: number | null;
  unit: string | null;
}

interface SummaryTableProps {
  items: SummaryItem[];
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

const formatUnitPrice = (unitPrice: number | null, unit: string | null) => {
  if (unitPrice === null || unitPrice === 0) return "N/A";
  const unitLabel = unit ? `/${unit}` : "/unit";
  return `$${unitPrice.toFixed(2)}${unitLabel}`;
};

export function SummaryTable({ items }: SummaryTableProps) {
  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle>Shopping Summary</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="px-4 py-2 text-left font-semibold text-slate-900 dark:text-white">
                  Item
                </th>
                <th className="px-4 py-2 text-center font-semibold text-slate-900 dark:text-white">
                  Best Store
                </th>
                <th className="px-4 py-2 text-right font-semibold text-slate-900 dark:text-white">
                  Unit Price
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-3 text-slate-900 dark:text-white">{item.itemName}</td>
                  <td className="px-4 py-3 text-center">
                    {item.cheapestStore ? (
                      <Badge className={`badge-store ${storeColors[item.cheapestStore]}`}>
                        {storeNames[item.cheapestStore]}
                      </Badge>
                    ) : (
                      <span className="price-unavailable">N/A</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                    {formatUnitPrice(item.unitPrice, item.unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
