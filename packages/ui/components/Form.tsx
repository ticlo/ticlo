import React, {useContext, useEffect, useMemo, useRef, useState} from 'react';
import {Button, Form, type FormInstance, type FormItemProps, type FormProps} from 'antd';
import type {FormListOperation, FormListProps} from 'antd/es/form/FormList.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined} from '@ant-design/icons';
import {Block, Event, EventType, globalFunctions, type PropDesc} from '@ticlo/core';
import {ComponentContext, metaKey, renderChildren, TicloComp, useBlockProps, useBlockValue} from '@ticlo/react';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {FormFieldBridge, UiFormFieldContext, UiFormListRowContext} from '../util/formField.tsx';
import {projectScalarObject} from '../util/luxonPicker.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';
import {isPlainObject, isWorkerSourceSet, nonDesignComponentContext, UiWorkerPool} from '../util/workerPool.tsx';

const formLayouts = ['horizontal', 'vertical', 'inline'] as const;
const formItemLayouts = ['horizontal', 'vertical'] as const;
const formSizes = ['small', 'medium', 'large'] as const;
const formVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const labelAligns = ['left', 'right'] as const;
const validateStatuses = ['success', 'warning', 'error', 'validating', ''] as const;

type FormRef = React.ComponentRef<typeof Form>;
type NamePath = string | number | (string | number)[];
type ValidateErrorEntity = Parameters<NonNullable<FormProps['onFinishFailed']>>[0];

function isNamePathSet(name: unknown): name is NamePath {
  if (typeof name === 'string') return name !== '';
  if (typeof name === 'number') return Number.isFinite(name);
  return Array.isArray(name) && name.length > 0;
}

function toNamePathArray(name: NamePath): (string | number)[] {
  return Array.isArray(name) ? name : [name];
}

function cloneDefaultValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(cloneDefaultValue);
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = cloneDefaultValue(v);
    }
    return out;
  }
  return value;
}

function projectErrorFields(
  errorFields: Array<{name: (string | number)[]; errors: string[]; warnings?: string[]}> | undefined
): Array<{name: unknown; errors: string[]; warnings: string[]}> {
  if (!Array.isArray(errorFields)) return [];
  return errorFields
    .filter((entry) => entry && ((entry.errors?.length ?? 0) > 0 || (entry.warnings?.length ?? 0) > 0))
    .map((entry) => ({
      name: projectScalarObject(entry.name),
      errors: Array.isArray(entry.errors) ? [...entry.errors] : [],
      warnings: Array.isArray(entry.warnings) ? [...entry.warnings] : [],
    }));
}

function readFormErrors(form: FormInstance): Array<{name: unknown; errors: string[]; warnings: string[]}> {
  return projectErrorFields(
    form.getFieldsError().map((entry) => ({
      name: entry.name as (string | number)[],
      errors: entry.errors,
      warnings: entry.warnings,
    }))
  );
}

function projectFieldDatas(
  fields: Array<{
    name?: unknown;
    value?: unknown;
    touched?: boolean;
    validating?: boolean;
    errors?: string[];
    warnings?: string[];
  }>
) {
  return fields.map((field) => ({
    name: projectScalarObject(field.name),
    value: projectScalarObject(field.value),
    touched: Boolean(field.touched),
    validating: Boolean(field.validating),
    errors: Array.isArray(field.errors) ? [...field.errors] : [],
    warnings: Array.isArray(field.warnings) ? [...field.warnings] : [],
  }));
}

function projectMetaMessages(items: readonly React.ReactNode[]): string[] {
  return items
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') return String(item);
      return '';
    })
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// ui:form
// ---------------------------------------------------------------------------

const formPropMap = {
  layout: {value: UiValues.optionalSelect, options: formLayouts},
  size: {value: UiValues.optionalSelect, options: formSizes},
  disabled: {value: UiValues.optionalBoolean},
  variant: {value: UiValues.optionalSelect, options: formVariants},
  initialValues: {value: UiValues.optionalObject},
  labelCol: {value: UiValues.optionalObject},
  wrapperCol: {value: UiValues.optionalObject},
  colon: {value: UiValues.optionalBoolean},
};

