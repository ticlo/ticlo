# Designer

`DesignerApp` extends `TicloApp` with shared design mode. Designer behavior stays
in this package; editor stage and selection types remain generic.

## Rendering and context

When opening a Flow, the Designer app reads the loaded Flow. A Flow with a page
opens in Designer. A Flow with child Blocks and no page opens in Dataflow.
The layout chooser for an empty Flow also lets the user open it in Dataflow.

A stage renders the Flow's direct `#main` through `TicloPage`. Its ElementMap
connects rendered elements to editable Blocks. A worker root belongs to its outer
host Block, including nested workers; internal Blocks remain unregistered with
design mode disabled. Blocks in the stage's Flow retain their own ownership,
even when rendered inside a worker. A delegated editable root belongs to its host.

Components receive design mode and stable selection commands through
`ComponentContext`; panels use `useActiveDesignerStage()` for selection snapshots
and commands. Selection, hover, drag previews, and background panel updates should
not refresh the page's components. Each stage retains its own selection.

Ordinary Flow pages fill the stage. Worker instances and editors retain their
root component's own sizing. Custom components attach `useTicloComp`'s
`optionalHandlers` to their root Element. Portals used by page components should
remain inside the stage.

Closing a `DesignerStage` unloads ordinary storage-backed Flows (`flow:main`),
discarding unsaved changes when it is the last closing holder, while excluding
modules. Bulk tab closure skips dirty tabs and keeps a Flow loaded while an open
stage still uses it. Switching an empty Flow via "Open with Dataflow Editor" keeps
the Flow loaded; when shared with `react:page-include`, the last closing holder
decides whether the Flow unloads.

`functionTreeTags` and `nodeTreeTags` independently filter descriptors by any
matching tag. Both default to `react-comp`, `react-svg`, and `chart-series`.
The Designer outline starts at `#main` and expands it by default. Its children
are filtered by `nodeTreeTags`. When the outline root is below the current
Flow root (in either Designer or Dataflow mode), unindented ancestor rows appear
above a divider without expanding their siblings or selecting on click, while
supporting context menus and double-click opening. When a Designer stage is
active, each outline row renders four left-aligned columns outside the tree
indentation: toggleable `@d-lock`, `@d-seal`, and `@d-hide` cells (left blank
when omitted from the function descriptor's `attributes` or on ancestor rows),
plus a square flow indicator shown when a block has direct `BlockIO` child
blocks whose function tags are outside `nodeTreeTags` (clicking it opens that
block's flow). Dataflow stages leave filters and columns undefined.

## Selection and commands

Outline selection may span parents. Stage additions and group movement retain
siblings under one parent. `addSelection` uses the last valid added component's
parent and reports whether any new component was selected. Selecting a hidden
View Deck descendant reveals its page without saving a selection edit; see
[containers](react-containers.md).

`@d-lock` prevents stage selection of a component while allowing selectable
children. `@d-seal`, or an empty/missing `#order`, prevents selecting descendants.
`@d-hide` forces `visibility: hidden` in design mode and excludes the component
from stage selection without affecting preview or runtime. Drops skip sealed
subtrees and seek a compatible ancestor. These restrictions do not hide
components from the outline tree.

Mouse release activates the stage. Keyboard commands target only the active
stage and honor its connection policy; shared dispatch is defined in
[editor commands](editor.md#current-stage-and-commands). Preview restores page
input and disables structural editing. In design mode the stage intercepts page
input and forwards events to stage and ancestor listeners, preserving pointer,
keyboard, drag, and touch data. Forwarded events are untrusted. Native wheel
scrolling remains available unless a stage or ancestor prevents it.

Copy and delete ignore the Flow root; copy requires siblings. Paste inserts into
the selected parent, or `#main` when no descendant of `#main` is selected. It
renames collisions, updates `#order`, and selects the inserted Blocks. `onSave`
may supply the host's save action; otherwise the stage calls
`conn.applyFlowChange(basePath)`.

## Drops and geometry

Function drops use connection-scoped payloads and choose a compatible ancestor
of the frontmost hit component. Insertion uses the container's layout, updates
`#order`, and rechecks policy on release. Optional `onDragOverT` and `onDropT`
callbacks receive the DragState and directly hit component; returning true
handles the operation, while false permits normal insertion.

Selection and marquee use actual element quads. Move/resize gestures cache their
coordinate basis for the gesture, including ancestor transforms and CSS zoom.
Selection outlines use stage-local coordinates. The HTML package owns the
[geometry contract](element-geometry.md), including unsupported cases.
SVG position editing is described in [React SVG](react-svg.md).

Movement requires absolute positioning and a writable style object, unset style,
or the component's own binding `html:create-style` Block. Other style bindings
are preserved. Eligible siblings receive the same local delta. Resizing adjusts
dimensions and, for positioned elements, the insets needed to retain the opposite
edge. When both insets define an axis, those insets are adjusted instead of size.

Gestures preview runtime values. Release commits final values through existing
history tracking. Edits to the binding Block retain the owning style binding
and enable newly used fields. Escape, cancellation, blur, preview mode, or unmount restores saved
values and current binding sources without an edit. No-op gestures must not
create a history entry.
