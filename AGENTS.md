# Mopidy-Mobile

Mopidy Web client extension for mobile devices, and a Cordova app for Android built
from the same sources. The extension (`mopidy_mobile/`) is pure Python ≥ 3.13 without
annotations, depends on Mopidy ≥ 4 only, and serves the client with Tornado. The
client (`src/`) is Angular 20 and Ionic 8 in strict TypeScript, with standalone
components and signals. Single maintainer; `master` is the release branch and
`develop` the integration branch that PRs target. Code reviews follow
`.github/copilot-instructions.md`.

## Commands

Run Python checks through `tox`, never bare `pytest`, `ruff` or `pyright`:

```bash
tox -p auto                           # tests need npm run dist or SKIP_CLIENT_TESTS=1
tox -e py -- -k config                # tests; posargs go to pytest
npm run lint                          # ESLint on src/**/*.ts and templates
npm test                              # Vitest unit tests in jsdom, no browser
npm start                             # development server
npm run dist                          # build into www, copy to mopidy_mobile/www
tox -e build                          # npm run dist, then the package into dist/
npm run build && npx cordova platform add android && npx cordova build android
```

Installing Mopidy builds PyGObject, which needs the GObject introspection and cairo
headers (`libgirepository-2.0-dev`, `libcairo2-dev`, `pkg-config` on Debian/Ubuntu),
or the distribution's `python3-gi` and `python3-cairo` with a system Python ≥ 3.13
and `VIRTUALENV_SYSTEM_SITE_PACKAGES=true`; `system_site_packages` stays disabled.
Node.js 20.19, 22.12 or later is required; all Web libraries come from npm. The app
needs JDK 17, Android SDK Platform 36, Build Tools 36 and Gradle.
CI (GitHub Actions on `tkem/mopidy-mobile`, every push) lints and tests the client,
builds the package with the generated client and the debug APK, and runs each `tox`
environment on CPython 3.13 to 3.15 with uv in `ghcr.io/mopidy/ci`, without the
client tests; see
`https://api.github.com/repos/tkem/mopidy-mobile/actions/runs?branch=<branch>`.
Coverage is reported to Codecov; see `.github/copilot-review.md`.

## Code Style

- Python: `ruff check` and `ruff format` with the default rules; no `noqa` comments
  and no type annotations, yet the code must pass pyright's `standard` mode (in the
  envlist and CI). Private state uses double-underscore names.
- TypeScript: `strict` mode and the ESLint rules in `eslint.config.js`; `any` only
  for Mopidy's dynamic API, with the disable comment the existing files use.
- Components are standalone with the `app-` selector prefix, import Ionic from
  `@ionic/angular/standalone`, use `inject()` and keep state in signals.
- Every user-visible string goes through the `translate` pipe and needs a key in all
  `src/app/locale/*.ts` files. Keys are the English text; placeholders such as
  `{count}` and `{name}` are ICU MessageFormat and are never translated.

## Architecture Constraints

- `mopidy_mobile/www/` holds only `index.html`, `manifest.json` and `images/` in git.
  Everything else there is copied from `www/` by `npm run dist` and git-ignored, so a
  package built without it lacks the client. Both tracked files are Tornado templates
  rendered by `IndexHandler`; `index.html` is maintained by hand and loads `main.js`,
  `polyfills.js` and `styles.css`, so the build keeps them (`outputHashing: none`).
- The client is in hosted mode when `<body>` has a `data-web-socket-url` attribute,
  which only the extension's `index.html` sets; otherwise it shows the server list.
- `PlatformService` detects Cordova at run time (`window.cordova`) and wraps the
  plugins; `public/cordova.js` is a placeholder that Cordova replaces in the app.
- All Mopidy calls go through `ConnectionService.call()`, which shows the loading
  indicator, applies the request timeout and lets the user retry; events arrive via
  `ConnectionService.on('event:<name>')` and `on('state:<name>')`.
- Playback, tracklist, playlists and mixer state live in root services that reload
  on `state:online`, which is also emitted when the server is switched.
- User settings are one JSON object under the `mopidy-mobile` key in `localStorage`.
  The app is loaded from `file://` (`AndroidInsecureFileModeEnabled`), which keeps
  that storage across updates and lets it load JavaScript modules.
- Configuration keys live in `ext.conf` and `Extension.get_config_schema()`; both
  must change together, as must `README.rst`.

## Testing

- New Python behavior needs tests under `tests/`; test handlers with Tornado's
  `AsyncHTTPTestCase` and `Extension().factory(config, None)`, not a running Mopidy.
- New client behavior needs `*.spec.ts` tests next to the source, using the helpers
  in `src/testing`. Say in the PR what was not exercised in a browser or on a device.

## Boundaries

- Never edit `CHANGELOG.rst`, `__version__` or the versions in `config.xml`.
- Never commit generated files (`www`, `mopidy_mobile/www/*` apart from the tracked
  files, `platforms`, `plugins`) or a `build.json` with signing keys.
- Do not re-raise the *Maintainer Decisions* in `.github/copilot-instructions.md`.

## Git

- PRs target `develop` and reference an open issue (except trivial fixes), in
  separate commits: `Fix #123: ...`, `Tests for #123: ...`, `Docs for #123: ...`.
- Commit as `Thomas Kemmer <tkemmer@computer.org>` (`git commit --author`); credit
  Claude only in a `Co-Authored-By:` trailer, and never add a `Claude-Session:` line.
- Run `tox -p auto`, `npm run lint` and `npm test` before pushing. Update this file
  in the same PR that changes a convention, and keep it under 100 lines.
