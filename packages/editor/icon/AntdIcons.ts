import {
  AntDesignOutlined,
  AppstoreOutlined,
  AreaChartOutlined,
  BellOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CheckSquareOutlined,
  CloseCircleOutlined,
  ControlOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  FilterOutlined,
  FormOutlined,
  HomeOutlined,
  IdcardOutlined,
  InfoCircleOutlined,
  LineChartOutlined,
  LoadingOutlined,
  LockOutlined,
  MenuOutlined,
  NumberOutlined,
  PictureOutlined,
  PlusOutlined,
  SearchOutlined,
  SelectOutlined,
  SettingOutlined,
  SlidersOutlined,
  StarOutlined,
  StockOutlined,
  SwapOutlined,
  TableOutlined,
  TagOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import type {ComponentType} from 'react';

export type AntdIconComponent = ComponentType<{className?: string; style?: React.CSSProperties}>;

const antdIcons = new Map<string, AntdIconComponent>([
  ['ant-design', AntDesignOutlined],
  ['appstore', AppstoreOutlined],
  ['area-chart', AreaChartOutlined],
  ['bell', BellOutlined],
  ['calendar', CalendarOutlined],
  ['check-circle', CheckCircleOutlined],
  ['check-square', CheckSquareOutlined],
  ['close-circle', CloseCircleOutlined],
  ['control', ControlOutlined],
  ['edit', EditOutlined],
  ['exclamation-circle', ExclamationCircleOutlined],
  ['file-text', FileTextOutlined],
  ['filter', FilterOutlined],
  ['form', FormOutlined],
  ['home', HomeOutlined],
  ['idcard', IdcardOutlined],
  ['info-circle', InfoCircleOutlined],
  ['line-chart', LineChartOutlined],
  ['loading', LoadingOutlined],
  ['lock', LockOutlined],
  ['menu', MenuOutlined],
  ['number', NumberOutlined],
  ['picture', PictureOutlined],
  ['plus', PlusOutlined],
  ['search', SearchOutlined],
  ['select', SelectOutlined],
  ['setting', SettingOutlined],
  ['sliders', SlidersOutlined],
  ['star', StarOutlined],
  ['stock', StockOutlined],
  ['swap', SwapOutlined],
  ['table', TableOutlined],
  ['tag', TagOutlined],
  ['user', UserOutlined],
  ['warning', WarningOutlined],
]);

/** Registers additional `@ant-design/icons` components for `antd:<name>` `TIcon` identifiers. */
export function registerAntdIcons(icons: Record<string, AntdIconComponent>): void {
  for (const [name, component] of Object.entries(icons)) {
    antdIcons.set(name, component);
  }
}

export function getAntdIcon(name: string): AntdIconComponent | undefined {
  return antdIcons.get(name);
}
