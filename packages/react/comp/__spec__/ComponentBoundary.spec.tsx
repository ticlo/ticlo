import React, {StrictMode, useContext} from 'react';
import {vi} from 'vitest';
import {Block, Flow, Root, globalFunctions, type DataMap} from '@ticlo/core';
import {ComponentContext, type ComponentContextValue} from '../../ComponentContext.ts';
import {useTicloComp} from '../../hooks/useTicloComp.ts';
import {addonMetaKey, addonWrapperMetaKey, cloneWithAddonProps, type UiAddonProps} from '../../util/addons.tsx';
import {ElementMap} from '../../util/ElementMap.ts';
import {metaKey, renderChildren, TicloComp} from '../Component.tsx';
import {TicloPage} from '../TicloPage.tsx';
import {creatReactRoot, type ReactRoot} from '../../functions/__spec__/render.ts';

function worker(main: DataMap): DataMap {
  return {
    '#is': 'worker',
    '#use': {
      '#is': {
        '#is': '',
        '#inputs': {'#is': '', '#custom': [{name: '#order', type: 'array'}]},
        '#main': main,
        '#outputs': {
          '#is': '',
          '~#return': '##.#main',
        },
      },
    },
  };
}

describe('component context boundaries', () => {
  const functionId = 'react-test:boundary-probe';
  let root: ReactRoot;
  let flow: Flow;
  let contexts: Map<Block, ComponentContextValue<Block | string>>;

  beforeEach(() => {
    root = creatReactRoot();
    flow = new Flow();
    contexts = new Map();
    function Probe({block}: {block: Block}) {
      contexts.set(block, useContext(ComponentContext));
      const {optionalHandlers, children} = useTicloComp(block);
      const page = <div {...optionalHandlers}>{renderChildren(children)}</div>;
      return block.getValue('multipleRoots') ? (
        <>
          {page}
          <span {...optionalHandlers} />
        </>
      ) : (
        page
      );
    }
    globalFunctions.addFactory(null, {name: 'boundary-probe'}, 'react-test', undefined, {
      meta: {[metaKey]: Probe},
    });
  });

  afterEach(() => {
    root.remove();
    flow.destroy();
    globalFunctions.delete(functionId);
  });

  function createWorker(depth: number) {
    let data: DataMap = {
      '#is': functionId,
      '#order': ['child'],
      'child': {'#is': functionId, 'content': 'Internal child'},
    };
    for (let i = 0; i < depth; ++i) data = worker(data);
    flow.load({'#is': '', 'host': data});
    Root.run();
    const host = flow.getValue('host') as Block;
    let main = host;
    for (let i = 0; i < depth; ++i) main = main.getValue('#return') as Block;
    return {host, main};
  }

  it('renders a flow with a supplied context and fallback without a DOM wrapper', async () => {
    const elementMap = new ElementMap();
    const select = vi.fn(() => true);
    await root.waitRender(
      <TicloPage
        block={flow}
        context={{designMode: true, elementMap, select, addSelection: () => false}}
        fallback={<span>No main</span>}
      />
    );
    expect(root.div.innerHTML).toBe('<span>No main</span>');

    flow.load({'#is': '', '#main': {'#is': functionId, 'content': 'Flow root'}});
    Root.run();
    await root.waitRender();
    const main = flow.getValue('#main') as Block;
    expect(root.div.children.length).toBe(1);
    expect(root.div.firstElementChild.textContent).toBe('Flow root');
    expect(contexts.get(main).designMode).toBe(true);
    expect(contexts.get(main).select).toBe(select);
    expect(contexts.get(main).elementMap).toBe(elementMap);
    expect(elementMap.getBlock(root.div.firstElementChild)).toBe(main);
  });

  it.each([1, 3])('maps the root through %s worker boundaries without exposing descendants', async (depth) => {
    const {host, main} = createWorker(depth);
    const child = main.getValue('child') as Block;
    const elementMap = new ElementMap();
    const select = vi.fn(() => true);
    const addSelection = vi.fn(() => true);
    const context = {designMode: true, elementMap, select, addSelection};
    const render = (designMode: boolean) =>
      root.waitRender(
        <StrictMode>
          <ComponentContext.Provider value={{...context, designMode}}>
            <TicloComp block={host} />
          </ComponentContext.Provider>
        </StrictMode>
      );

    await render(true);
    const element = root.div.firstElementChild;
    const childElement = element.firstElementChild;
    const internal = contexts.get(main);
    expect(internal.designMode).toBe(false);
    expect(contexts.get(child)).toBe(internal);
    expect(internal.select([main])).toBe(false);
    expect(internal.addSelection([child])).toBe(false);
    expect(select).not.toHaveBeenCalled();
    expect(addSelection).not.toHaveBeenCalled();
    expect(internal.elementMap).toBeUndefined();
    expect(elementMap.getBlock(element)).toBe(host);
    expect(elementMap.getElements(host)).toEqual([element]);
    expect(elementMap.getBlock(childElement)).toBeUndefined();
    expect(elementMap.getElements(main)).toBeUndefined();
    expect(elementMap.getElements(child)).toBeUndefined();

    await render(false);
    expect(root.div.firstElementChild).toBe(element);
    expect(contexts.get(main)).toBe(internal);
    expect(elementMap.getBlock(element)).toBe(host);
    expect(elementMap.getElements(host)).toEqual([element]);
  });

  it.each([1, 3])('registers external children through %s worker boundaries in the stage map', async (depth) => {
    const bindings = {'~#order': '##.#inputs.#order'};
    let data: DataMap = {
      '#is': functionId,
      ...bindings,
      'content': {'#is': functionId, '#optional': ['ref'], 'content': 'Internal child'},
      'child': {'#is': functionId, 'content': 'Shadow child'},
    };
    for (let i = 1; i < depth; ++i) data = {...worker(data), ...bindings};
    flow.load({
      '#main': {
        ...worker(data),
        '#order': ['child'],
        'child': {'#is': functionId, 'content': 'External child'},
      },
    });
    Root.run();
    const host = flow.getValue('#main') as Block;
    const child = host.getValue('child') as Block;
    let main = host;
    for (let i = 0; i < depth; ++i) main = main.getValue('#return') as Block;
    const internal = main.getValue('content') as Block;
    const elementMap = new ElementMap();
    const context = {designMode: true, elementMap, select: vi.fn(() => true), addSelection: vi.fn(() => true)};
    const render = (designMode: boolean) =>
      root.waitRender(
        <StrictMode>
          <TicloPage block={flow} context={{...context, designMode}} />
        </StrictMode>
      );

    await render(true);
    const element = root.div.firstElementChild;
    const [childElement, internalElement] = Array.from(element.children);
    expect(main.getValue('child')).not.toBe(child);
    expect(childElement.textContent).toBe('External child');
    expect(internalElement.textContent).toBe('Internal child');
    expect(child.getParent()).toBe(host);
    expect(elementMap.getBlock(element)).toBe(host);
    expect(elementMap.getBlock(childElement)).toBe(child);
    expect(elementMap.getBlock(internalElement)).toBeUndefined();
    expect(elementMap.getElements(main)).toBeUndefined();
    expect(contexts.get(main).elementMap).toBeUndefined();
    expect(contexts.get(internal).designMode).toBe(false);
    expect(internal.getValue('ref')).toBe(internalElement);
    expect(contexts.get(child).elementMap).toBe(elementMap);
    expect(contexts.get(child).designMode).toBe(true);
    contexts.get(child).select([child]);
    contexts.get(child).addSelection([child]);
    expect(context.select).toHaveBeenCalledWith([child]);
    expect(context.addSelection).toHaveBeenCalledWith([child]);

    await render(false);
    expect(root.div.firstElementChild).toBe(element);
    expect(contexts.get(child).designMode).toBe(false);
    expect(elementMap.getElements(child)).toEqual([childElement]);
    host.deleteValue('child');
    const replacement = host.createBlock('child');
    replacement.setValue('#is', functionId);
    replacement.setValue('content', 'Replaced child');
    Root.run();
    await root.waitRender();
    const replacementElement = element.firstElementChild;
    expect(replacementElement.textContent).toBe('Replaced child');
    expect(elementMap.getBlock(replacementElement)).toBe(replacement);
    expect(elementMap.getBlock(childElement)).toBeUndefined();
    host.setValue('#order', []);
    Root.run();
    await root.waitRender();
    expect(elementMap.getBlock(childElement)).toBeUndefined();
    expect(elementMap.getElements(child)).toEqual([]);
    expect(elementMap.getBlock(replacementElement)).toBeUndefined();
    expect(elementMap.getElements(host)).toEqual([element]);
    await root.waitRender(<></>);
    expect(elementMap.getElements(host)).toEqual([]);
  });

  it('assigns a shared root DOM to the host when #return references an editable child', async () => {
    flow.load({
      '#main': {'#is': '', 'child': {'#is': functionId}, '~#return': '#.child'},
    });
    Root.run();
    const host = flow.getValue('#main') as Block;
    const child = host.getValue('child') as Block;
    const elementMap = new ElementMap();
    const context = {designMode: true, elementMap, select: () => false, addSelection: () => false};
    await root.waitRender(<TicloPage block={flow} context={context} />);
    expect(contexts.get(child)).toBe(context);
    expect(elementMap.getBlock(root.div.firstElementChild)).toBe(host);
    expect(elementMap.getElements(child)).toBeUndefined();
    await root.waitRender(<></>);
    expect(elementMap.getElements(host)).toEqual([]);
  });

  it('keeps stages displaying the same flow independent', async () => {
    const {host} = createWorker(3);
    flow.setValue('#main', host);
    const first = {designMode: true, elementMap: new ElementMap(), select: () => false, addSelection: () => false};
    const second = {...first, elementMap: new ElementMap()};
    const render = (showFirst: boolean) =>
      root.waitRender(
        <>
          {showFirst && <TicloPage block={flow} context={first} />}
          <TicloPage block={flow} context={second} />
        </>
      );
    await render(true);
    const [a, b] = Array.from(root.div.children);
    expect(first.elementMap.getElements(host)).toEqual([a]);
    expect(second.elementMap.getElements(host)).toEqual([b]);
    await render(false);
    expect(first.elementMap.getElements(host)).toEqual([]);
    expect(second.elementMap.getElements(host)).toEqual([b]);
    expect(second.elementMap.getBlock(b)).toBe(host);
  });

  it('tracks root elements that disappear and return without replacing the returned Block', async () => {
    const {host, main} = createWorker(3);
    const elementMap = new ElementMap();
    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={host} />
      </ComponentContext.Provider>
    );
    const element = root.div.firstElementChild;

    main.setValue('#is', '');
    Root.run();
    await root.waitRender();
    expect(root.div.children.length).toBe(0);
    expect(elementMap.getBlock(element)).toBeUndefined();
    expect(elementMap.getElements(host)).toEqual([]);

    main.setValue('#is', functionId);
    Root.run();
    await root.waitRender();
    const nextElement = root.div.firstElementChild;
    expect(nextElement).not.toBe(element);
    expect(elementMap.getBlock(nextElement)).toBe(host);
    expect(elementMap.getElements(main)).toBeUndefined();
    expect(elementMap.getElements(host)).toEqual([nextElement]);
  });

  it('propagates and cleans up multiple root elements through nested pages', async () => {
    const {host, main} = createWorker(3);
    main.setValue('multipleRoots', true);
    const elementMap = new ElementMap();
    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={host} />
      </ComponentContext.Provider>
    );
    const elements = Array.from(root.div.children);
    expect(elements.length).toBe(2);
    expect(elementMap.getElements(host)).toEqual(elements);
    for (const element of elements) {
      expect(elementMap.getBlock(element)).toBe(host);
      expect(elementMap.getElements(main)).toBeUndefined();
    }

    await root.waitRender(<></>);
    expect(elementMap.getElements(host)).toEqual([]);
    for (const element of elements) expect(elementMap.getBlock(element)).toBeUndefined();
  });

  it('cleans up the stage map when a nested return is cleared, replaced, or unmounted', async () => {
    const {host, main} = createWorker(3);
    const elementMap = new ElementMap();
    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={host} />
      </ComponentContext.Provider>
    );
    const element = root.div.firstElementChild;

    main._flow.updateValue('#main', null);
    Root.run();
    await root.waitRender();
    expect(root.div.children.length).toBe(0);
    expect(elementMap.getBlock(element)).toBeUndefined();
    expect(elementMap.getElements(host)).toEqual([]);
    expect(elementMap.getElements(main)).toBeUndefined();

    const replacement = main._flow.createBlock('replacement');
    replacement.setValue('#is', functionId);
    replacement.setValue('content', 'Replacement');
    main._flow.updateValue('#main', replacement);
    Root.run();
    await root.waitRender();
    const nextElement = root.div.firstElementChild;
    expect(nextElement.textContent).toBe('Replacement');
    expect(contexts.get(replacement).elementMap).toBeUndefined();
    expect(elementMap.getElements(replacement)).toBeUndefined();
    expect(elementMap.getBlock(nextElement)).toBe(host);
    expect(elementMap.getElements(host)).toEqual([nextElement]);

    await root.waitRender(<></>);
    expect(elementMap.getBlock(nextElement)).toBeUndefined();
    expect(elementMap.getElements(host)).toEqual([]);
  });
});

