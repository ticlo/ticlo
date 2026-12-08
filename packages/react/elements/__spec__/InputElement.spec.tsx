import React, {act} from 'react';
import {vi} from 'vitest';
import {encode, Flow, getOutputDesc, globalFunctions, Root, type DataMap, type PropDesc} from '@ticlo/core';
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

  it('exposes shared options descriptor on react:select and renders string, array, table, and JSX options', async function () {
    const desc = globalFunctions.getDesc('react:select');
    const optionsProp = desc?.properties?.find((prop) => prop.name === 'options') as PropDesc | undefined;
    expect(optionsProp?.type).toBe('any');
    expect(optionsProp?.types).toEqual(['string', 'array', 'table']);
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

    selectBlock.setValue('options', ['Apple', 2]);
    await root.waitRender();
    select = root.div.firstElementChild as HTMLSelectElement;
    expect(Array.from(select.options, (opt) => [opt.value, opt.text])).toEqual([
      ['Apple', 'Apple'],
      ['2', '2'],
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

  it('publishes edits on value for input, textarea, and single/multiple select', async function () {
    expect(globalFunctions.getDesc('react:input').properties?.some((p) => p.name === 'defaultValue')).toBe(false);
    expect(globalFunctions.getDesc('react:input').optional?.defaultChecked).toBeUndefined();
    for (const id of ['react:input', 'react:textarea', 'react:select']) {
      expect(getOutputDesc(globalFunctions.getDesc(id)), id).toBeNull();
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
    const saved = flow.save();

    await root.waitRender(
      <div>
        <TicloComp block={inputBlock} />
        <TicloComp block={inputBlock} />
        <TicloComp block={textareaBlock} />
        <TicloComp block={selectBlock} />
      </div>
    );

    const inputEl = root.div.querySelector('input');
    const textareaEl = root.div.querySelector('textarea');
    const selectEl = root.div.querySelector('select');

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inputEl, 'hello');
      inputEl.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(inputBlock.getValue('value')).toBe('hello');
    expect(root.div.querySelectorAll('input')[1].value).toBe('hello');
    expect((inputBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textareaEl, 'world');
      textareaEl.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(textareaBlock.getValue('value')).toBe('world');
    expect((textareaBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    await act(async () => {
      selectEl.value = 'b';
      selectEl.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(selectBlock.getValue('value')).toBe('b');
    expect((selectBlock.getValue('onChange') as {type?: string})?.type).toBe('change');
    expect(flow.save()).toEqual(saved);

    selectBlock.setValue('multiple', true);
    await root.waitRender();
    await act(async () => {
      selectEl.options[0].selected = true;
      selectEl.options[1].selected = false;
      selectEl.options[2].selected = true;
      selectEl.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(selectBlock.getValue('value')).toEqual(['a', 'c']);
    expect(JSON.parse(encode(selectBlock.getValue('onChange'))).data.value).toEqual(['a', 'c']);
    expect(flow.save().sel).not.toHaveProperty('value');
  });

  it('distinguishes bound and unbound inputs, checkboxes, file inputs, and #inputs forwarding', async function () {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const flow = new Flow();
      const src = flow.createBlock('src');
      src.setValue('text', 'bound-a');
      src.setValue('flag', true);

      const textInput = flow.createBlock('txt');
      textInput.setValue('#is', 'react:input');
      textInput.setValue('#optional', ['onChange']);
      textInput.setValue('value', 'init');

      const checkboxInput = flow.createBlock('cb');
      checkboxInput.setValue('#is', 'react:input');
      checkboxInput.setValue('type', 'checkbox');
      checkboxInput.setValue('#optional', ['checked', 'onChange']);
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
      expect(textInput.getValue('value')).toBe('init');
      expect(cbEl.checked).toBe(true);
      expect(checkboxInput.getValue('checked')).toBe(true);
      expect(boundWorkerEl.value).toBe('bound-a');

      // Edits publish runtime values while preserving the saved inputs.
      await act(async () => {
        setInputDOMValue(textEl, 'typed');
        cbEl.click();
      });
      expect(textEl.value).toBe('typed');
      expect(textInput.getValue('value')).toBe('typed');
      expect(flow.save().txt).toMatchObject({value: 'init'});
      expect(cbEl.checked).toBe(false);
      expect(checkboxInput.getValue('checked')).toBe(false);

      // Re-setting an unbound control prop through another value and back must override stale local state.
      checkboxInput.setValue('checked', false);
      await root.waitRender();
      expect(cbEl.checked).toBe(false);
      checkboxInput.setValue('checked', true);
      await root.waitRender();
      expect(cbEl.checked).toBe(true);
      expect(checkboxInput.getValue('checked')).toBe(true);

      textInput.setValue('value', 'external');
      await root.waitRender();
      expect(textEl.value).toBe('external');
      expect(textInput.getValue('value')).toBe('external');

      textInput.setValue('value', 'init');
      await root.waitRender();
      expect(textEl.value).toBe('init');
      expect(textInput.getValue('value')).toBe('init');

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
      expect(JSON.parse(encode(textInput.getValue('onChange'))).data.value).toBe('rejected');
      expect(cbEl.checked).toBe(true);
      expect(checkboxInput.getValue('onChange')).toMatchObject({data: {checked: false}});
      expect(JSON.parse(encode(checkboxInput.getValue('onChange'))).data.checked).toBe(false);
      expect(flow.save().txt).toMatchObject({'~value': '##.src.text'});
      expect(boundWorkerEl.value).toBe('bound-a');

      src.setValue('text', 'bound-b');
      src.setValue('flag', false);
      await root.waitRender();
      expect(textEl.value).toBe('bound-b');
      expect(cbEl.checked).toBe(false);
      expect(boundWorkerEl.value).toBe('bound-b');

      // Detaching binding allows runtime edits without React controlled/uncontrolled warnings.
      textInput.setValue('value', 'detached');
      await root.waitRender();
      expect(textEl.value).toBe('detached');
      await act(async () => {
        setInputDOMValue(textEl, 'free-again');
      });
      expect(textEl.value).toBe('free-again');
      // A nested block in a property is saved flow structure.
      const child = textInput.createBlock('value');
      child.setValue('#is', '');
      await root.waitRender();
      await act(async () => setInputDOMValue(textEl, 'keep-child'));
      expect(textInput.getValue('value')).toBe(child);
      expect(flow.save().txt).toMatchObject({value: {'#is': ''}});

      const warningMessages = errorSpy.mock.calls.map((args) => args.join(' '));
      expect(
        warningMessages.some((msg) => msg.includes('changing an uncontrolled') || msg.includes('changing a controlled'))
      ).toBe(false);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