const formOptionalMap = {
  name: {value: UiValues.optionalString},
  labelAlign: {value: UiValues.optionalSelect, options: labelAligns},
  labelWrap: {value: UiValues.optionalBoolean},
  requiredMark: {value: UiValues.any},
  preserve: {value: UiValues.optionalBoolean},
  scrollToFirstError: {value: UiValues.any},
  validateTrigger: {value: UiValues.any},
  validateMessages: {value: UiValues.optionalObject},
  callbackRefs: {value: UiValues.optionalObject},
  submit: {value: UiValues.any},
  reset: {value: UiValues.any},
  validate: {value: UiValues.any},
  setValues: {value: UiValues.optionalObject},
  values: UiOptional.output,
  submittedValues: UiOptional.output,
  errors: UiOptional.output,
  onFinish: UiOptional.event,
  onFinishFailed: UiOptional.event,
  onValuesChange: UiOptional.event,
  onFieldsChange: UiOptional.event,
};

const formOmitKeys = new Set(['children', 'ref', 'form']);

export function UiForm({block}: {block: Block}) {
  const [form] = Form.useForm();
  const {style, className, children, ref, wrap} = useUiComp<FormRef>(block);
  const {layout, size, disabled, variant, initialValues, labelCol, wrapperCol, colon} = useBlockProps(
    block,
    formPropMap
  );
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, formOptionalMap);

  const lastSubmitRef = useRef<unknown>(undefined);
  const lastResetRef = useRef<unknown>(undefined);
  const lastValidateRef = useRef<unknown>(undefined);
  const lastSetValuesRef = useRef<unknown>(undefined);

  useEffect(() => {
    if (opt.values) {
      block.updateValue('values', projectScalarObject(form.getFieldsValue(true)));
    }
  }, [block, form, opt.values]);

  useEffect(() => {
    if (!enabled.has('submit')) return;
    if (Event.check(opt.submit) === EventType.TRIGGER && opt.submit !== lastSubmitRef.current) {
      lastSubmitRef.current = opt.submit;
      form.submit();
    }
  }, [enabled, opt.submit, form]);

  useEffect(() => {
    if (!enabled.has('reset')) return;
    if (Event.check(opt.reset) === EventType.TRIGGER && opt.reset !== lastResetRef.current) {
      lastResetRef.current = opt.reset;
      form.resetFields();
      if (opt.values) {
        block.updateValue('values', projectScalarObject(form.getFieldsValue(true)));
      }
      if (opt.errors) {
        block.updateValue('errors', []);
      }
    }
  }, [enabled, opt.reset, opt.values, opt.errors, block, form]);

  useEffect(() => {
    if (!enabled.has('validate')) return;
    if (Event.check(opt.validate) === EventType.TRIGGER && opt.validate !== lastValidateRef.current) {
      lastValidateRef.current = opt.validate;
      void form.validateFields().then(
        () => {
          if (opt.errors) {
            block.updateValue('errors', []);
          }
        },
        (errorInfo: ValidateErrorEntity) => {
          if (opt.errors) {
            block.updateValue('errors', projectErrorFields(errorInfo?.errorFields));
          }
        }
      );
    }
  }, [enabled, opt.validate, opt.errors, block, form]);

  useEffect(() => {
    if (!enabled.has('setValues')) return;
    if (isPlainObject(opt.setValues) && opt.setValues !== lastSetValuesRef.current) {
      lastSetValuesRef.current = opt.setValues;
      form.setFieldsValue(opt.setValues);
      if (opt.values) {
        block.updateValue('values', projectScalarObject(form.getFieldsValue(true)));
      }
    }
  }, [enabled, opt.setValues, opt.values, block, form]);

  const handleFinish: NonNullable<FormProps['onFinish']> = (vals) => {
    const projected = opt.values || opt.submittedValues || opt.onFinish ? projectScalarObject(vals) : undefined;
    if (opt.values) {
      block.updateValue('values', projected);
    }
    if (opt.submittedValues) {
      block.updateValue('submittedValues', projected);
    }
    if (opt.errors) {
      block.updateValue('errors', []);
    }
    if (typeof nativeProps?.onFinish === 'function') {
      nativeProps.onFinish(vals);
    }
    if (opt.onFinish) {
      emitUiEvent(block, 'onFinish', 'finish', {values: projected});
    }
  };

  const handleFinishFailed: NonNullable<FormProps['onFinishFailed']> = (errorInfo) => {
    const projectedValues = opt.onFinishFailed ? projectScalarObject(errorInfo?.values) : undefined;
    const projectedErrors = opt.errors || opt.onFinishFailed ? projectErrorFields(errorInfo?.errorFields) : undefined;
    if (opt.errors) {
      block.updateValue('errors', projectedErrors);
    }
    if (typeof nativeProps?.onFinishFailed === 'function') {
      nativeProps.onFinishFailed(errorInfo);
    }
    if (opt.onFinishFailed) {
      emitUiEvent(block, 'onFinishFailed', 'finishFailed', {
        values: projectedValues,
        errorFields: projectedErrors,
        outOfDate: Boolean(errorInfo?.outOfDate),
      });
    }
  };

  const handleValuesChange: NonNullable<FormProps['onValuesChange']> = (changedValues, allValues) => {
    const projectedAll = opt.values || opt.onValuesChange ? projectScalarObject(allValues) : undefined;
    if (opt.values) {
      block.updateValue('values', projectedAll);
    }
    if (typeof nativeProps?.onValuesChange === 'function') {
      nativeProps.onValuesChange(changedValues, allValues);
    }
    if (opt.onValuesChange) {
      emitUiEvent(block, 'onValuesChange', 'valuesChange', {
        changedValues: projectScalarObject(changedValues),
        allValues: projectedAll,
      });
    }
  };

  const handleFieldsChange: NonNullable<FormProps['onFieldsChange']> = (changedFields, allFields) => {
    if (opt.errors) {
      block.updateValue('errors', readFormErrors(form));
    }
    if (typeof nativeProps?.onFieldsChange === 'function') {
      nativeProps.onFieldsChange(changedFields, allFields);
    }
    if (opt.onFieldsChange) {
      emitUiEvent(block, 'onFieldsChange', 'fieldsChange', {
        changedFields: projectFieldDatas(changedFields),
        allFields: projectFieldDatas(allFields),
      });
    }
  };

  const shortcuts: Record<string, unknown> = {
    form,
    layout: layout as FormProps['layout'],
    size: size as SizeType | undefined,
    disabled,
    variant: variant as Variant | undefined,
    initialValues,
    labelCol: labelCol as FormProps['labelCol'],
    wrapperCol: wrapperCol as FormProps['wrapperCol'],
    colon,
    name: opt.name,
    labelAlign: opt.labelAlign as FormProps['labelAlign'],
    labelWrap: opt.labelWrap,
    requiredMark: opt.requiredMark as FormProps['requiredMark'],
    preserve: opt.preserve,
    scrollToFirstError: opt.scrollToFirstError as FormProps['scrollToFirstError'],
    validateTrigger: opt.validateTrigger as FormProps['validateTrigger'],
    validateMessages: opt.validateMessages as FormProps['validateMessages'],
    onFinish: handleFinish,
    onFinishFailed: handleFinishFailed,
    onValuesChange:
      opt.values || opt.onValuesChange || typeof nativeProps?.onValuesChange === 'function'
        ? handleValuesChange
        : undefined,
    onFieldsChange:
      opt.errors || opt.onFieldsChange || typeof nativeProps?.onFieldsChange === 'function'
        ? handleFieldsChange
        : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: formOmitKeys});
  applyUiCallbackRefs(mergedProps, opt.callbackRefs);

  return wrap(
    <Form ref={ref} {...(mergedProps as FormProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Form>
  );
}

const formOptional: Record<string, PropDesc> = {
  name: {name: 'name', type: 'string'},
  labelAlign: {name: 'labelAlign', type: 'select', options: labelAligns},
  labelWrap: {name: 'labelWrap', type: 'toggle'},
  requiredMark: {name: 'requiredMark', type: 'any', types: ['toggle', 'select'], options: ['optional']},
  preserve: {name: 'preserve', type: 'toggle', default: true},
  scrollToFirstError: {name: 'scrollToFirstError', type: 'any', types: ['toggle', 'object']},
  validateTrigger: {name: 'validateTrigger', type: 'any', types: ['string', 'array']},
  validateMessages: {name: 'validateMessages', type: 'object'},
  submit: {name: 'submit', type: 'event'},
  reset: {name: 'reset', type: 'event'},
  validate: {name: 'validate', type: 'event'},
  setValues: {name: 'setValues', type: 'object'},
  values: {name: 'values', type: 'object', readonly: true},
  submittedValues: {name: 'submittedValues', type: 'object', readonly: true},
  errors: {name: 'errors', type: 'array', readonly: true},
  onFinish: {name: 'onFinish', type: 'event', readonly: true},
  onFinishFailed: {name: 'onFinishFailed', type: 'event', readonly: true},
  onValuesChange: {name: 'onValuesChange', type: 'event', readonly: true},
  onFieldsChange: {name: 'onFieldsChange', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

const sampleFormInit = {
  '#order': ['usernameItem', 'emailItem', 'submitItem'],
  'usernameItem': {
    '#is': 'ui:form-item',
    'name': 'username',
    'label': 'Username',
    'required': true,
    'rules': [{required: true, message: 'Please enter a username'}],
    '#order': ['usernameInput'],
    'usernameInput': {'#is': 'ui:input', 'placeholder': 'Enter username'},
  },
  'emailItem': {
    '#is': 'ui:form-item',
    'name': 'email',
    'label': 'Email',
    'rules': [{type: 'email', message: 'Invalid email'}],
    '#order': ['emailInput'],
    'emailInput': {'#is': 'ui:input', 'placeholder': 'user@example.com'},
  },
  'submitItem': {
    '#is': 'ui:form-item',
    '#order': ['submitButton'],
    'submitButton': {
      '#is': 'ui:button',
      '#optional': ['htmlType'],
      'content': 'Submit',
      'type': 'primary',
      'htmlType': 'submit',
    },
  },
};

globalFunctions.addFactory(
  null,
  {
    name: 'form',
    icon: 'svg:rectangle-list',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'layout', type: 'select', options: formLayouts, default: 'horizontal'},
      {name: 'size', type: 'select', options: formSizes},
      {name: 'disabled', type: 'toggle'},
      {name: 'variant', type: 'select', options: formVariants, default: 'outlined'},
      {name: 'initialValues', type: 'object'},
      {name: 'labelCol', type: 'object'},
      {name: 'wrapperCol', type: 'object'},
      {name: 'colon', type: 'toggle', default: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: formOptional,
    optionalSuggestions: [
      'values',
      'submittedValues',
      'errors',
      'onFinish',
      'onFinishFailed',
      'submit',
      'reset',
      'setValues',
    ],
    init: sampleFormInit,
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiForm}}
);

// ---------------------------------------------------------------------------
// ui:form-item
// ---------------------------------------------------------------------------

const formItemPropMap = {
  name: {value: UiValues.any},
  label: {value: UiValues.any},
  required: {value: UiValues.optionalBoolean},
  rules: {value: UiValues.optionalArray},
  initialValue: {value: UiValues.any},
};

const formItemOptionalMap = {
  tooltip: {value: UiValues.any},
  extra: {value: UiValues.any},
  help: {value: UiValues.any},
  layout: {value: UiValues.optionalSelect, options: formItemLayouts},
  labelAlign: {value: UiValues.optionalSelect, options: labelAligns},
  labelCol: {value: UiValues.optionalObject},
  wrapperCol: {value: UiValues.optionalObject},
  colon: {value: UiValues.optionalBoolean},
  hasFeedback: {value: UiValues.optionalBoolean},
  validateStatus: {value: UiValues.optionalSelect, options: validateStatuses},
  validateTrigger: {value: UiValues.any},
  validateFirst: {value: UiValues.any},
  validateDebounce: {value: UiValues.optionalNumber},
  dependencies: {value: UiValues.optionalArray},
  hidden: {value: UiValues.optionalBoolean},
  noStyle: {value: UiValues.optionalBoolean},
  preserve: {value: UiValues.optionalBoolean},
  callbackRefs: {value: UiValues.optionalObject},
};

const formItemOmitKeys = new Set(['children', 'ref', 'style', 'className']);

export function UiFormItem({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {name, label, required, rules, initialValue} = useBlockProps(block, formItemPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, formItemOptionalMap);
  const listRow = useContext(UiFormListRowContext);

  const resolvedName = useMemo<NamePath | undefined>(() => {
    if (listRow) {
      if (name === '.' || (Array.isArray(name) && name.length === 0)) {
        return [listRow.index];
      }
      if (isNamePathSet(name)) {
        return [listRow.index, ...toNamePathArray(name)];
      }
      return undefined;
    }
    return isNamePathSet(name) ? name : undefined;
  }, [listRow, name]);

  const shortcuts: Record<string, unknown> = {
    name: resolvedName,
    label: label !== undefined ? renderUiNode(label) : undefined,
    required,
    rules: rules as FormItemProps['rules'],
    initialValue,
    tooltip: opt.tooltip !== undefined ? renderUiNode(opt.tooltip) : undefined,
    extra: opt.extra !== undefined ? renderUiNode(opt.extra) : undefined,
    help: opt.help !== undefined ? renderUiNode(opt.help) : undefined,
    layout: opt.layout as FormItemProps['layout'],
    labelAlign: opt.labelAlign as FormItemProps['labelAlign'],
    labelCol: opt.labelCol as FormItemProps['labelCol'],
    wrapperCol: opt.wrapperCol as FormItemProps['wrapperCol'],
    colon: opt.colon,
    hasFeedback: opt.hasFeedback,
    validateStatus: opt.validateStatus as FormItemProps['validateStatus'],
    validateTrigger: opt.validateTrigger as FormItemProps['validateTrigger'],
    validateFirst: opt.validateFirst as FormItemProps['validateFirst'],
    validateDebounce: opt.validateDebounce,
    dependencies: opt.dependencies as FormItemProps['dependencies'],
    hidden: opt.hidden,
    noStyle: opt.noStyle,
    preserve: opt.preserve,
  };
  if (listRow && resolvedName !== undefined) {
    shortcuts.isListField = true;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: formItemOmitKeys});
  applyUiCallbackRefs(mergedProps, opt.callbackRefs);

  const hasName = isNamePathSet(mergedProps.name);
  const renderedChildren = children.length ? renderChildren(children) : null;

  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Form.Item {...(mergedProps as FormItemProps)}>
        {hasName ? (
          <FormFieldBridge
            valuePropName={typeof mergedProps.valuePropName === 'string' ? mergedProps.valuePropName : undefined}
            trigger={typeof mergedProps.trigger === 'string' ? mergedProps.trigger : undefined}
          >
            {renderedChildren}
          </FormFieldBridge>
        ) : (
          <UiFormFieldContext.Provider value={null}>{renderedChildren}</UiFormFieldContext.Provider>
        )}
      </Form.Item>
    </div>
  );
}

const formItemOptional: Record<string, PropDesc> = {
  tooltip: uiNodeSlot('tooltip'),
  extra: uiNodeSlot('extra'),
  help: uiNodeSlot('help'),
  layout: {name: 'layout', type: 'select', options: formItemLayouts},
  labelAlign: {name: 'labelAlign', type: 'select', options: labelAligns},
  labelCol: {name: 'labelCol', type: 'object'},
  wrapperCol: {name: 'wrapperCol', type: 'object'},
  colon: {name: 'colon', type: 'toggle'},
  hasFeedback: {name: 'hasFeedback', type: 'toggle'},
  validateStatus: {name: 'validateStatus', type: 'select', options: validateStatuses},
  validateTrigger: {name: 'validateTrigger', type: 'any', types: ['string', 'array']},
  validateFirst: {name: 'validateFirst', type: 'any', types: ['toggle', 'select'], options: ['parallel']},
  validateDebounce: {name: 'validateDebounce', type: 'number', min: 0, step: 50},
  dependencies: {name: 'dependencies', type: 'array'},
  hidden: {name: 'hidden', type: 'toggle'},
  noStyle: {name: 'noStyle', type: 'toggle'},
  preserve: {name: 'preserve', type: 'toggle', default: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'form-item',
    icon: 'svg:pen-to-square',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'name', type: 'any', types: ['string', 'array'], pinned: true},
      uiNodeSlot('label'),
      {name: 'required', type: 'toggle'},
      {name: 'rules', type: 'array'},
      {name: 'initialValue', type: 'any'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: formItemOptional,
    optionalSuggestions: ['tooltip', 'extra', 'help', 'hasFeedback', 'dependencies', 'noStyle', 'callbackRefs'],
    init: {'label': 'Field', '#order': []},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiFormItem}}
);

