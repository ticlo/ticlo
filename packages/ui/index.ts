import {globalFunctions} from '@ticlo/core';
import './components/Alert.tsx';
import './components/AutoComplete.tsx';
import './components/Avatar.tsx';
import './components/Badge.tsx';
import './components/Breadcrumb.tsx';
import './components/Button.tsx';
import './components/Calendar.tsx';
import './components/Card.tsx';
import './components/Carousel.tsx';
import './components/Cascader.tsx';
import './components/Checkbox.tsx';
import './components/Collapse.tsx';
import './components/ColorPicker.tsx';
import './components/DatePicker.tsx';
import './components/Divider.tsx';
import './components/Drawer.tsx';
import './components/Dropdown.tsx';
import './components/Empty.tsx';
import './components/FloatButton.tsx';
import './components/Form.tsx';
import './components/Grid.tsx';
import './components/Icon.tsx';
import './components/Image.tsx';
import './components/Input.tsx';
import './components/InputNumber.tsx';
import './components/Layout.tsx';
import './components/Listy.tsx';
import './components/Masonry.tsx';
import './components/Mentions.tsx';
import './components/Menu.tsx';
import './components/Modal.tsx';
import './components/Pagination.tsx';
import './components/Popconfirm.tsx';
import './components/Popover.tsx';
import './components/Progress.tsx';
import './components/QRCode.tsx';
import './components/Radio.tsx';
import './components/Rate.tsx';
import './components/Result.tsx';
import './components/Segmented.tsx';
import './components/Select.tsx';
import './components/Skeleton.tsx';
import './components/Slider.tsx';
import './components/Space.tsx';
import './components/Spin.tsx';
import './components/Splitter.tsx';
import './components/Statistic.tsx';
import './components/Steps.tsx';
import './components/Switch.tsx';
import './components/Table.tsx';
import './components/Tabs.tsx';
import './components/Tag.tsx';
import './components/Theme.tsx';
import './components/TimePicker.tsx';
import './components/Timeline.tsx';
import './components/Tooltip.tsx';
import './components/Transfer.tsx';
import './components/Tree.tsx';
import './components/TreeSelect.tsx';
import './components/Typography.tsx';
import './components/Upload.tsx';
import './components/Watermark.tsx';

