import React, {act} from 'react';
import {vi} from 'vitest';
import {Flow, getOutputDesc, globalFunctions, Root, type DataMap, type PropDesc} from '@ticlo/core';
import {TicloComp} from '../../comp/Component.tsx';
import {creatReactRoot, type ReactRoot} from '../../functions/__spec__/render.ts';
import '../../index.ts';

function setInputDOMValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', {bubbles: true}));
}

function makeWorkerInputData(): DataMap {
  return {
    '#is': 'worker',
    '#use': {
      '#is': {
        '#is': '',
        '#inputs': {'#is': '', '#custom': [{name: 'value', type: 'string'}]},
        '#main': {
          '#is': 'react:input',
          '~value': '##.#inputs.value',
        },
        '#outputs': {
          '#is': '',
          '~#return': '##.#main',
        },
      },
    },
  };
}

describe('react input and select elements', function () {
  let root: ReactRoot;
  let previousActEnv: boolean | undefined;

  beforeEach(function () {
    const env = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};
    previousActEnv = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = true;
    root = creatReactRoot();
  });

  afterEach(function () {
    act(() => root.remove());
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = previousActEnv;
  });

  it('exposes shared options descriptor on react:select and renders string, table, and JSX options', async function () {
    const desc = globalFunctions.getDesc('react:select');
    const optionsProp = desc?.properties?.find((prop) => prop.name === 'options') as PropDesc | undefined;
    expect(optionsProp?.type).toBe('any');
    expect(optionsProp?.types).toEqual(['string', 'table']);
    expect(optionsProp?.rowType).toBe('object');
    expect(optionsProp?.columns?.map((column) => column.key)).toEqual(['value', 'label', 'disabled']);

    const flow = new Flow();
    const selectBlock = flow.createBlock('sel');
    selectBlock.setValue('#is', 'react:select');
    selectBlock.setValue('options', 'Apple, Banana, , Cherry');

    await root.waitRender(<TicloComp block={selectBlock} />);
    let select = root.div.firstElementChild as HTMLSelectElement;
    expect(select).toBeInstanceOf(HTMLSelectElement);
    expect(Array.from(select.options, (opt) => [opt.value, opt.text])).toEqual([
      ['Apple', 'Apple'],
      ['Banana', 'Banana'],
      ['Cherry', 'Cherry'],
    ]);

    selectBlock.setValue('options', [
      {value: 'a', label: 'Alpha'},
      {value: 2, label: 'Two', disabled: true},
    ]);
    selectBlock.updateValue('content', <option value="extra">Extra</option>);
    await root.waitRender();

    select = root.div.firstElementChild as HTMLSelectElement;
    expect(Array.from(select.options, (opt) => ({value: opt.value, text: opt.text, disabled: opt.disabled}))).toEqual([
      {value: 'a', text: 'Alpha', disabled: false},
      {value: '2', text: 'Two', disabled: true},
      {value: 'extra', text: 'Extra', disabled: false},
    ]);
  });

  it('updates #output on change for input, textarea, and single/multiple select without leaking #output to DOM', async function () {
    expect(globalFunctions.getDesc('react:input').properties?.some((p) => p.name === 'defaultValue')).toBe(false);
    expect(globalFunctions.getDesc('react:input').optional?.defaultChecked).toBeUndefined();
    for (const id of ['react:input', 'react:textarea', 'react:select']) {
      expect(getOutputDesc(globalFunctions.getDesc(id))?.name, id).toBe('#output');
    }

    const flow = new Flow();

    const inputBlock = flow.createBlock('inp');
    inputBlock.setValue('#is', 'react:input');
    inputBlock.setValue('#optional', ['onChange']);
    inputBlock.setValue('value', 'init');

    const textareaBlock = flow.createBlock('txt');
    textareaBlock.setValue('#is', 'react:textarea');
    textareaBlock.setValue('#optional', ['onChange']);

    const selectBlock = flow.createBlock('sel');
    selectBlock.setValue('#is', 'react:select');
    selectBlock.setValue('#optional', ['onChange']);
    selectBlock.setValue('options', 'a, b, c');

    await root.waitRender(
      <div>
        <TicloComp block={inputBlock} />
        <TicloComp block={textareaBlock} />
        <TicloComp block={selectBlock} />
      </div>
    );

    const inputEl = root.div.querySelector('input');
    const textareaEl = root.div.querySelector('textarea');
    const selectEl = root.div.querySelector('select');

    expect(inputEl.getAttribute('#output')).toBeNull();
    expect(textareaEl.getAttribute('#output')).toBeNull();
    expect(selectEl.getAttribute('#output')).toBeNull();

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inputEl, 'hello');
      inputEl.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(inputBlock.getValue('#output')).toBe('hello');
    expect((inputBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textareaEl, 'world');
      textareaEl.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(textareaBlock.getValue('#output')).toBe('world');
    expect((textareaBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    await act(async () => {
      selectEl.value = 'b';
      selectEl.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(selectBlock.getValue('#output')).toBe('b');
    expect((selectBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    selectBlock.setValue('multiple', true);
    await root.waitRender();
    await act(async () => {
      selectEl.options[0].selected = true;
      selectEl.options[1].selected = false;
      selectEl.options[2].selected = true;
      selectEl.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(selectBlock.getValue('#output')).toEqual(['a', 'c']);
  });

  it('distinguishes bound (controlled) vs unbound (local-sync) inputs, checkboxes, file inputs, and #inputs forwarding', async function () {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const flow = new Flow();
      const src = flow.createBlock('src');
      src.setValue('text', 'bound-a');
      src.setValue('flag', true);

      const textInput = flow.createBlock('txt');
      textInput.setValue('#is', 'react:input');
      textInput.setValue('value', 'init');

      const checkboxInput = flow.createBlock('cb');
      checkboxInput.setValue('#is', 'react:input');
      checkboxInput.setValue('type', 'checkbox');
      checkboxInput.setValue('checked', true);

      const fileInput = flow.createBlock('file');
      fileInput.setValue('#is', 'react:input');
      fileInput.setValue('type', 'file');
      fileInput.setValue('value', 'ignored.txt');

      const boundWorker = flow.createBlock('wBound');
      boundWorker._load(makeWorkerInputData());
      boundWorker.setBinding('value', '##.src.text');

      await root.waitRender(
        <div>
          <TicloComp block={textInput} />
          <TicloComp block={checkboxInput} />
          <TicloComp block={fileInput} />
          <TicloComp block={boundWorker} />
        </div>
      );
      await act(async () => {
        Root.run();
      });

      const [textEl, cbEl, fileEl, boundWorkerEl] = Array.from(
        root.div.querySelectorAll('input')
      ) as HTMLInputElement[];

      expect(fileEl.getAttribute('value')).toBeNull();
      expect(textEl.value).toBe('init');
      expect(textInput.getValue('#output')).toBe('init');
      expect(cbEl.checked).toBe(true);
      expect(checkboxInput.getValue('#output')).toBe(true);
      expect(boundWorkerEl.value).toBe('bound-a');

      // Unbound input edits locally, writes output, preserves static value, and syncs external changes.
      await act(async () => {
        setInputDOMValue(textEl, 'typed');
        cbEl.click();
      });
      expect(textEl.value).toBe('typed');
      expect(textInput.getValue('#output')).toBe('typed');
      expect(textInput.getValue('value')).toBe('init');
      expect(cbEl.checked).toBe(false);
      expect(checkboxInput.getValue('#output')).toBe(false);

      // Re-setting an unbound control prop through another value and back must override stale local state.
      checkboxInput.setValue('checked', false);
      await root.waitRender();
      expect(cbEl.checked).toBe(false);
      checkboxInput.setValue('checked', true);
      await root.waitRender();
      expect(cbEl.checked).toBe(true);
      expect(checkboxInput.getValue('#output')).toBe(true);

      textInput.setValue('value', 'external');
      await root.waitRender();
      expect(textEl.value).toBe('external');
      expect(textInput.getValue('#output')).toBe('external');

      textInput.setValue('value', 'init');
      await root.waitRender();
      expect(textEl.value).toBe('init');
      expect(textInput.getValue('#output')).toBe('init');

      // Dynamic binding attach enters controlled mode; bound worker is also controlled by its ~#inputs source.
      textInput.setBinding('value', '##.src.text');
      checkboxInput.setBinding('checked', '##.src.flag');
      await root.waitRender();
      expect(textEl.value).toBe('bound-a');
      expect(cbEl.checked).toBe(true);

      await act(async () => {
        setInputDOMValue(textEl, 'rejected');
        cbEl.click();
        setInputDOMValue(boundWorkerEl, 'rejected-worker');
      });
      expect(textEl.value).toBe('bound-a');
      expect(cbEl.checked).toBe(true);
      expect(boundWorkerEl.value).toBe('bound-a');

      src.setValue('text', 'bound-b');
      src.setValue('flag', false);
      await root.waitRender();
      expect(textEl.value).toBe('bound-b');
      expect(cbEl.checked).toBe(false);
      expect(boundWorkerEl.value).toBe('bound-b');

      // Detaching binding returns to local-sync without React controlled/uncontrolled warnings.
      textInput.setValue('value', 'detached');
      await root.waitRender();
      expect(textEl.value).toBe('detached');
      await act(async () => {
        setInputDOMValue(textEl, 'free-again');
      });
      expect(textEl.value).toBe('free-again');

      const warningMessages = errorSpy.mock.calls.map((args) => args.join(' '));
      expect(
        warningMessages.some((msg) => msg.includes('changing an uncontrolled') || msg.includes('changing a controlled'))
      ).toBe(false);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
