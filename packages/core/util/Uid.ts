export class Uid {
  _count = BigInt(0);

  _current: string = '0';

  get current(): string {
    return this._current;
  }

  next(radix = 36): string {
    ++this._count;
    this._current = this._count.toString(radix);
    return this._current;
  }
}

const RANDOM_RANGE = 36 ** 8;

export function randomId(): string {
  return (
    Date.now().toString(36).slice(-4) +
    Math.floor(Math.random() * RANDOM_RANGE)
      .toString(36)
      .padStart(8, '0')
  );
}
