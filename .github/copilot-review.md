# Code Review — Mopidy-Mobile 2.0.0

**Date:** 2026-12-28
**Reviewed:** `develop` at `7737b0d` ("Update AGENTS.md, copilot instructions and code
review.", 2.0.0 not yet tagged) plus this review commit; `__version__` 2.0.0.

**CI status:** GitHub Actions is green for `7737b0d` on the fork `tkem-ai/mopidy-mobile`
(9 jobs, the new pyright job among them); the runs of `tkem/mopidy-mobile` could not be
read. Locally all default `tox` environments pass with tox-uv on CPython 3.13.18 and
3.14.6 (`py`: 21 passed; pyright 1.1.414) with Mopidy 4.0.5 and Tornado 6.6.2; not run
on 3.15. In a clean clone without the generated client `tox -e py` fails (6 failures)
and passes with `SKIP_CLIENT_TESTS=1` (19 passed, 2 skipped); `npm run lint` passes, and
`tox -e build` yields a wheel with the client (22 files under `www`). The clone's Node
packages and Bower libraries came from a fresh `npm ci`.
The bundled client was run at `6d975d8`, whose client and extension sources are the
same, in headless Chromium 159 against a private Mopidy 4.0.5, driven by a Playwright
script with mouse events, without page errors: 24 menu entries (7 that open a popup, 17
that act at once), deep links, and a server without a mixer. With the server stopped,
`previous()` shows the connection error; its button stays disabled without a playing
track, so the handler was called from the script. That server ran on GStreamer 1.24.2
with Mopidy's version check bypassed and played nothing, so playback itself was not
checked. Not run: the other playback controls, the locales, the race of Code #1, a
device, touch input, the "Exit" and "Share" entries, the Cordova app and with it the
server list and Zeroconf discovery, and the Cordova build locally.
**Coverage:** 100 % with branches; without the client tests, as on CI, 97 %, with
`web.py` at 96 % (measured locally; Codecov's figure was not looked up).

## Code — Potential Issues

| # | Priority | Location | Finding |
|---|----------|----------|---------|
| 1 | Low | `playback/playback.js` | A `tracklistChanged` event looks up the current track asynchronously; if the answer arrives after a newer `trackPlaybackStarted` event, it overwrites the track shown (previous review: headless Chrome 151, script that holds the answer back for 3 s, not seen without that delay; not run again). |
| 2 | Low | `services/router.js` | Issue #246: a deep link is redirected to the default view on load; `#/settings`, `#/library` and `#/tracklist` all end at `#/playback` (headless Chromium 159, script). Upstream PR #252 addresses it. |
| 3 | Low | `playback/playback.js` `MixerCtrl` | Issue #249: with `mixer = none` the volume slider is still shown, enabled and at 50 (headless Chromium 159, script); `getVolume()` returning `null` is not handled (by reading). |
| 4 | Info | `pyproject.toml`, `MANIFEST.in` | A bare `python -m build` in a tree without the generated client still succeeds and yields a wheel without the bundle and stylesheets (20 files; previous review, not built again). `tox -e build` generates the client first and the tests fail without it, but the build itself checks nothing. |
| 5 | Info | `services/connection.js` `request` | The request timeout's `$timeout` is never cancelled, so every request triggers one more digest after the timeout, 15 s later by default (by reading). |
| 6 | Info | `package.json`, `bower.json` | `npm audit` reports 55 advisories (3 critical) in build and Cordova tooling. The shipped AngularJS 1.5 and Ionic 1.3.5 are end of life and not covered by it. |

## Tests — Gaps

| # | Priority | Finding |
|---|----------|---------|
| 1 | Medium | The client has no tests; CI only lints it with jshint and checks its locale files. The tests that the generated client is served are skipped on CI, so there only the build job's package inspection would show a missing client, and only to a reader of its file list. |

## Open Issues

Feature requests #237 (volume buttons) and #247 (theme option), and #243 (scrolling
while reordering in mobile browsers), were not examined. #246 and #249 still reproduce
(Code #2, Code #3). #248 (Google Play refuses to install the app) and #253 (`play()` got
an unexpected keyword argument `tl_track`) concern released apps: the previous review
found the tree's Mopidy calls to match the signatures of Mopidy 4.0.5 and saw playback
start from the tracklist and the library; neither was checked again, and the Cordova app
was not run. The issue list could not be read for this review, so issues opened since
are not covered.
