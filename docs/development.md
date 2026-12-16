# Development

Use the Node.js and pnpm versions in [package.json](../package.json). From the
repository root, run `pnpm install`, then `pnpm dev` for the combined server and
Vite apps. Vite serves the frontend at `http://localhost:5476`. `pnpm server` runs
the Ticlo runtime alone. Project Git operations require Git on the server host.

The server runtime stores projects under `app/server/files/serv` and serves
runtime commands at `/ticlo`, files at `/file`, and flow-defined routes at `/api`.
Open the [local editor](http://localhost:5476/editor.html?host=http://127.0.0.1:8010/)
to edit its runtime. Browser projects use the separate `proj` scope described in
[storage routing](remote-storage.md#paths-and-scopes).
For static-only hosting, see [static storage](static-storage.md).

The browser project at `app/server/files/proj/examples` links to the tracked
examples under `examples/browser` (also linked at `app/static-storage/proj/examples`).
Edits to that project on port 8010 update the tracked files. The Node.js
runtime keeps its own `app/server/files/serv/examples` project (seeded from
`examples/node`, linked at `app/server/examples`), which includes
the 100,000-row `+examples.large-table` Flow and the
[Google Drive OAuth example](oauth.md#nodejs-google-drive-example). Follow the
[flow authoring guidelines](flow-format.md#authoring-examples-and-flow-tests)
when adding or updating example `.ticlo` files.

When embedding the HTTP host, create its app before attaching storage so
`^web-server` exists when global data and flows load:

```ts
const root = new Root();
const {app, ticloWs} = await createTicloApp({root, enableEditor: true});
await root.setStorage(storage);
await root.start();
```

`root` defaults to `Root.instance`. Pass `connectionOptions: {readonly: true}`
to make both editor transports [readonly](core.md#connection-layer). See
[code-defined globals](runtime-lifecycle.md#code-defined-globals) for the service
and constant lifetime contract.

## Validation

See [OAuth for HTTP clients](oauth.md) for OAuth host configuration and local
provider tests.

| Change                                               | Focused check                                                   |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| Core, Node, file server, remote storage, app helpers | `pnpm test <file-or-directory>`                                 |
| React, UI, designer, editor, HTML, charts            | `pnpm test-browser <file-or-directory>`                         |
| Node `.ticlo` flow tests                             | `pnpm ticlo-test` or `pnpm ticlo-test-coverage`                 |
| Browser `.ticlo` flow tests                          | `pnpm ticlo-test-browser` or `pnpm ticlo-test-browser-coverage` |
| Connector                                            | Its `*.node.test.ts` or `*.browser.test.tsx` tests              |
| TypeScript                                           | `pnpm exec tsgo --noEmit`                                       |
| Formatting                                           | `pnpm exec oxfmt --check <changed-files>`                       |
| Lint                                                 | `pnpm oxlint`                                                   |

`pnpm test` runs the full Node suite. `pnpm test-browser` runs the browser suite,
including core tests in Chromium. Use the browser suite for DOM behavior and
changes with browser-specific runtime effects. Test routing and exclusions are
maintained in [Node config](../vitest.config.mts),
[browser config](../vitest.web.config.mts),
[Node Ticlo config](../vitest.ticlo.config.mts), and
[browser Ticlo config](../vitest.ticlo.web.config.mts).

### Ticlo flow tests

Follow the [flow authoring guidelines](flow-format.md#authoring-examples-and-flow-tests)
when creating or updating `.ticlo` test flows. Place shared and environment-specific
tests under `packages/<pkg>/**/tests/`, using `*.node.ticlo` for Node-only tests and
`*.browser.ticlo` for browser-only overrides when a package runs in both environments.
Run `.ticlo` suites through Vitest:

```sh
pnpm ticlo-test
pnpm ticlo-test-coverage
pnpm ticlo-test-browser
pnpm ticlo-test-browser-coverage
pnpm ticlo-test packages/core/functions/date/tests/create-date.ticlo
pnpm ticlo-test-browser packages/ui/tests/button-basic.ticlo
```

For interactive debugging and authoring:

- **Node tests**: run `pnpm ticlo-test-server <filter>` (pass `--port <port>` if port `8010` is already in use) to keep the test server running and inspect or create flows in the editor UI.
- **Browser tests**: run `pnpm dev` and open `http://localhost:5476/unit-tests.html` to edit, create, and run `+unit-tests` flows with the Test Runner pane.

For performance changes, compare the same workload before and after the change.
Check work counts or scaling as well as timings; timings alone vary by machine.
Use render counters to check that unrelated Block, panel, or selection changes
do not refresh React components. Preserve tests for data integrity and complex
interaction semantics; avoid fixing incidental layouts with assertions.

## Assets and builds

`pnpm build-css` compiles component SCSS to each package's `style/index.css`.
Vite and browser tests build these styles on startup. Rebuild after SCSS edits.
Apps import the styles they use:

```ts
import '@ticlo/react/style/index.css';
import '@ticlo/editor/style/index.css';
import '@ticlo/designer/style/index.css';
```

React components work with React styles alone. `pnpm build-antd-style` generates
Ant Design styles for both editor themes. See [editor themes](editor.md#themes).

`pnpm build-i18n` regenerates locale JSON from package YAML; follow the
[translation skill](../.agents/skills/ticlo-translation/SKILL.md) when changing translations.
`pnpm build-package` builds publishable workspace packages, including CSS.
`pnpm build-pages` builds browser apps and assets into `dist/`; deployment uses
the [Pages workflow](../.github/workflows/pages.yml).
