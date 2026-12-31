import {
  getBusinessDateString,
  getBusinessMonthStartString,
  shiftBusinessDateString,
} from "../../../shared/format";
import type { AuditDatePreset, AuditFiltersState } from "../model/audit.types";

type DateRange = Pick<AuditFiltersState, "startDate" | "endDate">;

const PRESETS: AuditDatePreset[] = ["today", "yesterday", "7days", "month", "all"];

export function getDatePresetRange(preset: AuditDatePreset, now = new Date()): DateRange {
  const today = getBusinessDateString(now);
  switch (preset) {
    case "today":
      return { startDate: today, endDate: today };
    case "yesterday": {
      const yesterday = shiftBusinessDateString(today, -1);
      return { startDate: yesterday, endDate: yesterday };
    }
    case "7days":
      return { startDate: shiftBusinessDateString(today, -7), endDate: today };
    case "month":
      return { startDate: getBusinessMonthStartString(now), endDate: today };
    case "all":
      return { startDate: "", endDate: "" };
  }
}

/** El atajo que corresponde a las fechas aplicadas, si alguno coincide. */
export function getActiveDatePreset(range: DateRange, now = new Date()): AuditDatePreset | undefined {
  return PRESETS.find((preset) => {
    const { startDate, endDate } = getDatePresetRange(preset, now);
    return startDate === range.startDate && endDate === range.endDate;
  });
}
