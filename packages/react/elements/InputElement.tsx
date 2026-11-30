import {Block, DataMap, FunctionDesc, globalFunctions, PropDesc} from '@ticlo/core';
import {useTicloComp} from '../hooks/useTicloComp.ts';
import {useControlValue} from '../hooks/useControlValue.ts';
import {Values} from '../comp/Values.ts';
import {useBlockConfigs} from '../hooks/useBlockConfigs.ts';
import {useResolvedFilePath} from '../hooks/useResolvedFilePath.ts';
import React, {useMemo} from 'react';
import {metaKey, renderChildren} from '../comp/Component.tsx';
import {elementAttributes, elementClassProperty, elementConfigs, elementStyleProperty} from '../comp/CommontProps.ts';
import {parseSelectOptions, selectOptionsProperty} from '../comp/Options.ts';

const optional: {[key: string]: PropDesc} = {
  output: {name: 'output', type: 'any', types: ['number', 'string'], readonly: true, pinned: true},
  accept: {name: 'accept', type: 'string'},
  alt: {name: 'alt', type: 'string'},
  autoComplete: {name: 'autoComplete', type: 'string'},
  autoFocus: {name: 'autoFocus', type: 'toggle'},
  capture: {name: 'capture', type: 'any', types: ['toggle', 'string']}, // https://www.w3.org/TR/html-media-capture/#the-capture-attribute
  checked: {name: 'checked', type: 'toggle'},
  crossOrigin: {name: 'crossOrigin', type: 'string'},
  disabled: {name: 'disabled', type: 'toggle'},
  form: {name: 'form', type: 'string'},
  formAction: {name: 'formAction', type: 'string'},
  formEncType: {name: 'formEncType', type: 'string'},
  formMethod: {name: 'formMethod', type: 'string'},
  formNoValidate: {name: 'formNoValidate', type: 'toggle'},
  formTarget: {name: 'formTarget', type: 'string'},
  height: {name: 'height', type: 'any', types: ['number', 'string']},
  list: {name: 'list', type: 'string'},
  max: {name: 'max', type: 'any', types: ['number', 'string']},
  maxLength: {name: 'maxLength', type: 'number'},
  min: {name: 'min', type: 'any', types: ['number', 'string']},
  minLength: {name: 'minLength', type: 'number'},
  multiple: {name: 'multiple', type: 'toggle'},
  name: {name: 'name', type: 'string'},
  pattern: {name: 'pattern', type: 'string'},
  placeholder: {name: 'placeholder', type: 'string'},
  readOnly: {name: 'readOnly', type: 'toggle'},
  required: {name: 'required', type: 'toggle'},
  size: {name: 'size', type: 'number'},
  src: {name: 'src', type: 'file-path'},
  step: {name: 'step', type: 'any', types: ['number', 'string']},
  width: {name: 'width', type: 'any', types: ['number', 'string']},
};

const inputOptions = {
  noChildren: true,
};

function splitOptionalHandlers<E>(optionalHandlers: Record<string, unknown>) {
  const {
    output: _output,
    onChange: optionalOnChange,
    ...restHandlers
  } = optionalHandlers as {
    output?: unknown;
    onChange?: (event: E) => void;
    [key: string]: unknown;
  };
  return {optionalOnChange, restHandlers};
}

