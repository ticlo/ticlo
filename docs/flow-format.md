# Ticlo file format

A `.ticlo` file is a JSON object (`DataMap`) describing a flow's block tree.
Only saved values and binding declarations serialize, not computed outputs.
Use `encodeSorted()` and `decode()` for values such as Luxon dates. Ticlo
uses `jsonesc` to encode tagged strings with a backspace prefix (`\b` in JSON).

## Blocks and values

A nested object with `#is` or `~#is` is child block data; without either marker,
it is a plain value. The root passed to `Flow.load()` is already flow data.
Wrap a plain object containing those markers as `{"#is": <object>}` to prevent
it loading as a child block. Inline worker definitions need this wrapper too.

### Function IDs

| Saved `#is`            | Meaning                                              |
| ---------------------- | ---------------------------------------------------- |
| `""`                   | No function; also used for saved flows and IO blocks |
| `"add"`                | Global function                                      |
| `":double"`            | Current flow's `#functions` module                   |
| `"+main:tools:double"` | Library module function                              |

`~#is` can bind the function ID. Types such as `flow:main`, `flow:folder`,
`flow:inputs`, and `flow:outputs` come from runtime classes; assigning their
strings to ordinary blocks does not construct those classes. Use flow/folder APIs.

## Property prefixes

| Prefix | Purpose                                                                        |
| ------ | ------------------------------------------------------------------------------ |
| none   | Normal inputs/outputs                                                          |
| `#`    | Engine and function configuration                                              |
| `~`    | Binding slot for a path or a binding Block                                     |
| `^`    | Context inherited through parent flows, library `#context`, and root `#global` |
| `@`    | Editor attributes, not function inputs                                         |
| `+`    | Library entries under the runtime root, such as `+main`                        |

### Configuration (`#`)

