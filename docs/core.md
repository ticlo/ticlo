# Core runtime

`@ticlo/core` owns Blocks, bindings, scheduling, persistence boundaries, and the
client/server protocol. Built-ins register through `packages/core/index.ts`.

## Blocks and bindings

A `Block` owns named `BlockProperty` values and an optional `#is` function.
`_saved` holds persisted data; `_value` holds runtime data. Either may refer to
an owned child Block. Replacing an owned child destroys it.

| Mutation                       | Effect                                                       |
| ------------------------------ | ------------------------------------------------------------ |
| `setValue()`                   | Updates saved and runtime values and removes the binding     |
| `updateValue()`, `setOutput()` | Update runtime state, preserving saved data                  |
| `setBinding()`                 | Clears saved data and subscribes to a source; saves the path |

Bindings resolve relative to the owning Block. Dotted paths use cached binding
chains through children and object fields. `propRelative()` generates portable
paths across flow boundaries, Library roots, and static data. See
[flow format](flow-format.md) for prefixes and serialization.

Property listeners receive the current value when attached. `onSourceChange`
is optional; when provided, it receives the source property or `null` on destruction.

## Functions and execution

`Library.getFunctions(id, flow)` resolves global, flow-local, and Library function
IDs. `FunctionModule.addFactory()` registers class-backed or descriptor-only
functions; `add()` accepts an existing factory. `getDesc()` reads a descriptor;
`getDescToSend()` also computes its serialized size for transport. Local runtime
lookups should use `getDesc()`.

Descriptor execution defaults are copied to the function prototype. Dynamic
metadata belongs in `factory.meta`, read through `getMeta()`. Function inputs
initialize after the Block's properties load.

`Resolver` batches work into four priority queues. `PromiseWrapper` suppresses
stale asynchronous results. `PureFunction` clears output on cleanup;
`StatefulFunction` routes changed inputs through its input map. See
[execution controls](block-configs.md) and [worker contracts](worker-functions.md).

### Errors and runtime status

Blocks publish completion through `#emit` and pending work through `#wait`.
Thrown exceptions become `ErrorEvent` values with type `SyncError`; rejected
promises use `AsyncError`. Existing `ErrorEvent` values pass through unchanged,
including when thrown or rejected. Their constructor defaults to `error` when
no type is supplied. On first emission an error records the emitting block’s full
path in `originPath`. Forwarding the event preserves that path.
Failures are retained even without a subscriber; later emissions replace them.
`emitOnly()` changes the event without ending the current wait state.

Warnings are diagnostic `#emit` values. Publishing a warning preserves `#wait`
and any current `ErrorEvent`. Warning values are ignored by `#call`. After each
Resolver round, `OutOfSync` identifies blocks with a dropped execution request
and no subsequent run in that round, including synchronous runs.

Arrow encodes `ErrorEvent` with the `E` tag and native JavaScript errors with
`e`. Compact array payloads preserve event types, origin paths and details, including native
error names, messages, and driver codes. Stack traces and event loop IDs are
omitted. Decoding restores an `ErrorEvent` and its error semantics. Connection
previews preserve recognizable errors while truncating large details to the
value budget; `isDataTruncated()` recognizes these error previews.

### Logging

The global `log` function is in the System category. Connect an upstream
`#emit` to `log.#call`. Its default priority is 3. On a normal trigger it writes
`message`, optional `data`, and a `level` of `debug`, `info` (default), `warn`,
or `error`. Strings are used directly. Other values, including `null`, use
`encodeDisplay`. An unset or empty message with undefined data completes silently.

`maxLength` limits ordinary and error messages to 4096 UTF-16 code units by
default (minimum 3). A shortened message ends in three ASCII dots (`...`),
which count toward the limit. The provider receives the full structured `data`.

An `ErrorEvent` on `#call` writes at error level. The message uses its type and
any string or native error message in its detail. The record carries the original
detail as data. After writing, the block emits the same upstream error. If the
write fails, the host Logger reports the provider failure and the block still
emits the upstream error. The default mode is `onCall`. Input-driven executions
use the configured message. Queued calls follow the resolver’s normal coalescing
rules, and `#sync` starts each accepted call immediately.

With an unbound `provider`, `log` writes to the executing runtime’s console.
To choose a destination, bind a service such as `^appLog.#output`. An unavailable
bound service or failed message write produces a block error. Async writes use
the usual `#wait` and `#emit` completion semantics.

A provider exposes a readonly object output with the `log-provider` and
`context-service` function tags. Publish the service as
`escapedObject('my-logger', {write})`. Its `write(record)` method returns `void` or
`Promise<void>`. `FlowLogRecord` carries the creation time in Unix milliseconds,
level, message, log block’s `blockPath` when available, optional data, and the
upstream `originPath` when `#call` is bound to another block’s `#emit` or when
an error carries a known source.
`LogProvider`, `FlowLogRecord` and `consoleLogProvider` are exported by
`@ticlo/core`.

