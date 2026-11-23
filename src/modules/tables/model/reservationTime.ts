import {
  formatBusinessTime,
  getBusinessDateString,
  parseBusinessDayStart,
} from "../../../shared/format";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RESERVATION_GRACE_MS = 30 * MINUTE_MS;

function formatReservationTime(date: Date): string {
  return formatBusinessTime(date, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

function reservationTimesForStart(start: Date) {
  return {
    day: getBusinessDateString(start),
    reservationTime: formatReservationTime(start),
    expirationTime: formatReservationTime(new Date(start.getTime() + RESERVATION_GRACE_MS)),
  };
}

export function getDefaultReservationTimes(now: Date) {
  const interval = 5 * MINUTE_MS;
  return reservationTimesForStart(new Date(Math.ceil(now.getTime() / interval) * interval));
}

export function resolveReservationDates(
  day: string,
  reservationTime: string,
  expirationTime: string,
) {
  const startOfDay = parseBusinessDayStart(day);
  const parseTime = (value: string) => {
    if (!startOfDay || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
    const [hours, minutes] = value.split(":").map(Number);
    return new Date(startOfDay.getTime() + (hours * 60 + minutes) * MINUTE_MS);
  };
  const resDate = parseTime(reservationTime);
  const expDate = parseTime(expirationTime);
  if (resDate && expDate && expDate <= resDate) {
    expDate.setTime(expDate.getTime() + DAY_MS);
  }
  return { resDate, expDate };
}

export function getSuggestedReservationTimes(now: Date, reservationTime: string) {
  const { resDate } = resolveReservationDates(getBusinessDateString(now), reservationTime, "");
  if (!resDate) return null;
  if (resDate.getTime() + RESERVATION_GRACE_MS <= now.getTime()) {
    resDate.setTime(resDate.getTime() + DAY_MS);
  }
  return reservationTimesForStart(resDate);
}
