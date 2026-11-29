import React, {act} from 'react';
import {Flow, globalFunctions, type PropDesc} from '@ticlo/core';
import {TicloComp} from '../../comp/Component.tsx';
import {creatReactRoot, type ReactRoot} from '../../functions/__spec__/render.ts';
import '../../index.ts';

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

  it('updates output on change for input, textarea, and single/multiple select without leaking output to DOM', async function () {
    const flow = new Flow();

    const inputBlock = flow.createBlock('inp');
    inputBlock.setValue('#is', 'react:input');
    inputBlock.setValue('#optional', ['output', 'onChange']);
    inputBlock.setValue('defaultValue', 'init');

    const textareaBlock = flow.createBlock('txt');
    textareaBlock.setValue('#is', 'react:textarea');
    textareaBlock.setValue('#optional', ['output', 'onChange']);

    const selectBlock = flow.createBlock('sel');
    selectBlock.setValue('#is', 'react:select');
    selectBlock.setValue('#optional', ['output', 'onChange']);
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

    expect(inputEl.getAttribute('output')).toBeNull();
    expect(textareaEl.getAttribute('output')).toBeNull();
    expect(selectEl.getAttribute('output')).toBeNull();

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inputEl, 'hello');
      inputEl.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(inputBlock.getValue('output')).toBe('hello');
    expect((inputBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textareaEl, 'world');
      textareaEl.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(textareaBlock.getValue('output')).toBe('world');
    expect((textareaBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    await act(async () => {
      selectEl.value = 'b';
      selectEl.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(selectBlock.getValue('output')).toBe('b');
    expect((selectBlock.getValue('onChange') as {type?: string})?.type).toBe('change');

    selectBlock.setValue('multiple', true);
    await root.waitRender();
    await act(async () => {
      selectEl.options[0].selected = true;
      selectEl.options[1].selected = false;
      selectEl.options[2].selected = true;
      selectEl.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(selectBlock.getValue('output')).toEqual(['a', 'c']);
  });
});
