import {describe, expect, it} from 'vitest';
import {Flow, Root, shouldHappen} from '@ticlo/core';
import '../QuerySelector.ts';

describe('html:query-selector', () => {
  it('supports text filtering and MutationObserver watching', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const flow = new Flow();
    try {
      const btn1 = document.createElement('button');
      btn1.textContent = 'Cancel';
      container.append(btn1);

      const block = flow.createBlock('qs');
      block.setValue('#is', 'html:query-selector');
      block.setValue('parent', container);
      block.setValue('query', 'button');
      block.setValue('text', 'Confirm');
      block.setValue('observe', true);
      Root.run();

      expect(block.getValue('#output')).toBeUndefined();

      const btn2 = document.createElement('button');
      btn2.textContent = 'Confirm';
      container.append(btn2);

      await shouldHappen(() => block.getValue('#output') === btn2);

      btn2.remove();
      await shouldHappen(() => block.getValue('#output') === undefined);
    } finally {
      flow.destroy();
      container.remove();
    }
  });
});
