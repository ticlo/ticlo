import React, {useContext, useEffect, useMemo, useState} from 'react';
import {BlockOutlined, PlaySquareOutlined} from '@ant-design/icons';
import {ValueSubscriber, type ClientConn} from '@ticlo/core/editor.ts';
import {NodeTree, type NodeTreeOpenAction, type NodeTreePrefixRenderer} from '@ticlo/editor/node-tree/NodeTree.tsx';
import {NodeTreePane} from '@ticlo/editor/dock/node-tree/NodeTreePane.tsx';
import {t} from '@ticlo/editor/component/LocalizedLabel.tsx';
import {TicloCurrentFlowContext} from '@ticlo/editor/component/LayoutContext.ts';
import {getFuncModulePath} from '@ticlo/editor/util/FunctionModule.ts';
import {DesignerLayoutContextType, useActiveDesignerStage} from './DesignerContext.tsx';
import {DesignerOutlineColumns} from './DesignerOutlineColumns.tsx';

const treeStyle: React.CSSProperties = {height: '100%'};

function computeAncestorPaths(flowRoot: string | null | undefined, basePath: string | null | undefined): string[] {
  if (!flowRoot || !basePath || basePath === flowRoot || !basePath.startsWith(`${flowRoot}.`)) return [];
  const rest = basePath.slice(flowRoot.length + 1).split('.');
  const result = [flowRoot];
  let current = flowRoot;
  for (let i = 0; i < rest.length - 1; ++i) {
    current = `${current}.${rest[i]}`;
    result.push(current);
  }
  return result;
}

function useFlowRootPath(
  conn: ClientConn | undefined,
  basePath: string | undefined,
  knownFlowRoot: string | null
): string | null {
  const [subscribed, setSubscribed] = useState<{conn: ClientConn; basePath: string; path: string | null} | null>(null);
  useEffect(() => {
    if (knownFlowRoot != null || !conn || !basePath) return;
    const subscriber = new ValueSubscriber({
      onUpdate: (response) => {
        const path = getFuncModulePath(response.cache.value) ?? null;
        setSubscribed({conn, basePath, path});
      },
    });
    subscriber.subscribe(conn, `${basePath}.#flow`, true);
    return () => {
      subscriber.unsubscribe();
    };
  }, [conn, basePath, knownFlowRoot]);
  if (knownFlowRoot != null) return knownFlowRoot;
  return subscribed && subscribed.conn === conn && subscribed.basePath === basePath ? subscribed.path : null;
}

function useOpenActions(designFirst = false): NodeTreeOpenAction[] {
  const {designFlow, editFlow} = useContext(DesignerLayoutContextType);
  return useMemo(() => {
    const design = {
      key: 'design',
      label: t('Design'),
      icon: <PlaySquareOutlined />,
      onOpen: designFlow,
      functionIds: ['flow:main', 'flow:worker', 'flow:editor', 'flow:test-case'],
    };
    const flow = {key: 'open-flow', label: t('Open Flow'), icon: <BlockOutlined />, onOpen: editFlow};
    return (designFirst ? [design, flow] : [flow, design]).filter((action) => action.onOpen);
  }, [designFirst, designFlow, editFlow]);
}

export function DesignerNavigationTree(props: React.ComponentProps<typeof NodeTreePane>) {
  const openActions = useOpenActions(true);
  return <NodeTreePane onOpenStoredFlow={openActions[0]?.onOpen} {...props} openActions={openActions} />;
}

export function DesignerNodeTree() {
  const {activeStage: stage} = useContext(TicloCurrentFlowContext);
  const {editFlow} = useContext(DesignerLayoutContextType);
  const designerStage = useActiveDesignerStage();
  const designerFlow = designerStage?.flow ?? null;
  const designerMain = designerStage?.main ?? null;
  const nodeTreeTags = stage?.nodeTreeTags;
  const basePath = designerMain ? designerMain.getFullPath() : stage?.basePath;
  const basePaths = useMemo(() => (basePath == null ? [] : [basePath]), [basePath]);
  const knownFlowRoot = designerFlow ? designerFlow.getFullPath() : null;
  const flowRoot = useFlowRootPath(stage?.conn, basePath, knownFlowRoot);
  const ancestorPaths = useMemo(() => computeAncestorPaths(flowRoot, basePath), [flowRoot, basePath]);
  const openActions = useOpenActions();
  const renderItemPrefix = useMemo<NodeTreePrefixRenderer | undefined>(() => {
    if (!designerFlow || !designerMain) return undefined;
    return (item, desc, isAncestor) => (
      <DesignerOutlineColumns
        item={item}
        desc={desc}
        flow={designerFlow}
        main={designerMain}
        tags={nodeTreeTags}
        isAncestor={isAncestor}
        onOpenFlow={editFlow}
      />
    );
  }, [designerFlow, designerMain, nodeTreeTags, editFlow]);
  return (
    <div className="ticl-d-node-tree" style={treeStyle}>
      {stage?.conn && basePath != null ? (
        <NodeTree
          key={`${stage.id}:${designerMain?._blockId ?? ''}`}
          conn={stage.conn}
          basePaths={basePaths}
          ancestorPaths={ancestorPaths}
          expandPaths={designerStage ? basePaths : undefined}
          tags={nodeTreeTags}
          selectedKeys={stage.selection.paths}
          autoExpandSelected
          onSelect={stage.select}
          renderItemPrefix={renderItemPrefix}
          openActions={openActions}
          style={treeStyle}
        />
      ) : (
        <div className="ticl-d-outline-empty">{stage ? 'This stage has no component tree.' : 'No active stage.'}</div>
      )}
    </div>
  );
}
