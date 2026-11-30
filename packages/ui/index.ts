import {globalFunctions} from '@ticlo/core';
import './components/Alert.tsx';
import './components/Avatar.tsx';
import './components/Badge.tsx';
import './components/Button.tsx';
import './components/Card.tsx';
import './components/Checkbox.tsx';
import './components/Empty.tsx';
import './components/Input.tsx';
import './components/InputNumber.tsx';
import './components/Progress.tsx';
import './components/Radio.tsx';
import './components/Rate.tsx';
import './components/Result.tsx';
import './components/Segmented.tsx';
import './components/Select.tsx';
import './components/Slider.tsx';
import './components/Spin.tsx';
import './components/Statistic.tsx';
import './components/Switch.tsx';
import './components/Tag.tsx';
import './components/Tooltip.tsx';
import './components/Typography.tsx';

export {UiAlert} from './components/Alert.tsx';
export {UiAvatar} from './components/Avatar.tsx';
export {UiBadge, UiBadgeRibbon} from './components/Badge.tsx';
export {UiButton} from './components/Button.tsx';
export {UiCard, UiCardMeta} from './components/Card.tsx';
export {UiCheckbox, UiCheckboxGroup} from './components/Checkbox.tsx';
export {UiEmpty} from './components/Empty.tsx';
export {UiInput, UiInputPassword, UiInputSearch, UiTextArea} from './components/Input.tsx';
export {UiInputNumber} from './components/InputNumber.tsx';
export {UiProgress} from './components/Progress.tsx';
export {UiRadioGroup} from './components/Radio.tsx';
export {UiRate} from './components/Rate.tsx';
export {UiResult} from './components/Result.tsx';
export {UiSegmented} from './components/Segmented.tsx';
export {UiSelect} from './components/Select.tsx';
export {UiSlider} from './components/Slider.tsx';
export {UiSpin} from './components/Spin.tsx';
export {UiStatistic} from './components/Statistic.tsx';
export {UiSwitch} from './components/Switch.tsx';
export {UiTag} from './components/Tag.tsx';
export {TooltipAddon} from './components/Tooltip.tsx';
export {UiLink, UiParagraph, UiText, UiTitle} from './components/Typography.tsx';

export {useUiComp, resolveDefaultElement, type UseUiCompOptions} from './util/useUiComp.tsx';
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
