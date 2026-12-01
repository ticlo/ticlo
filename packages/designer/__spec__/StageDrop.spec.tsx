import React, {StrictMode} from 'react';
import {vi} from 'vitest';
import {message} from 'antd';
import {DragDrop} from 'rc-dock';
import {Block, BlockOrder, Root, getDefaultFuncData, globalFunctions, type DataMap} from '@ticlo/core';
import {destroyLastLocalConnection, makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {getElementBoxQuads} from '@ticlo/html';
import {FunctionView} from '@ticlo/editor/function-selector/FunctionView.tsx';
import {loadPolicyTemplate, removeLastTemplate} from '@ticlo/editor/util/test-util.ts';
import {DesignerApp} from '../DesignerApp.tsx';
import {DesignerStage} from '../DesignerStage.tsx';
import {useActiveDesignerStage, type DesignerStageContextValue} from '../DesignerContext.tsx';
import type {DesignerDropHandlers} from '../StageDrop.ts';
import '../style/index.css';
import '../../react/style/index.css';
import '../../editor/style/index.css';

describe('designer stage drops', () => {
  const path = 'StageDropTest';
  afterEach(() => {
    document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    removeLastTemplate();
    destroyLastLocalConnection();
    message.destroy();
    Root.instance.deleteValue(path);
    vi.restoreAllMocks();
  });

  async function mount(data: DataMap, handlers: DesignerDropHandlers = {}, source: DataMap | string = 'react:div') {
    const desc = globalFunctions.getDescToSend(typeof source === 'string' ? source : (source['#is'] as string))[0];
    const flow = Root.instance.addFlow(
      path,
      {'#main': {'#is': 'react:div', 'style': {position: 'relative', width: 500, height: 300}, ...data}},
      {applyChange: (flow) => flow.save()}
    );
    const main = flow.getValue('#main') as Block;
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
    let stage: DesignerStageContextValue;
    function Panel(): null {
      stage = useActiveDesignerStage();
      return null;
    }
    const [replacePolicy, div] = loadPolicyTemplate(conn, (activeConn) => (
      <StrictMode>
        <DesignerApp value={{}}>
          <div style={{width: 650, height: 500}}>
            <DesignerStage root={Root.instance} conn={activeConn} basePath={path} {...handlers} />
          </div>
          <FunctionView conn={conn} desc={desc} data={typeof source === 'string' ? undefined : source} />
          <DragDrop
            className="binding-drag"
            onDragStartT={(event) => {
              event.setData({fields: ['data.value']}, conn.getBaseConn());
              event.startDrag();
            }}
          >
            Binding
          </DragDrop>
          <Panel />
        </DesignerApp>
      </StrictMode>
    ));
    await shouldHappen(() => stage?.main === main && div.querySelector('.ticl-d-page > div:not(.ticl-d-input-layer)'));
    const host = div.querySelector<HTMLElement>('.ticl-d-stage');
    const page = div.querySelector<HTMLElement>('.ticl-d-page > div:not(.ticl-d-input-layer)');
    const element = (id: string) => div.querySelector<HTMLElement>(`#${id}`);
    const outline = () => host.querySelector<SVGPolygonElement>('.ticl-d-drop-rect');
    const move = (target: Element, x: number, y: number, type = 'mousemove') =>
      target.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: type === 'mouseup' ? 0 : 1,
          clientX: x,
          clientY: y,
        })
      );
    const begin = (binding = false) => {
      const from = div.querySelector<HTMLElement>(binding ? '.binding-drag' : '.ticl-e-func-view');
      const rect = from.getBoundingClientRect();
      move(from, rect.left + 5, rect.top + 5, 'mousedown');
      move(document.documentElement, rect.left + 8, rect.top + 5);
    };
    const dragTo = (target: Element, offsetX = 10, offsetY = 10) => {
      const rect = target.getBoundingClientRect();
      move(target, rect.left + offsetX, rect.top + offsetY);
      return () => move(target, rect.left + offsetX, rect.top + offsetY, 'mouseup');
    };
    return {
      flow,
      main,
      conn,
      replacePolicy,
      div,
      host,
      page,
      element,
      outline,
      move,
      begin,
      dragTo,
      getStage: () => stage,
    };
  }

  function child(id: string, style: DataMap = {}, extra: DataMap = {}): DataMap {
    return {'#is': 'react:img', '#optional': ['id'], id, 'style': {width: 60, height: 40, ...style}, ...extra};
  }

  function expectQuad(outline: SVGPolygonElement, quad: DOMQuad) {
    [quad.p1, quad.p2, quad.p3, quad.p4].forEach((point, index) => {
      expect(outline.points.getItem(index).x).toBeCloseTo(point.x, 2);
      expect(outline.points.getItem(index).y).toBeCloseTo(point.y, 2);
    });
  }

  it('leaves forwarded order and its owner unchanged on a function drop', async () => {
    const {flow, main, conn, page, element, outline, begin, dragTo} = await mount({
      '#is': 'react:horizontal',
      'owner': {
        '#is': 'react:horizontal',
        '#order': ['a', 'b'],
        'a': child('forwarded-a'),
        'b': child('forwarded-b'),
      },
    });
    const owner = main.getValue('owner') as Block;
    flow.createBlock('#inputs').setValue('#custom', [{name: '#order', type: 'array'}]);
    flow.updateInput(owner);
    main.setBinding('#order', '##.#inputs.#order');
    await shouldHappen(() => element('forwarded-b'));
    const add = vi.spyOn(conn, 'addBlock');
    begin();
    const drop = dragTo(element('forwarded-b'), 1, 10);
    expect(outline()).toBeNull();
    drop();
    expect(add).not.toHaveBeenCalled();
    expect(owner.getValue('div')).toBeUndefined();
    expect(owner.getValue('#order')).toEqual(['a', 'b']);
    expect(main.getValue('div')).toBeUndefined();
    expect(main.getValue('#order')).toBeInstanceOf(BlockOrder);
    expect((main.getValue('#order') as BlockOrder).owner).toBe(owner);
    expect(page.children.length).toBe(2);
  });

  it('outlines the nearest compatible ancestor of the frontmost hit, follows transforms, and selects unique new children', async () => {
    const source = {'#is': 'react:div', 'content': 'new child'};
    const {main, conn, host, element, outline, begin, dragTo, getStage} = await mount(
      {
        '#order': ['container'],
        'container': child(
          'container',
          {width: 250, height: 180, transform: 'rotate(12deg) scale(.9)', transformOrigin: '0 0'},
          {
            '#is': 'react:div',
            '#order': ['leaf'],
            'leaf': child('leaf'),
          }
        ),
      },
      {},
      source
    );
    const container = main.getValue('container') as Block;
    const changes = vi.fn();
    conn.childrenChangeStream().listen(changes);
    for (const name of ['div', 'div1']) {
      begin();
      const finish = dragTo(element('leaf'), 20, 20);
      await shouldHappen(outline);
      expectQuad(outline(), getElementBoxQuads([element('container')], host).get(element('container')));
      finish();
      await shouldHappen(() => container.getValue(name) instanceof Block);
      await shouldHappen(() => getStage().selection.paths[0] === `${container.getFullPath()}.${name}`);
      await shouldHappen(() => !outline());
    }
    expect(container.getValue('#order')).toEqual(['leaf', 'div', 'div1']);
    expect(changes).toHaveBeenCalledWith({path: container.getFullPath(), showNode: true});
    expect(source).toEqual({'#is': 'react:div', 'content': 'new child'});
    expect((container.getValue('div') as Block)._save()).not.toHaveProperty('@b-xyw');
  });

  it.each(['rotate(20deg) scale(1.1,.8)', 'perspective(700px) rotateY(20deg)'])(
    'centers an initialized 200x200 absolute child on the pointer through borders, scrolling, zoom and %s',
    async (transform) => {
      const initial = getDefaultFuncData(globalFunctions.getDescToSend('react:horizontal')[0]);
      const source = {...initial, style: {...(initial.style as DataMap), position: 'relative', backgroundColor: 'red'}};
      const {main, host, page, outline, begin, move, getStage} = await mount(
        {
          '#is': 'react:absolute',
          'style': {
            width: 400,
            height: 250,
            border: '8px solid black',
            overflow: 'auto',
            zoom: 1.2,
            transform,
            transformOrigin: '0 0',
          },
          '#order': ['large'],
          'large': child('large', {left: 0, top: 0, width: 600, height: 400}),
        },
        {},
        source
      );
      host.parentElement.style.zoom = '1.25';
      page.scrollLeft = 20;
      page.scrollTop = 15;
      const marker = document.createElement('div');
      marker.style.cssText = 'position:absolute;left:190px;top:170px;width:0;height:0;';
      page.appendChild(marker);
      const point = marker.getBoundingClientRect();
      begin();
      move(page, point.left, point.top);
      await shouldHappen(outline);
      const preview = outline().cloneNode(true) as SVGPolygonElement;
      move(page, point.left, point.top, 'mouseup');
      await shouldHappen(() => main.getValue('horizontal') instanceof Block);
      const added = main.getValue('horizontal') as Block;
      const style = added.getValue('style') as DataMap;
      // MouseEvent coordinates are integral viewport pixels, even through zoom.
      expect(Math.abs((style.left as number) - 90)).toBeLessThan(1);
      expect(Math.abs((style.top as number) - 70)).toBeLessThan(1);
      expect(style.width).toBe(200);
      expect(style.height).toBe(200);
      expect(style).not.toHaveProperty('position');
      expect(style.backgroundColor).toBe('red');
      await shouldHappen(() => getStage().elementMap.getElements(added)?.length);
      const rendered = getStage().elementMap.getElements(added)[0];
      expect(getComputedStyle(rendered).position).toBe('absolute');
      expectQuad(preview, getElementBoxQuads([rendered], host).get(rendered));
      expect(source.style).toEqual({width: 200, height: 200, position: 'relative', backgroundColor: 'red'});
      getStage().undo();
      await shouldHappen(() => !main.getValue('horizontal'));
      expect(main.getValue('#order')).toEqual(['large']);
      marker.remove();
    }
  );

  it('creates buttons sealed through descriptor init and drops subsequent components beside them', async () => {
    const {main, page, outline, begin, dragTo} = await mount({}, {}, 'react:button');
    begin();
    let finish = dragTo(page);
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => main.getValue('button') instanceof Block && page.querySelector('button'));
    const button = main.getValue('button') as Block;
    expect(button.getValue('@d-seal')).toBe(true);
    expect(button.getValue('content')).toBe('button');

    begin();
    finish = dragTo(page.querySelector('button'), 5, 5);
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => main.getValue('button1') instanceof Block);
    expect(main.getValue('#order')).toEqual(['button', 'button1']);
    expect(button.getValue('#order')).toBeUndefined();
    expect(button.getValue('button')).toBeUndefined();
  });

  it('skips sealed descendants and allows insertion after removing the seal', async () => {
    const {main, element, outline, begin, dragTo} = await mount({
      '#order': ['sealed'],
      'sealed': child(
        'sealed',
        {},
        {
          '#is': 'react:div',
          '@d-seal': true,
          '#order': ['inner'],
          'inner': child('inner', {}, {'#is': 'react:div'}),
        }
      ),
    });
    const sealed = main.getValue('sealed') as Block;
    const inner = sealed.getValue('inner') as Block;
    begin();
    let finish = dragTo(element('inner'));
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => main.getValue('div') instanceof Block);
    expect(sealed.getValue('#order')).toEqual(['inner']);
    expect(inner.getValue('div')).toBeUndefined();

    sealed.setValue('@d-seal', false);
    begin();
    finish = dragTo(element('inner'));
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => inner.getValue('div') instanceof Block);
  });

  it.each([undefined, {width: 80}, {height: 60}])(
    'uses preview-only fallback dimensions for initial style %j',
    async (style) => {
      const source: DataMap = {'#is': 'react:div', ...(style ? {style} : {})};
      const {main, outline, begin, dragTo, page} = await mount({'#is': 'react:absolute'}, {}, source);
      begin();
      const finish = dragTo(page);
      await shouldHappen(outline);
      const bounds = outline().getBBox();
      expect(bounds.width).toBeCloseTo(style?.width ?? 100, 3);
      expect(bounds.height).toBeCloseTo(style?.height ?? 100, 3);
      finish();
      await shouldHappen(() => main.getValue('div') instanceof Block);
      const savedStyle = (main.getValue('div') as Block).getValue('style') as DataMap;
      expect(savedStyle.width).toBe(style?.width);
      expect(savedStyle.height).toBe(style?.height);
      expect(savedStyle.left).toBe(10 - (style?.width ?? 100) / 2);
      expect(savedStyle.top).toBe(10 - (style?.height ?? 100) / 2);
      expect(source).toEqual({'#is': 'react:div', ...(style ? {style} : {})});
    }
  );

  it.each(['horizontal', 'vertical'])('uses a full outline for an empty %s layout', async (layout) => {
    const {main, host, page, outline, begin, dragTo} = await mount({'#is': `react:${layout}`});
    begin();
    const finish = dragTo(page);
    await shouldHappen(outline);
    expectQuad(outline(), getElementBoxQuads([page], host).get(page));
    finish();
    await shouldHappen(() => main.getValue('div') instanceof Block);
    expect(main.getValue('#order')).toEqual(['div']);
  });

  it.each([
    {layout: 'horizontal', direction: 'row', before: true},
    {layout: 'horizontal', direction: 'row', before: false},
    {layout: 'vertical', direction: 'column', before: true},
    {layout: 'vertical', direction: 'column', before: false},
    {layout: 'horizontal', direction: 'row-reverse', before: true},
    {layout: 'vertical', direction: 'column-reverse', before: false},
  ])('predicts an insertion in $direction (before=$before)', async ({layout, direction, before}) => {
    const {main, page, element, outline, begin, dragTo} = await mount({
      '#is': `react:${layout}`,
      'style': {width: 400, height: 250, gap: 20, flexDirection: direction},
      '#order': ['missing', 'a', 'b'],
      'a': child('a'),
      'b': child('b'),
    });
    const horizontal = layout === 'horizontal';
    const leading = before !== direction.endsWith('reverse');
    begin();
    const finish = dragTo(element('b'), horizontal ? (leading ? 5 : 55) : 20, horizontal ? 20 : leading ? 5 : 35);
    await shouldHappen(outline);
    const bounds = outline().getBBox();
    expect(horizontal ? bounds.height : bounds.width).toBeCloseTo(horizontal ? 40 : 60, 3);
    finish();
    await shouldHappen(() => main.getValue('div') instanceof Block);
    expect(main.getValue('#order')).toEqual(before ? ['missing', 'a', 'div', 'b'] : ['missing', 'a', 'b', 'div']);
    expect(page.contains(element('b'))).toBe(true);
  });

  it('does not reach a container behind the frontmost leaf', async () => {
    const {main, element, outline, begin, dragTo} = await mount({
      '#order': ['back', 'front'],
      'back': child('back', {position: 'absolute', width: 200, height: 100}, {'#is': 'react:div'}),
      'front': child('front', {position: 'absolute', width: 200, height: 100}),
    });
    begin();
    const finish = dragTo(element('front'));
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => main.getValue('div') instanceof Block);
    expect((main.getValue('back') as Block).getValue('div')).toBeUndefined();
  });

  it('inserts SVG shapes into SVG containers but not into HTML containers', async () => {
    const {main, element, page, outline, begin, dragTo} = await mount(
      {
        '#order': ['canvas'],
        'canvas': {
          '#is': 'react:svg',
          '#optional': ['id', 'viewBox'],
          'id': 'svg-canvas',
          'viewBox': '0 0 100 100',
          'style': {width: 120, height: 120},
        },
      },
      {},
      'react:circle'
    );
    const canvas = main.getValue('canvas') as Block;

    begin();
    const finish = dragTo(element('svg-canvas'));
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => canvas.getValue('circle') instanceof Block);
    expect(canvas.getValue('#order')).toEqual(['circle']);
    expect((canvas.getValue('circle') as Block).getValue('r')).toBe(40);

    begin();
    const reject = dragTo(page, 200, 200);
    expect(outline()).toBeNull();
    reject();
    expect(main.getValue('circle')).toBeUndefined();
  });

  it('inserts HTML components into an empty SVG foreignObject', async () => {
    const {main, element, outline, begin, dragTo} = await mount({
      '#order': ['canvas'],
      'canvas': {
        '#is': 'react:svg',
        'style': {width: 120, height: 120},
        '#order': ['foreign'],
        'foreign': {
          '#is': 'react:foreignObject',
          '#optional': ['id', 'x', 'y', 'width', 'height'],
          'id': 'svg-foreign',
          'x': 0,
          'y': 0,
          'width': 100,
          'height': 100,
        },
      },
    });
    const canvas = main.getValue('canvas') as Block;
    const foreign = canvas.getValue('foreign') as Block;

    begin();
    const finish = dragTo(element('svg-foreign'));
    await shouldHappen(outline);
    finish();
    await shouldHappen(() => foreign.getValue('div') instanceof Block);
    expect(foreign.getValue('#order')).toEqual(['div']);
  });

  it.each(['horizontal', 'vertical'])(
    'inserts before a content component in a %s layout without #order',
    async (layout) => {
      const {main, element, outline, begin, dragTo} = await mount({
        '#is': `react:${layout}`,
        'content': child('content'),
      });
      begin();
      const finish = dragTo(element('content'));
      await shouldHappen(outline);
      finish();
      await shouldHappen(() => main.getValue('div') instanceof Block);
      expect(main.getValue('#order')).toEqual(['div']);
      expect(main.getValue('content')).toBeInstanceOf(Block);
      await shouldHappen(() => element('content').previousElementSibling);
      expect(element('content').previousElementSibling.tagName).toBe('DIV');
    }
  );

  it('ignores incompatible function drags without blocking extension callbacks', async () => {
    const onDragOverT = vi.fn<DesignerDropHandlers['onDragOverT']>(() => false);
    const {conn, page, outline, begin, dragTo} = await mount({}, {onDragOverT}, {'#is': 'add'});
    const add = vi.spyOn(conn, 'addBlock');
    begin();
    const finish = dragTo(page);
    await shouldHappen(() => onDragOverT.mock.calls.length);
    expect(outline()).toBeNull();
    finish();
    expect(add).not.toHaveBeenCalled();
  });

  it('delivers binding drags and drops to extension handlers on a leaf component', async () => {
    const onDragOverT = vi.fn<DesignerDropHandlers['onDragOverT']>(() => true);
    const onDropT = vi.fn<DesignerDropHandlers['onDropT']>(() => true);
    const {main, conn, element, outline, begin, dragTo} = await mount(
      {
        '#order': ['leaf'],
        'leaf': child('leaf'),
      },
      {onDragOverT, onDropT}
    );
    const add = vi.spyOn(conn, 'addBlock');
    begin(true);
    const finish = dragTo(element('leaf'));
    await shouldHappen(() => onDragOverT.mock.calls.length);
    expect(onDragOverT.mock.calls.at(-1)[1]).toEqual({block: main.getValue('leaf'), element: element('leaf')});
    expect(outline()).toBeNull();
    finish();
    expect(onDropT.mock.calls.at(-1)[1]).toEqual({block: main.getValue('leaf'), element: element('leaf')});
    expect(add).not.toHaveBeenCalled();
  });

  it('rechecks edit policy at release and clears feedback on leaving or entering preview', async () => {
    const {main, conn, replacePolicy, div, page, outline, begin, dragTo, getStage} = await mount({});
    const add = vi.spyOn(conn, 'addBlock');
    begin();
    let finish = dragTo(page);
    await shouldHappen(outline);
    replacePolicy({denyProps: ['#order']});
    await shouldHappen(() => getStage().conn.getEditPolicyView().policy?.denyProps?.includes('#order'));
    finish();
    expect(add).not.toHaveBeenCalled();
    await shouldHappen(() => !outline());
    begin();
    finish = dragTo(page);
    expect(outline()).toBeNull();
    finish();
    replacePolicy(null);
    await shouldHappen(() => !getStage().conn.getEditPolicyView().policy?.denyProps);
    begin();
    dragTo(page);
    await shouldHappen(outline);
    dragTo(div.querySelector('.binding-drag'));
    await shouldHappen(() => !outline());
    finish = dragTo(page);
    await shouldHappen(outline);
    getStage().setDesignMode(false);
    await shouldHappen(() => !getStage().designMode && !outline());
    finish();
    expect(add).not.toHaveBeenCalled();
    expect(main.getValue('div')).toBeUndefined();
  });

  it('drops ui-addon onto sealed leaf, redirects inside sealed composite to composite, and respects EditPolicy #addon', async () => {
    const addonId = 'test-stage-ui-addon';
    globalFunctions.addFactory(null, {id: addonId, name: 'badge', tags: ['ui-addon'], properties: []});
    try {
      const {main, conn, replacePolicy, element, outline, begin, dragTo, getStage} = await mount(
        {
          '#order': ['leaf', 'sealedWrap'],
          'leaf': {
            '#is': 'react:div',
            '#optional': ['id'],
            'id': 'leaf',
            'style': {width: 80, height: 40},
            '@d-seal': true,
          },
          'sealedWrap': {
            '#is': 'react:div',
            '#optional': ['id'],
            'id': 'sealedWrap',
            'style': {width: 120, height: 60},
            '@d-seal': true,
            '#order': ['innerChild'],
            'innerChild': {'#is': 'react:span', 'content': 'Inner'},
          },
        },
        {},
        addonId
      );

      // 1. Drop directly on sealed leaf attaches #-badge without #mode/~#call and selects it.
      begin();
      let finish = dragTo(element('leaf'));
      await shouldHappen(outline);
      finish();
      await shouldHappen(() => main.queryValue('leaf.#-badge') instanceof Block);
      const leafAddon = main.queryValue('leaf.#-badge') as Block;
      expect(leafAddon.getValue('#is')).toBe(addonId);
      expect(leafAddon.getValue('#mode')).toBeUndefined();
      expect(leafAddon.getProperty('#call')._bindingPath).toBeUndefined();
      expect(main.queryValue('leaf.#addon')).toEqual(['#-badge']);
      await shouldHappen(() => getStage().selection.paths.includes(`${path}.#main.leaf.#-badge`));

      // 2. Drop on inner child inside sealed composite redirects to the sealed composite itself.
      const innerEl = element('sealedWrap').querySelector('span') as HTMLElement;
      begin();
      finish = dragTo(innerEl);
      await shouldHappen(outline);
      finish();
      await shouldHappen(() => main.queryValue('sealedWrap.#-badge') instanceof Block);
      expect(main.queryValue('sealedWrap.#addon')).toEqual(['#-badge']);
      expect(main.queryValue('sealedWrap.innerChild.#-badge')).toBeUndefined();

      // 3. EditPolicy denyProps: ['#addon'] blocks drop.
      const add = vi.spyOn(conn, 'addBlock');
      replacePolicy({denyProps: ['#addon']});
      await shouldHappen(() => getStage().conn.getEditPolicyView().policy?.denyProps?.includes('#addon'));
      begin();
      finish = dragTo(element('leaf'));
      expect(outline()).toBeNull();
      finish();
      expect(add).not.toHaveBeenCalled();
      expect(main.queryValue('leaf.#addon')).toEqual(['#-badge']);
    } finally {
      globalFunctions.delete(addonId);
    }
  });

  it('skips absolute coordinates when dropping react-overlay blocks into react:absolute', async () => {
    const overlayId = 'test-stage-react-overlay';
    globalFunctions.addFactory(null, {
      id: overlayId,
      name: 'overlay',
      tags: ['react-comp', 'react-overlay'],
      properties: [],
    });
    try {
      const {main, page, outline, begin, dragTo} = await mount(
        {
          '#is': 'react:absolute',
        },
        {},
        {
          '#is': overlayId,
          'style': {width: 80, height: 40},
        }
      );

      begin();
      const finish = dragTo(page, 120, 90);
      await shouldHappen(outline);
      finish();
      await shouldHappen(() => main.getValue('overlay') instanceof Block);
      const savedStyle = (main.getValue('overlay') as Block).getValue('style') as DataMap;
      expect(savedStyle.left).toBeUndefined();
      expect(savedStyle.top).toBeUndefined();
      expect(savedStyle.width).toBe(80);
      expect(savedStyle.height).toBe(40);
      expect(main.getValue('#order')).toEqual(['overlay']);
    } finally {
      globalFunctions.delete(overlayId);
    }
  });

  it('skips react-overlay siblings when dropping into flex containers', async () => {
    const overlayId = 'test-stage-react-overlay-flex';
    globalFunctions.addFactory(null, {
      id: overlayId,
      name: 'overlay',
      tags: ['react-comp', 'react-overlay'],
      properties: [],
    });
    try {
      const {main, element, outline, begin, dragTo} = await mount(
        {
          '#is': 'react:horizontal',
          'style': {width: 300, height: 100},
          '#order': ['ov', 'first'],
          'ov': {
            '#is': overlayId,
            '#optional': ['id'],
            'id': 'ov-el',
            'style': {position: 'fixed', left: 0, top: 0, width: 40, height: 40},
          },
          'first': child('first', {width: 60, height: 40}),
        },
        {},
        'react:div'
      );
      begin();
      const finish = dragTo(element('first'), 5, 10);
      await shouldHappen(outline);
      finish();
      await shouldHappen(() => main.getValue('div') instanceof Block);
      expect(main.getValue('#order')).toEqual(['ov', 'div', 'first']);
    } finally {
      globalFunctions.delete(overlayId);
    }
  });
});
