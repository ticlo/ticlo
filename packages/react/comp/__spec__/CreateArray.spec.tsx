import {Flow, Root, globalFunctions, type Block, type PropGroupDesc} from '@ticlo/core';
import '../../elements/CommonElements.tsx';
import '../CreateArray.tsx';

describe('react:create-array', function () {
  it('registers descriptor with defaultLen 1 and react-comp block slot type', function () {
    const desc = globalFunctions.getDesc('react:create-array');
    expect(desc?.tags).toContain('react-comp');
    const group = desc?.properties?.[0] as PropGroupDesc;
    expect(group.type).toBe('group');
    expect(group.defaultLen).toBe(1);
    expect(group.properties?.[0]).toMatchObject({
      type: 'any',
      types: ['block', 'string'],
      blockTags: ['react-comp'],
    });
  });

  it('collects non-undefined items into #output and reacts to edits', async function () {
    const flow = new Flow();
    const arrayBlock = flow.createBlock('arr');
    arrayBlock._load({
      '#is': 'react:create-array',
      '0': {'#is': 'react:span', 'content': 'First'},
    });

    Root.run();
    const first = arrayBlock.getValue('0') as Block;
    expect(arrayBlock.getValue('#output')).toEqual([first]);

    arrayBlock.setValue('[]', 3);
    Root.run();
    expect(arrayBlock.getValue('#output')).toEqual([first]);

    const second = arrayBlock.createBlock('2');
    second.setValue('#is', 'react:span');
    second.setValue('content', 'Third');
    Root.run();
    expect(arrayBlock.getValue('#output')).toEqual([first, second]);

    arrayBlock.setValue('1', 'Middle');
    Root.run();
    expect(arrayBlock.getValue('#output')).toEqual([first, 'Middle', second]);

    flow.destroy();
  });
});
