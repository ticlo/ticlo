import React, {useContext, useEffect, useState} from 'react';
import {SearchOutlined} from '@ant-design/icons';
import {Button} from 'antd';
import {
  getDisplayName,
  splitPathName,
  type BindingTarget,
  type ClientConn,
  type FunctionDesc,
} from '@ticlo/core/editor.ts';
import {TicloLayoutContextType} from '../component/LayoutContext.ts';
import {t} from '../component/LocalizedLabel.tsx';
import {useConnectionValue} from '../component/useConnectionValue.ts';
import {TIcon} from '../icon/Icon.tsx';
import {getFuncStyleFromDesc} from '../util/BlockColors.ts';
import {getFuncModulePath} from '../util/FunctionModule.ts';

function TargetRow({conn, target, close}: {conn: ClientConn; target: BindingTarget; close: () => void}) {
  const {revealBlock} = useContext(TicloLayoutContextType);
  const [path, field] = splitPathName(target.path);
  const [, name] = splitPathName(path);
  const label = useConnectionValue(conn, `${path}.#label`);
  const id = target.parentFuncId;
  const scope = useConnectionValue(conn, id.startsWith(':') ? `${path}.#module` : null, getFuncModulePath);
  const [desc, setDesc] = useState<FunctionDesc>();
  useEffect(() => {
    if (id.startsWith(':') && !scope) return;
    const update = (desc: FunctionDesc) => setDesc(desc);
    conn.watchDesc(id, scope, update);
    return () => conn.unwatchDesc(update);
  }, [conn, id, scope]);
  const [style, icon] = getFuncStyleFromDesc(desc, conn);
  return (
    <div className="ticl-e-binding-target" title={target.path}>
      <TIcon style={style} icon={icon} />
      <span>
        {getDisplayName(name.replace(/^#-/, ''), label)}.{field}
      </span>
      <Button
        type="text"
        size="small"
        icon={<SearchOutlined />}
        disabled={!revealBlock}
        onClick={() => {
          close();
          revealBlock(path, conn);
        }}
      />
    </div>
  );
}

export function BindingTargetsMenu({conn, path, close}: {conn: ClientConn; path: string; close: () => void}) {
  const [targets, setTargets] = useState<BindingTarget[]>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    conn.getBindingTargets(path).then(
      ({targets}) => {
        if (active) setTargets(targets);
      },
      (error) => {
        if (active) setError(String(error));
      }
    );
    return () => {
      active = false;
    };
  }, [conn, path]);
  return (
    <div className="ticl-e-binding-targets">
      {error ??
        (targets?.length
          ? targets.map((target) => <TargetRow key={target.path} target={target} conn={conn} close={close} />)
          : targets
            ? t('No binding targets')
            : t('Loading...'))}
    </div>
  );
}
