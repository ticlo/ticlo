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
- `@b-xyw`: `[x, y, width]`.

`@has-change` and `@save-error` are runtime status, not saved layout.

## Authoring examples and flow tests

Keep `.ticlo` examples and flow tests clear in Dataflow view:

- **Logic placement**: In UI flows, place logic Blocks inside the UI component that triggers or consumes them, or next to the non-visual Block that uses them (such as inside a worker or alongside a shared data Block) instead of grouping all logic Blocks at the flow root. Keep container `#order` limited to rendered children.
- **Pin bound properties**: Always include every property with an input binding (`~prop`, including `#call`) or targeted by an output binding in `@b-p`. On binding Blocks (`~prop: {"#is": ...}`), omit `#output` from `@b-p`, while pinning any extra outputs bound externally (such as `authorized` or `status`).
- **Function-related Block names**: Name every Block (UI components, addons, and logic Blocks) in `camelCase` so the name includes its function name (for example `countBadgeBox`, `endRibbonBox`, `primaryButton`, `successAlert`, `#-tooltip`, `#-errorBoundary`, `addCounter`, `setCounterState`, `joinPath`, `driveHttpClient`, `fetchDriveUser`, `draftHub`) rather than relying on abbreviations or icons. When a parent contains a single instance of a component, its camelCase function name (`avatar`, `calendar`, `watermark`) is sufficient; otherwise use `<role><FunctionName>` (or `<functionName><Index>` for numbered items). Layout containers may use clear structural names (`page`, `header`, `row`, `column`), and fixed component slot properties (`action`, `icon`, `extra`, `cover`, `avatar` on `ui:card-meta`, `prefix`, `character`) keep their slot names.
- **Pin common logic properties**: On logic Blocks, pin common properties and configured values relevant to the flow (for example `separator`, `target0`, `action`, `url`, `method`, `key`, `use`).
- **Binding Blocks without nesting**: Use binding Blocks (`~prop`) for `hub` and `auth:oauth` Blocks when they serve a single parent Block (such as `table:managed.~update` or `http:client.~auth`). Avoid nested levels of binding Blocks — split multi-step transforms into sibling child Blocks instead. When a parent Block forwards authorization commands (`http:client` or `mqtt:client` with a binding `~auth`), place `@b-widget: "web-authorization"` on the parent Block.
- **Left-to-right Dataflow layout**:
  - Prefer relative `##.` paths over `#flow.` so Dataflow wires resolve cleanly.
  - Place Blocks with output properties to the left of the Blocks that bind from them, and align connected properties vertically so binding wires run horizontally.
  - An expanded Block (`w > 0`) places displayed row index `i` (counting `@b-p` entries plus each `@b-p` entry of an unhidden binding Block or direct child Block) at `y + 37 + viewH + i * 24` (`viewH = 48` for `button` or `web-authorization` widgets, `0` otherwise), and its footer self-output (`~#return: "##.#main"`) at row `N` (total displayed rows). Source row `i_src` aligns horizontally with target row `i_dst` when `y_dst = y_src + (viewH_src - viewH_dst) + (i_src - i_dst) * 24`.
  - Whenever any direct child Block in a container specifies `@b-xyw`, assign non-overlapping `@b-xyw` coordinates to all direct child Blocks in that container so unpositioned siblings do not overlap on auto-placement.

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
