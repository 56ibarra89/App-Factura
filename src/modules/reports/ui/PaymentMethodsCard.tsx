import type { MoneyFormatter } from "../model/reportFigures";
import type { PaymentBreakdownRow } from "../model/salesReport.types";
import { SalesShareCard } from "./SalesShareCard";

interface PaymentMethodsCardProps {
  payments: PaymentBreakdownRow[];
  money: MoneyFormatter;
}

export function PaymentMethodsCard({ payments, money }: PaymentMethodsCardProps) {
  const total = payments.reduce((sum, { amount }) => sum + amount, 0);
  const shares = payments.map(({ id, name, type, currency, amount, originalAmount, transactionCount }) => {
    const received = currency === "USD" && originalAmount !== undefined
      ? ` · ${money(originalAmount, "USD")} recibidos`
      : "";
    return {
      key: JSON.stringify([id, currency, type]),
      label: currency === "NIO" ? name : `${name} (${currency})`,
      detail: `${transactionCount} ${transactionCount === 1 ? "pago" : "pagos"}${received}`,
      amount: money(amount),
      percentage: total > 0 ? (amount / total) * 100 : 0,
    };
  });
  return <SalesShareCard title="Cómo pagaron" shares={shares} />;
}
