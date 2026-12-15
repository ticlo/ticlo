import Arrow from 'jsonesc';
import {DateTime} from 'luxon';
import {decodeDateTime, encodeDateTime, formatDate} from './DateTime.ts';
import {decodeUnknown, encodeUnknown, NoSerialize, SerializedBlock} from './NoSerialize.ts';
import {ErrorEvent, WarningEvent} from '../block/Event.ts';

const arrow = new Arrow({encodeDate: false, encodeBigInt: true});
arrow.registerRaw('Ts', DateTime, encodeDateTime, decodeDateTime);
arrow.registerRaw('', NoSerialize, encodeUnknown, decodeUnknown);
arrow.registerRaw(null, SerializedBlock, encodeUnknown, null);

function encodeError(error: Error & {code?: string | number}): string {
  const data: unknown[] = [error.message];
  if (error.name !== 'Error' || error.code !== undefined) data.push(error.name === 'Error' ? null : error.name);
  if (error.code !== undefined) data.push(error.code);
  return JSON.stringify(data);
}

function decodeError(encoded: string): Error {
  const [message, name, code] = JSON.parse(encoded);
  const error = new Error(message);
  if (name) error.name = name;
  if (code !== undefined) Object.assign(error, {code});
  return error;
}

// SQL drivers can subclass Error without registering the subclass with Arrow.
function errorValue(error: Error): string {
  return `\be:${encodeError(error)}`;
}

for (const type of [Error, EvalError, RangeError, ReferenceError, SyntaxError, TypeError, URIError, AggregateError]) {
  arrow.register('e', type, encodeError, decodeError);
}

arrow.register(
  'E',
  ErrorEvent,
  (event: ErrorEvent) => {
    const detail =
      event.detail instanceof Error
        ? errorValue(event.detail)
        : (arrow.encode(event.detail) ?? `\b${arrow.stringify(event.detail)}`);
    if (event.originPath !== undefined) return JSON.stringify([event.type, detail, event.originPath]);
    return JSON.stringify(
      event.type === ErrorEvent.defaultType ? (event.detail === undefined ? [] : [detail]) : [event.type, detail]
    );
  },
  (encoded: string) => {
    const data = JSON.parse(encoded);
    return data.length < 2
      ? new ErrorEvent(undefined, data.length ? arrow.decode(data[0]) : undefined)
      : new ErrorEvent(data[0], arrow.decode(data[1]), typeof data[2] === 'string' ? data[2] : undefined);
  }
);
arrow.register(
  'W',
  WarningEvent,
  (event: WarningEvent) => event.type,
  (type: string) => new WarningEvent(type)
);

export const arrowReplacer = arrow.replacer.bind(arrow);
export const arrowReviver = arrow.reviver.bind(arrow);

class ZoneEncoder {
  constructor(public readonly zone: string) {}
}

// allow the type to be encoded, but it won't be decoded
export function encodeToUnknown(type: object) {
  arrow.registerRaw(null, type, encodeUnknown, null);
}

if (typeof Blob !== 'undefined') {
  encodeToUnknown(Blob);
}
if (typeof File !== 'undefined') {
  encodeToUnknown(File);
}
if (typeof FormData !== 'undefined') {
  encodeToUnknown(FormData);
}

export function encodeRaw(obj: object) {
  return arrow.replacer('', obj, null);
}

// Local inspectors receive live instances. Use an object-valued Arrow representation when one is provided.
export function objectPreview(value: any): any {
  if (value && typeof value === 'object' && value.constructor !== Object && typeof value.toJsonEsc === 'function') {
    const encoded = encodeRaw(value);
    if (encoded?.constructor === Object || Array.isArray(encoded)) return encoded;
  }
  return value;
}

export function encode(value: any, space = 0): string {
  if (value instanceof Error) return JSON.stringify(errorValue(value));
  return arrow.stringify(value, space);
}

export function encodeSorted(value: any, space = 1): string {
  if (value instanceof Error) return JSON.stringify(errorValue(value));
  return arrow.stringifySorted(value, space);
}

// Hash the wire representation with stable object key ordering.
export function hashData(value: unknown): number {
  const str = encodeSorted(JSON.parse(encode(value)), 0);
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; ++i) {
    hash = Math.imul(hash ^ str.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}

export function decode(str: string): any {
  return arrow.parse(str);
}

export const decodeReviver = arrowReviver;

const displayRegex = /"\\b(\w*:)?([^"]*)"/g;

function replaceDisplay(str: string, g1: string, g2: string) {
  return g2;
}

export function encodeDisplay(value: any, expandArray = true): string {
  if (value === undefined) {
    return 'undefined';
  }
  if (expandArray && Array.isArray(value)) {
    return `[${value.map((v) => encodeDisplay(v, false)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    if (value.constructor === DateTime) {
      return formatDate(value, true);
    }
  }
  return arrow.stringify(value).replace(displayRegex, replaceDisplay);
}
