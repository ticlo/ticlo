import {globalFunctions} from '@ticlo/core';
import {optionalSvgProperties} from '../SvgAttributes.ts';
import '../SvgElements.tsx';
import '../../index.ts';

describe('react svg elements', () => {
  it('uses distinct placement tags and SVG optional properties', () => {
    const getDesc = (id: string) => globalFunctions.getDescToSend(id)[0];
    expect(getDesc('react:svg').tags).toEqual(['react-comp', 'react-svg']);
    expect(getDesc('react:svg').childrenTags).toEqual(['react-svg']);
    for (const name of ['absolute', 'horizontal', 'vertical', 'view-deck', 'svg', 'jsx', 'markdown']) {
      expect(getDesc(`react:${name}`).category).toBeUndefined();
    }
    expect(getDesc('react:rect').tags).toEqual(['react-svg']);
    expect(getDesc('react:rect').childrenTags).toBeUndefined();
    expect(getDesc('react:rect').category).toBe('react:svg');
    expect(getDesc('react:foreignObject').childrenTags).toEqual(['react-comp']);
    expect(optionalSvgProperties).toMatchObject({
      cx: {type: 'any', types: ['number', 'string']},
      fill: {type: 'string'},
      onClick: {readonly: true},
    });
  });
});