const inputElementDesc: FunctionDesc = {
  name: 'input',
  icon: '^:in',
  base: 'react:element',
  attributes: elementAttributes,
  tags: ['react-comp'],
  properties: [
    {
      name: 'value',
      type: 'any',
      types: ['string', 'number'],
    },
    {
      name: 'type',
      type: 'select',
      options: [
        'text',
        'number',
        'password',
        'email',
        'tel',
        'url',
        'date',
        'datetime-local',
        'month',
        'time',
        'week',
        'file',
        'checkbox',
        'radio',
        'range',
        'color',
        'search',
        'submit',
        'reset',
        'button',
      ],
    },
    elementClassProperty,
    elementStyleProperty,
  ],
  optional,
  optionalSuggestions: [
    'output',
    'placeholder',
    'disabled',
    'checked',
    'onChange',
    'required',
    'name',
    'min',
    'max',
    'step',
  ],
  category: 'react:elements',
};
const inputPropMap = {
  value: {value: Values.strOrNum},
  checked: {value: Values.boolean},
  type: {value: Values.string},
};
function InputElement({block}: {block: Block}) {
  const {style, className, optionalHandlers} = useTicloComp(block, inputOptions);
  const {value, checked, type} = useBlockConfigs(block, inputPropMap);
  const {optionalOnChange, restHandlers} = splitOptionalHandlers<React.ChangeEvent<HTMLInputElement>>(optionalHandlers);
  const isCheckable = type === 'checkbox' || type === 'radio';
  const isFile = type === 'file';
  const isButton = type === 'button' || type === 'submit' || type === 'reset' || type === 'image';
  const [controlValue, setLocalValue] = useControlValue(block, 'value', value, {
    outputName: !isCheckable && !isFile && !isButton ? 'output' : false,
  });
  const [controlChecked, setLocalChecked] = useControlValue(block, 'checked', checked, {
    outputName: isCheckable ? 'output' : false,
  });
  const hasOptionalSrc = 'src' in restHandlers;
  const resolvedSrc = useResolvedFilePath(
    block,
    hasOptionalSrc && typeof restHandlers.src === 'string' ? restHandlers.src : undefined
  );
  return (
    <input
      {...(isFile ? undefined : isButton || isCheckable ? {value} : {value: controlValue ?? ''})}
      {...(isCheckable ? {checked: Boolean(controlChecked)} : undefined)}
      type={type}
      style={style}
      className={className}
      {...restHandlers}
      onChange={(event) => {
        if (isCheckable) {
          setLocalChecked(event.target.checked);
          block.updateValue('output', event.target.checked);
        } else {
          if (!isFile && !isButton) {
            setLocalValue(event.target.value);
          }
          block.updateValue('output', event.target.value);
        }
        if (typeof optionalOnChange === 'function') optionalOnChange(event);
      }}
      {...(hasOptionalSrc ? {src: resolvedSrc} : undefined)}
    />
  );
}
globalFunctions.addFactory(null, inputElementDesc, 'react', undefined, {
  meta: {[metaKey]: InputElement},
});

const textareaOptional: {[key: string]: PropDesc} = {
  output: {name: 'output', type: 'any', types: ['string'], readonly: true, pinned: true},
  autoComplete: {name: 'autoComplete', type: 'string'},
  autoFocus: {name: 'autoFocus', type: 'toggle'},
  cols: {name: 'cols', type: 'number'},
  disabled: {name: 'disabled', type: 'toggle'},
  form: {name: 'form', type: 'string'},
  maxLength: {name: 'maxLength', type: 'number'},
  minLength: {name: 'minLength', type: 'number'},
  name: {name: 'name', type: 'string'},
  placeholder: {name: 'placeholder', type: 'string'},
  readOnly: {name: 'readOnly', type: 'toggle'},
  required: {name: 'required', type: 'toggle'},
  rows: {name: 'rows', type: 'number'},
  wrap: {name: 'wrap', type: 'select', options: ['soft', 'hard']},
};

const textareaPropMap = {
  value: {value: Values.string},
};

const textareaElementDesc: FunctionDesc = {
  name: 'textarea',
  icon: '13^:txt',
  base: 'react:element',
  attributes: elementAttributes,
  tags: ['react-comp'],
  childrenTags: ['react-comp'],
  properties: [{name: 'value', type: 'string'}, elementClassProperty, elementStyleProperty],
  optional: textareaOptional,
  optionalSuggestions: [
    'output',
    'placeholder',
    'disabled',
    'rows',
    'cols',
    'onChange',
    'required',
    'maxLength',
    'name',
  ],
  category: 'react:elements',
};

