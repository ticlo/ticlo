import {expect} from 'vitest';
import '../CreateObject.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('CreateObject', function () {
  it('updates output when #custom and #extend change dynamically and keeps unset group entries', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'create-object',
      '#extend': {v: 0, t: 1},
      'v': 13,
      'u': 14,
      '#custom': [{name: 'v', type: 'number'}],
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual({v: 13, t: 1});

    aBlock.setValue('#custom', [{name: 'u', type: 'number'}]);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual({v: 0, t: 1, u: 14});

    aBlock.setValue('#extend', {t: 2});
    Root.run();
    expect(aBlock.getValue('#output')).toEqual({t: 2, u: 14});

    const bBlock = flow.createBlock('b');
    bBlock._load({
      '#is': 'create-object',
      'v[]': 3,
      'v0': 1,
      'v1': 2,
      'a0': 3,
      '#custom': [
        {name: 'v', type: 'group', defaultLen: 2, properties: [{name: 'v', type: 'number'}]},
        {
          name: 'g',
          type: 'group',
          defaultLen: 1,
          properties: [
            {name: 'a', type: 'number'},
            {name: 'b', type: 'number'},
          ],
        },
      ],
    });

    Root.run();
    expect(bBlock.getValue('#output')).toEqual({v: [1, 2, undefined], g: [{a: 3, b: undefined}]});
    flow.destroy();
  });
});
