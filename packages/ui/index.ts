import {globalFunctions} from '@ticlo/core';
import './components/Button.tsx';
import './components/Input.tsx';
import './components/Switch.tsx';
import './components/Select.tsx';
import './components/Tag.tsx';
import './components/Tooltip.tsx';

export {UiButton} from './components/Button.tsx';
export {UiInput} from './components/Input.tsx';
export {UiSwitch} from './components/Switch.tsx';
export {UiSelect} from './components/Select.tsx';
export {UiTag} from './components/Tag.tsx';
export {TooltipAddon} from './components/Tooltip.tsx';

export {useUiComp, type UseUiCompOptions} from './util/useUiComp.tsx';
export {UiValues, renderUiNode} from './util/UiValues.ts';
export {UiEvent, emitUiEvent, snapshotEvent, type ScalarEventSnapshot} from './util/UiEvent.ts';
export {
  addonMetaKey,
  resolveAddons,
  useUiAddons,
  UiAddonLayer,
  wrapWithAddons,
  type UiAddonComponent,
} from './util/addons.tsx';
export {
  composeCallbacks,
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from './util/props.ts';

globalFunctions.addCategory({
  id: 'ui:',
  name: 'UI',
  icon: 'antd:ant-design',
  color: '1677ff',
  libraryId: 'ui',
});