describe('worker component ui-addon delegation', () => {
  const hostCompId = 'react-test:addon-probe';
  const triggerAddonId = 'react-test:trigger-addon';
  const wrapperAddonId = 'react-test:wrapper-addon';
  const dynamicReturnId = 'react-test:addon-dynamic-return';
  let root: ReactRoot;
  let flow: Flow;

  function styledWorker(main: DataMap, extra?: DataMap): DataMap {
    return {
      '#is': 'worker',
      '#use': {
        '#is': {
          '#is': '',
          '#inputs': {
            '#is': '',
            '#custom': [
              {name: '#order', type: 'array'},
              {name: 'style', type: 'object'},
            ],
          },
          '#main': main,
          '#outputs': {
            '#is': '',
            '~#return': '##.#main',
          },
        },
      },
      ...extra,
    };
  }

  beforeEach(() => {
    root = creatReactRoot();
    flow = new Flow();

    function AddonProbe({block}: {block: Block}) {
      const {style, children, optionalHandlers, wrap} = useTicloComp(block);
      return wrap(
        <div className="probe-inner" style={style} {...optionalHandlers}>
          {renderChildren(children)}
        </div>
      );
    }

    function TriggerAddon({block, children, ...rest}: UiAddonProps) {
      const tag = (block.getValue('tag') as string) || 'trigger';
      return cloneWithAddonProps(children, {
        ...rest,
        'data-trigger-chain': tag,
        'data-addon-host': tag,
      });
    }

    function WrapperAddon({block, children, wrapperStyle, wrapperRef, ...rest}: UiAddonProps) {
      const tag = (block.getValue('tag') as string) || 'wrap';
      return (
        <div
          {...rest}
          ref={wrapperRef as React.Ref<HTMLDivElement>}
          className={`test-addon-wrapper wrapper-${tag}`}
          data-wrapper-tag={tag}
          style={wrapperStyle}
        >
          {children}
        </div>
      );
    }

    globalFunctions.addFactory(
      null,
      {name: 'addon-probe', tags: ['react-comp'], properties: []},
      'react-test',
      undefined,
      {
        meta: {[metaKey]: AddonProbe},
      }
    );
    globalFunctions.addFactory(
      null,
      {name: 'trigger-addon', tags: ['ui-addon'], properties: []},
      'react-test',
      undefined,
      {
        meta: {[addonMetaKey]: TriggerAddon},
      }
    );
    globalFunctions.addFactory(
      null,
      {name: 'wrapper-addon', tags: ['ui-addon'], properties: []},
      'react-test',
      undefined,
      {
        meta: {[addonMetaKey]: WrapperAddon, [addonWrapperMetaKey]: true},
      }
    );
    globalFunctions.addFactory(
      null,
      {name: 'addon-dynamic-return', tags: ['react-comp'], configs: [{name: '#return', type: 'any', readonly: true}]},
      'react-test'
    );
  });

  afterEach(() => {
    root.remove();
    flow.destroy();
    globalFunctions.delete(hostCompId);
    globalFunctions.delete(triggerAddonId);
    globalFunctions.delete(wrapperAddonId);
    globalFunctions.delete(dynamicReturnId);
  });

  it('delegates non-wrapper ui-addon props to inner root DOM and preserves ElementMap ownership', async () => {
    flow.load({
      host: styledWorker(
        {'#is': hostCompId, '~style': '##.#inputs.style'},
        {
          'style': {position: 'absolute', left: '12px', color: 'rgb(1, 2, 3)'},
          '#addon': ['#-trig'],
          '#-trig': {'#is': triggerAddonId, 'tag': 'worker-tip'},
        }
      ),
    });
    Root.run();
    const host = flow.getValue('host') as Block;
    const elementMap = new ElementMap();

    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={host} />
      </ComponentContext.Provider>
    );

    const innerEl = root.div.firstElementChild as HTMLElement;
    expect(innerEl.classList.contains('probe-inner')).toBe(true);
    expect(innerEl.dataset.addonHost).toBe('worker-tip');
    expect(innerEl.style.position).toBe('absolute');
    expect(innerEl.style.left).toBe('12px');
    expect(elementMap.getBlock(innerEl)).toBe(host);
    expect(elementMap.getElements(host)).toEqual([innerEl]);
  });

  it('hoists wrapper layout styles and ElementMap ownership on worker components and restores on detach', async () => {
    flow.load({
      host: styledWorker(
        {'#is': hostCompId, '~style': '##.#inputs.style'},
        {
          'style': {
            position: 'absolute',
            left: '24px',
            top: '30px',
            width: '180px',
            height: '90px',
            backgroundColor: 'rgb(10, 20, 30)',
          },
          '#addon': ['#-wrap'],
          '#-wrap': {'#is': wrapperAddonId, 'tag': 'outer'},
        }
      ),
    });
    Root.run();
    const host = flow.getValue('host') as Block;
    const elementMap = new ElementMap();

    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={host} />
      </ComponentContext.Provider>
    );

    const wrapperEl = root.div.firstElementChild as HTMLElement;
    const innerEl = wrapperEl.firstElementChild as HTMLElement;
    expect(wrapperEl.dataset.wrapperTag).toBe('outer');
    expect(wrapperEl.style.position).toBe('absolute');
    expect(wrapperEl.style.left).toBe('24px');
    expect(wrapperEl.style.top).toBe('30px');
    expect(wrapperEl.style.width).toBe('180px');
    expect(wrapperEl.style.height).toBe('90px');
    expect(elementMap.getBlock(wrapperEl)).toBe(host);
    expect(elementMap.getElements(host)).toEqual([wrapperEl]);
    expect(elementMap.getBlock(innerEl)).toBeUndefined();

    expect(innerEl.classList.contains('probe-inner')).toBe(true);
    expect(innerEl.style.position).toBe('');
    expect(innerEl.style.left).toBe('');
    expect(innerEl.style.width).toBe('100%');
    expect(innerEl.style.height).toBe('100%');
    expect(innerEl.style.backgroundColor).toBe('rgb(10, 20, 30)');

    host.setValue('#addon', []);
    await root.waitRender();

    const restoredEl = root.div.firstElementChild as HTMLElement;
    expect(restoredEl.classList.contains('probe-inner')).toBe(true);
    expect(restoredEl.style.position).toBe('absolute');
    expect(restoredEl.style.left).toBe('24px');
    expect(restoredEl.style.width).toBe('180px');
    expect(restoredEl.style.height).toBe('90px');
    expect(elementMap.getBlock(wrapperEl)).toBeUndefined();
    expect(elementMap.getBlock(restoredEl)).toBe(host);
    expect(elementMap.getElements(host)).toEqual([restoredEl]);
  });

  it('chains nested worker addons inner-to-outer without leaking to non-root internal children', async () => {
    flow.load({
      outer: styledWorker(
        styledWorker(
          {
            '#is': hostCompId,
            '~style': '##.#inputs.style',
            '#order': ['child'],
            '#addon': ['#-leaf'],
            '#-leaf': {'#is': triggerAddonId, 'tag': 'leaf'},
            'child': {'#is': hostCompId, 'style': {backgroundColor: 'rgb(5, 6, 7)'}},
          },
          {
            '~style': '##.#inputs.style',
            '#addon': ['#-mid'],
            '#-mid': {'#is': wrapperAddonId, 'tag': 'mid'},
          }
        ),
        {
          'style': {position: 'absolute', left: '40px', width: '200px', height: '100px', color: 'rgb(9, 8, 7)'},
          '#addon': ['#-outer-wrap', '#-outer-trig'],
          '#-outer-wrap': {'#is': wrapperAddonId, 'tag': 'outer'},
          '#-outer-trig': {'#is': triggerAddonId, 'tag': 'outer'},
        }
      ),
    });
    Root.run();
    const outer = flow.getValue('outer') as Block;
    const mid = outer.getValue('#return') as Block;
    const leaf = mid.getValue('#return') as Block;
    const child = leaf.getValue('child') as Block;
    const elementMap = new ElementMap();

    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={outer} />
      </ComponentContext.Provider>
    );

    const outerWrapper = root.div.firstElementChild as HTMLElement;
    const midWrapper = outerWrapper.firstElementChild as HTMLElement;
    const leafEl = midWrapper.firstElementChild as HTMLElement;
    const childEl = leafEl.firstElementChild as HTMLElement;

    expect(outerWrapper.dataset.wrapperTag).toBe('outer');
    expect(outerWrapper.dataset.addonHost).toBe('outer');
    expect(outerWrapper.style.position).toBe('absolute');
    expect(outerWrapper.style.left).toBe('40px');
    expect(outerWrapper.style.width).toBe('200px');
    expect(outerWrapper.style.height).toBe('100px');
    expect(elementMap.getBlock(outerWrapper)).toBe(outer);
    expect(elementMap.getElements(outer)).toEqual([outerWrapper]);

    expect(midWrapper.dataset.wrapperTag).toBe('mid');
    expect(midWrapper.style.position).toBe('');
    expect(midWrapper.style.width).toBe('100%');
    expect(midWrapper.style.height).toBe('100%');
    expect(elementMap.getBlock(midWrapper)).toBeUndefined();

    expect(leafEl.classList.contains('probe-inner')).toBe(true);
    expect(leafEl.dataset.addonHost).toBe('leaf');
    expect(leafEl.style.position).toBe('');
    expect(leafEl.style.width).toBe('100%');
    expect(leafEl.style.height).toBe('100%');
    expect(leafEl.style.color).toBe('rgb(9, 8, 7)');

    expect(childEl.classList.contains('probe-inner')).toBe(true);
    expect(childEl.dataset.addonHost).toBeUndefined();
    expect(elementMap.getElements(child)).toBeUndefined();
  });

  it('wraps raw ReactElement #return with wrapper addon, style splitting, and ElementMap ownership', async () => {
    const rawBlock = flow.createBlock('rawHost');
    rawBlock.setValue('#is', dynamicReturnId);
    const wrapBlock = rawBlock.createBlock('#-wrap');
    wrapBlock.setValue('#is', wrapperAddonId);
    wrapBlock.setValue('tag', 'raw');
    rawBlock.setValue('#addon', ['#-wrap']);
    rawBlock.updateValue(
      '#return',
      <div
        className="raw-inner"
        style={{position: 'absolute', left: '15px', width: '110px', height: '55px', color: 'rgb(1, 2, 3)'}}
      >
        Raw
      </div>
    );
    const elementMap = new ElementMap();

    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={rawBlock} />
      </ComponentContext.Provider>
    );

    const wrapperEl = root.div.firstElementChild as HTMLElement;
    const innerEl = wrapperEl.firstElementChild as HTMLElement;
    expect(wrapperEl.dataset.wrapperTag).toBe('raw');
    expect(wrapperEl.style.position).toBe('absolute');
    expect(wrapperEl.style.left).toBe('15px');
    expect(wrapperEl.style.width).toBe('110px');
    expect(wrapperEl.style.height).toBe('55px');
    expect(elementMap.getBlock(wrapperEl)).toBe(rawBlock);
    expect(elementMap.getElements(rawBlock)).toEqual([wrapperEl]);

    expect(innerEl.classList.contains('raw-inner')).toBe(true);
    expect(innerEl.style.position).toBe('');
    expect(innerEl.style.width).toBe('100%');
    expect(innerEl.style.height).toBe('100%');
    expect(innerEl.style.color).toBe('rgb(1, 2, 3)');
  });
});
