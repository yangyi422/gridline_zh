export interface LegendItem {
  cardinality: string;
  color: string;
  label: string;
  markerStart: string;
  markerEnd: string;
}

const CARDINALITY_COLORS: Record<string, string> = {
  "1:1": "#22c55e",
  "1:N": "#3b82f6",
  "N:M": "#f59e0b",
};

const CARDINALITY_LABELS: Record<string, string> = {
  "1:1": "一对一",
  "1:N": "一对多",
  "N:M": "多对多",
};

export function getCardinalityColor(cardinality: string): string {
  return CARDINALITY_COLORS[cardinality] ?? "#6b7280";
}

export function getCardinalityLabel(cardinality: string): string {
  return CARDINALITY_LABELS[cardinality] ?? cardinality;
}

export const LEGEND_ITEMS: LegendItem[] = [
  { cardinality: "1:1", color: "#22c55e", label: "一对一", markerStart: "one", markerEnd: "one" },
  { cardinality: "1:N", color: "#3b82f6", label: "一对多", markerStart: "many", markerEnd: "one" },
  { cardinality: "N:M", color: "#f59e0b", label: "多对多", markerStart: "many", markerEnd: "many" },
];