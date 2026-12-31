import {
  formatBusinessDate,
  getBusinessDateString,
  getPreviousBusinessMonthDateString,
  parseBusinessDayEnd,
  parseBusinessDayStart,
  shiftBusinessDateString,
} from "../../../shared/format";

export type ReportPeriodType = "today" | "yesterday" | "week" | "month" | "twelveMonths" | "custom";

/** Con qué se compara un solo día: el mismo día de la semana anterior o el día previo. */
export type DayComparison = "sameWeekday" | "previousDay";

export interface ReportSelection {
  type: ReportPeriodType;
  customStart: string;
  customEnd: string;
  dayComparison: DayComparison;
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
/** Límite del servidor para una consulta. */
const MAX_RANGE_DAYS = 366;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const lastDayOfMonth = (ymd: string): string => {
  const [year, month] = ymd.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

function describeDates(startYmd: string, endYmd: string): string {
  const start = parseBusinessDayStart(startYmd)!;
  if (startYmd === endYmd) {
    const text = formatBusinessDate(start, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return capitalize(text);
  }
  const options = { day: "numeric", month: "short", year: "numeric" } as const;
  return `Del ${formatBusinessDate(start, options)} al ${formatBusinessDate(parseBusinessDayStart(endYmd)!, options)}`;
}

/** Nombra el día de comparación: «miércoles pasado», «ayer». */
function describeDayComparison(type: "today" | "yesterday", comparison: DayComparison, dayYmd: string): string {
  if (comparison === "previousDay") return type === "today" ? "ayer" : "día anterior";
  const weekday = formatBusinessDate(parseBusinessDayStart(dayYmd)!, { weekday: "long" });
  // Visto hoy, «el martes pasado» sería ayer mismo: el de la semana previa es el «anterior».
  return `${weekday} ${type === "today" ? "pasado" : "anterior"}`;
}

/** Opciones para «Comparar con»; sólo un día suelto deja elegir. */
export function getDayComparisonOptions(
  type: ReportPeriodType,
  now = new Date(),
): { value: DayComparison; label: string }[] {
  if (type !== "today" && type !== "yesterday") return [];
  const today = getBusinessDateString(now);
  const dayYmd = type === "today" ? today : shiftBusinessDateString(today, -1);
  return (["sameWeekday", "previousDay"] as const).map((value) => ({
    value,
    label: capitalize(describeDayComparison(type, value, dayYmd)),
  }));
}

/** Calcula las fechas del reporte y las del período con que se compara. */
export function resolveReportPeriod(
  { type, customStart, customEnd, dayComparison }: ReportSelection,
  now = new Date(),
): ReportPeriodResult {
  const today = getBusinessDateString(now);
  let startYmd = today;
  let endYmd = today;
  let texts: Pick<ReportPeriod, "title" | "currentLegend" | "previousLegend" | "emptyMessage">;
  let comparison = "";
  let inProgressSuffix = "a esta altura";

  if (type === "today") {
    inProgressSuffix = "a esta hora";
    texts = {
      title: "Ventas de hoy",
      currentLegend: "Hoy",
      previousLegend: "",
      emptyMessage: "Aún no hay ventas hoy.",
    };
  } else if (type === "yesterday") {
    startYmd = endYmd = shiftBusinessDateString(today, -1);
    texts = {
      title: "Ventas de ayer",
      currentLegend: "Ayer",
      previousLegend: "",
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
  } else if (type === "twelveMonths") {
    // Doce meses de calendario, contando el actual.
    const [year, month] = today.split("-").map(Number);
    startYmd = new Date(Date.UTC(year, month - 12, 1)).toISOString().slice(0, 10);
    texts = {
      title: "Ventas de los últimos 12 meses",
      currentLegend: "Últimos 12 meses",
      previousLegend: "",
      emptyMessage: "No hay ventas en los últimos 12 meses.",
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
  if (days > MAX_RANGE_DAYS) return { error: "Elige como máximo 12 meses por consulta." };
  if (type === "custom") {
    comparison = days === 1 ? "el día anterior" : `los ${days} días anteriores`;
  }
  const isSingleDay = type === "today" || type === "yesterday";
  if (isSingleDay) {
    const day = describeDayComparison(type, dayComparison, startYmd);
    comparison = day === "ayer" ? day : `el ${day}`;
    texts.previousLegend = capitalize(day);
  }
  const base = { ...texts, range, dateLabel: describeDates(startYmd, endYmd), comparisonLabel: comparison };
  // Un año no se compara: triplicaría la consulta más pesada del reporte.
  if (startYmd > today || type === "twelveMonths") return { period: base };

  const shiftDays = isSingleDay && dayComparison === "sameWeekday" ? 7 : days;
  const previousStartYmd = type === "month"
    ? `${getPreviousBusinessMonthDateString(now).slice(0, 7)}-01`
    : shiftBusinessDateString(startYmd, -shiftDays);
  const previousEndYmd = type === "month"
    ? lastDayOfMonth(previousStartYmd)
    : shiftBusinessDateString(endYmd, -shiftDays);
  const previous = {
    start: parseBusinessDayStart(previousStartYmd)!,
    end: parseBusinessDayEnd(previousEndYmd)!,
  };
  if (endYmd < today) return { period: { ...base, previous } };

  // Un período en curso sólo es comparable hasta el mismo momento del anterior.
  const sameDayYmd = type === "month"
    ? getPreviousBusinessMonthDateString(now)
    : shiftBusinessDateString(today, -shiftDays);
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