// ---------------------------------------------------------------------------
// ui:form-list
// ---------------------------------------------------------------------------

interface FormListWorkerRowProps {
  pool: UiWorkerPool | undefined;
  itemKey: string;
  rowIndex: number;
  rowKeyNum: number;
  count: number;
  operationRef: React.RefObject<FormListOperation | undefined>;
  newItemDefaultsRef: React.RefObject<unknown>;
}

const FormListWorkerRow = React.memo(function FormListWorkerRow({
  pool,
  itemKey,
  rowIndex,
  rowKeyNum,
  count,
  operationRef,
  newItemDefaultsRef,
}: FormListWorkerRowProps) {
  const [field, setField] = useState<string | undefined>(undefined);
  const payload = useMemo(() => ({index: rowIndex, key: rowKeyNum, count}), [rowIndex, rowKeyNum, count]);
  const latestPayloadRef = useRef(payload);
  latestPayloadRef.current = payload;
  const latestIndexRef = useRef(rowIndex);
  latestIndexRef.current = rowIndex;

  useEffect(() => {
    if (!pool) {
      setField(undefined);
      return;
    }
    const acquiredField = pool.acquire(itemKey, latestPayloadRef.current);
    setField(acquiredField);
    return () => {
      pool.release(itemKey);
    };
  }, [pool, itemKey]);

  useEffect(() => {
    if (pool && field) {
      pool.update(itemKey, payload);
    }
  }, [pool, field, itemKey, payload]);

  const workersBlock = useBlockValue<Block>(pool?.workerBlock, '#workers');
  const repeater = useBlockValue<Block>(field ? workersBlock : undefined, field ?? '');
  const outputs = useBlockValue<Block>(repeater, '#outputs');
  const returnVal = useBlockValue(outputs, '#return');
  const outputVal = useBlockValue(outputs, '#output');

  useEffect(() => {
    if (!(outputs instanceof Block)) return;
    const watcher = {
      onChildChange(prop: {_name: string; getValue: () => unknown}) {
        const name = prop._name;
        if (name !== 'onRemove' && name !== 'onMoveUp' && name !== 'onMoveDown' && name !== 'onAddAfter') return;
        const operation = operationRef.current;
        if (!operation) return;
        if (Event.check(prop.getValue()) !== EventType.TRIGGER) return;
        const idx = latestIndexRef.current;
        switch (name) {
          case 'onRemove':
            operation.remove(idx);
            break;
          case 'onMoveUp':
            if (idx > 0) operation.move(idx, idx - 1);
            break;
          case 'onMoveDown':
            operation.move(idx, idx + 1);
            break;
          case 'onAddAfter':
            operation.add(cloneDefaultValue(newItemDefaultsRef.current), idx + 1);
            break;
        }
      },
    };
    outputs.watch(watcher);
    return () => {
      outputs.unwatch(watcher);
    };
  }, [outputs, operationRef, newItemDefaultsRef]);

  const rowCtx = useMemo(() => ({index: rowIndex, key: rowKeyNum}), [rowIndex, rowKeyNum]);
  const result = returnVal !== undefined ? returnVal : outputVal;

  if (result === undefined || result === null) return null;

  return (
    <UiFormListRowContext.Provider value={rowCtx}>
      <ComponentContext.Provider value={nonDesignComponentContext}>
        {result instanceof Block ? <TicloComp block={result} key={result._blockId} /> : (renderUiNode(result) ?? null)}
      </ComponentContext.Provider>
    </UiFormListRowContext.Provider>
  );
});

