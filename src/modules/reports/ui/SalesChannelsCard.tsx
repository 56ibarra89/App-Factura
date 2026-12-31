import type { MoneyFormatter } from "../model/reportFigures";
import type { ChannelSalesSummary } from "../model/salesReport.types";
import { SalesShareCard } from "./SalesShareCard";

interface SalesChannelsCardProps {
  channels: ChannelSalesSummary[];
  money: MoneyFormatter;
}

export function SalesChannelsCard({ channels, money }: SalesChannelsCardProps) {
  const shares = channels
    .filter(({ ordersCount, sales }) => ordersCount > 0 || sales > 0)
    .sort((a, b) => b.sales - a.sales)
    .map((channel) => ({
      key: channel.type,
      label: channel.label,
      detail: `${channel.ordersCount} ${channel.ordersCount === 1 ? "pedido" : "pedidos"}`,
      amount: money(channel.sales),
      percentage: channel.percentage,
    }));
  return <SalesShareCard title="Por dónde vendiste" shares={shares} />;
}
