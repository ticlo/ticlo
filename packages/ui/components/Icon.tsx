import React, {type ComponentType} from 'react';
import {
  AntDesignOutlined,
  AppstoreOutlined,
  AreaChartOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  BellOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  CloudOutlined,
  CodeOutlined,
  ControlOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileOutlined,
  FileTextOutlined,
  FilterOutlined,
  FolderOutlined,
  FormOutlined,
  HeartOutlined,
  HomeOutlined,
  IdcardOutlined,
  InfoCircleOutlined,
  LineChartOutlined,
  LinkOutlined,
  LoadingOutlined,
  LockOutlined,
  MailOutlined,
  MenuOutlined,
  MinusOutlined,
  NumberOutlined,
  PictureOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SaveOutlined,
  SearchOutlined,
  SelectOutlined,
  SettingOutlined,
  SlidersOutlined,
  StarOutlined,
  StockOutlined,
  SwapOutlined,
  TableOutlined,
  TagOutlined,
  UploadOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

export type UiIconComponent = ComponentType<{
  className?: string;
  style?: React.CSSProperties;
  spin?: boolean;
  rotate?: number;
  onClick?: React.MouseEventHandler<HTMLElement>;
  ref?: React.Ref<HTMLSpanElement>;
}>;

const uiIcons = new Map<string, UiIconComponent>([
  ['ant-design', AntDesignOutlined],
  ['appstore', AppstoreOutlined],
  ['area-chart', AreaChartOutlined],
  ['arrow-down', ArrowDownOutlined],
  ['arrow-left', ArrowLeftOutlined],
  ['arrow-right', ArrowRightOutlined],
  ['arrow-up', ArrowUpOutlined],
  ['bell', BellOutlined],
  ['calendar', CalendarOutlined],
  ['check', CheckOutlined],
  ['check-circle', CheckCircleOutlined],
  ['check-square', CheckSquareOutlined],
  ['clock-circle', ClockCircleOutlined],
  ['close', CloseOutlined],
  ['close-circle', CloseCircleOutlined],
  ['cloud', CloudOutlined],
  ['code', CodeOutlined],
  ['control', ControlOutlined],
  ['copy', CopyOutlined],
  ['delete', DeleteOutlined],
  ['download', DownloadOutlined],
  ['edit', EditOutlined],
  ['exclamation-circle', ExclamationCircleOutlined],
  ['eye', EyeOutlined],
  ['eye-invisible', EyeInvisibleOutlined],
  ['file', FileOutlined],
  ['file-text', FileTextOutlined],
  ['filter', FilterOutlined],
  ['folder', FolderOutlined],
  ['form', FormOutlined],
  ['heart', HeartOutlined],
  ['home', HomeOutlined],
  ['idcard', IdcardOutlined],
  ['info-circle', InfoCircleOutlined],
  ['line-chart', LineChartOutlined],
  ['link', LinkOutlined],
  ['loading', LoadingOutlined],
  ['lock', LockOutlined],
  ['mail', MailOutlined],
  ['menu', MenuOutlined],
  ['minus', MinusOutlined],
  ['number', NumberOutlined],
  ['picture', PictureOutlined],
  ['plus', PlusOutlined],
  ['question-circle', QuestionCircleOutlined],
  ['reload', ReloadOutlined],
  ['save', SaveOutlined],
  ['search', SearchOutlined],
  ['select', SelectOutlined],
  ['setting', SettingOutlined],
  ['sliders', SlidersOutlined],
  ['star', StarOutlined],
  ['stock', StockOutlined],
  ['swap', SwapOutlined],
  ['table', TableOutlined],
  ['tag', TagOutlined],
  ['upload', UploadOutlined],
  ['user', UserOutlined],
  ['warning', WarningOutlined],
]);

const defaultUiIconNames = Array.from(uiIcons.keys());

/** Registers additional `@ant-design/icons` components (or compatible React icon components) for `ui:icon`. */
export function registerUiIcons(icons: Record<string, UiIconComponent>): void {
  for (const [name, component] of Object.entries(icons)) {
    uiIcons.set(name, component);
  }
}

/** Removes icon entries previously added to the `ui:icon` registry. */
export function unregisterUiIcons(names: Iterable<string>): void {
  for (const name of names) {
    uiIcons.delete(name);
  }
}

/** Lists all currently registered `ui:icon` names. */
export function getUiIconNames(): string[] {
  return Array.from(uiIcons.keys());
}

const iconPropMap = {
  name: {value: UiValues.optionalString},
  size: {value: UiValues.optionalNumber},
  color: {value: UiValues.optionalString},
  spin: {value: UiValues.optionalBoolean},
};

const iconOptionalMap = {
  rotate: {value: UiValues.optionalNumber},
  onClick: UiOptional.event,
};

const iconOmitKeys = new Set(['children', 'ref', 'component']);

export function UiIcon({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {name, size, color, spin} = useBlockProps(block, iconPropMap);
  const {
    optional: {rotate, onClick: emitOnClick},
    nativeProps,
  } = useUiOptional(block, iconOptionalMap);

  const IconComponent = name ? uiIcons.get(name) : undefined;
  if (!IconComponent) return null;

  const onClick = composeCallbacks(
    nativeProps?.onClick,
    emitOnClick
      ? (event: React.MouseEvent<HTMLElement>) => {
          emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
        }
      : undefined
  );

  const extraStyle: React.CSSProperties | undefined =
    size !== undefined || color !== undefined || spin === false
      ? {
          ...(size !== undefined ? {fontSize: size} : undefined),
          ...(color !== undefined ? {color} : undefined),
          ...(spin === false ? {animation: 'none'} : undefined),
        }
      : undefined;
  const mergedStyle = extraStyle || style ? {...extraStyle, ...(style as React.CSSProperties)} : undefined;

  const mergedProps = mergeUiProps(
    nativeProps,
    {
      spin,
      rotate,
      onClick,
    },
    {style: mergedStyle, className, omitKeys: iconOmitKeys}
  );

  return wrap(<IconComponent ref={ref} {...mergedProps} />);
}

const iconOptional: Record<string, PropDesc> = {
  rotate: {name: 'rotate', type: 'number', step: 15},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'icon',
    icon: 'antd:star',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'name', type: 'combo-box', options: defaultUiIconNames},
      {name: 'size', type: 'number', min: 1},
      {name: 'color', type: 'color'},
      {name: 'spin', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: iconOptional,
    optionalSuggestions: ['rotate', 'onClick'],
    init: {name: 'star'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiIcon}}
);