function FormListOutputSync({
  block,
  count,
  errors,
  syncCount,
  syncErrors,
}: {
  block: Block;
  count: number;
  errors: readonly React.ReactNode[];
  syncCount: boolean;
  syncErrors: boolean;
}): null {
  const lastCountRef = useRef<number | undefined>(undefined);
  const lastErrorsRef = useRef<string[] | undefined>(undefined);

  useEffect(() => {
    if (syncCount && lastCountRef.current !== count) {
      lastCountRef.current = count;
      block.updateValue('count', count);
    }
  }, [block, count, syncCount]);

  useEffect(() => {
    if (!syncErrors) return;
    const projected = projectMetaMessages(errors);
    const prev = lastErrorsRef.current;
    if (prev && prev.length === projected.length && prev.every((v, i) => v === projected[i])) {
      return;
    }
    lastErrorsRef.current = projected;
    block.updateValue('errors', projected);
  }, [block, errors, syncErrors]);

  return null;
}

const formListPropMap = {
  name: {value: UiValues.any},
  itemWorker: {value: UiValues.any},
  initialValue: {value: UiValues.optionalArray},
  rules: {value: UiValues.optionalArray},
  allowAdd: {value: UiValues.optionalBoolean},
  allowRemove: {value: UiValues.optionalBoolean},
  addText: {value: UiValues.optionalString},
};

