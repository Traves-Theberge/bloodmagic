# Blood browser check

Build the application in Blood. A native host and a WASM host should call the same code for data, selection, gestures, animation, layout, drawing and output. Keep the browser boundary small. It loads the module and assets, forwards platform events, presents pixels and transfers files. Put tests for application behavior in Blood.

- [Field Studies](../../docs/guides/field-studies.md) shows a shared renderer with native and browser hosts.
- The [project generator](../bm_cli_scaffold/README.md) emits a small editable example with `--wasm`.
- [The shared loader](../../docs/shared/blood_surface.js) is also distributed by the standalone generator. Its source and build instructions are in `bm_cli_scaffold`.

## Run from the repository root

```sh
blood run bm_browser_check.main
blood test bm_browser_check bm_cli_scaffold
```

The check runs in the workspace test suite. It also sees new files before staging. It reports new script files, inline script bodies, event handlers, JavaScript URLs, new script references in HTML, common script emitters in Blood and inline Node invocations in build scripts. It skips hidden directories, dependencies, build outputs, application bundles and TypeScript declarations. Run it from a clean source tree.

`legacy.txt` records existing paths and page imports, including browser checks, data modules and third-party files. It is a migration inventory. Each line describes an existing file, an emitting source or the scripts loaded by a page. One application can have many entries. Existing standalone file contents can change without increasing the count, so review diffs for new behavior inside those files. This check cannot decide whether a drawing routine belongs in the browser. It checks conventions and does not evaluate code.

## Retire an implementation

1. Move the behavior into the reusable Blood package. Replay the same interactions against the native and WASM hosts. Check the narrow layout, keyboard controls, reduced motion and existing file formats.
2. Replace the app script with the shared loader. Remove scripts that have no remaining consumers. Keep any shared modules still needed by another page.
3. Run `blood run bm_browser_check.main -- --prune` and review the deletions in `legacy.txt`. Pruning refuses to accept new entries. Run the check again and include the deletions with the port.

Use `blood run bm_browser_check.main -- --inventory` to inspect the current entries without changing the record. If the script imports of an existing page change only partially, review that page's record explicitly.
