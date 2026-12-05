import React, {useContext, useMemo} from 'react';
import {BuildOutlined, PlaySquareOutlined} from '@ant-design/icons';
import {NodeTree, type NodeTreeOpenAction, type NodeTreePrefixRenderer} from '@ticlo/editor/node-tree/NodeTree.tsx';
import {NodeTreePane} from '@ticlo/editor/dock/node-tree/NodeTreePane.tsx';
import {t} from '@ticlo/editor/component/LocalizedLabel.tsx';
import {TicloCurrentFlowContext} from '@ticlo/editor/component/LayoutContext.ts';
import {DesignerLayoutContextType, useActiveDesignerStage} from './DesignerContext.tsx';
import {DesignerOutlineColumns} from './DesignerOutlineColumns.tsx';

const treeStyle: React.CSSProperties = {height: '100%'};

function useOpenActions(designFirst = false): NodeTreeOpenAction[] {
  const {designFlow, editFlow} = useContext(DesignerLayoutContextType);
  return useMemo(() => {
    const design = {
      key: 'design',
      label: t('Design'),
      icon: <PlaySquareOutlined />,
      onOpen: designFlow,
      functionIds: ['flow:main', 'flow:worker'],
    };
    const flow = {key: 'open-flow', label: t('Open Flow'), icon: <BuildOutlined />, onOpen: editFlow};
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
  const openActions = useOpenActions();
  const renderItemPrefix = useMemo<NodeTreePrefixRenderer | undefined>(() => {
    if (!designerFlow || !designerMain) return undefined;
    return (item, desc) => (
      <DesignerOutlineColumns
        item={item}
        desc={desc}
        flow={designerFlow}
        main={designerMain}
        tags={nodeTreeTags}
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
