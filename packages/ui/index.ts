import {globalFunctions} from '@ticlo/core';
import './components/Alert.tsx';
import './components/AutoComplete.tsx';
import './components/Avatar.tsx';
import './components/Badge.tsx';
import './components/Button.tsx';
import './components/Calendar.tsx';
import './components/Card.tsx';
import './components/Cascader.tsx';
import './components/Checkbox.tsx';
import './components/ColorPicker.tsx';
import './components/DatePicker.tsx';
import './components/Empty.tsx';
import './components/Icon.tsx';
import './components/Input.tsx';
import './components/InputNumber.tsx';
import './components/Mentions.tsx';
import './components/Pagination.tsx';
import './components/Progress.tsx';
import './components/QRCode.tsx';
import './components/Radio.tsx';
import './components/Rate.tsx';
import './components/Result.tsx';
import './components/Segmented.tsx';
import './components/Select.tsx';
import './components/Skeleton.tsx';
import './components/Slider.tsx';
import './components/Spin.tsx';
import './components/Statistic.tsx';
import './components/Switch.tsx';
import './components/Tag.tsx';
import './components/TimePicker.tsx';
import './components/Tooltip.tsx';
import './components/Transfer.tsx';
import './components/Tree.tsx';
import './components/TreeSelect.tsx';
import './components/Typography.tsx';

export {UiAlert} from './components/Alert.tsx';
export {UiAutoComplete} from './components/AutoComplete.tsx';
export {UiAvatar, UiAvatarGroup} from './components/Avatar.tsx';
export {BadgeAddon, RibbonAddon} from './components/Badge.tsx';
export {UiButton} from './components/Button.tsx';
export {UiCalendar} from './components/Calendar.tsx';
export {UiCard, UiCardMeta} from './components/Card.tsx';
export {UiCascader} from './components/Cascader.tsx';
export {UiCheckbox, UiCheckboxGroup} from './components/Checkbox.tsx';
export {UiColorPicker} from './components/ColorPicker.tsx';
export {UiDatePicker, UiDateRangePicker} from './components/DatePicker.tsx';
export {UiEmpty} from './components/Empty.tsx';
export {UiIcon, registerUiIcons, unregisterUiIcons, getUiIconNames, type UiIconComponent} from './components/Icon.tsx';
export {UiInput, UiInputOTP, UiInputPassword, UiInputSearch, UiTextArea} from './components/Input.tsx';
export {UiInputNumber} from './components/InputNumber.tsx';
export {UiMentions} from './components/Mentions.tsx';
export {UiPagination} from './components/Pagination.tsx';
export {UiProgress} from './components/Progress.tsx';
export {UiQRCode} from './components/QRCode.tsx';
export {UiRadio, UiRadioGroup} from './components/Radio.tsx';
export {UiRate} from './components/Rate.tsx';
export {UiResult} from './components/Result.tsx';
export {UiSegmented} from './components/Segmented.tsx';
export {UiSelect} from './components/Select.tsx';
export {
  UiSkeleton,
  UiSkeletonAvatar,
  UiSkeletonButton,
  UiSkeletonImage,
  UiSkeletonInput,
  UiSkeletonNode,
} from './components/Skeleton.tsx';
export {UiSlider} from './components/Slider.tsx';
export {UiSpin} from './components/Spin.tsx';
export {UiStatistic, UiStatisticTimer} from './components/Statistic.tsx';
export {UiSwitch} from './components/Switch.tsx';
export {UiCheckableTag, UiTag} from './components/Tag.tsx';
export {UiTimePicker, UiTimeRangePicker} from './components/TimePicker.tsx';
export {TooltipAddon} from './components/Tooltip.tsx';
export {UiTransfer} from './components/Transfer.tsx';
export {UiDirectoryTree, UiTree} from './components/Tree.tsx';
export {UiTreeSelect} from './components/TreeSelect.tsx';
export {UiLink, UiParagraph, UiText, UiTitle} from './components/Typography.tsx';

export {useUiComp, resolveDefaultElement, type UseUiCompOptions} from './util/useUiComp.tsx';
export {UiValues, renderUiNode} from './util/UiValues.ts';
export {UiEvent, emitUiEvent, snapshotEvent, type ScalarEventSnapshot} from './util/UiEvent.ts';
export {
  luxonGenerateConfig,
  LuxonCalendar,
  LuxonDatePicker,
  LuxonRangePicker,
  parseLuxonDate,
  parseLuxonRange,
  projectScalarObject,
} from './util/luxonPicker.ts';
export {
  addonMetaKey,
  addonWrapperMetaKey,
  mergeAddonRefs,
  resolveAddons,
  useUiAddons,
  useUiAddonState,
  UiAddonLayer,
  wrapWithAddons,
  type UiAddonComponent,
  type UiAddonProps,
  type UiAddonState,
} from './util/addons.tsx';
export {
  composeCallbacks,
  mergeUiProps,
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
