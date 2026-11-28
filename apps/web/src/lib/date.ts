const pad2 = (value: number) => String(value).padStart(2, '0');

function getZonedParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  };
}

export function getTodayIsoDate(
  timeZone: string,
  now: Date = new Date(),
): string {
  const { year, month, day } = getZonedParts(now, timeZone);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getCurrentYearMonth(
  timeZone: string,
  now: Date = new Date(),
): string {
  const { year, month } = getZonedParts(now, timeZone);
  return `${year}-${pad2(month)}`;
}

export function shiftYearMonth(monthKey: string, deltaMonths: number): string {
  const [rawYear, rawMonth] = monthKey.split('-');
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (((totalMonths % 12) + 12) % 12) + 1;
  return `${nextYear}-${pad2(nextMonth)}`;
}

export function getMonthBounds(monthKey: string): { from: string; to: string } {
  const [rawYear, rawMonth] = monthKey.split('-');
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${year}-${pad2(month)}-01`,
    to: `${year}-${pad2(month)}-${pad2(lastDay)}`,
  };
}

export function formatMonthTitle(monthKey: string): string {
  const [rawYear, rawMonth] = monthKey.split('-');
  return `Tháng ${Number(rawMonth)}, ${rawYear}`;
}

export function formatShortMonth(monthKey: string): string {
  const [, rawMonth] = monthKey.split('-');
  return `T${Number(rawMonth)}`;
}

export function formatMonthChipLabel(monthKey: string): string {
  const [, rawMonth] = monthKey.split('-');
  return `Tháng ${Number(rawMonth)}`;
}

export function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const next = new Date(Date.UTC(year!, month! - 1, day! + deltaDays));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

export function formatDayGroupLabel(
  isoDate: string,
  todayIsoDate: string,
): string {
  const [, month, day] = isoDate.split('-');
  const shortDate = `${day}/${month}`;
  if (isoDate === todayIsoDate) {
    return `Hôm nay · ${shortDate}`;
  }
  if (isoDate === addDaysToIsoDate(todayIsoDate, -1)) {
    return `Hôm qua · ${shortDate}`;
  }
  return shortDate;
}

export function formatTimeInZone(
  isoDateTime: string,
  timeZone: string,
): string {
  const parts = getZonedParts(new Date(isoDateTime), timeZone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function formatDateTimeInZone(
  isoDateTime: string,
  timeZone: string,
): string {
  const parts = getZonedParts(new Date(isoDateTime), timeZone);
  return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}, ${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function formatFullDateInZone(
  timeZone: string,
  now: Date = new Date(),
): string {
  const weekday = new Intl.DateTimeFormat('vi-VN', {
    timeZone,
    weekday: 'long',
  }).format(now);
  const parts = getZonedParts(now, timeZone);
  const normalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${normalizedWeekday}, ${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
}

export function toFormDateTimeParts(
  isoDateTime: string,
  timeZone: string,
): { date: string; time: string } {
  const parts = getZonedParts(new Date(isoDateTime), timeZone);
  return {
    date: `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`,
    time: `${pad2(parts.hour)}:${pad2(parts.minute)}`,
  };
}

function getZoneOffsetMinutes(utcMs: number, timeZone: string): number {
  const parts = getZonedParts(new Date(utcMs), timeZone);
  const zonedAsUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return Math.round((zonedAsUtcMs - utcMs) / 60_000);
}

export function localDateTimeToIsoOffset(
  dateStr: string,
  timeStr: string,
  timeZone: string,
): string | null {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute)
  ) {
    return null;
  }

  const targetAsUtc = Date.UTC(year!, month! - 1, day!, hour!, minute!, 0);

  let offsetMin = getZoneOffsetMinutes(targetAsUtc, timeZone);
  let utcMs = targetAsUtc - offsetMin * 60_000;
  const refinedOffsetMin = getZoneOffsetMinutes(utcMs, timeZone);
  if (refinedOffsetMin !== offsetMin) {
    offsetMin = refinedOffsetMin;
    utcMs = targetAsUtc - offsetMin * 60_000;
  }

  const roundTrip = getZonedParts(new Date(utcMs), timeZone);
  if (
    roundTrip.year !== year ||
    roundTrip.month !== month ||
    roundTrip.day !== day ||
    roundTrip.hour !== hour ||
    roundTrip.minute !== minute
  ) {
    return null;
  }

  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const offHours = pad2(Math.floor(absMin / 60));
  const offMins = pad2(absMin % 60);

  return `${dateStr}T${timeStr}:00${sign}${offHours}:${offMins}`;
}
