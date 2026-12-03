# Ticlo and PixiJS integration proposal

This proposal introduces `@ticlo/pixi` for browser applications built with PixiJS v8. Each mounted visual Block corresponds to a Pixi scene object that persists across frames. The Flow describes the scene, data bindings, and game rules. Pixi handles transforms, hit testing, and rendering. The `pixi:*` Blocks and mounting APIs below are proposed interfaces.

## Framework choice

Ticlo should be able to drive both 2D browser games and interactive applications. PixiJS lets the Flow own the application state. For example, the Flow tracks whether the player has collected a coin. Pixi keeps a Sprite to display the coin and detect taps. A single binding controls its visibility, and the scene uses Ticlo's existing save and undo mechanisms. [Pixi render loop](https://pixijs.com/8.x/guides/concepts/render-loop)

If the focus shifts to platformers that rely on physics, cameras, and level transitions, Phaser's built-in systems would reduce the amount of game logic to implement. Its adapter would need to handle Phaser Scene pauses, restarts, and destruction. For whiteboards and diagram editors, Konva offers layers, dragging, and transform tools. Projects that only need bindable vector graphics can already use Ticlo's React SVG package. The comparison of alternatives is based on their public APIs. The prototype described below exercised PixiJS. [Phaser Scenes](https://docs.phaser.io/phaser/concepts/scenes) · [Konva overview](https://konvajs.org/docs/overview.html) · [Ticlo React SVG](./react-svg.md)

## Designer workspace

Add a Pixi preview panel to the existing Designer workspace. Opening a Flow whose `#main` is a `pixi:scene` should show Dataflow and a playable canvas side by side, both connected to the same browser Flow instance. A user can wire `onPointerTap` to the scoring logic on the left, tap the coin on the right, and see both the scene and the Block output change. The current router sends ordinary Flows with a Block as `#main` to Designer, so it should check for a Pixi scene first. React pages, including those with an embedded Pixi scene, open in the Designer canvas. Logic-only Flows open in Dataflow. [Current routing](../app/designer-flow.ts) · [Designer workspace](../app/designer.tsx)

Reuse the editor's file tree, property panel, save and undo commands, and permissions. The first preview should support play, pause, and restart. The game receives input while the canvas has focus. When Dataflow has focus, the active editor view handles keyboard shortcuts. An explicit inspection mode could later let users click a Sprite to locate its Block. Designer owns React DOM selection boxes, dragging, and resizing. The preview panel owns Pixi execution and input. [Editor views and commands](./editor.md#current-stage-and-commands) · [Designer interactions](./designer.md)

## One scene for standalone games and React

The mounting API takes a specific `pixi:scene` Block. The same scene subtree can run as a standalone application or sit inside a React layout alongside a toolbar and scoreboard.

| Entry point | Use case | Lifecycle |
| --- | --- | --- |
| `mountPixiScene(sceneBlock, {app, parent})` | A standalone host takes the scene from the Flow's `#main`. An existing game can supply the parent container for a level or HUD. | The caller supplies an initialized Application. The parent defaults to `app.stage`. The mount creates a dedicated root container and returns a `dispose()` function. The host owns the Application, Ticker, parent container, and Flow. |
| `@ticlo/pixi/react` | A scene in a React page, Ticlo Viewer, or Designer preview | Register a React renderer for `pixi:scene` only. After React commits, the component creates an Application, waits for `app.init`, and passes the scene Block to the same mounting API. On unmount it releases its subscriptions, disposes of the mount, and destroys the Application it created. If initialization finishes after unmount, it also cleans up that result. |

Pixi updates the scene's Containers and Sprites directly. A React HUD uses the existing property Hook to subscribe to the score it displays and keeps the same snapshot while the score is unchanged. The React wrapper receives the host's existing scene Block and reads only the data it needs during render. When passed raw data, the existing `FlowRoot` can call `Root.instance.addFlow` during render. Accepting a Block directly prevents an uncommitted render from creating a temporary Flow. [React subscriptions](./react.md#subscriptions) · [FlowRoot implementation](../packages/react/hooks/useFlow.tsx)

Once the scene's React renderer is registered, the existing Viewer can display it through `TicloPage`. Users can call `openFlowEditor()` to open an editor connected to the same runtime. The editor can list Blocks from their descriptors and load the rendering engine when a Pixi canvas opens. Mount and asset errors should include the affected Block's path. [Viewer](./viewer.md) · [Pixi Application](https://pixijs.com/8.x/guides/components/application)

## Mapping Blocks to scene objects

Use the descriptor and metadata mechanism in `globalFunctions.addFactory` to register scene adapters under the `pixi` metadata key. The mount resolves each adapter from the Block's current `#is` in its Flow's function scope. An adapter declares the inputs it needs, creates the scene object, applies property changes, and releases the resources it owns. The proposed dependency relationship is `@ticlo/pixi → @ticlo/core + pixi.js`, so a standalone host can share its PixiJS installation with the adapter. Descriptors can be registered separately for the editor and for Flows loaded in Node.js. [Function metadata](../packages/core/block/FunctionModule.ts) · [Chart descriptors and child tags](../packages/chart/index.ts)

| Initial Block | Pixi object | Proposed interface |
| --- | --- | --- |
| `pixi:scene` | Root `Container` under the mount point | `#order` sets the display order of top-level children. The Application host configures canvas size, clear color, and resolution. |
| `pixi:container` | `Container` | `#order`, local `x/y`, `scaleX/Y`, `pivotX/Y`, `rotation` in radians, `alpha`, and `visible`. Children inherit the parent transform. |
| `pixi:sprite` | `Sprite` | Shared transform properties, plus `src` (a Ticlo `file-path`), `anchorX/Y` in normalized coordinates, `tint`, and optional pointer events. |
| `pixi:text` | `Text` | Shared transform properties, plus `text`, `fontSize`, and `fill` for scores, labels, and debugging. |

Scenes and containers use `childrenTags` to accept displayable children. Sprites and text are leaves. To give a character a name tag, put its Sprite and name text in one container and move the container. Collision and scoring Blocks can live in the same Flow. Only entries in the display list participate in scene mounting. [Pixi scene objects](https://pixijs.com/8.x/guides/components/scene-objects)

**Mounting and ordering.** Each mount tracks instances by Block identity and uses paths for diagnostics. Resolve the order with Core's `getBlockOrder`. A forwarded `BlockOrder` reads its entries from its original owner. Subscribe to both the order and the slots it lists so that replacing a child under the same name also triggers an update. After a structural change, reconcile only the affected containers using `addChild`, `setChildIndex`, or `removeChild`. A live Block can keep its object when it moves to a new parent or index within one commit. A new Block at a deleted Block's path gets a new object. In the first release, `#order` determines sibling draw order. If a mount encounters a duplicate reference or cycle, report the conflicting paths and preserve the valid attachment so Pixi's automatic reparenting cannot move the object out of place. [BlockOrder](../packages/core/block/BlockOrder.ts) · [Pixi Container](https://pixijs.com/8.x/guides/components/scene-objects/container)

**Properties and cleanup.** Each adapter subscribes to the `BlockProperty` values it uses. Read the current value at mount and update the corresponding native field, such as `sprite.scale.x`, when it changes. Clearing an input restores the adapter's default for that field. Both `0` and `false` are valid values. Replace the adapter when the Block type changes. Removing a node, replacing `#main`, unloading a Flow, or closing the preview releases the affected property subscriptions, event listeners, and frame callbacks before destroying owned objects. Hiding a node changes only `visible`, so it can retain its animation state. Native instances stay within the mount. A TypeScript extension could look up an instance through a mount-scoped `getObject(block)`. Values, events, and diagnostics suffice for persistence and editor communication. [BlockProperty](../packages/core/block/BlockProperty.ts) · [Flow format](./flow-format.md)

**Textures.** Resolve `src` against the Block's library through `FlowStorage.resolveFilePath`, then call `Assets.load`. Keep the Sprite when its image changes and replace `sprite.texture` after a successful load. Use an empty texture until the first image loads. If a replacement fails, keep the previous image and report the path. Give each request a version and apply its result only while the node remains mounted and the version still matches. The host or asset bundle manages shared asset unloading. Destroying a Sprite releases its own reference, allowing another preview to keep using the same texture. [Ticlo image path resolution](../packages/react/hooks/useResolvedFilePath.ts) · [Pixi Assets](https://pixijs.com/8.x/guides/components/assets) · [Updating a Sprite's texture](https://pixijs.com/8.x/guides/components/scene-objects/sprite)

**Binding existing game objects.** A game that already owns a character Sprite could use a separate entry point such as `bindPixiObject(block, sprite, {properties: ['tint', 'visible']})`. It reuses the Sprite property and event adapters and takes control only of the fields the game explicitly hands over. The game owns the parent-child relationship, position, and destruction. Unbinding leaves the last displayed values in place and returns control of those fields to the host. Each object has one lifecycle owner at a time.

## Input events and the game loop

Enabling `onPointerTap` in `#optional` makes the node hit-testable and registers a Pixi `pointertap` listener. The callback immediately copies `pointerId`, `button`, stage coordinates, and coordinates local to the listening object. It publishes them with `block.updateValue('onPointerTap', new Event('pointertap', data))`, using Ticlo's `Event`. A logic Block can bind its `#call` to that output. Use Pixi's bubbling rules and keep interactive children reachable through ordinary parent containers. Ticlo's scheduler can coalesce calls in one round. When the game must process each input individually, use synchronous handling or queue the inputs in the adapter. [Ticlo event and call scheduling](./block-configs.md) · [Pixi events](https://pixijs.com/8.x/guides/components/events)

### Frame execution order

1. Collect input and advance active behaviors such as movement and collision handling. If the Flow computes an input to the current physics step, obtain that result before the step begins.
2. After the game update and before Pixi draws, call `root.runAll(1)` on the Flow's Root. It returns immediately for an empty queue and processes at most one round of pending work. An ordinary synchronous binding chain can update visibility and score in the current frame. Promises and work queued for later rounds take effect when they complete.
3. Apply pending additions, removals, parent changes, and reordering to the affected containers, then let Pixi render. Simple display properties can update as binding notifications arrive. Structural changes requested by input callbacks or during render traversal wait for the next structural commit.

**Verified timing.** The default TickerPlugin in PixiJS 8.23.0 registers its render callback at `UPDATE_PRIORITY.LOW`. In an experiment with the actual ticker, Ticlo's `set-state` changed a Sprite's `x` from 10 to 20. Running one Ticlo round at `LOW + 1` let the render callback read 20. At `LOW - 1`, it still read 10. A custom host can place the same callback according to its own simulation and render order. [Pixi ticker priorities](https://pixijs.com/8.x/guides/components/application/ticker-plugin#priority-based-execution) · [Ticlo Resolver](../packages/core/block/Resolver.ts)

**Pending Core change.** The Root schedules a timer when work enters its queue. The experiment confirmed that flushing early leaves the old callback in place, where it advances the event round a second time. An explicit flush should cancel or invalidate that timer and preserve automatic scheduling for new work so the Flow can process it while the ticker is paused. The queue belongs to the entire Root. The host should coordinate the frame flush across scenes that share it. Frame timing measurements must include work from other Flows on the same Root, since the cost of a round depends on all pending work. [Root scheduling](../packages/core/block/Flow.ts)

### Property ownership

- **Data bindings** suit health, score, visibility, target position, and discrete movement. Write the native property when its bound input changes. Idle frames require no traversal of the Block tree.
- **Per-frame behaviors** suit character movement, physics, and large particle systems. The Flow supplies speed, target, and pause signals. The behavior owns the current `x/y` and multiplies speed per second by `deltaMS / 1000` to compute displacement. A fixed-step physics behavior accumulates its own time and emits Ticlo events on arrival or collision.
- **Combining the two.** Bind an outer container to the character's world position and let animation control the inner Sprite's local offset. An upstream update then preserves the offset computed by the animation. If game logic needs a stream of coordinates, the behavior can publish explicit samples.

A built-in `pixi:move-to` behavior would let Flow authors implement continuous movement. It takes a target Block, destination, speed per second, and start trigger, then emits `onArrive` once on arrival. The mount looks up the target in the current scene and cancels the behavior if the target is removed or the scene changes. The arrival event can trigger scoring or a level transition.

An existing Pixi game could register a custom `game:enemy-wave` adapter that manages a group of enemies in a native Container and exposes the count, speed, start trigger, and wave-cleared event to the Flow. If a real level calls for spawning many enemies entirely from a Flow, a later release could add instance lists keyed by game entity ID and scene prefabs that support `#return`. [Pixi Ticker Plugin](https://pixijs.com/8.x/guides/components/application/ticker-plugin) · [Ticlo Worker outputs](./worker-functions.md)

## Example level and prototype results

When the player taps the coin, the Flow sets `coinVisible` to `false` and the existing Sprite disappears. Other Blocks can bind to `coinVisible` to advance the level on the same pickup. The path `+/coin.png` identifies an image in the current library. The example uses three proposed visual Blocks and the existing `set-state` function.

```json
{
  "coinVisible": true,
  "#main": {
    "#is": "pixi:scene",
    "#order": ["world"],
    "world": {
      "#is": "pixi:container",
      "#order": ["coin"],
      "coin": {
        "#is": "pixi:sprite",
        "src": "+/coin.png",
        "x": 120,
        "y": 80,
        "~visible": "#flow.coinVisible",
        "#optional": ["onPointerTap"]
      }
    }
  },
  "collect": {
    "#is": "set-state",
    "~#call": "#flow.#main.world.coin.onPointerTap",
    "~input0": "#flow.coinVisible",
    "target0": false
  }
}
```

By default, `set-state` writes a runtime value. Reloading the saved level brings the coin back. A game that needs saved progress can persist its own collection record. [set-state](../packages/core/functions/data/State.ts)

A minimal prototype used PixiJS 8.23.0, this repository's Ticlo Core, and the Flow above. A click at (132, 92) on a Chromium WebGL canvas reached the Sprite at (120, 80) with local coordinates (12, 12). After `set-state` ran, the same Sprite's `visible` became `false`. The pixel at the click point changed from the coin color to the background color. The serialized Flow matched its pre-click state, and reloading restored `visible` to `true`. The prototype wired the instances, property subscriptions, and event handler by hand. The general mounting API, editor preview, and scaling tests are planned work. [PixiJS 8.23.0 release](https://github.com/pixijs/pixijs/releases/tag/v8.23.0)

## Delivery and acceptance criteria

1. **Standalone mounting and React embedding.** Implement the four visual Blocks, texture path resolution, and pointer events. Run the same coin scene standalone and inside a React layout. Check bindings, instance reuse, save and reload, and cleanup when unmounting during initialization or a texture change.
2. **Editing and playtesting.** Add Designer routing and the side-by-side preview. Edit coordinates, reorder children, undo a deletion, and click the canvas. Verify that both views observe the same Flow, only the focused view handles keyboard input, and editing continues after the preview closes.
3. **Same-frame logic and movement.** Implement the single pre-render flush and stale timer handling. Add `pixi:move-to` and one native adapter example. Verify same-frame outputs, idle frames, work queued after pausing, and that two scenes sharing a Root do not advance the same round twice.
4. **Scaling measurements.** Compare native Pixi with the Ticlo mount using the same browser and rendering backend. Measure 1,000 stationary Sprites, then change bindings on 10 of them. Also measure 1,000 continuously moving Sprites. Record CPU frame-time percentiles, time spent running Ticlo per frame, counts of updated Blocks and objects, allocations, and active listener counts after repeated reloads. Use the results to choose among one Block per entity, keyed instance reuse, and a native object pool managed by one behavior.
