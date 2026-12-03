import {isValidElement} from 'react';
import * as generatePickerNS from 'antd/es/date-picker/generatePicker/index.js';
import type {PickerProps} from 'antd/es/date-picker/generatePicker/index.js';
import type {RangePickerProps} from 'antd/es/date-picker/generatePicker/interface.js';
import * as generateCalendarNS from 'antd/es/calendar/generateCalendar.js';
import type {CalendarProps} from 'antd/es/calendar/generateCalendar.js';
import type {GenerateConfig} from '@rc-component/picker/generate';
import {DateTime, Info, type StringUnitLength} from 'luxon';
import {Block} from '@ticlo/core';
import {getZoneObject} from '@ticlo/core/util/DateTime.ts';
import {getDefaultZone} from '@ticlo/core/util/Settings.ts';

const generatePicker = generatePickerNS.default;
const generateCalendar = generateCalendarNS.default;

const weekDayFormatMap: Record<string, StringUnitLength> = {
  zh_CN: 'narrow',
  zh_TW: 'narrow',
};

const weekDayLengthMap: Record<string, number> = {
  en_US: 2,
  en_GB: 2,
};

const normalizeFormatPart = (part: string): string =>
  part
    .replace(/Y/g, 'y')
    .replace(/D/g, 'd')
    .replace(/gg/g, 'kk')
    .replace(/Q/g, 'q')
    .replace(/([Ww])o/g, 'WW');

const normalizeFormat = (format: string): string =>
  format
    .split(/[[\]]/)
    .map((part, index) => (index % 2 > 0 ? part : normalizeFormatPart(part)))
    .join("'");

const normalizeLocale = (locale: string): string => locale.replace(/_/g, '-');

export const luxonGenerateConfig: GenerateConfig<DateTime> = {
  getNow: () => DateTime.now().setZone(getDefaultZone()),
  getFixedDate: (fixed: string) => DateTime.fromFormat(fixed, 'yyyy-MM-dd', getZoneObject(undefined)),
  getEndDate: (date: DateTime) => date.endOf('month'),
  getWeekDay: (date: DateTime) => date.weekday,
  getYear: (date: DateTime) => date.year,
  getMonth: (date: DateTime) => date.month - 1,
  getDate: (date: DateTime) => date.day,
  getHour: (date: DateTime) => date.hour,
  getMinute: (date: DateTime) => date.minute,
  getSecond: (date: DateTime) => date.second,
  getMillisecond: (date: DateTime) => date.millisecond,

  addYear: (date: DateTime, diff: number) => date.plus({year: diff}),
  addMonth: (date: DateTime, diff: number) => date.plus({month: diff}),
  addDate: (date: DateTime, diff: number) => date.plus({day: diff}),
  setYear: (date: DateTime, year: number) => date.set({year}),
  setMonth: (date: DateTime, month: number) => date.set({month: month + 1}),
  setDate: (date: DateTime, day: number) => date.set({day}),
  setHour: (date: DateTime, hour: number) => date.set({hour}),
  setMinute: (date: DateTime, minute: number) => date.set({minute}),
  setSecond: (date: DateTime, second: number) => date.set({second}),
  setMillisecond: (date: DateTime, millisecond: number) => date.set({millisecond}),

  isAfter: (date1: DateTime, date2: DateTime) => date1 > date2,
  isValidate: (date: DateTime) => date.isValid,

  locale: {
    getWeekFirstDate: (locale: string, date: DateTime) => date.setLocale(normalizeLocale(locale)).startOf('week'),
    getWeekFirstDay: (locale: string) => DateTime.local().setLocale(normalizeLocale(locale)).startOf('week').weekday,
    getWeek: (locale: string, date: DateTime) => date.setLocale(normalizeLocale(locale)).weekNumber,
    getShortWeekDays: (locale: string) => {
      const weekdays = Info.weekdays(weekDayFormatMap[locale] || 'short', {
        locale: normalizeLocale(locale),
      });
      const shifted = weekdays.map((weekday) => weekday.slice(0, weekDayLengthMap[locale]));
      shifted.unshift(shifted.pop() as string);
      return shifted;
    },
    getShortMonths: (locale: string) => Info.months('short', {locale: normalizeLocale(locale)}),
    format: (locale: string, date: DateTime, format: string) => {
      if (!date || !date.isValid) return null;
      return date.setLocale(normalizeLocale(locale)).toFormat(normalizeFormat(format));
    },
    parse: (locale: string, text: string, formats: string[]) => {
      for (const fmt of formats) {
        const date = DateTime.fromFormat(text, normalizeFormat(fmt), {
          locale: normalizeLocale(locale),
          ...getZoneObject(undefined),
        });
        if (date.isValid) return date;
      }
      return null;
    },
  },
};

type LuxonDatePickerType = React.ForwardRefExoticComponent<PickerProps<DateTime> & React.RefAttributes<any>> & {
  RangePicker: React.ForwardRefExoticComponent<RangePickerProps<DateTime> & React.RefAttributes<any>>;
};

export const LuxonDatePicker = (generatePicker as unknown as <T>(config: GenerateConfig<T>) => any)<DateTime>(
  luxonGenerateConfig
) as LuxonDatePickerType;

export const LuxonRangePicker: React.ForwardRefExoticComponent<RangePickerProps<DateTime> & React.RefAttributes<any>> =
  LuxonDatePicker.RangePicker;

export const LuxonCalendar = (generateCalendar as unknown as <T>(config: GenerateConfig<T>) => any)<DateTime>(
  luxonGenerateConfig
) as React.ForwardRefExoticComponent<CalendarProps<DateTime> & React.RefAttributes<any>>;

/** Parse a DateTime, ISO string, or epoch millisecond timestamp into a valid Luxon `DateTime` or `null`. */
export function parseLuxonDate(value: unknown): DateTime | null {
  if (DateTime.isDateTime(value)) return value.isValid ? value : null;
  if (typeof value === 'string' && value) {
    const dt = DateTime.fromISO(value, {setZone: true});
    return dt.isValid ? dt : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const dt = DateTime.fromMillis(value);
    return dt.isValid ? dt : null;
  }
  return null;
}

/** Parse a 2-tuple range into `[DateTime | null, DateTime | null]`, preserving single empty endpoints for `allowEmpty`. */
export function parseLuxonRange(value: unknown): [DateTime | null, DateTime | null] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const start = parseLuxonDate(value[0]);
  const end = parseLuxonDate(value[1]);
  return start === null && end === null ? null : [start, end];
}

/** Extract DTO-safe scalar structures by stripping functions, ReactElements, Blocks, and DOM Nodes. */
export function projectScalarObject(item: unknown, depth = 0): unknown {
  if (item === null || item === undefined) return item;
  const kind = typeof item;
  if (kind === 'string' || kind === 'number' || kind === 'boolean') return item;
  if (kind === 'function' || depth > 4) return undefined;
  if (isValidElement(item) || item instanceof Block) return undefined;
  if (typeof Node !== 'undefined' && item instanceof Node) return undefined;
  if (DateTime.isDateTime(item)) return item;
  if (Array.isArray(item)) {
    return item.map((entry) => projectScalarObject(entry, depth + 1)).filter((entry) => entry !== undefined);
  }
  if (kind === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(item)) {
      if (key.startsWith('#') || key.startsWith('@') || key === '__proto__') continue;
      const projected = projectScalarObject(val, depth + 1);
      if (projected !== undefined) out[key] = projected;
    }
    return out;
  }
  return undefined;
}
