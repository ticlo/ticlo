import {expect} from 'vitest';
import {Uid, randomId} from '../Uid.ts';

describe('Uid', function () {
  it('uid', function () {
    const uid = new Uid();

    expect(uid.current).toBe('0');
    expect(uid.next()).toBe('1');
    expect(uid.next(2)).toBe('10');
  });

  it('randomId generates distinct 12-char alphanumeric IDs', function () {
    const a = randomId();
    const b = randomId();
    expect(a).toMatch(/^[0-9a-z]{12}$/);
    expect(b).toMatch(/^[0-9a-z]{12}$/);
    expect(a).not.toBe(b);
  });
});
