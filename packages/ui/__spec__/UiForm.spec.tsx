import React, {act} from 'react';
import {vi} from 'vitest';
import {Block, encode, Event, Flow, getDefaultFuncData, getOutputDesc, globalFunctions} from '@ticlo/core';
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

function getFirstEl(elementMap: ElementMap, block: Block): HTMLElement {
  const els = elementMap.getElements(block);
  const el = els?.[0];
  expect(el).toBeInstanceOf(HTMLElement);
  return el as HTMLElement;
}

function findInputEl(el: HTMLElement): HTMLInputElement {
  const input = el instanceof HTMLInputElement ? el : el.querySelector('input');
  expect(input).toBeInstanceOf(HTMLInputElement);
  return input as HTMLInputElement;
}

function getListPoolWorkers(listBlock: Block): Block | undefined {
  const poolKeys = [...listBlock._props.keys()].filter(
    (k) => k.startsWith('#formListWorkers_') && listBlock.getValue(k) !== undefined
  );
  if (!poolKeys.length) return undefined;
  return (listBlock.getValue(poolKeys[0]) as Block).queryValue('worker.#workers') as Block;
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new window.Event('input', {bubbles: true}));
}

async function flushUi(ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function waitUntil(fn: () => boolean, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fn()) return;
    await flushUi(15);
  }
  expect(fn()).toBe(true);
}