- `#context`: a named library's independently saved context flow. It replaces
  the library's context inheritance layer and falls back directly to root
  `#global`; see [library context](runtime-lifecycle.md#library-context).
- `#inputs` / `#outputs`: flow IO blocks.
- `#functions`: local worker definitions (example below).
- `#static`: named-worker static content, loaded before normal data. Saved with
  `#is: ""`, runtime type `flow:static`. Inline workers do not support it.
  The runtime owner `#shared` (`flow:const`) is never serialized; see
  [static ownership](worker-functions.md#flow-classes-and-static-content).
- `#priority`: `0` (highest) through `3` (lowest).
- `#cancel`: cancellation trigger; `#secret`: secret configuration.
- `#-` child prefix & `#addon`: addon child blocks attached to a Block (such as
  `#-log`), with their names recorded in `#addon`.

See [block configuration](block-configs.md) for `#mode`, `#disabled`,
`#call`, `#sync`, `#wait`, custom/optional properties, and read-only references.
Never save runtime references such as `#module` or `#name`.

### Bindings (`~`)

A key such as `~value` is the binding slot for `value`. The string form
`"~value": "##.step1.#output"` binds `value` to the sibling Block's output.
The object form `"~value": {"#is": "...", ...}` stores a binding Block
whose `#output` supplies `value`. At runtime, the target property holds the
binding path, and a `BindingBlockSlot` holds the Block for the object form.
Unresolved paths produce `undefined` without throwing.

Paths use dots: `#` is the current block, `##` its parent, `#flow` the containing
flow, and `#+` its library root.

### Attributes (`@`)

Preserve saved layout when editing:

- `@b-p`: displayed property order.
- `@b-inline`: property editor overrides for Block Stage. See
  [inline property editing](editor.md#inline-property-editing).
- `@b-pself`: show the block's own property in its footer for binding from the
  block path; defaults to `false`.
- `@b-xyw`: `[x, y, width]` for positioned blocks, or `"<siblingName>"` to attach a block vertically below an upstream sibling block's footer.

`@has-change`, `@save-error`, and `@b-test` are runtime status, not saved layout.

## Authoring examples and flow tests

Keep `.ticlo` examples and flow tests clear in Dataflow view:

- **Unit tests vs. examples**:
  - For a single-variant UI flow test, set `#main` directly to the component under test rather than wrapping it in a layout container (unless the container itself is under test or sibling components are required by the component contract).
  - For a multi-variant UI flow test, set `#main` to a layout container (such as `react:vertical` or `ui:space`), place the variant components in `#main.#order`, and place each variant's test and helper blocks inside that variant component Block (referencing the component itself via `##` so its test logic stays encapsulated without crowding `#main`). `FlowTestCase` aggregates leaf test results upward through `@b-test` onto every intermediate Block so NodeTree and Dataflow show pass/fail status at each level.
  - For non-visual flow tests (core, worker, web-server, etc.), place test and assertion Blocks directly at the flow root rather than grouping them inside untyped child container Blocks (`#is: ""`), so opening a test flow shows the actual test Dataflow directly. Split large suites into multiple `.ticlo` files rather than nesting folders of tests inside a single flow.
  - Verify results directly in the Dataflow with test assertion blocks (`test:assert`, `test:assert-dom`) instead of adding unrelated UI readout components (`ui:text`, `ui:tag`) only to display state.
  - For sequential `#emit` → `#call` chains (`"~#call": "##.<parent>.#emit"`), attach the downstream block vertically to the upstream block's footer with `"@b-xyw": "<parent>"` (at most one attached child per parent footer; omit `#call` and `#emit` from `@b-p` on attached blocks).
- **Logic and state placement**: Keep related logic visible together in one Dataflow view — neither scattered across child components nor grouped indiscriminately at the flow root. In examples where multiple UI components interact through logic Blocks or shared state/data, place the related logic Blocks and a dedicated untyped state/data Block (`#is: ""` with `#custom` and pinned `@b-p`) in their lowest common parent container (not in `#order`), rather than hiding shared state/data as custom or raw properties on a UI container or flow root. Keep single-component logic (such as a single formatting binding Block or self-contained worker) on or inside that component or worker, and reserve flow-root placement next to `#main` for page-wide services or shared data models spanning separate sections (such as `table:managed` or `http:client`). Keep container `#order` limited to rendered children.
- **Pin bound properties**: Always include every property with an input binding (`~prop`) or targeted by an output binding in `@b-p`, except `#call` on a regular Block (whether bound via `~#call` or vertically footer-attached via `@b-xyw`): when `#call` is omitted from `@b-p` on a regular Block, the wire connects to the Block's header. On nested binding Blocks (`~prop: {"#is": ...}`), keep `#call` in `@b-p` when `~#call` is bound (they have no header call anchor), omit `#output` from `@b-p`, and pin any extra outputs bound externally (such as `authorized` or `status`).
- **Function-related Block names**: Name every Block (UI components, addons, untyped state/data Blocks, and logic Blocks) in `camelCase` so the name includes its function or role (for example `countBadgeBox`, `endRibbonBox`, `primaryButton`, `successAlert`, `#-tooltip`, `#-errorBoundary`, `counterState`, `regionData`, `addCounter`, `setCounterState`, `joinPath`, `driveHttpClient`, `fetchDriveUser`, `draftHub`) rather than relying on abbreviations or icons. When a parent contains a single instance of a component, its camelCase function name (`avatar`, `calendar`, `watermark`) is sufficient; otherwise use `<role><FunctionName>` (or `<functionName><Index>` for numbered items). Layout containers may use clear structural names (`page`, `header`, `row`, `column`), and fixed component slot properties (`action`, `icon`, `extra`, `cover`, `avatar` on `ui:card-meta`, `prefix`, `character`) keep their slot names.
- **Pin common logic properties**: On logic Blocks, pin common properties and configured values relevant to the flow (for example `separator`, `target0`, `action`, `url`, `method`, `key`, `use`).
- **Binding Blocks without nesting**: Use binding Blocks (`~prop`) for `event:hub` and `auth:oauth` Blocks when they serve a single parent Block (such as `table:managed.~update` or `http:client.~auth`). Avoid nested levels of binding Blocks — split multi-step transforms into sibling child Blocks instead. When a parent Block forwards authorization commands (`http:client` or `mqtt:client` with a binding `~auth`), place `@b-widget: "web-authorization"` on the parent Block.
- **Grid snap, clearance, and left-to-right Dataflow layout**:
  - Snap every `@b-xyw: [x, y, width]` array to the `24px` Dataflow grid: `x` and `y` at `24 * k + 12` (`12, 36, 60, 84, ...`), and expanded `width` at `24 * k - 1` (preferred, e.g., `143`, `167`, `191`, `215`, `239`) or `24 * k`, or `0` when minimized.
  - Whenever a Block with an explicit `@b-xyw: [x, y, width]` array has at least one input binding (`~prop`, including bindings inside a nested binding Block `~prop: {"#is": ...}`), keep `x >= 132` (so incoming wires have space on the left and hovered binding paths are not clipped at the canvas edge).
  - Prefer relative `##.` paths over `#flow.` so Dataflow wires resolve cleanly.
  - Place Blocks with output properties to the left of the Blocks that bind from them, and align connected properties vertically so binding wires run horizontally without crossing through or under intervening Blocks.
  - An expanded Block (`w > 0`) places displayed row index `i` (counting `@b-p` entries plus each `@b-p` entry of an unhidden binding Block or direct child Block) at `y + 37 + viewH + i * 24` (`viewH = 48` for `button` or `web-authorization` widgets, `0` otherwise), and its footer self-output (`~#return: "##.#main"`) at row `N` (total displayed rows). Source row `i_src` aligns horizontally with target row `i_dst` when `y_dst = y_src + (viewH_src - viewH_dst) + (i_src - i_dst) * 24`.
  - Leave clear margins around non-attached Blocks (avoid overlaps or zero-gap touching: keep at least `24px` vertical clearance and `24px`–`48px` horizontal clearance between adjacent columns).
  - Whenever any direct child Block in a container (including `#main` at flow root and `#inputs`/`#outputs` in workers) specifies `@b-xyw`, assign non-overlapping snapped `@b-xyw` coordinates (or footer attachment) to **all** direct child Blocks in that container so unpositioned siblings do not overlap on auto-placement.

## Examples

### Arithmetic

```json
{
  "#is": "",
  "#inputs": {"#is": "", "num1": 2, "num2": 3},
  "adder": {"#is": "add", "~0": "##.#inputs.num1", "~1": "##.#inputs.num2"},
  "#outputs": {"#is": "", "~result": "##.adder.#output"}
}
```

### Inline worker

Passes `4` in and emits `8` at `double.#output`. The outer `#is` under `#use`
wraps the definition as a value.

```json
{
  "#is": "",
  "double": {
    "#is": "worker",
    "value": 4,
    "#use": {
      "#is": {
        "#is": "",
        "#inputs": {"#is": "", "#custom": [{"name": "value", "type": "number"}]},
        "multiply": {"#is": "multiply", "~0": "##.#inputs.value", "1": 2},
        "#outputs": {"#is": "", "~#output": "##.multiply.#output"}
      }
    }
  }
}
```

### Local function

```json
{
  "#is": "",
  "#functions": {
    ":double": {
      "type": "worker",
      "worker": {
        "#is": "",
        "#inputs": {"#is": "", "#custom": [{"name": "value", "type": "number"}]},
        "multiply": {"#is": "multiply", "~0": "##.#inputs.value", "1": 2},
        "#outputs": {"#is": "", "~#output": "##.multiply.#output"}
      }
    }
  },
  "useIt": {"#is": ":double", "value": 4}
}
```
