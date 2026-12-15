import React from 'react';
import {describe, expect, it} from 'vitest';
import {Flow, Root, shouldHappen} from '@ticlo/core';
import {ComponentContext, ElementMap, TicloPage} from '../../index.ts';
import '../../elements/CommonElements.tsx';
import '../GetElement.ts';
import {creatReactRoot, type ReactRoot} from './render.ts';

describe('react:get-element', () => {
  let root: ReactRoot;

  beforeEach(() => {
    root = creatReactRoot();
    document.body.append(root.div);
  });

  afterEach(() => {
    root.remove();
  });

  it('resolves and reactively updates DOM Element for a component block in TicloPage', async () => {
    const flow = new Flow();
    flow.load({
      '#is': '',
      '#main': {
        '#is': 'react:div',
        '#order': ['btn'],
        'btn': {'#is': 'react:button', 'content': 'Click'},
      },
      'getter': {
        '#is': 'react:get-element',
        '~block': '##.#main.btn',
      },
    });
    Root.run();
    const getter = flow.getValue('getter') as any;
    expect(getter.getValue('#output')).toBeUndefined();

    await root.waitRender(<TicloPage block={flow} />);
    await shouldHappen(() => getter.getValue('#output') instanceof HTMLButtonElement);
    expect((getter.getValue('#output') as HTMLButtonElement).textContent).toBe('Click');

    // Selector support on ancestor block
    getter.setValue('block', flow.getValue('#main'));
    getter.setValue('selector', 'button');
    Root.run();
    expect(getter.getValue('#output')).toBeInstanceOf(HTMLButtonElement);

    flow.destroy();
  });

  it('prefers non-designMode ElementMap over designMode ElementMap', async () => {
    const flow = new Flow();
    flow.load({
      '#is': '',
      '#main': {'#is': 'react:div', 'content': 'Hello'},
      'getter': {'#is': 'react:get-element', '~block': '##.#main'},
    });
    Root.run();

    const designRoot = creatReactRoot();
    const viewerRoot = creatReactRoot();
    document.body.append(designRoot.div, viewerRoot.div);
    try {
      const designMap = new ElementMap();
      const viewerMap = new ElementMap();

      await designRoot.waitRender(
        <TicloPage
          block={flow}
          context={{designMode: true, elementMap: designMap, select: () => false, addSelection: () => false}}
        />
      );
      Root.run();
      const getter = flow.getValue('getter') as any;
      expect(getter.getValue('#output')).toBeUndefined();

      await viewerRoot.waitRender(
        <TicloPage
          block={flow}
          context={{designMode: false, elementMap: viewerMap, select: () => false, addSelection: () => false}}
        />
      );
      await shouldHappen(() => getter.getValue('#output') instanceof HTMLDivElement);
      expect(viewerRoot.div.contains(getter.getValue('#output') as Node)).toBe(true);
      expect(designRoot.div.contains(getter.getValue('#output') as Node)).toBe(false);
    } finally {
      designRoot.remove();
      viewerRoot.remove();
      flow.destroy();
    }
  });
});