The built-in [SQL log provider](sql.md#sql-log-provider) writes records to a configurable table.

Hosts configure Ticlo's own diagnostics with `addConsoleLogger('info')`, or
supply a synchronous sink and level mask to `Logger.add()`. Installing the
console sink again updates its threshold. The returned function removes the
console sink. The bundled browser hosts accept `?trace` and the Node runtime
accepts `--trace` to include protocol batch summaries.

## Flows and persistence

`Flow` is a save/load boundary. Embedded `Flow._save()` returns `undefined`;
use `flow.save()` and save nested flows separately. `Root` owns `#global` for
settings/context and `#temp` for generated flows.

`FlowHistory` tracks edits and undo/redo. Runtime loading must not record edits
or serialize the Flow for each function registration. Storage reads, startup,
unload checks, asynchronous saves, and lifecycle state are defined in
[runtime lifecycle](runtime-lifecycle.md). File adapters implement the shared
[storage contracts](remote-storage.md).

## Connection layer

`makeLocalConnection()` serializes by default to match remote transport; its
`serialize` option can pass values by reference. Local and Frame server
connections accept `ServerConnectionOptions` with independent `maxMessageSize`
(default 524288) and `maxValueSize` (default 1024). Both must be positive safe
integers with `maxValueSize < maxMessageSize`:

```ts
const options = {maxMessageSize: 1024 * 1024, maxValueSize: 64 * 1024};
makeLocalConnection(root, true, options);
new FrameServerConnection(editorWindow, root, options);
```

Limits apply to server output and Local reconnects preserve them. Value previews
use the value budget for strings, collection traversal, and encoded references;
there is no fixed collection-length cap. Full-value reads remain complete.
Descriptors split using the message budget. Sizes are estimates, not exact
encoded byte counts. Frames batch until `maxMessageSize`; one message may exceed
it. Nonempty frames require an
acknowledgement, which may be empty. Empty acknowledgements require no reply.

Truncated array previews end with two metadata entries, `TRUNCATED` and the
original array length. These are not array items. `getTruncatedArrayLength()`
reads that length; `isDataTruncated()` recognizes the pair. Every truncated
nested array carries its own length, including arrays whose items were all
visited but contain truncated children. Discovery stays within the preview
budget and does not enumerate omitted rows or object fields.

`ClientConnection` merges pending non-important `set`, `update`, and `bind`
requests by path. Subscription caches support reconnect clears and replay.
Full-value subscriptions wait for the WebSocket snapshot and reuse complete
cached values. Only truncated snapshots trigger a full-value read (HTTP on a
mixed connection); listeners share that read, and outdated responses cannot
replace newer subscription values.

`getBindingTargets(path)` returns `{targets: [{path, parentFuncId}, ...]}` for
properties whose binding currently resolves to the requested property. Each
target has its absolute property path and the owning Block's `#is` value.

`getBindingSource(path)` returns `{path, blockPath}` for the resolved source of
a bound property (following relative, `#flow`, context, block-valued, and plain
object drill-down bindings), or `{}` when unbound or unresolved.

`getValuePage(path, {offset, limit, anchor?, select?})` reads a complete array
slice and returns `{items, offset, total, keys?}`. `select` traverses own keys of
plain objects and arrays inside the property's value; it also works with
`getValue`, for example `getValue(path, {select: ['columns']})`. Both use the
existing `get` command. Pages bypass preview truncation.

Start at offset zero. To continue, send the preceding page's last row as `anchor`
and the number of loaded rows as `offset`. The server compares it with the row
at `offset - 1` using `deepEqualTransport`; a mismatch or shortened array returns
`page_anchor_mismatch`. This checks continuity at the boundary, not a snapshot of
the whole table. Keep an independent anchor snapshot when a local connection
passes mutable references. A partial first page of object rows includes `keys`,
the union of the whole array's first and last row keys.

`ServerConnection` dispatches requests to its one-argument command methods and
awaits asynchronous results. Storage-backed commands must propagate promises.
Set `ServerConnectionOptions.readonly` when creating a Local, Frame, WebSocket
or REST connection to reject writes such as cut, undo, redo and lifecycle
changes. Reads and subscriptions remain available. Function commands receive
the connection's readonly flag and enforce it in their handler. The default
is writable, subject to storage restrictions.

Use `client.withPolicy(policy)` to limit editing for demos and tutorials. It
creates a client view with its own `EditPolicy` and shares the original
connection's transport and caches. The application configures this view in
the frontend. Use `client.withPolicy({readonly: true})` to disable editing in
the UI.

Function commands return named values in an object, synchronously or as a Promise. `executeCommand` waits before
returning `{result}`; a null or undefined result retains the existing Flow change
tracking behavior. Thrown command errors preserve native Error details through
Arrow encoding. Callback callers still receive a string message and may inspect
`data.error`; Promise callers receive the transported Error when available.

`FunctionCommandDesc.parameters` describes named arguments. Its optional `results`
array describes named return values using property descriptors. Handlers return
an object keyed by those names; the connection adds its `{result: values}` wrapper.
Tables use the existing `rowType` and `columns` descriptors,
or carry dynamic columns in their returned `{columns, rows}` value. These schemas
describe editor presentation; they do not transform or validate command data.

`FunctionCommandDesc.largeData` indicates potentially large arguments or results.
Callers pass it in the fifth argument of `ClientConn.executeCommand`, leaving
callbacks as the fourth argument. The connection chooses the transport:
mixed browser connections use HTTP for commands marked `largeData`, otherwise
WebSocket; local and frame connections ignore the hint. A failed HTTP command
is not retried over WebSocket. `hidden` omits a command from generic menus for dedicated UIs.
`FunctionCommandDesc.readonly: true` marks a command that supports readonly
execution. When the server connection or target Flow storage is readonly, only
commands with this flag may run. The handler receives the effective readonly
mode and uses it to guard its behavior. The same command receives `false` on a
writable connection with writable storage.

`ServerSubscribe` watches values, bindings, listener dots, and errors;
`ServerWatch` watches children and history; `ServerDescWatcher` watches function
descriptors. A Flow using `FlowFunctionModule` exposes its owner through runtime
`#module`. Clients receive a `NoSerialize` Block whose `value` is the Flow path.
Pass it as `funcModule` for local descriptor lookup, including
`ClientConn.watchDesc(id, funcModule)`. Standalone editor components use global
lookup unless given this path.
