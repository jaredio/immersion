# Checking changes

Use Node 24, Python 3.9 or newer and the versions in the lockfile. From the repository root, run the following commands.

```sh
npm ci
npx playwright install chromium firefox
npm run lint
npm run test:release
npm test
npm run test:audit
```

The release check rebuilds both unpacked extensions and ZIP files twice, verifies their contents and checks byte stability on the same host. Include updated builds with source changes. The verification workflow checks both engines on pull requests, on main and on version tags. It saves the archives as workflow artifacts without publishing to extension stores.

To narrow a browser run, set `KR_ENGINE=firefox` or `KR_ENGINE=chromium` and optionally `KR_AUDIT_CASES=search-test,clip-preview-test`. Reports are in `tmp/codebase-audit/`. If the pinned Firefox cannot launch on your host, point `KR_FIREFOX_PLAYWRIGHT` to a trusted alternative Playwright package directory containing index.mjs and `PLAYWRIGHT_BROWSERS_PATH` to its matching browser installation for the Firefox audit. This override only affects Firefox audit subprocesses.

## Measuring performance

Build both revisions before benchmarking. Use the same machine, browser version, fixture settings and sample duration. Run benchmarks sequentially and save each revision's results from `artifacts/` before switching revisions.

```sh
npm run benchmark:dom
npm run benchmark:library
npm run benchmark:replay
npm run benchmark:chat-cleanup
npm run benchmark:workspace
npm run benchmark:background
```

DOM, library and replay benchmarks compare working files against HEAD by default. The workspace benchmarks use the built Chromium extension. Set `KR_BENCH_REPEAT` and `KR_BENCH_MS` to control repetitions and sample duration. Check the actual chat message counts when comparing background runs because Chromium throttles hidden timers. The synthetic media fixtures measure the main target and exclude most video decoding costs.

Use the repository Prettier configuration on new modules. Keep generated files out of formatting passes.
