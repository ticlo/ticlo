import React, {useInsertionEffect} from 'react';
import {hashData} from '@ticlo/core/util/Serialize.ts';
import {globalStyle} from '@ticlo/html';
import {getAntdIcon} from './AntdIcons.ts';
import {parseIcon, pathBackground} from './IconDefinition.ts';

interface Props {
  icon: string;
  style?: React.CSSProperties;
}

const staticIconStyle: React.CSSProperties = {animation: 'none'};

export function TIcon({icon, style}: Props) {
  const {background, texts} = parseIcon(icon);
  const path = background?.type === 'path' ? background.value : undefined;
  const pathClass = path ? `tico-path-${hashData(path).toString(36)}` : undefined;
  useInsertionEffect(() => {
    if (!path) return;
    return globalStyle.addRule(`.${pathClass}`, {backgroundImage: pathBackground(path)}).remove;
  }, [path, pathClass]);

  const backgroundClass = background?.type === 'svg' ? `tico-svg-${background.value}` : pathClass;
  const AntdIcon = background?.type === 'antd' ? getAntdIcon(background.value) : undefined;
  const iconStyle = style ? {backgroundColor: 'var(--ticl-block-color)', ...style} : undefined;
  return (
    <div className="tico" style={iconStyle}>
      {backgroundClass ? <div className={`tico-icon-svg ${backgroundClass}`} /> : null}
      {AntdIcon ? (
        <span className="tico-icon-antd">
          <AntdIcon style={staticIconStyle} />
        </span>
      ) : null}
      {texts.map(({text, position, fontSize, offsetY}, index) => (
        <span
          key={index}
          className="tico-txt"
          style={{
            fontSize,
            transform: offsetY ? `translateY(${offsetY}px)` : undefined,
            justifyContent: position.includes('l') ? 'flex-start' : position.includes('r') ? 'flex-end' : 'center',
            alignItems: position.includes('t') ? 'flex-start' : position.includes('b') ? 'flex-end' : 'center',
          }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}
