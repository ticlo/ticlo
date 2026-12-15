import {describe, expect, it} from 'vitest';
import {Flow, Root, shouldHappen} from '@ticlo/core';
import '../ElementInfo.ts';

describe('html:element-info', () => {
  it('reads basic and optional element info and observes DOM mutations', async () => {
    const el = document.createElement('input');
    el.type = 'checkbox';
    el.className = 'my-box';
    el.setAttribute('data-role', 'agree');
    document.body.append(el);

    const flow = new Flow();
    try {
      const info = flow.createBlock('info');
      info.setValue('#is', 'html:element-info');
      info.setValue('element', el);
      info.setValue('observe', true);
      info.setValue('#optional', ['checked', 'disabled', 'visible', 'rect', 'attribute', 'attributeValue']);
      info.setValue('attribute', 'data-role');
      Root.run();

      expect(info.getValue('exists')).toBe(true);
      expect(info.getValue('tag')).toBe('input');
      expect(info.getValue('className')).toBe('my-box');
      expect(info.getValue('checked')).toBe(false);
      expect(info.getValue('disabled')).toBe(false);
      expect(info.getValue('visible')).toBe(true);
      expect(info.getValue('attributeValue')).toBe('agree');
      expect((info.getValue('rect') as DOMRectInit).width).toBeGreaterThanOrEqual(0);

      el.setAttribute('disabled', 'true');
      el.setAttribute('data-role', 'updated');
      await shouldHappen(() => info.getValue('disabled') === true && info.getValue('attributeValue') === 'updated');

      info.setValue('element', null);
      Root.run();
      expect(info.getValue('exists')).toBe(false);
      expect(info.getValue('tag')).toBeUndefined();
    } finally {
      flow.destroy();
      el.remove();
    }
  });
});
