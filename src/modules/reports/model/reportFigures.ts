import { formatCurrency } from "../../../shared/format";
import type { SalesByTime, SalesReportData } from "./salesReport.types";

export type MoneyFormatter = (value: number, currency?: "NIO" | "USD") => string;

export const createMoneyFormatter = (masked: boolean): MoneyFormatter =>
  (value, currency = "NIO") => {
    if (masked) return currency === "USD" ? "US$••••" : "C$••••";
    return currency === "USD" ? `US$${value.toFixed(2)}` : formatCurrency(value);
  };

export const averageTicket = ({ totalSales, totalOrders }: SalesReportData): number =>
  totalOrders > 0 ? totalSales / totalOrders : 0;

export interface SalesTrend {
  direction: "up" | "down" | "same";
  text: string;
}

/** «12% más que ayer a esta hora». Sin ventas anteriores no hay porcentaje posible. */
export function describeTrend(current: number, previous: number, comparisonLabel: string): SalesTrend {
  if (previous <= 0) return { direction: "same", text: `Sin ventas ${comparisonLabel} para comparar` };
  const change = ((current - previous) / previous) * 100;
  const size = Math.abs(change);
  if (size < 0.05) return { direction: "same", text: `Igual que ${comparisonLabel}` };
  const direction = change > 0 ? "up" : "down";
  return {
    direction,
    text: `${size.toFixed(size < 10 ? 1 : 0)}% ${direction === "up" ? "más" : "menos"} que ${comparisonLabel}`,
  };
}

export interface SalesChartPoint {
  label: string;
  sales: number;
  ordersCount: number;
  previousLabel?: string;
  previousSales?: number;
  previousOrdersCount?: number;
}

const HOUR_PATTERN = /^(\d{2}):00$/;

export const isHourlyTimeline = (timeline: SalesByTime[]): boolean =>
  timeline.length > 0 && HOUR_PATTERN.test(timeline[0].time);

/** Más de tres meses de barras diarias no se leen: se agrupan por mes. */
export const isMonthlyTimeline = (timeline: SalesByTime[]): boolean => timeline.length > 92;

/** Suma los días («05 dic 2026») de cada mes («dic 2026»). */
function groupByMonth(timeline: SalesByTime[]): SalesByTime[] {
  const months = new Map<string, SalesByTime>();
  for (const { time, sales, ordersCount } of timeline) {
    const month = time.replace(/^\d+ /, "");
    const total = months.get(month);
    months.set(month, {
      time: month,
      sales: (total?.sales ?? 0) + sales,
      ordersCount: (total?.ordersCount ?? 0) + ordersCount,
    });
  }
  return [...months.values()];
}

function timeLabel(time: string): string {
  const match = HOUR_PATTERN.exec(time);
  if (!match) return time;
  const hour = Number(match[1]);
  return `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
}

/** Une ambos períodos por posición; por hora, recorta las horas sin actividad. */
export function buildChartPoints(current: SalesByTime[], previous: SalesByTime[] = []): SalesChartPoint[] {
  // Los meses de dos períodos no coinciden barra a barra: se muestran sin comparación.
  if (isMonthlyTimeline(current)) return buildChartPoints(groupByMonth(current));
  const points = current.map((point, index): SalesChartPoint => {
    const before = previous[index];
    return {
      label: timeLabel(point.time),
      sales: point.sales,
      ordersCount: point.ordersCount,
      ...(before && {
        previousLabel: timeLabel(before.time),
        previousSales: before.sales,
        previousOrdersCount: before.ordersCount,
      }),
    };
  });
  const isActive = (point: SalesChartPoint) =>
    point.ordersCount > 0 || point.sales > 0 || Boolean(point.previousOrdersCount || point.previousSales);
  const first = points.findIndex(isActive);
  if (first < 0) return [];
  if (!isHourlyTimeline(current)) return points;
  let last = points.length - 1;
  while (!isActive(points[last])) last -= 1;
  return points.slice(first, last + 1);
}

export function findPeak(points: SalesChartPoint[]): SalesChartPoint | undefined {
  return points.reduce<SalesChartPoint | undefined>(
    (best, point) => (point.sales > (best?.sales ?? 0) ? point : best),
    undefined,
  );
}
