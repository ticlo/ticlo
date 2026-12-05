import React, {useMemo} from 'react';
import {Tree, type TreeDataNode, type TreeProps} from 'antd';
import type {DirectoryTreeProps, ExpandAction} from 'antd/es/tree/DirectoryTree.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const directoryExpandActions = ['click', 'doubleClick'] as const;

const treePropMap = {
  treeData: {value: UiValues.optionalArray},
  selectedKeys: {value: UiValues.optionalArray},
  checkedKeys: {value: UiValues.any},
  expandedKeys: {value: UiValues.optionalArray},
  checkable: {value: UiValues.optionalBoolean},
  multiple: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const treeOptionalMap = {
  checkStrictly: {value: UiValues.optionalBoolean},
  selectable: {value: UiValues.optionalBoolean},
  showLine: {value: UiValues.optionalBoolean},
  showIcon: {value: UiValues.optionalBoolean},
  blockNode: {value: UiValues.optionalBoolean},
  autoExpandParent: {value: UiValues.optionalBoolean},
  fieldNames: {value: UiValues.optionalObject},
  expandAction: {value: UiValues.any},
  checkedKeysOutput: UiOptional.output,
  expandedKeysOutput: UiOptional.output,
  onSelect: UiOptional.event,
  onCheck: UiOptional.event,
  onExpand: UiOptional.event,
};

const treeOmitKeys = new Set(['children', 'ref', 'style', 'className']);

const sampleTreeData: TreeDataNode[] = [
  {
    key: 'parent',
    title: 'Parent',
    children: [
      {key: 'child1', title: 'Child 1'},
      {key: 'child2', title: 'Child 2'},
    ],
  },
];

function projectTreeNode(node: unknown): Record<string, unknown> | undefined {
  if (!node || typeof node !== 'object') return undefined;
  const n = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof n.key === 'string' || typeof n.key === 'number') out.key = n.key;
  if (typeof n.title === 'string' || typeof n.title === 'number') out.title = n.title;
  if (typeof n.value === 'string' || typeof n.value === 'number') out.value = n.value;
  if (typeof n.disabled === 'boolean') out.disabled = n.disabled;
  if (typeof n.isLeaf === 'boolean') out.isLeaf = n.isLeaf;
  return out;
}

function TreeBase({block, isDirectory}: {block: Block; isDirectory: boolean}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {
    treeData,
    selectedKeys,
    checkedKeys: rawCheckedKeys,
    expandedKeys,
    checkable,
    multiple,
    disabled,
  } = useBlockProps(block, treePropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, treeOptionalMap);

  const normalizedCheckedInput = useMemo(() => {
    if (Array.isArray(rawCheckedKeys)) return rawCheckedKeys;
    if (
      rawCheckedKeys &&
      typeof rawCheckedKeys === 'object' &&
      Array.isArray((rawCheckedKeys as {checked?: unknown}).checked)
    ) {
      return rawCheckedKeys;
    }
    return undefined;
  }, [rawCheckedKeys]);

  const [controlSelectedKeys, setSelectedKeys] = useControlValue(block, 'selectedKeys', selectedKeys);
  const [controlCheckedKeys, setCheckedKeys] = useControlValue(block, 'checkedKeys', normalizedCheckedInput, {
    outputName: opt.checkedKeysOutput ? 'checkedKeysOutput' : false,
  });
  const [controlExpandedKeys, setExpandedKeys] = useControlValue(block, 'expandedKeys', expandedKeys, {
    outputName: opt.expandedKeysOutput ? 'expandedKeysOutput' : false,
  });

  const handleSelect: NonNullable<TreeProps['onSelect']> = (nextSelectedKeys, info) => {
    setSelectedKeys(nextSelectedKeys as unknown[]);
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(nextSelectedKeys, info);
    }
    if (opt.onSelect) {
      emitUiEvent(block, 'onSelect', 'select', {
        selectedKeys: projectScalarObject(nextSelectedKeys),
        selected: info?.selected,
        node: projectTreeNode(info?.node),
      });
    }
  };

  const handleCheck: NonNullable<TreeProps['onCheck']> = (nextChecked, info) => {
    setCheckedKeys(nextChecked);
    const projectedChecked = opt.checkedKeysOutput || opt.onCheck ? projectScalarObject(nextChecked) : undefined;
    if (opt.checkedKeysOutput) {
      block.updateValue('checkedKeysOutput', projectedChecked);
    }
    if (typeof nativeProps?.onCheck === 'function') {
      nativeProps.onCheck(nextChecked, info);
    }
    if (opt.onCheck) {
      emitUiEvent(block, 'onCheck', 'check', {
        checkedKeys: projectedChecked,
        halfCheckedKeys: projectScalarObject(info?.halfCheckedKeys),
        checked: info?.checked,
        node: projectTreeNode(info?.node),
      });
    }
  };

  const handleExpand: NonNullable<TreeProps['onExpand']> = (nextExpandedKeys, info) => {
    setExpandedKeys(nextExpandedKeys as unknown[]);
    if (opt.expandedKeysOutput) {
      block.updateValue('expandedKeysOutput', nextExpandedKeys);
    }
    if (typeof nativeProps?.onExpand === 'function') {
      nativeProps.onExpand(nextExpandedKeys, info);
    }
    if (opt.onExpand) {
      emitUiEvent(block, 'onExpand', 'expand', {
        expandedKeys: projectScalarObject(nextExpandedKeys),
        expanded: info?.expanded,
        node: projectTreeNode(info?.node),
      });
    }
  };

  const shortcuts: Record<string, unknown> = {
    treeData: treeData as TreeDataNode[] | undefined,
    checkable,
    multiple,
    disabled,
    checkStrictly: opt.checkStrictly,
    selectable: opt.selectable,
    showLine: opt.showLine,
    showIcon: opt.showIcon,
    blockNode: opt.blockNode,
    autoExpandParent: opt.autoExpandParent,
    fieldNames: opt.fieldNames as TreeProps['fieldNames'],
    onSelect: handleSelect,
    onCheck: handleCheck,
    onExpand: handleExpand,
  };
  if (controlSelectedKeys !== undefined) {
    shortcuts.selectedKeys = controlSelectedKeys as React.Key[];
  }
  if (controlCheckedKeys !== undefined) {
    shortcuts.checkedKeys = controlCheckedKeys as TreeProps['checkedKeys'];
  }
  if (controlExpandedKeys !== undefined) {
    shortcuts.expandedKeys = controlExpandedKeys as React.Key[];
  }
  if (isDirectory && opt.expandAction !== undefined) {
    shortcuts.expandAction = opt.expandAction as ExpandAction;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: treeOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      {isDirectory ? (
        <Tree.DirectoryTree {...(mergedProps as DirectoryTreeProps)} />
      ) : (
        <Tree {...(mergedProps as TreeProps)} />
      )}
    </div>
  );
}

