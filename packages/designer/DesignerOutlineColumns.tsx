import React, {useContext, useMemo, useSyncExternalStore} from 'react';
import {BlockOutlined, EyeInvisibleOutlined, LockOutlined, SafetyOutlined} from '@ant-design/icons';
import {
  Block,
  BlockIO,
  hasAttributeDesc,
  type BlockProperty,
  type ClientConn,
  type Flow,
  type FunctionDesc,
} from '@ticlo/core';
import {translateEditor, translateProperty} from '@ticlo/core/editor.ts';
import type {PropListener} from '@ticlo/core/block/Dispatcher.ts';
import {Library} from '@ticlo/core/block/Library.ts';
import {useBlockValue} from '@ticlo/react';
import {TicloI18NContext} from '@ticlo/editor/component/LayoutContext.ts';
import type {NodeTreeItem} from '@ticlo/editor/node-tree/NodeTree.tsx';
import {requestCallbacks} from '@ticlo/editor/util/RequestCallbacks.ts';
import {getBlockDesc} from './StageDrop.ts';

type DesignerAttr = '@d-lock' | '@d-seal' | '@d-hide';

function attrTitle(attr: DesignerAttr, fallback: string): string {
  const translated = translateProperty('', attr);
  return translated === attr ? fallback : translated;
}

function resolveBlock(flow: Flow | null, main: Block | null, key: string): Block | null {
  if (flow) {
    const flowPath = flow.getFullPath();
    if (key === flowPath) return flow;
    if (key.startsWith(`${flowPath}.`)) {
      const value = flow.queryValue(key.slice(flowPath.length + 1));
      return value instanceof Block ? value : null;
    }
  }
  if (main) {
    const mainPath = main.getFullPath();
    if (key === mainPath) return main;
    if (key.startsWith(`${mainPath}.`)) {
      const value = main.queryValue(key.slice(mainPath.length + 1));
      return value instanceof Block ? value : null;
    }
  }
  if (flow) {
    const value = Library.rootOf(flow).queryValue(key);
    return value instanceof Block ? value : null;
  }
  return null;
}

const noop = () => {};
const falseStore = {
  getSnapshot: () => false,
  subscribe: () => noop,
};

function hasHiddenDirectChild(block: Block, tags: readonly string[]): boolean {
  for (const prop of block._props.values()) {
    if (prop instanceof BlockIO && prop._saved instanceof Block && prop._saved._prop === prop) {
      if (!getBlockDesc(prop._saved)?.tags?.some((tag) => tags.includes(tag))) {
        return true;
      }
    }
  }
  return false;
}

function useHasHiddenChildren(block: Block | null, tags: readonly string[] | undefined): boolean {
  const store = useMemo(() => {
    if (!block || !tags?.length || block._destroyed) return falseStore;
    const compute = () => (block._destroyed ? false : hasHiddenDirectChild(block, tags));
    return {
      getSnapshot: compute,
      subscribe: (onChange: () => void) => {
        if (block._destroyed) return noop;
        let current = compute();
        const childIsListeners = new Map<Block, {prop: BlockProperty; listener: PropListener<unknown>}>();
        const notifyIfChanged = () => {
          const next = compute();
          if (next !== current) {
            current = next;
            onChange();
          }
        };
        const syncChildListeners = () => {
          const active = new Set<Block>();
          if (!block._destroyed) {
            for (const prop of block._props.values()) {
              if (prop instanceof BlockIO && prop._saved instanceof Block && prop._saved._prop === prop) {
                active.add(prop._saved);
              }
            }
          }
          for (const [child, entry] of childIsListeners) {
            if (!active.has(child)) {
              entry.prop.unlisten(entry.listener);
              childIsListeners.delete(child);
            }
          }
          for (const child of active) {
            if (!childIsListeners.has(child) && !child._destroyed) {
              const prop = child.getProperty('#is', true);
              const listener: PropListener<unknown> = {onChange: notifyIfChanged};
              childIsListeners.set(child, {prop, listener});
              prop.listen(listener);
            }
          }
        };
        const blockWatcher = {
          onChildChange(property: BlockProperty) {
            if (property instanceof BlockIO) {
              syncChildListeners();
              notifyIfChanged();
            }
          },
        };
        block.watch(blockWatcher);
        syncChildListeners();
        return () => {
          block.unwatch(blockWatcher);
          for (const entry of childIsListeners.values()) {
            entry.prop.unlisten(entry.listener);
          }
          childIsListeners.clear();
        };
      },
    };
  }, [block, tags]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

const AttributeToggleCell = React.memo(function AttributeToggleCell({
  block,
  conn,
  path,
  attr,
  colClass,
  supported,
  title,
  icon,
}: {
  block: Block | null;
  conn: ClientConn;
  path: string;
  attr: DesignerAttr;
  colClass: string;
  supported: boolean;
  title: string;
  icon: React.ReactNode;
}) {
  const active = Boolean(useBlockValue(supported ? block : undefined, attr));
  if (!supported) {
    return <div className={`ticl-d-outline-col ${colClass} ticl-d-outline-col-empty`} />;
  }
  const next = active ? undefined : true;
  const canEdit = conn.getEditPolicyView().can({cmd: 'set', path: `${path}.${attr}`, value: next});
  const className = `ticl-d-outline-col ${colClass} ticl-d-outline-toggle${
    active ? ' ticl-d-outline-active' : ''
  }${canEdit ? '' : ' ticl-d-outline-disabled'}`;
  const onClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!canEdit) return;
    conn.setValue(`${path}.${attr}`, next);
  };
  return (
    <div className={className} title={title} onClick={onClick}>
      {icon}
    </div>
  );
});

