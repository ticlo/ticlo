import {expect} from 'vitest';
import {decodeUnknown, getBlockRefPath, NoSerialize, SerializedBlock} from '../NoSerialize.ts';
import {propMatchesBlockTags, type FunctionDesc, type PropDesc} from '../../index.ts';
import {Block} from '../../block/Block.ts';
import {Root} from '../../block/Flow.ts';
import {truncateData} from '../DataTruncate.ts';

describe('EscapedObject', function () {
  const encodedString = '"\\b:title"';
  it('basic', function () {
    const esc = new NoSerialize('title');
    expect(JSON.stringify(esc)).toBe(encodedString);

    expect(decodeUnknown(JSON.parse(encodedString)).title).toBe('title');
  });

  it('decodes Block refs into SerializedBlock and resolves paths uniformly', function () {
    const flow = Root.instance.addFlow('SerializedBlockTest', {
      btn: {
        '#is': '',
        'icon': {'#is': ''},
      },
    });
    try {
      const iconBlock = flow.queryValue('btn.icon') as Block;
      expect(getBlockRefPath(iconBlock)).toBe('SerializedBlockTest.btn.icon');

      const escaped = iconBlock.toJsonEsc();
      const decoded = decodeUnknown(escaped);
      expect(decoded).toBeInstanceOf(NoSerialize);
      expect(decoded).toBeInstanceOf(SerializedBlock);
      expect(decoded.type).toBe('Block');
      expect(getBlockRefPath(decoded)).toBe('SerializedBlockTest.btn.icon');

      expect(getBlockRefPath(null)).toBeUndefined();
      expect(getBlockRefPath('plain')).toBeUndefined();
      expect(getBlockRefPath(new NoSerialize('other:val'))).toBeUndefined();

      // Long block paths must not be truncated into TRUNCATED by truncateData.
      const [preview] = truncateData(iconBlock, 12);
      expect(preview).toBeInstanceOf(SerializedBlock);
      expect(getBlockRefPath(preview)).toBe('SerializedBlockTest.btn.icon');
    } finally {
      Root.instance.deleteValue('SerializedBlockTest');
    }
  });

  it('matches blockTags on block and any-with-block PropDescs', function () {
    const blockSlot: PropDesc = {name: 'icon', type: 'block', blockTags: ['react-comp']};
    const nodeSlot: PropDesc = {name: 'title', type: 'any', types: ['string', 'block'], blockTags: ['react-comp']};
    const refOnly: PropDesc = {name: 'input', type: 'block'};
    const plainAny: PropDesc = {name: 'val', type: 'any'};

    const compDesc: FunctionDesc = {id: 'ui:icon', name: 'icon', tags: ['react-comp']};
    const logicDesc: FunctionDesc = {id: 'add', name: 'add', properties: []};

    expect(propMatchesBlockTags(blockSlot, compDesc)).toBe(true);
    expect(propMatchesBlockTags(nodeSlot, compDesc)).toBe(true);
    expect(propMatchesBlockTags(blockSlot, logicDesc)).toBe(false);
    expect(propMatchesBlockTags(refOnly, compDesc)).toBe(false);
    expect(propMatchesBlockTags(plainAny, compDesc)).toBe(false);
  });
});