describe('ui:form', () => {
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

  it('registers ui:form, ui:form-item, and ui:form-list metadata, ElementMap ownership, and #addon wrapping', async () => {
    const formReg = getRegistered('ui:form');
    const itemReg = getRegistered('ui:form-item');
    const listReg = getRegistered('ui:form-list');

    expect(formReg.desc?.tags).toContain('react-comp');
    expect(formReg.desc?.configs).toContain('#order');
    expect(formReg.factory?.getMeta(metaKey)).toBeTruthy();
    expect(getOutputDesc(formReg.desc)).toBeNull();

    expect(itemReg.desc?.tags).toContain('react-comp');
    expect(itemReg.desc?.configs).toContain('#order');
    expect(itemReg.factory?.getMeta(metaKey)).toBeTruthy();

    expect(listReg.desc?.tags).toContain('react-comp');
    expect(listReg.desc?.configs).not.toContain('#order');
    expect(listReg.factory?.getMeta(metaKey)).toBeTruthy();

    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      form: {
        ...getDefaultFuncData(formReg.desc),
        '#addon': ['#-tip'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Form Tip'},
        '#order': ['item', 'list'],
        'initialValues': {username: 'wrappedUser'},
        'item': {
          ...getDefaultFuncData(itemReg.desc),
          '#order': ['inp'],
          'name': 'username',
          'label': 'User',
          'inp': {
            '#is': 'ui:input',
            '#addon': ['#-tip'],
            '#-tip': {'#is': 'ui:tooltip', 'title': 'Input Tip'},
          },
        },
        'list': {
          ...getDefaultFuncData(listReg.desc),
          name: 'items',
        },
      },
    });
    const formBlock = flow.getValue('form') as Block;
    const itemBlock = flow.queryValue('form.item') as Block;
    const inpBlock = flow.queryValue('form.item.inp') as Block;
    const listBlock = flow.queryValue('form.list') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={formBlock} />
      </ComponentContext.Provider>
    );

    const formOuter = getFirstEl(elementMap, formBlock);
    const itemOuter = getFirstEl(elementMap, itemBlock);
    const inpOuter = getFirstEl(elementMap, inpBlock);
    const listOuter = getFirstEl(elementMap, listBlock);

    expect(document.contains(formOuter)).toBe(true);
    expect(document.contains(itemOuter)).toBe(true);
    expect(document.contains(inpOuter)).toBe(true);
    expect(document.contains(listOuter)).toBe(true);

    expect(formOuter.matches('form.ant-form') || Boolean(formOuter.querySelector('form.ant-form'))).toBe(true);
    const inputEl = findInputEl(inpOuter);
    expect(inputEl.value).toBe('wrappedUser');
    expect(elementMap.findElementFromParent(inputEl, root.div)).toBe(inpOuter);
    expect(elementMap.findElementFromParent(itemOuter, root.div)).toBe(itemOuter);
    expect(elementMap.findElementFromParent(formOuter, root.div)).toBe(formOuter);
    expect(elementMap.getBlock(inpOuter)).toBe(inpBlock);
    expect(elementMap.getBlock(itemOuter)).toBe(itemBlock);
    expect(elementMap.getBlock(formOuter)).toBe(formBlock);
    expect(elementMap.getBlock(listOuter)).toBe(listBlock);

    flow.destroy();
  });

  it('validates on submit, emits serializable UiEvent for onFinishFailed/onFinish, and respects strict #optional', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      form: {
        '#is': 'ui:form',
        '#optional': ['values', 'submittedValues', 'errors', 'onFinish', 'onFinishFailed'],
        '#order': ['nameItem', 'submitBtn'],
        'nameItem': {
          '#is': 'ui:form-item',
          '#order': ['nameInput'],
          'name': 'username',
          'label': 'Username',
          'rules': [{required: true, message: 'Username required'}],
          'nameInput': {'#is': 'ui:input'},
        },
        'submitBtn': {
          '#is': 'ui:button',
          '#optional': ['htmlType'],
          'htmlType': 'submit',
          'content': 'Submit',
        },
      },
      unoptedForm: {
        '#is': 'ui:form',
        '#order': ['fieldItem'],
        'fieldItem': {
          '#is': 'ui:form-item',
          '#order': ['fieldInput'],
          'name': 'nick',
          'initialValue': 'initialNick',
          'fieldInput': {'#is': 'ui:input'},
        },
      },
    });
    const formBlock = flow.getValue('form') as Block;
    const unoptedFormBlock = flow.getValue('unoptedForm') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div>
          <TicloComp block={formBlock} />
          <TicloComp block={unoptedFormBlock} />
        </div>
      </ComponentContext.Provider>
    );
    await flushUi();

    expect(unoptedFormBlock.getValue('values')).toBeUndefined();
    expect(unoptedFormBlock.getValue('submittedValues')).toBeUndefined();
    expect(unoptedFormBlock.getValue('errors')).toBeUndefined();

    const submitBtn = getFirstEl(elementMap, flow.queryValue('form.submitBtn') as Block) as HTMLButtonElement;
    await act(async () => {
      submitBtn.click();
    });

    await waitUntil(() => Boolean(formBlock.getValue('onFinishFailed') instanceof UiEvent));
    const failedEv = formBlock.getValue('onFinishFailed') as UiEvent;
    expect(failedEv).toBeInstanceOf(UiEvent);
    expect(failedEv.data.errorFields).toHaveLength(1);
    expect((failedEv.data.errorFields as {errors: string[]}[])[0].errors).toContain('Username required');
    expect(JSON.parse(encode(failedEv)).data.values).toEqual({});
    expect(formBlock.getValue('errors')).toEqual([
      expect.objectContaining({name: ['username'], errors: ['Username required']}),
    ]);

    const nameInput = findInputEl(getFirstEl(elementMap, flow.queryValue('form.nameItem.nameInput') as Block));
    await act(async () => {
      setInputValue(nameInput, 'alice');
    });
    await flushUi();

    await act(async () => {
      submitBtn.click();
    });
    await waitUntil(() => Boolean(formBlock.getValue('onFinish') instanceof UiEvent));

    const finishEv = formBlock.getValue('onFinish') as UiEvent;
    expect(finishEv).toBeInstanceOf(UiEvent);
    expect(finishEv.data.values).toEqual({username: 'alice'});
    expect(JSON.parse(encode(finishEv)).data).toEqual({values: {username: 'alice'}});
    expect(formBlock.getValue('submittedValues')).toEqual({username: 'alice'});
    expect(formBlock.getValue('values')).toEqual({username: 'alice'});
    expect(formBlock.getValue('errors')).toEqual([]);

    flow.destroy();
  });

  it('supports initialValues, setValues, reset, validate, and submit triggers across Data Entry controls', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      form: {
        '#is': 'ui:form',
        '#optional': [
          'values',
          'submittedValues',
          'errors',
          'onFinish',
          'onValuesChange',
          'setValues',
          'reset',
          'validate',
          'submit',
        ],
        '#order': [
          'userItem',
          'roleItem',
          'activeItem',
          'agreeItem',
          'tagsItem',
          'modeItem',
          'ageItem',
          'dateItem',
          'scoreItem',
          'ratingItem',
        ],
        'initialValues': {
          user: 'bob',
          role: 'editor',
          active: true,
          agree: false,
          tags: ['a'],
          mode: 'fast',
          age: 30,
          dob: '2026-05-01',
          score: 40,
          rating: 4,
        },
        'userItem': {'#is': 'ui:form-item', 'name': 'user', '#order': ['c'], 'c': {'#is': 'ui:input'}},
        'roleItem': {
          '#is': 'ui:form-item',
          'name': 'role',
          '#order': ['c'],
          'c': {
            '#is': 'ui:select',
            'options': [
              {label: 'Admin', value: 'admin'},
              {label: 'Editor', value: 'editor'},
            ],
          },
        },
        'activeItem': {'#is': 'ui:form-item', 'name': 'active', '#order': ['c'], 'c': {'#is': 'ui:switch'}},
        'agreeItem': {
          '#is': 'ui:form-item',
          'name': 'agree',
          '#order': ['c'],
          'c': {'#is': 'ui:checkbox', 'children': 'Agree'},
        },
        'tagsItem': {
          '#is': 'ui:form-item',
          'name': 'tags',
          '#order': ['c'],
          'c': {
            '#is': 'ui:checkbox-group',
            'options': [
              {label: 'A', value: 'a'},
              {label: 'B', value: 'b'},
            ],
          },
        },
        'modeItem': {
          '#is': 'ui:form-item',
          'name': 'mode',
          '#order': ['c'],
          'c': {
            '#is': 'ui:radio-group',
            'options': [
              {label: 'Fast', value: 'fast'},
              {label: 'Safe', value: 'safe'},
            ],
          },
        },
        'ageItem': {'#is': 'ui:form-item', 'name': 'age', '#order': ['c'], 'c': {'#is': 'ui:input-number'}},
        'dateItem': {'#is': 'ui:form-item', 'name': 'dob', '#order': ['c'], 'c': {'#is': 'ui:date-picker'}},
        'scoreItem': {'#is': 'ui:form-item', 'name': 'score', '#order': ['c'], 'c': {'#is': 'ui:slider'}},
        'ratingItem': {'#is': 'ui:form-item', 'name': 'rating', '#order': ['c'], 'c': {'#is': 'ui:rate'}},
      },
    });
    const formBlock = flow.getValue('form') as Block;
    const userInputBlock = flow.queryValue('form.userItem.c') as Block;
    const switchBlock = flow.queryValue('form.activeItem.c') as Block;
    const dateBlock = flow.queryValue('form.dateItem.c') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={formBlock} />
      </ComponentContext.Provider>
    );
    await flushUi();

    const userInput = findInputEl(getFirstEl(elementMap, userInputBlock));
    expect(userInput.value).toBe('bob');
    const dateInput = findInputEl(getFirstEl(elementMap, dateBlock));
    expect(dateInput.value).toBe('2026-05-01');
    const switchBtn = getFirstEl(elementMap, switchBlock) as HTMLButtonElement;
    expect(switchBtn.getAttribute('aria-checked')).toBe('true');

    // Programmatic setValues updates UI and form values
    await act(async () => {
      formBlock.setValue('setValues', {user: 'carol', age: 42});
    });
    await flushUi();
    expect(userInput.value).toBe('carol');
    expect(formBlock.getValue('values')).toMatchObject({user: 'carol', age: 42, role: 'editor'});

    // Programmatic submit emits onFinish and submittedValues
    await act(async () => {
      formBlock.setValue('submit', new Event('click'));
    });
    await waitUntil(() => Boolean(formBlock.getValue('onFinish') instanceof UiEvent));
    expect(formBlock.getValue('submittedValues')).toMatchObject({user: 'carol', age: 42});

    // Programmatic validate runs validation cleanly
    await act(async () => {
      formBlock.setValue('validate', new Event('click'));
    });
    await flushUi();
    expect(formBlock.getValue('errors')).toEqual([]);

    // Programmatic reset restores initialValues (rc-form bumps resetCount key, remounting field inputs)
    await act(async () => {
      formBlock.setValue('reset', new Event('click'));
    });
    await flushUi();
    expect(findInputEl(getFirstEl(elementMap, userInputBlock)).value).toBe('bob');
    expect(formBlock.getValue('values')).toMatchObject({user: 'bob', age: 30});

    flow.destroy();
  });

  it('reconciles unbound vs ~value-bound controls, isolates CheckboxGroup/RadioGroup children, and preserves synchronous UiInput cursor', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      extSource: 'external-start',
      form: {
        '#is': 'ui:form',
        '#optional': ['values'],
        '#order': ['unboundItem', 'boundItem', 'groupItem', 'radioGroupItem'],
        'initialValues': {unbound: 'initUnbound', bound: 'formInit'},
        'unboundItem': {
          '#is': 'ui:form-item',
          '#order': ['inp'],
          'name': 'unbound',
          'inp': {'#is': 'ui:input'},
        },
        'boundItem': {
          '#is': 'ui:form-item',
          '#order': ['inp'],
          'name': 'bound',
          'inp': {'#is': 'ui:input', '~value': '##.##.##.extSource'},
        },
        'groupItem': {
          '#is': 'ui:form-item',
          '#order': ['grp'],
          'name': 'checks',
          'grp': {
            '#is': 'ui:checkbox-group',
            '#order': ['c1'],
            'c1': {'#is': 'ui:checkbox', 'value': 'opt1', 'children': 'Opt 1'},
          },
        },
        'radioGroupItem': {
          '#is': 'ui:form-item',
          '#order': ['rgrp'],
          'name': 'choice',
          'rgrp': {
            '#is': 'ui:radio-group',
            '#order': ['r1'],
            'r1': {'#is': 'ui:radio', 'value': 'r1val', 'children': 'R1'},
          },
        },
      },
    });
    const formBlock = flow.getValue('form') as Block;
    const unboundInputBlock = flow.queryValue('form.unboundItem.inp') as Block;
    const boundInputBlock = flow.queryValue('form.boundItem.inp') as Block;
    const innerCheckboxBlock = flow.queryValue('form.groupItem.grp.c1') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={formBlock} />
      </ComponentContext.Provider>
    );
    await flushUi();

    const unboundInput = findInputEl(getFirstEl(elementMap, unboundInputBlock));
    const boundInput = findInputEl(getFirstEl(elementMap, boundInputBlock));
    const innerCheckbox = getFirstEl(elementMap, innerCheckboxBlock).querySelector(
      'input[type="checkbox"]'
    ) as HTMLInputElement;

    // Unbound input displays form initialValue & mirrors back to Block
    expect(unboundInput.value).toBe('initUnbound');
    expect(unboundInputBlock.getValue('value')).toBe('initUnbound');

    // Bound input pushes external binding into Form store
    expect(boundInput.value).toBe('external-start');
    expect((formBlock.getValue('values') as Record<string, unknown>).bound).toBe('external-start');

    // Update external binding -> syncs into Form store
    await act(async () => {
      flow.setValue('extSource', 'external-updated');
    });
    await flushUi();
    expect(boundInput.value).toBe('external-updated');
    expect((formBlock.getValue('values') as Record<string, unknown>).bound).toBe('external-updated');

    // Clicking Checkbox inside CheckboxGroup updates group array without polluting inner checkbox's value with array
    await act(async () => {
      innerCheckbox.click();
    });
    await flushUi();
    expect((formBlock.getValue('values') as Record<string, unknown>).checks).toEqual(['opt1']);

    // Typing mid-string in unbound input updates synchronously and keeps selectionRange intact
    unboundInput.focus();
    unboundInput.setSelectionRange(4, 4);
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(unboundInput, 'initXUnbound');
      unboundInput.setSelectionRange(5, 5);
      unboundInput.dispatchEvent(new window.Event('input', {bubbles: true}));
    });
    expect(unboundInput.value).toBe('initXUnbound');
    expect(unboundInput.selectionStart).toBe(5);
    expect(unboundInput.selectionEnd).toBe(5);

    flow.destroy();
  });

  it('supports validateTrigger onBlur via FormFieldBridge and custom callbackRefs validators with cleanup', async () => {
    const validatorId = 'test:form-bio-validator';
    const validator = vi.fn(async (_rule: unknown, value: unknown) => {
      if (typeof value === 'string' && value.includes('bad')) {
        throw new Error('Blocked keyword');
      }
    });
    registerUiCallback(validatorId, validator);

    const flow = new Flow();
    const elementMap = new ElementMap();
    try {
      flow.load({
        form: {
          '#is': 'ui:form',
          '#optional': ['errors'],
          '#order': ['item'],
          'item': {
            '#is': 'ui:form-item',
            '#optional': ['validateTrigger', 'callbackRefs'],
            '#order': ['inp'],
            'name': 'bio',
            'validateTrigger': 'onBlur',
            'rules': [{message: 'Custom fail'}],
            'callbackRefs': {'/rules/0/validator': validatorId},
            'inp': {'#is': 'ui:input'},
          },
        },
      });
      const formBlock = flow.getValue('form') as Block;
      const inpBlock = flow.queryValue('form.item.inp') as Block;

      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloComp block={formBlock} />
        </ComponentContext.Provider>
      );

      const inputEl = findInputEl(getFirstEl(elementMap, inpBlock));

      await act(async () => {
        inputEl.focus();
        setInputValue(inputEl, 'very bad text');
      });
      // Because validateTrigger is onBlur, validator has not fired yet on change alone
      expect(validator).not.toHaveBeenCalled();

      await act(async () => {
        inputEl.blur();
      });
      await waitUntil(
        () => validator.mock.calls.length > 0 && ((formBlock.getValue('errors') as unknown[])?.length ?? 0) > 0
      );
      expect(formBlock.getValue('errors')).toEqual([expect.objectContaining({name: ['bio'], errors: ['Custom fail']})]);

      flow.destroy();
    } finally {
      unregisterUiCallback(validatorId);
    }
  });

  it('handles ui:form-list CRUD, newItemDefaults cloning, min/maxCount, list rules, reorder, worker preservation, and nested lists', async () => {
    const listRulesValidatorId = 'test:form-list-rules-validator';
    registerUiCallback(listRulesValidatorId, async (_rule: unknown, names: unknown) => {
      if (!Array.isArray(names) || names.length < 2) {
        throw new Error('Need at least 2 members');
      }
    });

    const flow = new Flow();
    const elementMap = new ElementMap();

    WorkerFunctionGen.registerType(
      {
        '#is': '',
        '#desc': {tags: ['react-comp']},
        '#inputs': {
          '#is': '',
          '#custom': [
            {name: 'index', type: 'number'},
            {name: 'key', type: 'number'},
            {name: 'count', type: 'number'},
          ],
        },
        '#main': {
          '#is': 'react:horizontal',
          '#order': ['nameItem', 'removeRowBtn'],
          'nameItem': {
            '#is': 'ui:form-item',
            '#order': ['inp'],
            'name': 'name',
            'rules': [{required: true, message: 'Row name required'}],
            'inp': {'#is': 'ui:input'},
          },
          'removeRowBtn': {
            '#is': 'ui:button',
            '#optional': ['onClick'],
            'content': 'Del',
          },
        },
        '#outputs': {
          '#is': '',
          '~#return': '##.#main',
          '~onRemove': '##.#main.removeRowBtn.onClick',
        },
      },
      {id: ':member-row', name: 'member-row'},
      undefined,
      flow.getFuncModule()
    );

    WorkerFunctionGen.registerType(
      {
        '#is': '',
        '#desc': {tags: ['react-comp']},
        '#inputs': {
          '#is': '',
          '#custom': [{name: 'index', type: 'number'}],
        },
        '#main': {
          '#is': 'ui:form-item',
          '#order': ['inp'],
          'name': '.',
          'inp': {'#is': 'ui:input'},
        },
        '#outputs': {'#is': '', '~#return': '##.#main'},
      },
      {id: ':prim-row', name: 'prim-row'},
      undefined,
      flow.getFuncModule()
    );

    flow.load({
      form: {
        '#is': 'ui:form',
        '#optional': ['values', 'submittedValues', 'onFinish'],
        '#order': ['membersList', 'tagsList', 'submitBtn'],
        'membersList': {
          '#is': 'ui:form-list',
          '#optional': ['newItemDefaults', 'allowReorder', 'minCount', 'maxCount', 'count', 'errors', 'callbackRefs'],
          'name': 'members',
          'itemWorker': ':member-row',
          'initialValue': [{name: 'Alice'}, {name: 'Bob'}],
          'newItemDefaults': {name: 'NewMember', nested: {flag: true}},
          'allowReorder': true,
          'minCount': 1,
          'maxCount': 3,
          'rules': [{message: 'Need at least 2 members'}],
          'callbackRefs': {'/rules/0/validator': listRulesValidatorId},
        },
        'tagsList': {
          '#is': 'ui:form-list',
          'name': 'tags',
          'itemWorker': ':prim-row',
          'initialValue': ['alpha'],
        },
        'submitBtn': {
          '#is': 'ui:button',
          '#optional': ['htmlType'],
          'htmlType': 'submit',
          'content': 'Save',
        },
      },
    });

    try {
      const formBlock = flow.getValue('form') as Block;
      const membersListBlock = flow.queryValue('form.membersList') as Block;

      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloComp block={formBlock} />
        </ComponentContext.Provider>
      );
      await flushUi();

      const membersOuter = getFirstEl(elementMap, membersListBlock);
      expect(membersListBlock.getValue('count')).toBe(2);

      const getMemberInputs = () => [...membersOuter.querySelectorAll<HTMLInputElement>('.ticl-form-list-row input')];
      expect(getMemberInputs().map((i) => i.value)).toEqual(['Alice', 'Bob']);

      // Primitive '.' itemWorker works as expected
      const tagsOuter = getFirstEl(elementMap, flow.queryValue('form.tagsList') as Block);
      const tagInputs = [...tagsOuter.querySelectorAll<HTMLInputElement>('.ticl-form-list-row input')];
      expect(tagInputs.map((i) => i.value)).toEqual(['alpha']);

      // Reorder row 1 up -> ['Bob', 'Alice']
      const moveUpButtons = membersOuter.querySelectorAll<HTMLButtonElement>('.ticl-form-list-move-up');
      await act(async () => {
        moveUpButtons[1].click();
      });
      await flushUi();
      expect(getMemberInputs().map((i) => i.value)).toEqual(['Bob', 'Alice']);

      // Record worker instance for Alice (acquired first as 'c0') before removing row 0 (Bob, 'c1')
      const workersBefore = getListPoolWorkers(membersListBlock);
      expect(workersBefore).toBeInstanceOf(Block);
      const rowWorkerC0 = workersBefore?.getValue('c0');
      const rowWorkerC1 = workersBefore?.getValue('c1');
      expect(rowWorkerC0).toBeInstanceOf(Block);
      expect(rowWorkerC1).toBeInstanceOf(Block);

      // Remove row 0 via worker's own onRemove output button -> Bob removed, Alice stays with SAME worker block
      const delButtons = [...membersOuter.querySelectorAll<HTMLButtonElement>('.ticl-form-list-row button')].filter(
        (b) => b.textContent === 'Del'
      );
      await act(async () => {
        delButtons[0].click();
      });
      await flushUi();
      expect(getMemberInputs().map((i) => i.value)).toEqual(['Alice']);
      expect(membersListBlock.getValue('count')).toBe(1);
      const workersAfter = getListPoolWorkers(membersListBlock);
      expect(workersAfter?.getValue('c0')).toBe(rowWorkerC0);
      expect(workersAfter?.getValue('c1')).toBeUndefined();

      // At minCount (1), built-in remove button is disabled and hidden worker pool does not serialize
      const removeBtnAtMin = membersOuter.querySelector('.ticl-form-list-remove') as HTMLButtonElement;
      expect(removeBtnAtMin.disabled).toBe(true);
      const saved = flow.save();
      const savedList = (saved.form as Record<string, unknown>).membersList as Record<string, unknown>;
      expect(Object.keys(savedList).some((k) => k.startsWith('#formListWorkers_'))).toBe(false);

      // List rule triggers when count < 2 on submit
      const submitBtn = getFirstEl(elementMap, flow.queryValue('form.submitBtn') as Block) as HTMLButtonElement;
      await act(async () => {
        submitBtn.click();
      });
      await waitUntil(() => ((membersListBlock.getValue('errors') as string[])?.length ?? 0) > 0);
      expect(membersListBlock.getValue('errors')).toContain('Need at least 2 members');

      // Add 2 rows via built-in Add button up to maxCount=3, verifying newItemDefaults are cloned independently
      const addBtn = membersOuter.querySelector('.ticl-form-list-add') as HTMLButtonElement;
      await act(async () => {
        addBtn.click();
      });
      await flushUi();
      await act(async () => {
        addBtn.click();
      });
      await flushUi();
      expect(membersListBlock.getValue('count')).toBe(3);
      expect(addBtn.disabled).toBe(true);

      // Modify row 1 input; row 2 remains independent clone 'NewMember'
      const memberInputs3 = getMemberInputs();
      await act(async () => {
        setInputValue(memberInputs3[1], 'EditedNew');
      });
      await flushUi();
      expect(getMemberInputs().map((i) => i.value)).toEqual(['Alice', 'EditedNew', 'NewMember']);

      // Verify store tracks each independent added row cleanly (both values and onFinish collect registered fields)
      expect((formBlock.getValue('values') as Record<string, unknown>).members).toEqual([
        {name: 'Alice'},
        {name: 'EditedNew'},
        {name: 'NewMember'},
      ]);

      // Submit succeeds with registered fields
      await act(async () => {
        submitBtn.click();
      });
      await waitUntil(() => Boolean(formBlock.getValue('onFinish') instanceof UiEvent));
      expect(formBlock.getValue('submittedValues')).toEqual({
        members: [{name: 'Alice'}, {name: 'EditedNew'}, {name: 'NewMember'}],
        tags: ['alpha'],
      });

      // Nested form-list inside parent form-list
      const nestedFlow = new Flow();
      const nestedMap = new ElementMap();
      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#desc': {tags: ['react-comp']},
          '#inputs': {'#is': '', '#custom': [{name: 'index', type: 'number'}]},
          '#main': {
            '#is': 'ui:form-item',
            '#order': ['inp'],
            'name': '.',
            'inp': {'#is': 'ui:input'},
          },
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':prim-row', name: 'prim-row'},
        undefined,
        nestedFlow.getFuncModule()
      );
      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#desc': {tags: ['react-comp']},
          '#inputs': {'#is': '', '#custom': [{name: 'index', type: 'number'}]},
          '#main': {
            '#is': 'ui:form-list',
            'name': 'subItems',
            'itemWorker': ':prim-row',
          },
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':group-row', name: 'group-row'},
        undefined,
        nestedFlow.getFuncModule()
      );
      nestedFlow.load({
        form: {
          '#is': 'ui:form',
          '#optional': ['values'],
          '#order': ['groups'],
          'initialValues': {groups: [{subItems: ['subA', 'subB']}]},
          'groups': {
            '#is': 'ui:form-list',
            'name': 'groups',
            'itemWorker': ':group-row',
          },
        },
      });
      const nestedForm = nestedFlow.getValue('form') as Block;
      const groupsBlock = nestedFlow.queryValue('form.groups') as Block;
      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap: nestedMap, select: () => false, addSelection: () => false}}
        >
          <TicloComp block={nestedForm} />
        </ComponentContext.Provider>
      );
      await flushUi();
      const nestedInputs = [...root.div.querySelectorAll<HTMLInputElement>('input')];
      expect(nestedInputs.map((i) => i.value)).toEqual(['subA', 'subB']);
      await act(async () => {
        setInputValue(nestedInputs[1], 'subB-edited');
      });
      await flushUi();
      expect(nestedForm.getValue('values')).toEqual({groups: [{subItems: ['subA', 'subB-edited']}]});

      // Unmounting cleanly removes worker pools
      await root.waitRender(<div />);
      await flushUi();
      expect(getListPoolWorkers(groupsBlock)).toBeUndefined();

      nestedFlow.destroy();
      flow.destroy();
    } finally {
      unregisterUiCallback(listRulesValidatorId);
    }
  });
});