const HiddenChildrenCell = React.memo(function HiddenChildrenCell({
  block,
  tags,
  item,
  title,
  onOpenFlow,
}: {
  block: Block | null;
  tags?: readonly string[];
  item: NodeTreeItem;
  title: string;
  onOpenFlow?: (path: string, onSave: () => void) => void;
}) {
  const hasHidden = useHasHiddenChildren(block, tags);
  if (!hasHidden) {
    return <div className="ticl-d-outline-col-flow ticl-d-outline-col-empty" />;
  }
  const canOpen = Boolean(onOpenFlow);
  const onClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!onOpenFlow) return;
    onOpenFlow(
      item.key,
      item.canApply
        ? () => {
            item.getConn().applyFlowChange(item.key, undefined, requestCallbacks);
          }
        : null
    );
  };
  return (
    <div
      className={`ticl-d-outline-col-flow ticl-d-outline-flow-active${canOpen ? '' : ' ticl-d-outline-disabled'}`}
      title={title}
      onClick={onClick}
    >
      <BlockOutlined />
    </div>
  );
});

export interface DesignerOutlineColumnsProps {
  item: NodeTreeItem;
  desc: FunctionDesc;
  flow: Flow | null;
  main: Block | null;
  tags?: readonly string[];
  isAncestor?: boolean;
  onOpenFlow?: (path: string, onSave: () => void) => void;
}

export const DesignerOutlineColumns = React.memo(function DesignerOutlineColumns({
  item,
  desc,
  flow,
  main,
  tags,
  isAncestor,
  onOpenFlow,
}: DesignerOutlineColumnsProps) {
  useContext(TicloI18NContext);
  const block = resolveBlock(flow, main, item.key);
  const conn = item.getConn();
  return (
    <div className="ticl-d-outline-cols">
      <AttributeToggleCell
        block={block}
        conn={conn}
        path={item.key}
        attr="@d-lock"
        colClass="ticl-d-outline-col-lock"
        supported={!isAncestor && hasAttributeDesc(desc, '@d-lock')}
        title={attrTitle('@d-lock', 'Lock')}
        icon={<LockOutlined />}
      />
      <AttributeToggleCell
        block={block}
        conn={conn}
        path={item.key}
        attr="@d-seal"
        colClass="ticl-d-outline-col-seal"
        supported={!isAncestor && hasAttributeDesc(desc, '@d-seal')}
        title={attrTitle('@d-seal', 'Seal')}
        icon={<SafetyOutlined />}
      />
      <AttributeToggleCell
        block={block}
        conn={conn}
        path={item.key}
        attr="@d-hide"
        colClass="ticl-d-outline-col-hide"
        supported={!isAncestor && hasAttributeDesc(desc, '@d-hide')}
        title={attrTitle('@d-hide', 'Hide')}
        icon={<EyeInvisibleOutlined />}
      />
      <HiddenChildrenCell
        block={block}
        tags={tags}
        item={item}
        title={translateEditor('Open Flow')}
        onOpenFlow={onOpenFlow}
      />
    </div>
  );
});
