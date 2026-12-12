import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode} from 'react';
import {Block} from '@ticlo/core';
import {useControlValue, type UseControlValueOptions} from '@ticlo/react';

export interface UiFormFieldContextValue {
  readonly value: unknown;
  readonly onChange: (nextValue: unknown) => void;
  readonly id?: string;
}

export const UiFormFieldContext = createContext<UiFormFieldContextValue | null>(null);

export interface UiFormListRowContextValue {
  readonly index: number;
  readonly key: number;
}

export const UiFormListRowContext = createContext<UiFormListRowContextValue | null>(null);

export interface FormFieldBridgeProps {
  children: ReactNode;
  valuePropName?: string;
  trigger?: string;
  id?: string;
  [key: string]: unknown;
}

/**
 * Receives Ant Design `Form.Item` injected field props via `cloneElement` and exposes them
 * to nested `@ticlo/ui` controls across `<TicloComp>` and `#addon` boundaries via context.
 */
export function FormFieldBridge({
  children,
  valuePropName = 'value',
  trigger = 'onChange',
  id,
  ...rest
}: FormFieldBridgeProps) {
  const value = rest[valuePropName];
  const rawOnChange = rest[trigger];
  const onChangeRef = useRef<((nextValue: unknown) => void) | undefined>(undefined);
  onChangeRef.current = typeof rawOnChange === 'function' ? (rawOnChange as (nextValue: unknown) => void) : undefined;

  const stableOnChange = useCallback((nextValue: unknown) => {
    onChangeRef.current?.(nextValue);
  }, []);

  const contextValue = useMemo<UiFormFieldContextValue>(
    () => ({value, onChange: stableOnChange, id}),
    [value, stableOnChange, id]
  );

  const onBlur = typeof rest.onBlur === 'function' ? (rest.onBlur as React.FocusEventHandler<HTMLDivElement>) : null;

  return (
    <UiFormFieldContext.Provider value={contextValue}>
      {onBlur ? <div onBlur={onBlur}>{children}</div> : children}
    </UiFormFieldContext.Provider>
  );
}

export interface UseUiFormControlOptions<T> extends UseControlValueOptions {
  /** Parse raw Form store values (e.g. ISO strings in `initialValues`) into the control's expected type. */
  parse?: (raw: unknown) => T;
}

/**
 * Coordinate a Data Entry control's value between its Block property and an enclosing `ui:form-item`.
 * When not inside a named `ui:form-item`, behaves identically to `useControlValue` with zero extra allocations.
 */
export function useUiFormControl<T>(
  block: Block,
  propName: string,
  externalValue: T,
  options?: UseUiFormControlOptions<T>
): readonly [T, (nextValue: T) => void, boolean, UiFormFieldContextValue | null] {
  const [blockValue, setBlockValue, isBound] = useControlValue(block, propName, externalValue, options);
  const formField = useContext(UiFormFieldContext);
  const parse = options?.parse;

  const formFieldRef = useRef(formField);
  formFieldRef.current = formField;
  const isBoundRef = useRef(isBound);
  isBoundRef.current = isBound;

  const formRawValue = formField?.value;
  const formValue = useMemo<T>(() => {
    if (formRawValue === undefined) return undefined as T;
    return parse ? parse(formRawValue) : (formRawValue as T);
  }, [formRawValue, parse]);

  const effectiveValue = formField && !isBound ? formValue : blockValue;

  // Unbound form fields: mirror Form store changes (initialValues, setFieldsValue, resetFields) to Block output.
  useEffect(() => {
    if (!formField || isBound || !block) return;
    const prop = block.getProperty(propName, false);
    const currentPropValue = prop ? prop.getValue() : undefined;
    if (!Object.is(currentPropValue, formValue)) {
      setBlockValue(formValue);
    }
  }, [formField, isBound, block, propName, formValue, setBlockValue]);

  // Bound controls inside a Form.Item: sync external flow value into the Form store for validation and submission.
  useEffect(() => {
    if (!formField || !isBound) return;
    if (!Object.is(formField.value, blockValue)) {
      formField.onChange(blockValue);
    }
  }, [formField, isBound, blockValue]);

  const setValue = useCallback(
    (nextValue: T) => {
      const currentFormField = formFieldRef.current;
      if (currentFormField && !isBoundRef.current) {
        currentFormField.onChange(nextValue);
      }
      setBlockValue(nextValue);
    },
    [setBlockValue]
  );

  return [effectiveValue, setValue, isBound, formField] as const;
}
