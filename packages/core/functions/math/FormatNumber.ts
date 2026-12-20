import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

const FORMAT_STYLES = ['decimal', 'percent', 'compact'] as const;
const MAX_FORMATTER_CACHE = 64;
const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(locale: string, style: string, decimals: number, grouping: boolean): Intl.NumberFormat {
  const key = `${locale}|${style}|${decimals}|${grouping ? 1 : 0}`;
  let fmt = formatterCache.get(key);
  if (fmt) return fmt;

  const opts: Intl.NumberFormatOptions =
    style === 'compact'
      ? {
          notation: 'compact',
          maximumFractionDigits: decimals,
          useGrouping: grouping,
        }
      : {
          style: style === 'percent' ? 'percent' : 'decimal',
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
          useGrouping: grouping,
        };

  try {
    fmt = new Intl.NumberFormat(locale, opts);
  } catch (err) {
    if (err instanceof RangeError && locale !== 'en-US') {
      fmt = new Intl.NumberFormat('en-US', opts);
    } else {
      throw err;
    }
  }

  if (formatterCache.size >= MAX_FORMATTER_CACHE) {
    formatterCache.clear();
  }
  formatterCache.set(key, fmt);
  return fmt;
}

/** Pure function that formats a finite number using cached `Intl.NumberFormat` instances. */
export class MathFormatNumberFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      this._data.output(undefined);
      return;
    }

    const rawDecimals = this._data.getValue('decimals');
    const decimals =
      typeof rawDecimals === 'number' && Number.isFinite(rawDecimals)
        ? Math.max(0, Math.min(20, Math.trunc(rawDecimals)))
        : 2;
    const rawStyle = this._data.getValue('style');
    const style = rawStyle === 'percent' || rawStyle === 'compact' ? rawStyle : 'decimal';
    const grouping = this._data.getValue('grouping') !== false;
    const rawLocale = this._data.getValue('locale');
    const locale = typeof rawLocale === 'string' && rawLocale.trim() !== '' ? rawLocale.trim() : 'en-US';
    const rawPrefix = this._data.getValue('prefix');
    const rawSuffix = this._data.getValue('suffix');
    const prefix = typeof rawPrefix === 'string' ? rawPrefix : '';
    const suffix = typeof rawSuffix === 'string' ? rawSuffix : '';

    const formatted = getFormatter(locale, style, decimals, grouping).format(input);
    this._data.output(`${prefix}${formatted}${suffix}`);
  }
}

globalFunctions.addFactory(MathFormatNumberFunction, {
  id: 'math:format-number',
  name: 'format-number',
  category: 'math',
  icon: '12^:0.0',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'number', pinned: true},
    {name: 'decimals', type: 'number', min: 0, max: 20, step: 1, default: 2, pinned: true},
    {name: 'style', type: 'select', options: FORMAT_STYLES, default: 'decimal'},
    {name: 'grouping', type: 'toggle', default: true},
    {name: '#output', type: 'string', readonly: true, pinned: true},
  ],
  optional: {
    locale: {name: 'locale', type: 'string', default: 'en-US'},
    prefix: {name: 'prefix', type: 'string', default: ''},
    suffix: {name: 'suffix', type: 'string', default: ''},
  },
});