export {ErrorBoundaryAddon, UiAlert} from './components/Alert.tsx';
export {UiAutoComplete} from './components/AutoComplete.tsx';
export {UiAvatar, UiAvatarGroup} from './components/Avatar.tsx';
export {UiBadgeBox, UiRibbonBox} from './components/Badge.tsx';
export {UiBreadcrumb} from './components/Breadcrumb.tsx';
export {UiButton} from './components/Button.tsx';
export {UiCalendar} from './components/Calendar.tsx';
export {UiCard, UiCardMeta} from './components/Card.tsx';
export {UiCarousel} from './components/Carousel.tsx';
export {UiCascader} from './components/Cascader.tsx';
export {UiCheckbox, UiCheckboxGroup} from './components/Checkbox.tsx';
export {UiCollapse} from './components/Collapse.tsx';
export {UiColorPicker} from './components/ColorPicker.tsx';
export {UiDatePicker, UiDateRangePicker} from './components/DatePicker.tsx';
export {UiDivider} from './components/Divider.tsx';
export {UiDrawer} from './components/Drawer.tsx';
export {DropdownAddon} from './components/Dropdown.tsx';
export {UiEmpty} from './components/Empty.tsx';
export {UiBackTop, UiFloatButton, UiFloatButtonGroup} from './components/FloatButton.tsx';
export {UiForm, UiFormItem, UiFormList} from './components/Form.tsx';
export {UiCol, UiRow} from './components/Grid.tsx';
export {UiIcon, registerUiIcons, unregisterUiIcons, getUiIconNames, type UiIconComponent} from './components/Icon.tsx';
export {ImagePreviewGroupAddon, UiImage} from './components/Image.tsx';
export {UiInput, UiInputOTP, UiInputPassword, UiInputSearch, UiTextArea} from './components/Input.tsx';
export {UiInputNumber} from './components/InputNumber.tsx';
export {UiLayout, UiLayoutContent, UiLayoutFooter, UiLayoutHeader, UiLayoutSider} from './components/Layout.tsx';
export {UiListy} from './components/Listy.tsx';
export {UiMasonry} from './components/Masonry.tsx';
export {UiMentions} from './components/Mentions.tsx';
export {UiMenu} from './components/Menu.tsx';
export {UiModal} from './components/Modal.tsx';
export {UiPagination} from './components/Pagination.tsx';
export {PopconfirmAddon} from './components/Popconfirm.tsx';
export {PopoverAddon} from './components/Popover.tsx';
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
export {UiSpace, UiSpaceAddon, UiSpaceCompact} from './components/Space.tsx';
export {UiSpin} from './components/Spin.tsx';
export {UiSplitter, UiSplitterPanel} from './components/Splitter.tsx';
export {UiStatistic, UiStatisticTimer} from './components/Statistic.tsx';
export {UiSteps} from './components/Steps.tsx';
export {UiSwitch} from './components/Switch.tsx';
export {UiTable} from './components/Table.tsx';
export {UiTabs} from './components/Tabs.tsx';
export {UiCheckableTag, UiTag} from './components/Tag.tsx';
export {ThemeAddon, getUiLocaleNames, registerUiLocales, unregisterUiLocales} from './components/Theme.tsx';
export {UiTimePicker, UiTimeRangePicker} from './components/TimePicker.tsx';
export {UiTimeline} from './components/Timeline.tsx';
export {TooltipAddon} from './components/Tooltip.tsx';
export {UiTransfer} from './components/Transfer.tsx';
export {UiDirectoryTree, UiTree} from './components/Tree.tsx';
export {UiTreeSelect} from './components/TreeSelect.tsx';
export {UiLink, UiParagraph, UiText, UiTitle} from './components/Typography.tsx';
export {UiUpload, UiUploadDragger, type UiUploadFileMetadata} from './components/Upload.tsx';
export {UiWatermark} from './components/Watermark.tsx';

export {useUiChildren, useUiComp, resolveDefaultElement, type UseUiCompOptions} from './util/useUiComp.tsx';
export {
  FormFieldBridge,
  UiFormFieldContext,
  UiFormListRowContext,
  useUiFormControl,
  type FormFieldBridgeProps,
  type UiFormFieldContextValue,
  type UiFormListRowContextValue,
  type UseUiFormControlOptions,
} from './util/formField.tsx';
export {
  UiOptional,
  useOptionalControlValue,
  useUiOptional,
  type UiOptionalEntry,
  type UiOptionalFlag,
  type UiOptionalInputEntry,
  type UiOptionalMap,
  type UiOptionalResult,
  type UiOptionalValues,
  type UseOptionalControlValueOptions,
} from './util/useUiOptional.ts';
export {UiValues, renderUiNode} from './util/UiValues.ts';
export {
  normalizeTableData,
  composeTableColumns,
  readCellValue,
  tableEditModes,
  tableEditTypes,
  type NormalizedTableData,
  type TableColumnSpec,
  type TableEditMode,
  type TableEditType,
  type TableRenderType,
} from './util/tableData.tsx';
export {registerUiCallback, unregisterUiCallback, getUiCallback, applyUiCallbackRefs} from './util/callbacks.ts';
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
  mergeAddonRefs,
  resolveAddons,
  useUiAddons,
  UiAddonLayer,
  wrapWithAddons,
  type UiAddonComponent,
  type UiAddonProps,
} from './util/addons.tsx';
export {
  UiOpenFunction,
  UiOptionalOpenFunction,
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiShowProperty,
  uiStyleProperty,
} from './util/props.ts';

globalFunctions.addCategory({
  id: 'ui:',
  name: 'UI',
  icon: 'antd:ant-design',
  color: '1677ff',
  libraryId: 'ui',
});
