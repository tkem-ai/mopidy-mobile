# Code Review — Mopidy-Mobile 2.0.0

**Date:** 2026-12-28
**Reviewed:** `develop` at `6f673b1` ("Prepare v2.0.0.", not yet tagged) plus this
review commit; `__version__` 2.0.0.

**CI status:** GitHub Actions is green on `tkem/mopidy-mobile` for this tree before the
pyright job was added: package build, jshint and locales, pytest on 3.13, 3.14 and 3.15
(without the client tests), ruff, Android app; the pyright job has not run yet. Locally
all default `tox` environments, pyright among them, pass on CPython 3.14.4 (`py`: 21
passed) with Mopidy 4.0.5 and Tornado 6.6.2, and CI's pyright command passes with
tox-uv on 3.14 (pyright 1.1.414); nothing was run locally on 3.13 or 3.15, the job's
version. In a clean clone without the generated client and the `static_url` fix
`tox -e py` fails (6 failures) and passes with `SKIP_CLIENT_TESTS=1` (19 passed, 2
skipped); `npm run lint` passes there, and `tox -e build` yields a wheel with the client
(22 files under `www`). The clone used Node packages and Bower libraries of earlier
installs: `npm install` and Bower were not run.
The bundled client was run in headless Chrome 151 against a private Mopidy 4.0.5, driven
by a script with mouse events, without page errors: 25 menu entries (8 that open a
popup, 17 that act at once), playback controls and all nine locales. The handling of
Zeroconf events was not run again. Not run: a device, touch input, the Cordova app and
with it the server list and Zeroconf discovery, and the Cordova build locally.
**Coverage:** 100 % with branches; without the client tests, as on CI, 97 %, with
`web.py` at 96 % (measured locally; Codecov's figure was not looked up).

## Code — Potential Issues

| # | Priority | Location | Finding |
|---|----------|----------|---------|
| 1 | Low | `playback/playback.js` | A `tracklistChanged` event looks up the current track asynchronously; if the answer arrives after a newer `trackPlaybackStarted` event, it overwrites the track shown (headless Chrome 151, script that holds the answer back for 3 s; not seen without that delay). |
| 2 | Low | `services/router.js` | Issue #246: a deep link is redirected to the default view on load; `#/settings`, `#/library` and `#/tracklist` all end at `#/playback` (headless Chrome 151, script). Upstream PR #252 addresses it. |
| 3 | Low | `playback/playback.js` `MixerCtrl` | Issue #249: with `mixer = none` the volume slider is still shown, enabled and at 50 (headless Chrome 151, script); `getVolume()` returning `null` is not handled (by reading). |
| 4 | Info | `pyproject.toml`, `MANIFEST.in` | A bare `python -m build` in a tree without the generated client still succeeds and yields a wheel without the bundle and stylesheets (20 files). `tox -e build` generates the client first and the tests fail without it, but the build itself checks nothing. |
| 5 | Info | `services/connection.js` `request` | The request timeout's `$timeout` is never cancelled, so every request triggers one more digest after the timeout, 15 s later by default (by reading). |
| 6 | Info | `package.json`, `bower.json` | `npm audit` reports 55 advisories (3 critical) in build and Cordova tooling. The shipped AngularJS 1.5 and Ionic 1.3.5 are end of life and not covered by it. |

## Tests — Gaps

| # | Priority | Finding |
|---|----------|---------|
| 1 | Medium | The client has no tests; CI only lints it with jshint and checks its locale files. The tests that the generated client is served are skipped on CI, so there only the build job's package inspection would show a missing client, and only to a reader of its file list. |

## Open Issues

Feature requests #237 (volume buttons) and #247 (theme option), and #243 (scrolling
while reordering in mobile browsers), were not examined. #246 and #249 still
reproduce (Code #2, Code #3). #248 (Google Play refuses to install the app) and #253
(`play()` got an unexpected keyword argument `tl_track`) concern released apps: the
102 Mopidy calls a script finds in this tree match the signatures of Mopidy 4.0.5,
and playback starts from the tracklist and from the library in headless Chrome 151,
but the Cordova app was not run.
