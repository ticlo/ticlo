# UI Components (`@ticlo/ui`)

`@ticlo/ui` wraps Ant Design React components (baseline Ant Design `6.6.3`, React `19.2.8`) as Ticlo `ui:*` Blocks under `libraryId: 'ui'`.

- Dependency direction is `ui -> react -> core`. `@ticlo/ui` declares `antd`, `react`, and `react-dom` as `peerDependencies` so host apps and designer stages share one `ConfigProvider` and context tree without depending on `chart`, `editor`, or `designer`.
- Designer discovery uses `tags: ['react-comp']` for rendered component Blocks and `tags: ['ui-addon']` for reverse-wrapping Addons.
- See [React rendering](react.md) for Block-to-React mounting, [containers](react-containers.md) for `#order` children and selection contracts, and [development](development.md#assets-and-builds) for Ant Design CSS builds (`pnpm build-antd-style`).

## Component and data contracts

- **Selective subscriptions (`useUiComp` / `useUiChildren`)**: Subscribe only to explicit Block properties, `#addon`, and `#order`/`content` via `useBlockProps`. Leaf controls set `noChildren: true`; containers whose `content` prop carries non-child data (`ui:watermark`) pass `ignoreContent: true` so `#order` still renders child Blocks.
- **Native props and shortcuts (`mergeUiProps` / `UiValues`)**: `props` (`type: 'object'`) forwards native Ant Design props. Shortcut properties use optional-preserving converters (`UiValues`) where `undefined` leaves the native config intact, `false`/`0`/`""`/`null` are preserved according to each component's contract, `style` shallow-merges (Block `style` overrides `props.style`), and `class` joins by space. Inputs are never mutated and descriptor defaults are not written back to Blocks.
- UI controls follow the shared [form control contract](react.md#form-controls). Some components also expose named outputs such as `pageSizeOutput` or `textOutput`.
- **Open triggers (`UiOpenFunction` / `show` / `hide`)**: Every `open`-capable component and addon registers `UiOpenFunction` (`mode: 'onCall'`) with `show` and `hide` (`type: 'event'`) trigger properties; triggering either updates unbound `open` runtime state (`setOutput`) without mutating saved flow values or overwriting bound `open`.
- **Sanitized events (`UiEvent` / `snapshotEvent`)**: Callbacks compose with native handlers on `props`, write all updated outputs first, and emit a `UiEvent` DTO (`{type, data}`) carrying scalar/projected values without DOM nodes, React elements, `File` instances, or internal Ant Design item references.
- **DOM refs and designer reveal (`ElementMap` / `revealChildMetaKey`)**: `useUiComp` adapts component handles through `resolveElement` or `resolveDefaultElement` (`nativeElement` -> `input` -> `resizableTextArea.textArea`) for stage `ElementMap` ownership. Hidden panels and slides (`ui:popover`, `ui:modal`, `ui:drawer`, `ui:float-button-group`, `ui:carousel`) register `revealChildMetaKey` so selecting descendants opens or switches to them in the designer without saving edits.
- **Non-flow overlays (`react-overlay` / `.ticl-overlay`)**: Portal dialogs and fixed viewport overlays (`ui:modal`, `ui:drawer`, `ui:float-button`, `ui:float-button-group`, `ui:back-top`) keep `tags: ['react-comp', 'react-overlay']` so they remain standalone Blocks (and custom worker components returning them inherit `'react-overlay'` via `WorkerFunctionGen`). Designer drop skips `{left, top}` style injection in `react:absolute` and neighbor insertion in `react:horizontal` / `react:vertical`, Designer move/resize gestures ignore them, and `react:absolute` excludes `.ticl-overlay` from `.ticl-absolute > :not(.ticl-overlay) { position: absolute }` so fixed positioning stays intact.
- **Dates, file paths, and host registries**: Date/time controls share a standalone Luxon `DateTime` adapter (`luxonGenerateConfig`, `type: 'date'` / `'date-range'`); media props (`Avatar`, `Image`, `QRCode`, `Watermark`) resolve paths via `useResolvedFilePath`; hosts extend icons and locales at runtime via `registerUiIcons` / `unregisterUiIcons` and `registerUiLocales` / `unregisterUiLocales`.

## UI Addons (`#addon`) and `ui:theme`

UI Addons register with `tags: ['ui-addon']` and `addonMetaKey` (either `null` JS factory or `UiOpenFunction` for `open`-capable addons), attaching to a host Block's `#addon` property (separate from `#order`) without introducing outer layout wrapper DOM nodes. When `#addon` is empty, `useUiComp` takes a zero-allocation `identityWrap` fast path.

1. **Trigger / Overlay Addons (`ui:tooltip`, `ui:popover`, `ui:popconfirm`, `ui:dropdown`)**: Directly wrap the rendered host element so Ant Design attaches trigger events and refs natively while preserving host `ElementMap` ownership. `ui:popover` reads its popup body from its own `#order`/`content` via `useUiChildren` rather than the host's children.
2. **Context / Boundary Addons (`ui:theme`, `ui:image-preview-group`, `ui:error-boundary`)**: Wrap descendants through React Context or Error Boundaries and forward outer Addon props/`ref` to `children` via `cloneWithAddonProps` + `mergeAddonRefs`.

For custom worker components (`TicloPage` returning `#return`), `#addon` blocks on the outer worker Block delegate automatically through `ComponentRenderContext` to the terminal rendered root element, composing inner-to-outer across nested workers without leaking to internal sibling blocks or crossing explicit `context` boundaries (`react:page-include`).

### `ui:theme` (`ConfigProvider`)

`ui:theme` wraps Ant Design `ConfigProvider` and exposes both quick shortcuts and deep theme/component overrides while memoizing assembled config and callback references:

- **Theme merging order**: `props.theme` -> `themeConfig` (JSON `ThemeConfig`) -> explicit shortcuts (`algorithm`, `colorPrimary`, `borderRadius`, `token`, `components`, `inherit`, `hashed`, `cssVar`, `zeroRuntime`). String/array algorithm names (`'default'`, `'dark'`, `'compact'`) resolve both at top level and inside `components.<Name>.algorithm` without mutating input JSON.
- **Global behavior props**: `componentSize`, `componentDisabled`, `variant`, `direction`, `locale` (`'en_US'`, `'zh_CN'`, registered names, or inline `Locale` objects), `virtual`, `popupMatchSelectWidth`, `popupOverflow`, `wave`, `renderEmpty`, `popupContainer` (`'body'`, `'parent'`, `'trigger'`, or CSS selector), `prefixCls`, `iconPrefixCls`, `csp`, plus full component-level config passthrough via `props`.

`ui:table` and `ui:table-column` follow a similar composition pattern: `ui:table` normalizes both object-array and matrix (`{columns, rows}`) data sources, manages `#order`-ed `ui:table-column` definitions (anonymous or ID-mapped), and isolates custom cell/expanded-row worker instances per visible row.

## Implemented components and addons

`@ticlo/ui` currently registers **74** `ui:*` Blocks (66 `react-comp` components, 1 `ui-table-column` config block, and 7 `ui-addon` addons):

| Category | Registered `ui:*` Blocks | Notes |
| --- | --- | --- |
| **General** | `ui:button`, `ui:icon`, `ui:float-button`, `ui:float-button-group`, `ui:back-top`, `ui:text`, `ui:title`, `ui:paragraph`, `ui:link` | `Typography` static variants; `Icon` registry via `registerUiIcons`; `BackTop` syncs `ElementMap` on initial CSSMotion mount when `visibilityHeight` is `0` |
| **Navigation** | `ui:pagination` | Unbound dual `page`/`pageSize` sync before `onChange` |
| **Data Entry** | `ui:auto-complete`, `ui:cascader`, `ui:checkbox`, `ui:checkbox-group`, `ui:color-picker`, `ui:date-picker`, `ui:date-range-picker`, `ui:input`, `ui:textarea`, `ui:input-password`, `ui:input-search`, `ui:input-otp`, `ui:input-number`, `ui:mentions`, `ui:radio`, `ui:radio-group`, `ui:rate`, `ui:select`, `ui:slider`, `ui:switch`, `ui:time-picker`, `ui:time-range-picker`, `ui:transfer`, `ui:tree-select` | Static/JSON options, Luxon dates (`date*`/`time*`), pure CSS/scalar values |
| **Data Display** | `ui:avatar`, `ui:avatar-group`, `ui:badge-box`, `ui:calendar`, `ui:card`, `ui:card-meta`, `ui:carousel`, `ui:empty`, `ui:image`, `ui:progress`, `ui:qrcode`, `ui:ribbon-box`, `ui:segmented`, `ui:statistic`, `ui:statistic-timer`, `ui:table`, `ui:table-column`, `ui:tag`, `ui:checkable-tag`, `ui:tree`, `ui:directory-tree` | `BadgeBox`/`RibbonBox` wrap `#order` children with root box `style`/`class`; `Tree`/`DirectoryTree` static treeData & key outputs; `Calendar` uses Luxon adapter; `Table` supports object-array & matrix data, `#order` `ui:table-column` blocks, built-in/worker renderers, and `callbackRefs` |
| **Feedback & Portals** | `ui:alert`, `ui:drawer`, `ui:modal`, `ui:result`, `ui:skeleton`, `ui:skeleton-avatar`, `ui:skeleton-button`, `ui:skeleton-input`, `ui:skeleton-image`, `ui:skeleton-node`, `ui:spin`, `ui:watermark` | Declarative `<Modal />` and `<Drawer />` portals with `panelRef` tracking and explicit flow control |
| **Addons (`#addon`)** | `ui:tooltip`, `ui:popover`, `ui:popconfirm`, `ui:dropdown`, `ui:error-boundary`, `ui:image-preview-group`, `ui:theme` | Attached via host `#addon`; includes `Alert.ErrorBoundary`, `Image.PreviewGroup`, and `ConfigProvider` |

## Unimplemented Ant Design components and roadmap

### 1. Planned: `items`-driven navigation and display (8 families)

Common contract: preserve native `items` object arrays with stable `key` values, convert known ReactNode slot fields (`label`, `icon`, `extra`, `title`, `children`), keep independent lifecycle content only for keyed child panels, and register `revealChildMetaKey` where inactive panels can be hidden.

- **Navigation (5)**: `Anchor`, `Breadcrumb`, `Menu`, `Steps`, `Tabs`
- **Data Display (3)**: `Collapse`, `Descriptions`, `Timeline`

### 2. Planned: Data, templates, forms, and upload (4 families)

- **`Listy`** (`Listy` replaces deprecated `List` in Ant Design `6.6.3`): Start with static `items` + synchronous callback registry (`callbackRefs` using JSON Pointer paths and `unregister`), then add named worker item templates powered by `MultiWorkerFunction`. Template adapters must subscribe per stable `itemKey` rather than subscribing the whole list to `worker.#output`.
- **`Form`** (`Form`, `Form.Item`, `Form.List`): Reconcile Form store field ownership vs flow bindings, built-in validation rules, clone-injection into child controls, dynamic lists, and async validators.
- **`Upload`** (including `Dragger`): Standard action-based upload metadata output (`File` objects stay browser-local and are never persisted in flow JSON) and explicit `Task` cancellation/progress handling for `customRequest`.
- **`Tour`**: Multi-target stage highlighting built on stage-scoped `ElementMap` lookups, handling unmounted/dynamic targets and step navigation state.

### 3. Deferred and higher-order capabilities

- **Deprecated component deferred**: `List` (marked deprecated in Ant Design `6.6.3`; target `Listy` first unless explicit compatibility is needed).
- **Host / build integration**: Verify `tool/extractAntdStyle.tsx` under `zeroRuntime: true` coverage across all wrapped components and stage theme isolation between Designer canvases and Editor panels.
- **Stage C enhancements for already-wrapped components**:
  - Synchronous callback registry (`callbackRefs`) for `InputNumber` (`formatter`/`parser`), `Select`/`AutoComplete`/`TreeSelect` (`filterOption`), `DatePicker`/`Calendar` (`disabledDate`), `Avatar` (`onError` policy), and `Tag` (`onClose` cancellation).
  - Interactive editing/copying on `Typography` (`editable`, `copyable`).
  - Asynchronous `Task`/Promise flows for `Popconfirm` confirmation and lazy `loadData` on `Cascader`, `Tree`, and `TreeSelect`.
  - Editable/virtualized `Table` cells, custom `Transfer` item renderers, and `Calendar` cell templates.

### 4. Excluded by design

- **Layout category (7)**: `Divider`, `Flex`, `Grid` (`Row`/`Col`), `Layout`, `Masonry`, `Space` (`Space.Compact`), `Splitter`.
- **Imperative APIs**: `Message`, `Notification` (static and hook command APIs), `Modal.info`/`success`/`error`/`warning`/`confirm`/`useModal`, and imperative `Image` preview entrypoints.
- **Other / ProComponents**: `Affix`, `App`, `BorderBeam`, `Util`, and all ProComponents (`ProLayout`, `ProForm`, `ProTable`, `ProDescriptions`, `ProList`, `EditableProTable`). `ConfigProvider` itself is provided via the `ui:theme` Addon rather than as a layout Block.
