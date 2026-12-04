import React, {act} from 'react';
import {vi} from 'vitest';
import {DateTime} from 'luxon';
import {
  BaseFunction,
  Block,
  encode,
  Flow,
  getDefaultFuncData,
  getOutputDesc,
  globalFunctions,
  Root,
  type DataMap,
} from '@ticlo/core';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {registerUiCallback, UiEvent, unregisterUiCallback} from '../index.ts';

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function getHeaderTexts(container: HTMLElement): string[] {
  return [...container.querySelectorAll('thead th')]
    .filter(
      (th) =>
        !th.classList.contains('ant-table-selection-column') && !th.classList.contains('ant-table-row-expand-icon-cell')
    )
    .map((th) => th.textContent?.trim() ?? '');
}

function getBodyRows(container: HTMLElement): HTMLTableRowElement[] {
  return [...container.querySelectorAll<HTMLTableRowElement>('tbody tr.ant-table-row')];
}

function getRowCells(row: HTMLTableRowElement): string[] {
  return [...row.querySelectorAll('td')]
    .filter(
      (td) =>
        !td.classList.contains('ant-table-selection-column') && !td.classList.contains('ant-table-row-expand-icon-cell')
    )
    .map((td) => td.textContent?.trim() ?? '');
}

describe('ui:table and ui:table-column', () => {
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

  it('registers ui:table and ui:table-column metadata, ElementMap, and #addon wrapping', async () => {
    const tableReg = getRegistered('ui:table');
    expect(tableReg.desc?.tags).toContain('react-comp');
    expect(tableReg.desc?.childrenTags).toEqual(['ui-table-column']);
    expect(tableReg.desc?.configs).toContain('#order');
    expect(tableReg.factory?.getMeta(metaKey)).toBeTruthy();
    expect(getOutputDesc(tableReg.desc)).toBeNull();

    const colReg = getRegistered('ui:table-column');
    expect(colReg.desc?.tags).toEqual(['ui-table-column']);
    expect(colReg.factory?.getMeta(metaKey)).toBeUndefined();

    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      tbl: {
        ...getDefaultFuncData(tableReg.desc),
        '#addon': ['#-tip'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Table Tip'},
      },
    });
    const tbl = flow.getValue('tbl') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={tbl} />
      </ComponentContext.Provider>
    );

    const outer = elementMap.getElements(tbl)?.[0] as HTMLElement;
    expect(outer).toBeInstanceOf(HTMLElement);
    expect(outer.classList.contains('ant-table-wrapper')).toBe(true);
    expect(outer.querySelector('.ant-table')).toBeInstanceOf(HTMLElement);
    expect(getHeaderTexts(outer)).toEqual(['key', 'name', 'age', 'status']);
    expect(getBodyRows(outer)).toHaveLength(2);
    expect(getRowCells(getBodyRows(outer)[0])).toEqual(['1', 'Alice', '32', 'Active']);
    flow.destroy();
  });

  it('registers the real DOM wrapper in ElementMap for bare ui:table click hit-testing and stage contains', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      tbl: {
        '#is': 'ui:table',
        'pagination': false,
        'dataSource': [{key: '1', name: 'Alice'}],
      },
    });
    const tbl = flow.getValue('tbl') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={tbl} />
      </ComponentContext.Provider>
    );

    const el = elementMap.getElements(tbl)?.[0] as HTMLElement;
    expect(el).toBeInstanceOf(HTMLElement);
    expect(root.div.contains(el)).toBe(true);
    const cell = el.querySelector('td') as HTMLElement;
    expect(cell).toBeInstanceOf(HTMLElement);
    expect(elementMap.findElementFromParent(cell, root.div)).toBe(el);
    expect(elementMap.getBlock(el)).toBe(tbl);
    flow.destroy();
  });

  it('supports object arrays, matrix {columns, rows}, and legacy array rows automatically', async () => {
    const flow = new Flow();
    flow.load({
      tbl: {
        '#is': 'ui:table',
        '#optional': ['onChange', 'onSelectChange', 'onRowClick'],
        'rowKey': 'id',
        'pagination': false,
        'dataSource': {
          columns: [
            {name: 'id', type: 'number'},
            {name: 'title', title: 'Task Title', type: 'string'},
            {name: 'done', type: 'toggle'},
          ],
          rows: [
            [101, 'Write spec', true],
            [102, 'Run tests', false],
          ],
        },
      },
    });
    const tbl = flow.getValue('tbl') as Block;

    await root.waitRender(<TicloComp block={tbl} />);
    expect(getHeaderTexts(root.div)).toEqual(['id', 'Task Title', 'done']);
    const rows = getBodyRows(root.div);
    expect(rows).toHaveLength(2);
    expect(rows[0].dataset.rowKey).toBe('101');
    expect(rows[1].dataset.rowKey).toBe('102');
    expect(getRowCells(rows[0])).toEqual(['101', 'Write spec', 'true']);

    // Switch dynamically to object-array format.
    await act(async () => {
      tbl.setValue('dataSource', [{id: 'a1', title: 'Object Row', score: 99}]);
    });
    await root.waitRender();
    expect(getHeaderTexts(root.div)).toEqual(['id', 'title', 'score']);
    const objRows = getBodyRows(root.div);
    expect(objRows).toHaveLength(1);
    expect(objRows[0].dataset.rowKey).toBe('a1');
    expect(getRowCells(objRows[0])).toEqual(['a1', 'Object Row', '99']);

    // Switch dynamically to legacy array-of-arrays format.
    await act(async () => {
      tbl.setValue('rowKey', undefined);
      tbl.setValue('dataSource', [['x', 42]]);
    });
    await root.waitRender();
    expect(getHeaderTexts(root.div)).toEqual(['0', '1']);
    expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['x', '42']);
    flow.destroy();
  });

  it('handles id suppression, anonymous columns, columnMode, hidden, and visibleColumns', async () => {
    const flow = new Flow();
    flow.load({
      tbl: {
        '#is': 'ui:table',
        'pagination': false,
        'dataSource': [{key: '1', name: 'Alice', role: 'Admin', score: 90}],
        '#order': ['overrideRole', 'extraRole', 'anon1', 'anon2', 'hiddenScore'],
        // id === column -> suppresses default `role` column
        'overrideRole': {'#is': 'ui:table-column', 'id': 'role', 'column': 'role', 'title': 'Role Override'},
        // id !== column -> keeps default `name` AND shows this column
        'extraRole': {'#is': 'ui:table-column', 'id': 'name_copy', 'column': 'name', 'title': 'Name Copy'},
        // empty id -> never suppresses or conflicts even with multiple anonymous columns
        'anon1': {'#is': 'ui:table-column', 'column': 'score', 'title': 'Anon Score 1'},
        'anon2': {'#is': 'ui:table-column', 'column': 'score', 'title': 'Anon Score 2'},
        // id === column with hidden: true -> suppresses default `score` without showing it
        'hiddenScore': {'#is': 'ui:table-column', 'id': 'score', 'column': 'score', 'hidden': true},
      },
    });
    const tbl = flow.getValue('tbl') as Block;

    await root.waitRender(<TicloComp block={tbl} />);
    // Default columns remaining: key, name (role suppressed by overrideRole, score suppressed by hiddenScore)
    // Custom columns kept together in #order after defaults:
    expect(getHeaderTexts(root.div)).toEqual([
      'key',
      'name',
      'Role Override',
      'Name Copy',
      'Anon Score 1',
      'Anon Score 2',
    ]);
    expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['1', 'Alice', 'Admin', 'Alice', '90', '90']);

    // `columnMode: 'before'` puts all custom columns together before remaining defaults.
    await act(async () => {
      tbl.setValue('columnMode', 'before');
    });
    await root.waitRender();
    expect(getHeaderTexts(root.div)).toEqual([
      'Role Override',
      'Name Copy',
      'Anon Score 1',
      'Anon Score 2',
      'key',
      'name',
    ]);

    // `columnMode: 'replace'` omits default columns completely.
    await act(async () => {
      tbl.setValue('columnMode', 'replace');
    });
    await root.waitRender();
    expect(getHeaderTexts(root.div)).toEqual(['Role Override', 'Name Copy', 'Anon Score 1', 'Anon Score 2']);

    // `visibleColumns` picks and orders by ID from custom + default pool.
    await act(async () => {
      tbl.setValue('columnMode', 'after');
      tbl.setValue('visibleColumns', ['name_copy', 'key', 'role', 'unknown_col']);
    });
    await root.waitRender();
    expect(getHeaderTexts(root.div)).toEqual(['Name Copy', 'key', 'Role Override']);
    flow.destroy();
  });

  it('supports built-in cell renderers and passes undefined value when column is empty', async () => {
    const flow = new Flow();
    const dt = DateTime.fromISO('2026-03-15T10:30:00.000Z', {zone: 'utc'});
    flow.load({
      tbl: {
        '#is': 'ui:table',
        'pagination': false,
        'columnMode': 'replace',
        'dataSource': [
          {
            key: '1',
            amount: 1234.5,
            active: true,
            created: dt,
            tags: ['vip', 'beta'],
            site: 'https://example.com',
            avatar: 'https://example.com/a.png',
            pct: 75,
            hex: '#1677ff',
            meta: {a: 1},
          },
        ],
        '#order': [
          'colText',
          'colNum',
          'colBool',
          'colDate',
          'colTag',
          'colLink',
          'colImg',
          'colProg',
          'colColor',
          'colJson',
          'colEmpty',
        ],
        'colText': {'#is': 'ui:table-column', 'column': 'amount', 'title': 'Txt', 'renderType': 'text'},
        'colNum': {
          '#is': 'ui:table-column',
          'column': 'amount',
          'title': 'Num',
          'renderType': 'number',
          'renderOptions': {precision: 2, locale: 'en-US'},
        },
        'colBool': {
          '#is': 'ui:table-column',
          'column': 'active',
          'title': 'Bool',
          'renderType': 'boolean',
          'renderOptions': {trueLabel: 'Yes', falseLabel: 'No'},
        },
        'colDate': {
          '#is': 'ui:table-column',
          'column': 'created',
          'title': 'Date',
          'renderType': 'date',
          'renderOptions': {format: 'yyyy-MM-dd'},
        },
        'colTag': {
          '#is': 'ui:table-column',
          'column': 'tags',
          'title': 'Tags',
          'renderType': 'tag',
          'renderOptions': {colorMap: {vip: 'gold'}},
        },
        'colLink': {
          '#is': 'ui:table-column',
          'column': 'site',
          'title': 'Link',
          'renderType': 'link',
          'renderOptions': {text: 'Visit'},
        },
        'colImg': {
          '#is': 'ui:table-column',
          'column': 'avatar',
          'title': 'Img',
          'renderType': 'image',
          'renderOptions': {width: 24, preview: false},
        },
        'colProg': {'#is': 'ui:table-column', 'column': 'pct', 'title': 'Prog', 'renderType': 'progress'},
        'colColor': {'#is': 'ui:table-column', 'column': 'hex', 'title': 'Color', 'renderType': 'color'},
        'colJson': {'#is': 'ui:table-column', 'column': 'meta', 'title': 'JSON', 'renderType': 'json'},
        'colEmpty': {
          '#is': 'ui:table-column',
          'column': '',
          'title': 'EmptyCol',
          'renderType': 'text',
          'renderOptions': {emptyText: 'N/A'},
        },
      },
    });
    const tbl = flow.getValue('tbl') as Block;

    await root.waitRender(<TicloComp block={tbl} />);
    const cells = [...getBodyRows(root.div)[0].querySelectorAll('td')];
    expect(cells[0].textContent).toBe('1234.5');
    expect(cells[1].textContent).toBe('1,234.50');
    expect(cells[2].querySelector('.ant-tag')?.textContent).toBe('Yes');
    expect(cells[3].textContent).toBe('2026-03-15');
    expect([...cells[4].querySelectorAll('.ant-tag')].map((el) => el.textContent)).toEqual(['vip', 'beta']);
    expect(cells[5].querySelector('a')?.getAttribute('href')).toBe('https://example.com');
    expect(cells[5].querySelector('a')?.textContent).toBe('Visit');
    expect(cells[6].querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.png');
    expect(cells[7].querySelector('.ant-progress')).toBeInstanceOf(HTMLElement);
    expect(cells[8].textContent).toContain('#1677ff');
    expect(cells[9].querySelector('code')?.textContent).toContain('"a":1');
    expect(cells[10].textContent).toBe('N/A');
    flow.destroy();
  });

  it('supports sorting, filtering, pagination, selection, row events, and serializable outputs on matrix data', async () => {
    const flow = new Flow();
    flow.load({
      tbl: {
        '#is': 'ui:table',
        '#optional': ['onChange', 'onSelectChange', 'onRowClick'],
        'rowKey': 'id',
        'columnMode': 'replace',
        'selectionType': 'checkbox',
        'pageSize': 2,
        'dataSource': {
          columns: [
            {name: 'id', type: 'string'},
            {name: 'name', type: 'string'},
            {name: 'score', type: 'number'},
          ],
          rows: [
            ['r1', 'Charlie', 10],
            ['r2', 'Alice', 30],
            ['r3', 'Bob', 20],
          ],
        },
        '#order': ['idCol', 'nameCol', 'scoreCol'],
        'idCol': {'#is': 'ui:table-column', 'id': 'id', 'column': 'id', 'title': 'ID'},
        'nameCol': {'#is': 'ui:table-column', 'id': 'name', 'column': 'name', 'title': 'Name', 'sorter': 'string'},
        'scoreCol': {
          '#is': 'ui:table-column',
          'id': 'score',
          'column': 'score',
          'title': 'Score',
          'sorter': 'number',
        },
      },
    });
    const tbl = flow.getValue('tbl') as Block;

    await root.waitRender(<TicloComp block={tbl} />);
    // Page 1 shows 2 rows.
    expect(getBodyRows(root.div)).toHaveLength(2);
    expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['r1', 'Charlie', '10']);

    // Click Score header to sort ascending -> Bob(20) and Alice(30) vs Charlie(10), Bob(20).
    const headers = [...root.div.querySelectorAll<HTMLElement>('thead th.ant-table-column-has-sorters')];
    expect(headers).toHaveLength(2);
    await act(async () => {
      headers[1].click();
    });
    await root.waitRender();
    expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['r1', 'Charlie', '10']);
    expect(getRowCells(getBodyRows(root.div)[1])).toEqual(['r3', 'Bob', '20']);

    const changeEvent = tbl.getValue('onChange') as UiEvent;
    expect(changeEvent).toBeInstanceOf(UiEvent);
    expect(changeEvent.data.action).toBe('sort');
    expect(() => encode(changeEvent)).not.toThrow();
    expect(tbl.getValue('sorterOutput')).toEqual({columnKey: 'score', field: 2, order: 'ascend'});

    // Navigate to page 2.
    const page2Item = root.div.querySelector<HTMLElement>('.ant-pagination-item-2');
    await act(async () => {
      page2Item.click();
    });
    await root.waitRender();
    expect(getBodyRows(root.div)).toHaveLength(1);
    expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['r2', 'Alice', '30']);
    expect(tbl.getValue('page')).toBe(2);

    // Select row on page 2 and click row.
    const checkbox = getBodyRows(root.div)[0].querySelector<HTMLInputElement>('input[type="checkbox"]');
    await act(async () => {
      checkbox.click();
    });
    expect(tbl.getValue('selectedRowKeys')).toEqual(['r2']);
    expect(tbl.getValue('selectedRows')).toEqual([['r2', 'Alice', 30]]);
    const selEvent = tbl.getValue('onSelectChange') as UiEvent;
    expect(selEvent).toBeInstanceOf(UiEvent);
    expect(() => encode(selEvent)).not.toThrow();

    await act(async () => {
      getBodyRows(root.div)[0].click();
    });
    const rowClick = tbl.getValue('onRowClick') as UiEvent;
    expect(rowClick).toBeInstanceOf(UiEvent);
    expect(rowClick.data.rowKey).toBe('r2');
    expect(rowClick.data.row).toEqual(['r2', 'Alice', 30]);
    expect(() => encode(rowClick)).not.toThrow();

    // Verify rowAsObject: true projects row click / selection as objects for matrix rows.
    await act(async () => {
      tbl.setValue('rowAsObject', true);
    });
    await root.waitRender();
    await act(async () => {
      getBodyRows(root.div)[0].click();
    });
    expect((tbl.getValue('onRowClick') as UiEvent).data.row).toEqual({id: 'r2', name: 'Alice', score: 30});
    flow.destroy();
  });

  it('supports React worker cell renderers, rowAsObject overrides, per-cell isolation, and cleanup', async () => {
    let cellRenderCount = 0;
    const countType = 'test:table-cell-probe';
    class CellProbeFunction extends BaseFunction {
      run() {
        cellRenderCount++;
        const value = this._data.getValue('value');
        const col = this._data.getValue('column');
        const row = this._data.getValue('row') as Record<string, unknown> | unknown[] | undefined;
        const kind = Array.isArray(row) ? 'array' : row && typeof row === 'object' ? 'object' : typeof row;
        const rowName = row && !Array.isArray(row) && typeof row === 'object' ? String(row.name) : 'none';
        this._data.output(`R(${String(value)})|${String(col)}|${kind}|${rowName}`);
      }
    }
    globalFunctions.addFactory(CellProbeFunction, {
      id: countType,
      name: 'table-cell-probe',
      properties: [
        {name: 'value', type: 'any'},
        {name: 'column', type: 'string'},
        {name: 'row', type: 'any'},
        {name: '#output', type: 'string', readonly: true},
      ],
    });

    const flow = new Flow();
    try {
      // Worker that inspects #inputs (value, column, columnId, row, rowKey, rowIndex)
      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#inputs': {
            '#is': '',
            '#custom': [
              {name: 'value', type: 'any'},
              {name: 'column', type: 'string'},
              {name: 'columnId', type: 'string'},
              {name: 'row', type: 'any'},
              {name: 'rowKey', type: 'any'},
              {name: 'rowIndex', type: 'number'},
            ],
          },
          'probe': {
            '#is': countType,
            '~value': '##.#inputs.value',
            '~column': '##.#inputs.column',
            '~row': '##.#inputs.row',
          },
          '#main': {'#is': 'react:span', '~content': '##.probe.#output'},
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':cell-badge', name: 'cell-badge'},
        undefined,
        flow.getFuncModule()
      );

      // Expanded row worker
      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#inputs': {'#is': '', '#custom': [{name: 'row', type: 'any'}]},
          '#main': {'#is': 'react:div', 'class': 'exp-body', '~content': '##.#inputs.row.name'},
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':expand-row', name: 'expand-row'},
        undefined,
        flow.getFuncModule()
      );

      const cols = [
        {name: 'id', type: 'string'},
        {name: 'name', type: 'string'},
        {name: 'status', type: 'string'},
      ];
      const row2 = ['r2', 'Bob', 'warn'];
      const row3 = ['r3', 'Carol', 'err'];

      flow.load({
        tbl: {
          '#is': 'ui:table',
          'rowKey': 'id',
          'columnMode': 'replace',
          'pageSize': 2,
          'expandedRowWorker': ':expand-row',
          'dataSource': {
            columns: cols,
            rows: [['r1', 'Alice', 'ok'], row2, row3],
          },
          '#order': ['colDefaultArray', 'colAsObj'],
          // Default rowAsObject is false -> row is raw array
          'colDefaultArray': {
            '#is': 'ui:table-column',
            'id': 'status_arr',
            'column': 'status',
            'title': 'ArrWorker',
            'renderType': 'worker',
            'worker': ':cell-badge',
          },
          // Override rowAsObject: true -> row is converted object {id, name, status}
          'colAsObj': {
            '#is': 'ui:table-column',
            'id': 'status_obj',
            'column': 'status',
            'title': 'ObjWorker',
            'worker': ':cell-badge',
            'rowAsObject': true,
          },
        },
      });
      const tbl = flow.getValue('tbl') as Block;

      await root.waitRender(<TicloComp block={tbl} />);
      Root.run();
      await root.waitRender();

      await vi.waitFor(() => {
        const rows = getBodyRows(root.div);
        expect(rows).toHaveLength(2);
        expect(getRowCells(rows[0])[0]).toBe('R(ok)|status|array|none');
        expect(getRowCells(rows[0])[1]).toBe('R(ok)|status|object|Alice');
        expect(getRowCells(rows[1])[0]).toBe('R(warn)|status|array|none');
        expect(getRowCells(rows[1])[1]).toBe('R(warn)|status|object|Bob');
      });

      // Only 2 mounted rows -> each :cell-badge pool has 2 live workers (not 3), and :expand-row has 0 before expanding.
      const savedTbl = flow.save().tbl as Record<string, unknown>;
      const runtimeKeys = Object.keys(savedTbl).filter((k) => k.startsWith('#tableWorkers_'));
      expect(runtimeKeys).toHaveLength(0); // hidden output blocks are not saved

      const poolHosts = [...tbl._props.keys()].filter(
        (k) => k.startsWith('#tableWorkers_') && tbl.getValue(k) !== undefined
      );
      expect(poolHosts).toHaveLength(3);
      let cellPoolCount = 0;
      let expandPoolCount = 0;
      for (const hostKey of poolHosts) {
        const host = tbl.getValue(hostKey) as Block;
        const useSrc = host.queryValue('worker.use');
        const workersBlock = host.queryValue('worker.#workers') as Block;
        const activeWorkers = workersBlock
          ? [...workersBlock._props.keys()].filter((k) => !k.startsWith('#') && workersBlock.getValue(k) !== undefined)
          : [];
        if (useSrc === ':cell-badge') {
          cellPoolCount++;
          expect(activeWorkers).toHaveLength(2);
        } else if (useSrc === ':expand-row') {
          expandPoolCount++;
          expect(activeWorkers).toHaveLength(0);
        }
      }
      expect(cellPoolCount).toBe(2);
      expect(expandPoolCount).toBe(1);

      // Update only row 1's status while reusing row2/row3 references:
      // colDefaultArray (rowAsObject: false) keeps row2 unchanged (+1), colAsObj creates fresh row objects (+2) -> total +3 (< 4).
      const countBeforeUpdate = cellRenderCount;
      await act(async () => {
        tbl.setValue('dataSource', {
          columns: cols,
          rows: [['r1', 'Alice', 'done'], row2, row3],
        });
        Root.run();
      });
      await root.waitRender();
      await vi.waitFor(() => {
        expect(getRowCells(getBodyRows(root.div)[0])[0]).toBe('R(done)|status|array|none');
      });
      expect(cellRenderCount - countBeforeUpdate).toBe(3);

      // Expand row 1 (set rowAsObject: true so expandedRowWorker receives object row).
      await act(async () => {
        tbl.setValue('rowAsObject', true);
      });
      await root.waitRender();
      const expandBtn = getBodyRows(root.div)[0].querySelector<HTMLButtonElement>('.ant-table-row-expand-icon');
      await act(async () => {
        expandBtn.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => {
        expect(root.div.querySelector('.exp-body')?.textContent).toBe('Alice');
      });

      // tbl.rowAsObject is currently true, so colDefaultArray (unset) inherits true;
      // explicitly setting colDefaultArray.rowAsObject = false overrides tbl.rowAsObject = true.
      await act(async () => {
        (tbl.getValue('colDefaultArray') as Block).setValue('rowAsObject', false);
      });
      await root.waitRender();

      // Switch to page 2 -> unmounted page 1 workers are destroyed, only 1 active worker remains per column pool.
      const page2Btn = root.div.querySelector<HTMLElement>('.ant-pagination-item-2');
      await act(async () => {
        page2Btn.click();
      });
      Root.run();
      await root.waitRender();
      await vi.waitFor(() => {
        expect(getBodyRows(root.div)).toHaveLength(1);
        expect(getRowCells(getBodyRows(root.div)[0])[0]).toBe('R(err)|status|array|none');
        expect(getRowCells(getBodyRows(root.div)[0])[1]).toBe('R(err)|status|object|Carol');
      });
      for (const hostKey of poolHosts) {
        const host = tbl.getValue(hostKey) as Block;
        if (host.queryValue('worker.use') === ':cell-badge') {
          const workersBlock = host.queryValue('worker.#workers') as Block;
          const activeWorkers = [...workersBlock._props.keys()].filter(
            (k) => !k.startsWith('#') && workersBlock.getValue(k) !== undefined
          );
          expect(activeWorkers).toHaveLength(1);
        }
      }

      // Unmount cleans up all hidden worker runtime fields on tbl.
      await root.waitRender(<div />);
      const leftoverWorker = [...tbl._props.keys()].filter(
        (k) => k.startsWith('#tableWorkers_') && tbl.getValue(k) !== undefined
      );
      expect(leftoverWorker).toHaveLength(0);
    } finally {
      globalFunctions.delete(countType);
      flow.destroy();
    }
  });

  it('supports synchronous callbackRefs with unregister and tolerates missing IDs without mutating nativeProps', async () => {
    const cbId = 'test:table-custom-render';
    const nativeSummary = vi.fn(() => (
      <tr>
        <td>Summary</td>
      </tr>
    ));
    const nativePropsObj = {summary: nativeSummary};
    registerUiCallback(cbId, (val: unknown) => `CB:${String(val)}`);

    const flow = new Flow();
    try {
      flow.load({
        tbl: {
          '#is': 'ui:table',
          'pagination': false,
          'columnMode': 'replace',
          'dataSource': [{key: '1', name: 'Alice'}],
          'props': nativePropsObj,
          'callbackRefs': {'/unknownPath': 'missing:callback'},
          '#order': ['col'],
          'col': {
            '#is': 'ui:table-column',
            'id': 'name',
            'column': 'name',
            'title': 'Name',
            'callbackRefs': {'/render': cbId},
          },
        },
      });
      const tbl = flow.getValue('tbl') as Block;

      await root.waitRender(<TicloComp block={tbl} />);
      expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['CB:Alice']);
      expect(root.div.textContent).toContain('Summary');
      expect(Object.keys(nativePropsObj)).toEqual(['summary']);

      unregisterUiCallback(cbId);
      // Force column re-read after unregister -> falls back cleanly without throwing.
      await act(async () => {
        (tbl.getValue('col') as Block).setValue('title', 'Name2');
      });
      await root.waitRender();
      expect(getHeaderTexts(root.div)).toEqual(['Name2']);
      expect(getRowCells(getBodyRows(root.div)[0])).toEqual(['Alice']);
    } finally {
      unregisterUiCallback(cbId);
      flow.destroy();
    }
  });
});
