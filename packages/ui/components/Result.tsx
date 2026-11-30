import React from 'react';
import {Result, type ResultProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const resultStatuses = ['info', 'success', 'error', 'warning', '403', '404', '500'] as const;

const resultPropMap = {
  status: {value: UiValues.optionalSelect, options: resultStatuses},
  title: {value: UiValues.any},
  subTitle: {value: UiValues.any},
  icon: {value: UiValues.any},
  extra: {value: UiValues.any},
};

const resultOmitKeys = new Set(['children', 'ref']);

export function UiResult({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp(block);
  const {status, title, subTitle, icon, extra} = useBlockProps(block, resultPropMap);

  const shortcuts: Record<string, unknown> = {
    status: status as ResultProps['status'],
    title: title !== undefined ? renderUiNode(title) : undefined,
    subTitle: subTitle !== undefined ? renderUiNode(subTitle) : undefined,
    icon: icon !== undefined ? renderUiNode(icon) : undefined,
    extra: extra !== undefined ? renderUiNode(extra) : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: resultOmitKeys});

  return wrap(
    <Result ref={ref as React.Ref<any>} {...(mergedProps as ResultProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Result>
  );
}

const resultOptional: Record<string, PropDesc> = {
  icon: {name: 'icon', type: 'any'},
  extra: {name: 'extra', type: 'any'},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'result',
    icon: 'antd:check-circle',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'status', type: 'select', options: resultStatuses, default: 'info'},
      {name: 'title', type: 'any'},
      {name: 'subTitle', type: 'any'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: resultOptional,
    optionalSuggestions: ['icon', 'extra', 'addons'],
    init: {title: 'Result'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiResult}}
);
