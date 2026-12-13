import React, {act} from 'react';
import {vi} from 'vitest';
import {Block, Flow, getBlockOrder, globalFunctions, Root, type DataMap} from '@ticlo/core';
import {ComponentContext, ElementMap, TicloPage} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import '../index.ts';

const layoutModules = import.meta.glob<string>('../../../examples/browser/layout/*.ticlo', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const uiModules = import.meta.glob<string>('../../../examples/browser/ui/*.ticlo', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function collectUiBlockIds(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectUiBlockIds(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj['#is'] === 'string' && obj['#is'].startsWith('ui:')) {
    out.add(obj['#is']);
  }
  for (const value of Object.values(obj)) {
    collectUiBlockIds(value, out);
  }
}

function collectOrderedBlocks(rootBlock: Block, out: Block[] = []): Block[] {
  out.push(rootBlock);
  const source = getBlockOrder(rootBlock);
  if (source) {
    const owner = source.owner instanceof Block ? source.owner : rootBlock;
    for (const name of source.order) {
      const child = owner.getValue(name);
      if (child instanceof Block) collectOrderedBlocks(child, out);
    }
  }
  return out;
}

describe('browser examples (layout & ui)', () => {
  let root: ReactRoot;
  let previousActEnv: boolean | undefined;

  beforeEach(() => {
    const env = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};
    previousActEnv = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = true;
    root = creatReactRoot();
    document.body.append(root.div);
  });

  afterEach(() => {
    act(() => root.remove());
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = previousActEnv;
  });

  it('uses react:absolute as #main in every layout and ui example and covers all registered ui:* blocks', () => {
    const layoutEntries = Object.entries(layoutModules);
    const uiEntries = Object.entries(uiModules);
    expect(layoutEntries.length).toBe(5);
    expect(uiEntries.length).toBe(63);

    const usedIds = new Set<string>();
    for (const [path, raw] of [...layoutEntries, ...uiEntries]) {
      const data = JSON.parse(raw) as DataMap;
      const main = data['#main'] as DataMap | undefined;
      expect(main?.['#is'], `${path} #main.#is`).toBe('react:absolute');
      if (path.includes('/ui/')) {
        collectUiBlockIds(data, usedIds);
      }
    }

    const registeredUiIds = globalFunctions.getAllFunctionIds().filter((id) => id.startsWith('ui:') && id !== 'ui:');
    expect(registeredUiIds.length).toBe(100);
    for (const id of registeredUiIds) {
      expect(usedIds.has(id), `Missing example for ${id}`).toBe(true);
    }
    for (const id of usedIds) {
      expect(globalFunctions.getDesc(id), `Unknown block id ${id}`).toBeDefined();
    }
  });

  it('declares every used optional property in #optional across ui examples', () => {
    const violations: string[] = [];

    function auditNode(file: string, blockPath: string, node: unknown): void {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) auditNode(file, `${blockPath}[${i}]`, node[i]);
        return;
      }
      const obj = node as Record<string, unknown>;
      const id = obj['#is'];
      if (typeof id === 'string' && id.startsWith('ui:')) {
        const desc = globalFunctions.getDesc(id);
        const optionalNames = new Set(Object.keys(desc?.optional ?? {}));
        const declared = new Set(Array.isArray(obj['#optional']) ? (obj['#optional'] as string[]) : []);
        const missing: string[] = [];
        for (const key of Object.keys(obj)) {
          if (key.startsWith('#')) continue;
          const propName = key.startsWith('~') ? key.slice(1) : key;
          if (optionalNames.has(propName) && !declared.has(propName)) {
            missing.push(propName);
          }
        }
        if (missing.length > 0) {
          violations.push(`${file} ${blockPath} (${id}): missing #optional [${missing.join(', ')}]`);
        }
      }
      for (const [key, value] of Object.entries(obj)) {
        if (key === '#optional' || key === '#is') continue;
        auditNode(file, `${blockPath}.${key}`, value);
      }
    }

    for (const [path, raw] of Object.entries(uiModules)) {
      const file = path.split('/').pop() ?? path;
      const data = JSON.parse(raw) as DataMap;
      auditNode(file, 'root', data);

      const flow = new Flow();
      flow.load(data);
      const checkLiveBlock = (block: Block, node: DataMap, blockPath: string) => {
        const id = block.getValue('#is');
        if (typeof id === 'string' && id.startsWith('ui:')) {
          const desc = globalFunctions.getDesc(id);
          const optionalNames = new Set(Object.keys(desc?.optional ?? {}));
          const declared = new Set(block.getOptionalProps());
          for (const name of declared) {
            if (!optionalNames.has(name)) {
              violations.push(`${file} ${blockPath} (${id}): unknown #optional [${name}]`);
            }
          }
          for (const opt of optionalNames) {
            const prop = block.getProperty(opt, false);
            if (prop && prop._listeners.size > 0 && !declared.has(opt)) {
              violations.push(`${file} ${blockPath} (${id}): outgoing binding requires #optional [${opt}]`);
            }
          }
        }
        for (const key of Object.keys(node)) {
          if (key === '#optional' || key === '#is' || key === '#order' || key === '#addon') continue;
          const child = block.getValue(key);
          const rawChild = node[key];
          if (child instanceof Block && rawChild && typeof rawChild === 'object' && !Array.isArray(rawChild)) {
            checkLiveBlock(child, rawChild as DataMap, `${blockPath}.${key}`);
          }
        }
      };
      checkLiveBlock(flow, data, 'root');
      flow.destroy();
    }

    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('mounts and renders every layout and ui example without errors', async () => {
    const elementMap = new ElementMap();
    const allEntries = [...Object.entries(layoutModules), ...Object.entries(uiModules)];

    for (const [path, raw] of allEntries) {
      const data = JSON.parse(raw) as DataMap;
      const flow = new Flow();
      flow.load(data);
      Root.run();
      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloPage block={flow} key={flow._blockId} />
        </ComponentContext.Provider>
      );
      const absEl = root.div.querySelector('.ticl-absolute');
      expect(absEl, `${path} .ticl-absolute`).toBeInstanceOf(HTMLElement);
      expect(absEl?.children.length, `${path} rendered children`).toBeGreaterThan(0);

      const mainBlock = flow.getValue('#main');
      if (mainBlock instanceof Block) {
        for (const block of collectOrderedBlocks(mainBlock)) {
          for (const el of elementMap.getElements(block) ?? []) {
            expect(() => document.contains(el), `${path} ElementMap entry must be a real DOM Node`).not.toThrow();
            expect(document.contains(el), `${path} ElementMap entry`).toBe(true);
          }
        }
      }

      await root.waitRender(<div />);
      flow.destroy();
    }
  }, 30_000);

  it('supports interactive flows in multi-worker-repeat, button, modal, badge, and table examples', async () => {
    // 1. layout/multi-worker-repeat
    {
      const flow = new Flow();
      flow.load(JSON.parse(layoutModules['../../../examples/browser/layout/multi-worker-repeat.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      await vi.waitFor(() => {
        expect(root.div.textContent).toContain('Apples');
        expect(root.div.textContent).toContain('Oranges');
        expect(root.div.textContent).toContain('Pears');
      });
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 1b. layout/view-deck modulo counter
    {
      const flow = new Flow();
      flow.load(JSON.parse(layoutModules['../../../examples/browser/layout/view-deck.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      const deckEl = root.div.querySelector('.ticl-view-deck') as HTMLElement;
      expect(deckEl).toBeInstanceOf(HTMLElement);
      expect(deckEl.textContent).toContain('Page 1');
      expect(deckEl.textContent).not.toContain('Page 2');
      const switchBtn = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Switch Page'));
      expect(switchBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        switchBtn!.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => {
        expect(deckEl.textContent).toContain('Page 2');
        expect(deckEl.textContent).not.toContain('Page 1');
      });
      await act(async () => {
        switchBtn!.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => {
        expect(deckEl.textContent).toContain('Page 1');
        expect(deckEl.textContent).not.toContain('Page 2');
      });
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 2. ui/button click counter & reset
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/button.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      expect(root.div.textContent).toContain('Clicks: 0');
      const clickBtn = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Click Me'));
      expect(clickBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        clickBtn!.click();
      });
      Root.run();
      await root.waitRender();
      expect(root.div.textContent).toContain('Clicks: 1');
      await act(async () => {
        clickBtn!.click();
      });
      Root.run();
      await root.waitRender();
      expect(root.div.textContent).toContain('Clicks: 2');
      const resetBtn = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Reset'));
      expect(resetBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        resetBtn!.click();
      });
      Root.run();
      await root.waitRender();
      expect(root.div.textContent).toContain('Clicks: 0');
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 3. ui/modal open and confirm
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/modal.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      const openBtn = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Open Basic Modal'));
      expect(openBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        openBtn!.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => expect(document.body.textContent).toContain('Some contents inside ui:modal...'));
      const okBtn = [...document.body.querySelectorAll('.ant-modal-footer button')].find((b) =>
        b.textContent?.includes('Confirm')
      );
      expect(okBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        (okBtn as HTMLButtonElement).click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => expect(root.div.textContent).toContain('Basic Modal: Confirmed (OK)'));
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 3b. ui/drawer open via show and close via hide
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/drawer.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      const openBtn = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Open Drawer'));
      expect(openBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        openBtn!.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => expect(document.body.textContent).toContain('Drawer Panel'));
      expect(flow.queryValue('#main.drawer.open')).toBe(true);
      const doneBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('Done'));
      expect(doneBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        doneBtn!.click();
      });
      Root.run();
      await root.waitRender();
      expect(flow.queryValue('#main.drawer.open')).toBe(false);
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 3c. ui/popover open via show and close via hide
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/popover.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      const showBtn = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Open via show'));
      expect(showBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        showBtn!.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => expect(document.body.textContent).toContain('Inspector Panel'));
      const closeBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Close');
      expect(closeBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        closeBtn!.click();
      });
      Root.run();
      await root.waitRender();
      expect(flow.queryValue('#main.page.demoCard.row.clickButton.#-popover.open')).toBe(false);
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 4. ui/badge status text check
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/badge.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      expect(root.div.textContent).toContain('Running');
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 4b. ui/card actions rendered via react:create-array
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/card.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      const actionsEl = root.div.querySelector('.ant-card-actions');
      expect(actionsEl).toBeInstanceOf(HTMLElement);
      expect(actionsEl?.querySelector('.anticon-setting')).toBeInstanceOf(Element);
      expect(actionsEl?.querySelector('.anticon-edit')).toBeInstanceOf(Element);
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 5. ui/table object + matrix worker cell rendering + ElementMap cell hit-testing
    {
      const elementMap = new ElementMap();
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/table.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloPage block={flow} />
        </ComponentContext.Provider>
      );
      await vi.waitFor(() => {
        expect(root.div.textContent).toContain('Gateway API');
        expect(root.div.textContent).toContain('$12,800.50');
        expect(root.div.textContent).toContain('Auth · Healthy');
        expect(root.div.textContent).toContain('Storage · Degraded');
      });
      const mainBlock = flow.getValue('#main') as Block;
      const tableBlocks = collectOrderedBlocks(mainBlock).filter((b) => b.getValue('#is') === 'ui:table');
      expect(tableBlocks.length).toBeGreaterThan(0);
      for (const tbl of tableBlocks) {
        const el = elementMap.getElements(tbl)?.[0] as HTMLElement;
        expect(el).toBeInstanceOf(HTMLElement);
        expect(root.div.contains(el)).toBe(true);
        const cell = el.querySelector('td') as HTMLElement;
        expect(cell).toBeInstanceOf(HTMLElement);
        expect(elementMap.findElementFromParent(cell, root.div)).toBe(el);
      }
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 5b. ui/listy grouped + worker item & group header templates + ElementMap hit-testing
    {
      const elementMap = new ElementMap();
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/listy.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloPage block={flow} />
        </ComponentContext.Provider>
      );
      await vi.waitFor(() => {
        expect(root.div.textContent).toContain('API Gateway');
        expect(root.div.textContent).toContain('Primary traffic router');
        expect(root.div.textContent).toContain('Core · 2');
        expect(root.div.textContent).toContain('Scheduler');
        expect(root.div.textContent).toContain('Healthy');
      });
      const mainBlock = flow.getValue('#main') as Block;
      const listyBlocks = collectOrderedBlocks(mainBlock).filter((b) => b.getValue('#is') === 'ui:listy');
      expect(listyBlocks).toHaveLength(2);
      for (const lst of listyBlocks) {
        const el = elementMap.getElements(lst)?.[0] as HTMLElement;
        expect(el).toBeInstanceOf(HTMLElement);
        expect(root.div.contains(el)).toBe(true);
        const itemEl = el.querySelector('.ant-listy-item') as HTMLElement;
        expect(itemEl).toBeInstanceOf(HTMLElement);
        expect(elementMap.findElementFromParent(itemEl, root.div)).toBe(el);
      }
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 6. ui/table-edit two tables modifying the same table:managed via hub
    {
      const setNativeInputValue = (el: HTMLInputElement, value: string) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
        el.dispatchEvent(new Event('input', {bubbles: true}));
      };
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/table-edit.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const tables = [...root.div.querySelectorAll<HTMLElement>('.ant-table-wrapper')];
      expect(tables).toHaveLength(3);
      const [cellTable, rowTable, workerTable] = tables;
      expect(cellTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(3);
      expect(rowTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(3);
      expect(workerTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(3);

      // Edit Service cell in Table 1 -> updates Table 2, Table 3, and managedTable.data.
      const cellRow0 = cellTable.querySelectorAll('tbody tr.ant-table-row')[0];
      const nameEditable = cellRow0.querySelectorAll('.ticl-table-editable-cell')[0] as HTMLElement;
      await act(async () => {
        nameEditable.click();
      });
      await root.waitRender();
      const cellInput = cellRow0.querySelector('input') as HTMLInputElement;
      await act(async () => {
        setNativeInputValue(cellInput, 'Gateway v2');
        cellInput.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', bubbles: true}));
        Root.run();
      });
      await root.waitRender();
      expect(rowTable.textContent).toContain('Gateway v2');
      expect(workerTable.textContent).toContain('Gateway v2');
      expect((flow.queryValue('managedTable.data') as Array<Record<string, unknown>>)[0].name).toBe('Gateway v2');

      // Edit row 2 in Table 2 -> updates Table 1 and managedTable.data.
      const rowTableRow1 = rowTable.querySelectorAll('tbody tr.ant-table-row')[1];
      const editBtn = [...rowTableRow1.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Edit')!;
      await act(async () => {
        editBtn.click();
      });
      await root.waitRender();
      const ownerInput = rowTableRow1.querySelectorAll<HTMLInputElement>('input')[1];
      await act(async () => {
        setNativeInputValue(ownerInput, 'Bobby');
      });
      const saveBtn = [...rowTableRow1.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save')!;
      await act(async () => {
        saveBtn.click();
        Root.run();
      });
      await root.waitRender();
      expect(cellTable.textContent).toContain('Bobby');
      expect((flow.queryValue('managedTable.data') as Array<Record<string, unknown>>)[1].owner).toBe('Bobby');

      // Table 3 custom workers: wait for worker controls to mount, then +10%, Duplicate, and Delete.
      await act(async () => {
        Root.run();
      });
      await root.waitRender();
      await vi.waitFor(() => {
        expect(workerTable.textContent).toContain('+10%');
        expect(workerTable.textContent).toContain('90%');
      });

      const workerRow0 = workerTable.querySelectorAll('tbody tr.ant-table-row')[0];
      const boostBtn = [...workerRow0.querySelectorAll('button')].find((b) => b.textContent?.trim() === '+10%')!;
      await act(async () => {
        boostBtn.click();
        Root.run();
      });
      await root.waitRender();
      expect((flow.queryValue('managedTable.data') as Array<Record<string, unknown>>)[0].progress).toBe(100);
      expect(cellTable.querySelectorAll('tbody tr.ant-table-row')[0].textContent).toContain('100');

      const dupBtn = [...workerRow0.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Duplicate')!;
      await act(async () => {
        dupBtn.click();
        Root.run();
      });
      await root.waitRender();
      expect(cellTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(4);
      expect(rowTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(4);
      expect(workerTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(4);
      expect(cellTable.textContent).toContain('Gateway v2 Copy');

      await act(async () => {
        Root.run();
      });
      await root.waitRender();
      const workerRow3 = workerTable.querySelectorAll('tbody tr.ant-table-row')[3];
      const workerDeleteBtn = [...workerRow3.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Delete'
      )!;
      await act(async () => {
        workerDeleteBtn.click();
        Root.run();
      });
      await root.waitRender();
      expect(cellTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(3);
      expect(rowTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(3);
      expect(workerTable.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(3);

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 7. Readout & shared data bindings (cascader, checkbox, transfer, tree, tree-select)
    for (const [name, expectedText] of [
      ['cascader', 'Path: us / ca / sf'],
      ['checkbox', 'Options group selected: Apple, Orange'],
      ['transfer', 'Target keys: 2, 3'],
      ['tree', 'Checked: 0-0-0-0'],
      ['tree-select', 'Selected single value: leaf1'],
    ] as const) {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules[`../../../examples/browser/ui/${name}.ticlo`]) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      expect(root.div.textContent, `${name} readout`).toContain(expectedText);
      await root.waitRender(<div />);
      flow.destroy();
    }

    // 7. ui/form validation, submission, reset, and dynamic ui:form-list rows
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/form.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });

      const cards = [...root.div.querySelectorAll<HTMLElement>('.ant-card')];
      expect(cards).toHaveLength(2);
      const [profileCard, teamCard] = cards;

      const submitBtn = profileCard.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      expect(submitBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        submitBtn.click();
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
      expect(profileCard.textContent).toContain('"username": "alice"');
      expect(profileCard.textContent).toContain('"email": "alice@example.com"');
      expect(profileCard.textContent).toContain('"role": "admin"');

      const emailInput = profileCard.querySelector<HTMLInputElement>('input[placeholder="Enter email"]')!;
      expect(emailInput).toBeInstanceOf(HTMLInputElement);
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(emailInput, 'not-an-email');
        emailInput.dispatchEvent(new Event('input', {bubbles: true}));
      });
      await act(async () => {
        submitBtn.click();
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
      expect(profileCard.textContent).toContain('Please enter a valid email address');

      const teamSubmitBtn = teamCard.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      expect(teamSubmitBtn).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        teamSubmitBtn.click();
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
      expect(teamCard.textContent).toContain('"members"');
      expect(teamCard.textContent).toContain('"name": "Alice"');

      const addMemberBtn = teamCard.querySelector<HTMLButtonElement>('.ticl-form-list-add')!;
      expect(addMemberBtn).toBeInstanceOf(HTMLButtonElement);
      expect(teamCard.querySelectorAll('.ticl-form-list-row')).toHaveLength(1);
      await act(async () => {
        addMemberBtn.click();
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
      expect(teamCard.querySelectorAll('.ticl-form-list-row')).toHaveLength(2);

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 8. ui/upload local form submission + dragger mock uploadWorker
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/upload.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });

      const cards = [...root.div.querySelectorAll<HTMLElement>('.ant-card')];
      expect(cards).toHaveLength(3);
      const [formUploadCard, draggerCard] = cards;

      const draggerInput = draggerCard.querySelector<HTMLInputElement>('input[type="file"]')!;
      expect(draggerInput).toBeInstanceOf(HTMLInputElement);
      const dt = new DataTransfer();
      dt.items.add(new File(['demo content'], 'demo.txt', {type: 'text/plain'}));
      Object.defineProperty(draggerInput, 'files', {configurable: true, value: dt.files});
      await act(async () => {
        draggerInput.dispatchEvent(new Event('change', {bubbles: true}));
      });
      await vi.waitFor(() => {
        expect(draggerCard.textContent).toContain('demo.txt');
        expect(draggerCard.querySelectorAll('.ant-upload-list-item-done').length).toBeGreaterThanOrEqual(1);
      });

      const formInput = formUploadCard.querySelector<HTMLInputElement>('input[type="file"]')!;
      const dt2 = new DataTransfer();
      dt2.items.add(new File(['attach'], 'report.csv', {type: 'text/csv'}));
      Object.defineProperty(formInput, 'files', {configurable: true, value: dt2.files});
      await act(async () => {
        formInput.dispatchEvent(new Event('change', {bubbles: true}));
      });
      const submitBtn = formUploadCard.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      await act(async () => {
        submitBtn.click();
      });
      await vi.waitFor(() => {
        expect(formUploadCard.textContent).toContain('"name": "report.csv"');
      });

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 9. ui/breadcrumb, ui/steps, ui/tabs ViewDeck & selectedIndex interactions
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/breadcrumb.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const firstCard = root.div.querySelectorAll<HTMLElement>('.ant-card')[0];
      const links = firstCard.querySelectorAll<HTMLElement>('.ant-breadcrumb-link');
      expect(links).toHaveLength(3);
      expect(root.div.textContent).toContain('Home Overview');
      await act(async () => {
        links[1].click();
      });
      flow.applyChange();
      expect(root.div.textContent).toContain('Workspace Projects');
      expect(root.div.textContent).toContain('selectedIndex: 1');

      await root.waitRender(<div />);
      flow.destroy();
    }

    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/steps.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const firstCard = root.div.querySelectorAll<HTMLElement>('.ant-card')[0];
      const steps = firstCard.querySelectorAll<HTMLElement>('.ant-steps-item-wrapper');
      expect(steps).toHaveLength(3);
      expect(root.div.textContent).toContain('Step 1 Panel');
      await act(async () => {
        steps[2].click();
      });
      flow.applyChange();
      expect(root.div.textContent).toContain('Step 3 Panel');
      expect(root.div.textContent).toContain('Active step index: 2');

      await root.waitRender(<div />);
      flow.destroy();
    }

    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/tabs.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const firstCard = root.div.querySelectorAll<HTMLElement>('.ant-card')[0];
      const tabBtns = firstCard.querySelectorAll<HTMLElement>('.ant-tabs-tab-btn');
      expect(tabBtns).toHaveLength(3);
      expect(root.div.textContent).toContain('Overview Panel');
      await act(async () => {
        tabBtns[1].click();
      });
      flow.applyChange();
      expect(root.div.textContent).toContain('Metrics Panel');
      expect(root.div.textContent).toContain('Synced ViewDeck Banner -> Metrics (selectedIndex: 1)');

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 10. ui/menu horizontal ViewDeck navigation + collapsible inline sidebar
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/menu.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const cards = root.div.querySelectorAll<HTMLElement>('.ant-card');
      const [navCard, sidebarCard] = cards;
      expect(navCard.textContent).toContain('Overview Panel');

      const settingsItem = [...navCard.querySelectorAll<HTMLElement>('.ant-menu-item')].find((el) =>
        el.textContent?.includes('Settings')
      )!;
      await act(async () => {
        settingsItem.click();
      });
      flow.applyChange();
      expect(navCard.textContent).toContain('Settings Panel');
      expect(navCard.textContent).toContain('selectedKey: settings');

      const collapseSwitch = sidebarCard.querySelector<HTMLButtonElement>('button[role="switch"]')!;
      await act(async () => {
        collapseSwitch.click();
      });
      flow.applyChange();
      expect(sidebarCard.querySelector('.ant-menu-inline-collapsed')).toBeTruthy();

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 11. ui/collapse multi-expand & accordion panels
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/collapse.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const cards = root.div.querySelectorAll<HTMLElement>('.ant-card');
      const [basicCard, variantsCard] = cards;
      expect(basicCard.textContent).toContain('Open panels: overview');

      const basicHeaders = basicCard.querySelectorAll<HTMLElement>('.ant-collapse-header');
      await act(async () => {
        basicHeaders[1].click();
      });
      flow.applyChange();
      expect(basicCard.textContent).toContain('Open panels: overview, metrics');
      expect(basicCard.textContent).toContain('1,420 req/s');

      expect(variantsCard.textContent).toContain('Accordion activeKey: faq1');
      const faqHeaders = variantsCard
        .querySelectorAll<HTMLElement>('.ant-collapse')[0]
        .querySelectorAll<HTMLElement>('.ant-collapse-header');
      await act(async () => {
        faqHeaders[1].click();
      });
      flow.applyChange();
      expect(variantsCard.textContent).toContain('Accordion activeKey: faq2');

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 12. ui/timeline reverse toggle
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/timeline.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      const releaseCard = root.div.querySelectorAll<HTMLElement>('.ant-card')[0];
      const readOrder = () =>
        [...releaseCard.querySelectorAll<HTMLElement>('.ant-timeline-item-content')].map((el) => el.textContent);
      expect(readOrder()[0]).toContain('Initialize repository');

      const reverseSwitch = releaseCard.querySelector<HTMLButtonElement>('button[role="switch"]')!;
      await act(async () => {
        reverseSwitch.click();
      });
      flow.applyChange();
      expect(readOrder()[0]).toContain('Rolling out next release candidate');

      await root.waitRender(<div />);
      flow.destroy();
    }

    // 13. ui/layout sider collapse toggle
    {
      const flow = new Flow();
      flow.load(JSON.parse(uiModules['../../../examples/browser/ui/layout.ticlo']) as DataMap);
      Root.run();
      await root.waitRender(<TicloPage block={flow} />);

      expect(root.div.textContent).toContain('Sider collapsed: false');
      const trigger = root.div.querySelector<HTMLElement>('.ant-layout-sider-trigger')!;
      await act(async () => {
        trigger.click();
      });
      flow.applyChange();
      expect(root.div.textContent).toContain('Sider collapsed: true');

      await root.waitRender(<div />);
      flow.destroy();
    }
  });

  it('reuses cssVar.key across shared dark groups in ui/theme example with readable dark tokens', async () => {
    const flow = new Flow();
    flow.load(JSON.parse(uiModules['../../../examples/browser/ui/theme.ticlo']) as DataMap);
    Root.run();
    await root.waitRender(<TicloPage block={flow} />);

    const cards = [...root.div.querySelectorAll<HTMLElement>('.ant-card')];
    expect(cards).toHaveLength(3);
    const [customCard, darkCard, sharedDarkCard] = cards;

    expect(customCard.classList.contains('shared-dark-purple')).toBe(false);
    expect(darkCard.classList.contains('shared-dark-purple')).toBe(true);
    expect(sharedDarkCard.classList.contains('shared-dark-purple')).toBe(true);

    const tokenStyles = [...document.head.querySelectorAll('style[data-token-hash="shared-dark-purple"]')].filter(
      (style) => style.textContent?.includes('--ant-color-primary:')
    );
    expect(tokenStyles).toHaveLength(1);

    for (const card of [darkCard, sharedDarkCard]) {
      const styles = getComputedStyle(card);
      expect(styles.getPropertyValue('--ant-color-bg-container').trim().toLowerCase()).toBe('#141414');
      expect(styles.getPropertyValue('--ant-color-text-heading').trim()).toMatch(/^rgba\(\s*255,\s*255,\s*255/);
    }

    await root.waitRender(<div />);
    flow.destroy();
  });
});