export function UiTree({block}: {block: Block}) {
  return <TreeBase block={block} isDirectory={false} />;
}

export function UiDirectoryTree({block}: {block: Block}) {
  return <TreeBase block={block} isDirectory />;
}

const commonTreeProperties: PropDesc[] = [
  {name: 'treeData', type: 'array'},
  {name: 'selectedKeys', type: 'array', pinned: true},
  {name: 'checkedKeys', type: 'any', types: ['array', 'object']},
  {name: 'expandedKeys', type: 'array'},
  {name: 'checkable', type: 'toggle'},
  {name: 'multiple', type: 'toggle'},
  {name: 'disabled', type: 'toggle'},
  uiStyleProperty,
  uiClassProperty,
];

const commonTreeOptional: Record<string, PropDesc> = {
  checkStrictly: {name: 'checkStrictly', type: 'toggle'},
  selectable: {name: 'selectable', type: 'toggle', default: true},
  showLine: {name: 'showLine', type: 'toggle'},
  showIcon: {name: 'showIcon', type: 'toggle'},
  blockNode: {name: 'blockNode', type: 'toggle'},
  autoExpandParent: {name: 'autoExpandParent', type: 'toggle', default: true},
  fieldNames: {name: 'fieldNames', type: 'object'},
  checkedKeysOutput: {name: 'checkedKeysOutput', type: 'any', readonly: true},
  expandedKeysOutput: {name: 'expandedKeysOutput', type: 'array', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onCheck: {name: 'onCheck', type: 'event', readonly: true},
  onExpand: {name: 'onExpand', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'tree',
    icon: 'antd:apartment',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: commonTreeProperties,
    optional: commonTreeOptional,
    optionalSuggestions: ['checkedKeysOutput', 'expandedKeysOutput', 'showLine', 'onSelect', 'onCheck'],
    init: {treeData: sampleTreeData},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTree}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'directory-tree',
    icon: 'antd:folder-open',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: commonTreeProperties,
    optional: {
      expandAction: {name: 'expandAction', type: 'any', types: ['select', 'toggle'], options: directoryExpandActions},
      ...commonTreeOptional,
    },
    optionalSuggestions: ['expandAction', 'checkedKeysOutput', 'onSelect', 'onCheck'],
    init: {treeData: sampleTreeData},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiDirectoryTree}}
);