function TextareaElement({block}: {block: Block}) {
  const {style, className, children, optionalHandlers} = useTicloComp(block);
  const {value} = useBlockConfigs(block, textareaPropMap);
  const [controlValue, setLocalValue] = useControlValue(block, 'value', value);
  const {optionalOnChange, restHandlers} =
    splitOptionalHandlers<React.ChangeEvent<HTMLTextAreaElement>>(optionalHandlers);
  return (
    <textarea
      value={controlValue ?? ''}
      style={style}
      className={className}
      {...restHandlers}
      onChange={(event) => {
        setLocalValue(event.target.value);
        block.updateValue('output', event.target.value);
        if (typeof optionalOnChange === 'function') optionalOnChange(event);
      }}
    >
      {renderChildren(children)}
    </textarea>
  );
}
globalFunctions.addFactory(null, textareaElementDesc, 'react', undefined, {
  meta: {[metaKey]: TextareaElement},
});

const selectOptional: {[key: string]: PropDesc} = {
  output: {name: 'output', type: 'any', types: ['string', 'number', 'array'], readonly: true, pinned: true},
  autoComplete: {name: 'autoComplete', type: 'string'},
  autoFocus: {name: 'autoFocus', type: 'toggle'},
  disabled: {name: 'disabled', type: 'toggle'},
  form: {name: 'form', type: 'string'},
  multiple: {name: 'multiple', type: 'toggle'},
  name: {name: 'name', type: 'string'},
  required: {name: 'required', type: 'toggle'},
  size: {name: 'size', type: 'number'},
};

const selectPropMap = {
  options: {value: Values.any},
  value: {value: Values.any},
  multiple: {value: Values.boolean},
};

const selectElementDesc: FunctionDesc = {
  name: 'select',
  icon: '13^:sel',
  base: 'react:element',
  attributes: elementAttributes,
  tags: ['react-comp'],
  childrenTags: ['react-comp'],
  properties: [selectOptionsProperty, {name: 'value', type: 'any'}, elementClassProperty, elementStyleProperty],
  optional: selectOptional,
  optionalSuggestions: ['output', 'disabled', 'multiple', 'onChange', 'required', 'name', 'size'],
  category: 'react:elements',
};

function SelectElement({block}: {block: Block}) {
  const {style, className, children, optionalHandlers} = useTicloComp(block);
  const {options, value, multiple} = useBlockConfigs(block, selectPropMap);
  const [controlValue, setLocalValue] = useControlValue(block, 'value', value);
  const parsedOptions = useMemo(() => parseSelectOptions(options), [options]);
  const {optionalOnChange, restHandlers} =
    splitOptionalHandlers<React.ChangeEvent<HTMLSelectElement>>(optionalHandlers);
  const selectValue = multiple
    ? Array.isArray(controlValue)
      ? controlValue.map(String)
      : controlValue !== undefined
        ? [String(controlValue)]
        : []
    : controlValue !== undefined
      ? String(controlValue)
      : '';
  return (
    <select
      value={selectValue}
      multiple={multiple}
      style={style}
      className={className}
      {...restHandlers}
      onChange={(event) => {
        if (event.target.multiple) {
          const val = Array.from(event.target.selectedOptions, (option) => option.value);
          setLocalValue(val);
          block.updateValue('output', val);
        } else {
          setLocalValue(event.target.value);
          block.updateValue('output', event.target.value);
        }
        if (typeof optionalOnChange === 'function') optionalOnChange(event);
      }}
    >
      {parsedOptions?.map((option, index) => {
        if (!option || typeof option !== 'object') return null;
        const optionValue = option.value;
        if (typeof optionValue !== 'string' && typeof optionValue !== 'number') return null;
        const optionLabel =
          typeof option.label === 'string' || typeof option.label === 'number' ? option.label : String(optionValue);
        return (
          <option key={`${String(optionValue)}-${index}`} value={optionValue} disabled={Boolean(option.disabled)}>
            {optionLabel}
          </option>
        );
      })}
      {renderChildren(children)}
    </select>
  );
}
globalFunctions.addFactory(null, selectElementDesc, 'react', undefined, {
  meta: {[metaKey]: SelectElement},
});
