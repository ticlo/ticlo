import React, {MouseEventHandler, useContext} from 'react';
import {
  DataMap,
  FunctionDesc,
  TicloI18nSettings,
  getFuncDefaultName,
  translateEditor,
  translatePropContent,
  translateFunction,
  translateProperty,
} from '@ticlo/core/editor.ts';
import {TicloI18NContext} from './LayoutContext.ts';

export const LocalizedLabel = ({label, options}: {label: string; options?: DataMap}) => {
  useContext(TicloI18NContext);
  return <span>{translateEditor(label, options)}</span>;
};

// quick access for LocalizedLabel
export function t(label: string, options?: DataMap) {
  return <LocalizedLabel label={label} options={options} />;
}

export const LocalizedFunctionName = ({desc, className}: {desc: FunctionDesc; className?: string}) => {
  useContext(TicloI18NContext);
  return (
    <span className={className}>
      {translateFunction(desc.id, desc.name, desc.libraryId, undefined, getFuncDefaultName(desc))}
    </span>
  );
};

export const LocalizedPropertyName = ({
  ref,
  desc,
  className,
  name,
  onContextMenu,
  onMouseDownCapture,
}: {
  ref?: React.Ref<HTMLSpanElement>;
  desc: FunctionDesc;
  name: string;
  className?: string;
  onContextMenu?: MouseEventHandler<HTMLSpanElement>;
  onMouseDownCapture?: MouseEventHandler<HTMLSpanElement>;
}) => {
  useContext(TicloI18NContext);
  return (
    <span ref={ref} className={className} onContextMenu={onContextMenu} onMouseDownCapture={onMouseDownCapture}>
      {translateProperty(desc.name, name, desc.libraryId, desc.id)}
    </span>
  );
};

export const LocalizedEnumOption = ({
  desc,
  propName,
  option,
}: {
  desc: FunctionDesc;
  propName: string;
  option: string | number;
}) => {
  useContext(TicloI18NContext);
  return <span>{translatePropContent(desc.name, propName, String(option), desc.libraryId, undefined, desc.id)}</span>;
};

export const LocalizedFuncCommand = ({desc, command}: {desc: FunctionDesc; command: string}) => {
  useContext(TicloI18NContext);
  return (
    <span>
      {translateFunction(`${desc.id}.@commands.${command}`, `${desc.name}.@commands.${command}`, desc.libraryId)}
    </span>
  );
};

export const LocalizedPropCommand = ({
  funcDesc,
  propBaseName,
  command,
}: {
  funcDesc: FunctionDesc;
  propBaseName: string;
  command: string;
}) => {
  useContext(TicloI18NContext);
  return (
    <span>
      {translateProperty(
        `${funcDesc.name}.${propBaseName}.@commands`,
        command,
        funcDesc.libraryId,
        `${funcDesc.id}.${propBaseName}.@commands`
      )}
    </span>
  );
};

const specialNodeNamePrefix = /^#\w+\b/;

export const LocalizedNodeName = ({name, options}: {name: string; options?: any}) => {
  useContext(TicloI18NContext);
  function localizeNodeName(match: string) {
    return translateEditor(match, options);
  }
  name = name.replace(specialNodeNamePrefix, localizeNodeName);
  return <span>{name}</span>;
};