const formListOptionalMap = {
  newItemDefaults: {value: UiValues.any},
  allowReorder: {value: UiValues.optionalBoolean},
  minCount: {value: UiValues.optionalNumber},
  maxCount: {value: UiValues.optionalNumber},
  add: {value: UiValues.any},
  count: UiOptional.output,
  errors: UiOptional.output,
  callbackRefs: {value: UiValues.optionalObject},
};

const formListOmitKeys = new Set(['children', 'ref', 'style', 'className']);

export function UiFormList({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {name, itemWorker, initialValue, rules, allowAdd, allowRemove, addText} = useBlockProps(block, formListPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, formListOptionalMap);
  const parentListRow = useContext(UiFormListRowContext);

  const poolRef = useRef<UiWorkerPool | undefined>(undefined);
  const [poolVersion, setPoolVersion] = useState(0);
  const operationRef = useRef<FormListOperation | undefined>(undefined);
  const newItemDefaultsRef = useRef<unknown>(opt.newItemDefaults);
  newItemDefaultsRef.current = opt.newItemDefaults;
  const lastAddRef = useRef<unknown>(undefined);

  useEffect(() => {
    let changed = false;
    if (isWorkerSourceSet(itemWorker)) {
      if (poolRef.current) {
        poolRef.current.setSource(itemWorker);
      } else {
        poolRef.current = new UiWorkerPool(block, itemWorker, '#formListWorkers_');
        changed = true;
      }
    } else if (poolRef.current) {
      poolRef.current.destroy();
      poolRef.current = undefined;
      changed = true;
    }
    if (changed) {
      setPoolVersion((v) => v + 1);
    }
  }, [block, itemWorker]);

  useEffect(() => {
    return () => {
      if (poolRef.current) {
        poolRef.current.destroy();
        poolRef.current = undefined;
      }
    };
  }, [block]);

  useEffect(() => {
    if (!enabled.has('add')) return;
    if (Event.check(opt.add) === EventType.TRIGGER && opt.add !== lastAddRef.current) {
      lastAddRef.current = opt.add;
      operationRef.current?.add(cloneDefaultValue(newItemDefaultsRef.current));
    }
  }, [enabled, opt.add]);

  const resolvedName = useMemo<NamePath | undefined>(() => {
    if (!isNamePathSet(name)) return undefined;
    if (parentListRow) {
      return [parentListRow.index, ...toNamePathArray(name)];
    }
    return name;
  }, [parentListRow, name]);

  const shortcuts: Record<string, unknown> = {
    name: resolvedName,
    initialValue,
    rules: rules as FormListProps['rules'],
  };
  if (parentListRow && resolvedName !== undefined) {
    shortcuts.isListField = true;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: formListOmitKeys});
  applyUiCallbackRefs(mergedProps, opt.callbackRefs);

  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  const validName = isNamePathSet(mergedProps.name);
  const effectiveAllowAdd = allowAdd !== false;
  const effectiveAllowRemove = allowRemove !== false;
  const effectiveAllowReorder = opt.allowReorder === true;
  const hasActions = effectiveAllowRemove || effectiveAllowReorder;
  const addLabel = addText !== undefined && addText !== '' ? addText : 'Add';

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      {validName ? (
        <Form.List {...(mergedProps as unknown as FormListProps)}>
          {(fields, operation, meta) => {
            operationRef.current = operation;
            void poolVersion;
            const atMin = opt.minCount !== undefined && fields.length <= opt.minCount;
            const atMax = opt.maxCount !== undefined && fields.length >= opt.maxCount;
            return (
              <>
                <FormListOutputSync
                  block={block}
                  count={fields.length}
                  errors={meta.errors}
                  syncCount={opt.count}
                  syncErrors={opt.errors}
                />
                {fields.map((field, index) => {
                  const rowEl = (
                    <FormListWorkerRow
                      pool={poolRef.current}
                      itemKey={String(field.key)}
                      rowIndex={field.name}
                      rowKeyNum={field.key}
                      count={fields.length}
                      operationRef={operationRef}
                      newItemDefaultsRef={newItemDefaultsRef}
                    />
                  );
                  if (!hasActions) {
                    return <React.Fragment key={field.key}>{rowEl}</React.Fragment>;
                  }
                  return (
                    <div
                      key={field.key}
                      className="ticl-form-list-row"
                      style={{display: 'flex', alignItems: 'flex-start', gap: 8}}
                    >
                      <div style={{flex: 1, minWidth: 0}}>{rowEl}</div>
                      {effectiveAllowReorder ? (
                        <>
                          <Button
                            size="small"
                            type="text"
                            className="ticl-form-list-move-up"
                            icon={<ArrowUpOutlined />}
                            disabled={index === 0}
                            onClick={() => {
                              if (index > 0) operation.move(index, index - 1);
                            }}
                          />
                          <Button
                            size="small"
                            type="text"
                            className="ticl-form-list-move-down"
                            icon={<ArrowDownOutlined />}
                            disabled={index === fields.length - 1}
                            onClick={() => {
                              if (index < fields.length - 1) operation.move(index, index + 1);
                            }}
                          />
                        </>
                      ) : null}
                      {effectiveAllowRemove ? (
                        <Button
                          size="small"
                          type="text"
                          danger
                          className="ticl-form-list-remove"
                          icon={<DeleteOutlined />}
                          disabled={atMin}
                          onClick={() => operation.remove(field.name)}
                        />
                      ) : null}
                    </div>
                  );
                })}
                <Form.ErrorList errors={meta.errors} warnings={meta.warnings} />
                {effectiveAllowAdd ? (
                  <Button
                    type="dashed"
                    block
                    className="ticl-form-list-add"
                    icon={<PlusOutlined />}
                    disabled={atMax}
                    onClick={() => operation.add(cloneDefaultValue(newItemDefaultsRef.current))}
                  >
                    {addLabel}
                  </Button>
                ) : null}
              </>
            );
          }}
        </Form.List>
      ) : null}
    </div>
  );
}

const formListOptional: Record<string, PropDesc> = {
  newItemDefaults: {name: 'newItemDefaults', type: 'any'},
  allowReorder: {name: 'allowReorder', type: 'toggle', default: false},
  minCount: {name: 'minCount', type: 'number', min: 0, step: 1},
  maxCount: {name: 'maxCount', type: 'number', min: 0, step: 1},
  add: {name: 'add', type: 'event'},
  count: {name: 'count', type: 'number', readonly: true},
  errors: {name: 'errors', type: 'array', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'form-list',
    icon: 'svg:list',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'name', type: 'any', types: ['string', 'array'], pinned: true},
      {name: 'itemWorker', type: 'worker'},
      {name: 'initialValue', type: 'array'},
      {name: 'rules', type: 'array'},
      {name: 'allowAdd', type: 'toggle', default: true},
      {name: 'allowRemove', type: 'toggle', default: true},
      {name: 'addText', type: 'string', default: 'Add'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: formListOptional,
    optionalSuggestions: ['newItemDefaults', 'allowReorder', 'minCount', 'maxCount', 'add', 'count', 'errors'],
    init: {name: 'items', allowAdd: true, allowRemove: true, addText: 'Add Item'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiFormList}}
);
