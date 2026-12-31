import {
  formatBusinessDate,
  getBusinessDateString,
  getPreviousBusinessMonthDateString,
  parseBusinessDayEnd,
  parseBusinessDayStart,
  shiftBusinessDateString,
} from "../../../shared/format";

export type ReportPeriodType = "today" | "yesterday" | "week" | "month" | "custom";

export interface ReportSelection {
  type: ReportPeriodType;
  customStart: string;
  customEnd: string;
}

export interface ReportRange {
  start: Date;
  end: Date;
}

export interface ReportPeriod {
  title: string;
  dateLabel: string;
  range: ReportRange;
  /** Período anterior completo: la referencia de la gráfica. */
  previous?: ReportRange;
  /** El anterior hasta este mismo momento, sólo si el período sigue en curso. */
  previousToDate?: ReportRange;
  /** Con qué se compara: «ayer a esta hora». */
  comparisonLabel: string;
  currentLegend: string;
  previousLegend: string;
  emptyMessage: string;
}

export type ReportPeriodResult = { period: ReportPeriod } | { error: string };

const DAY_MS = 86_400_000;

const lastDayOfMonth = (ymd: string): string => {
  const [year, month] = ymd.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

function describeDates(startYmd: string, endYmd: string): string {
  const start = parseBusinessDayStart(startYmd)!;
  if (startYmd === endYmd) {
    const text = formatBusinessDate(start, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  const options = { day: "numeric", month: "short", year: "numeric" } as const;
  return `Del ${formatBusinessDate(start, options)} al ${formatBusinessDate(parseBusinessDayStart(endYmd)!, options)}`;
}

/** Calcula las fechas del reporte y las del período con que se compara. */
export function resolveReportPeriod(
  { type, customStart, customEnd }: ReportSelection,
  now = new Date(),
): ReportPeriodResult {
  const today = getBusinessDateString(now);
  let startYmd = today;
  let endYmd = today;
  let texts: Pick<ReportPeriod, "title" | "currentLegend" | "previousLegend" | "emptyMessage">;
  let comparison = "ayer";
  let inProgressSuffix = "a esta altura";

  if (type === "today") {
    inProgressSuffix = "a esta hora";
    texts = {
      title: "Ventas de hoy",
      currentLegend: "Hoy",
      previousLegend: "Ayer",
      emptyMessage: "Aún no hay ventas hoy.",
    };
  } else if (type === "yesterday") {
    startYmd = endYmd = shiftBusinessDateString(today, -1);
    comparison = "el día anterior";
    texts = {
      title: "Ventas de ayer",
      currentLegend: "Ayer",
      previousLegend: "Día anterior",
      emptyMessage: "No hubo ventas ayer.",
    };
  } else if (type === "week") {
    const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
    startYmd = shiftBusinessDateString(today, weekday === 0 ? -6 : 1 - weekday);
    endYmd = shiftBusinessDateString(startYmd, 6);
    comparison = "la semana pasada";
    texts = {
      title: "Ventas de esta semana",
      currentLegend: "Esta semana",
      previousLegend: "Semana pasada",
      emptyMessage: "Aún no hay ventas esta semana.",
    };
  } else if (type === "month") {
    startYmd = `${today.slice(0, 7)}-01`;
    endYmd = lastDayOfMonth(today);
    comparison = "el mes pasado";
    texts = {
      title: "Ventas de este mes",
      currentLegend: "Este mes",
      previousLegend: "Mes pasado",
      emptyMessage: "Aún no hay ventas este mes.",
    };
  } else {
    startYmd = customStart.trim();
    endYmd = customEnd.trim();
    if (!parseBusinessDayStart(startYmd) || !parseBusinessDayStart(endYmd)) {
      return { error: "Selecciona ambas fechas para ver el reporte." };
    }
    if (startYmd > endYmd) {
      return { error: "La fecha inicial no puede ser mayor a la fecha final." };
    }
    texts = {
      title: "Ventas por fechas",
      currentLegend: "Período elegido",
      previousLegend: "Período anterior",
      emptyMessage: "No hay ventas en estas fechas.",
    };
  }

  const range = { start: parseBusinessDayStart(startYmd)!, end: parseBusinessDayEnd(endYmd)! };
  const days = Math.round((range.end.getTime() - range.start.getTime()) / DAY_MS);
  if (type === "custom") {
    comparison = days === 1 ? "el día anterior" : `los ${days} días anteriores`;
  }
  const base = { ...texts, range, dateLabel: describeDates(startYmd, endYmd), comparisonLabel: comparison };
  if (startYmd > today) return { period: base };

  const previousStartYmd = type === "month"
    ? `${getPreviousBusinessMonthDateString(now).slice(0, 7)}-01`
    : shiftBusinessDateString(startYmd, -days);
  const previousEndYmd = type === "month"
    ? lastDayOfMonth(previousStartYmd)
    : shiftBusinessDateString(endYmd, -days);
  const previous = {
    start: parseBusinessDayStart(previousStartYmd)!,
    end: parseBusinessDayEnd(previousEndYmd)!,
  };
  if (endYmd < today) return { period: { ...base, previous } };

  // Un período en curso sólo es comparable hasta el mismo momento del anterior.
  const sameDayYmd = type === "month"
    ? getPreviousBusinessMonthDateString(now)
    : shiftBusinessDateString(today, -days);
  const elapsedMs = now.getTime() - parseBusinessDayStart(today)!.getTime();
  return {
    period: {
      ...base,
      previous,
      previousToDate: {
        start: previous.start,
        end: new Date(parseBusinessDayStart(sameDayYmd)!.getTime() + elapsedMs),
      },
      comparisonLabel: `${comparison} ${inProgressSuffix}`,
    },
  };
}
