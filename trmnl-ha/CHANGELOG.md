# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.16.4] - 2026-12-28

### Fixed

- The app now refuses to draw very large images. Before, one request for a 20000x20000 image could use several GB of memory and hold up all other captures. Width and height, also of a crop, must be 1 to 4000 pixels, with at most as many pixels as 3840x2160 in total; any other size gets an error that says so. Every device in the list fits. A saved schedule above the limit is kept, but sends no images until you set a smaller size (#217)
- An extra wait is now at most 30 seconds, the maximum the schedule form already shows. Before, a request or schedule with a very long `wait` held up all other captures for that time. A longer `wait` still works, but the picture is taken after 30 seconds (#218)
- A schedule that sends an image from an address (`image_url`) now refuses images above 65 megapixels. Before, a small file with a huge picture in it could use several GB of memory. Photos from most phones fit; photos taken in a 108 or 200 megapixel mode do not
- Images from `image_url` are now handled one at a time, and an image must be at most 50 MB and arrive within 30 seconds. Before, several large images at once or one very large file could use several GB of memory, and an address that did not answer was given up only after 5 minutes (#219)

## [0.16.3] - 2026-12-28

### Security

- The app no longer gives your Home Assistant access token to other websites. Before, someone on your network could get the token by asking the app for a specially written address, and a website shown inside a dashboard, such as in a webpage card, could read it. Please update. If your dashboards show other websites, or people you do not trust can reach port 10000, also create a new access token in Home Assistant, put it in the app's settings and delete the old one. If your Home Assistant address redirects to another address, such as from http to https, set the final address in the app's settings, or dashboards will show the login page. Thanks to nonbangkok for the private report
- The app now opens only `http` and `https` addresses, for pages and for images. Before, someone who could reach port 10000 could ask for a picture of a file inside the app, including the settings file with your access token. If people you do not trust can reach that port, create a new access token as described above. Thanks to nonbangkok for the private report
- A request with an address the app cannot read now gets an error answer. Before, some of these requests stopped the app

## [0.16.2] - 2026-12-26

### Fixed

- A schedule with "Capture just before the TRMNL device checks in" turned on no longer uploads twice per check-in when the device's playlist has many screens. Each screen adds a few seconds of delay, so the device came back minutes later than planned and the app captured again. When a device is late, its image can be a few minutes older (#215)

## [0.16.1] - 2026-12-23

### Fixed

- A schedule with "Capture just before the TRMNL device checks in" turned on now uploads once per check-in instead of twice. Before, a 5-minute schedule could go over TRMNL's limit of 12 uploads an hour, and uploads failed with "HTTP 429". TRMNL's reply now also gives the check-in after the next one, and the app plans the next capture from it. Thanks to @moffgat for the report and the log (#211, #214)

## [0.16.0] - 2026-12-11

### Added

- An automation can now send an image Home Assistant already has, such as a camera snapshot, a file in `/config/www` or an image from `ai_task.generate_image`, through a schedule. The app sizes and dithers it with the schedule's settings, with no dashboard screenshot. Pass `image_url` to the schedule's send endpoint; DOCS.md has the `rest_command` and an example. Thanks to @markusbost for the idea (#174, #199)

### Fixed

- A dashboard with history graph cards no longer holds every capture for 12 seconds. Each update to a graphed sensor counted as page activity, so on a busy home the app waited its full limit before taking the picture, and a device with a short download timeout could give up. Thanks to @tomaszf75 for the timings (#128, #198)

## [0.15.10] - 2026-12-06

### Changed

- With Debug logging on, the app log now shows the messages your dashboard's cards write to the browser console. Before, they were logged at a level no setting turns on, so a card that stays on its loading placeholders gave no clue why (#195)

## [0.15.9] - 2026-11-27

### Fixed

- After the app restarts, the first upload to each BYOS (Terminus) screen no longer logs "Webhook failed: HTTP 422". The app now finds the existing screen and updates it, instead of first trying to create a screen that is already there. The same goes for a screen that was deleted and created again. Thanks to @d01 (#190)

## [0.15.8] - 2026-11-27

### Fixed

- When a screenshot fails for a reason the app has no specific answer for, the request now gets an error with the reason right away. Before, the preview or a BYOS server fetching the image waited until it gave up (#188)

## [0.15.7] - 2026-11-27

### Fixed

- While Home Assistant restarts or updates, the app no longer sends the "Home Assistant is starting, please wait" screen to your display. The capture is skipped and the display keeps its last screen until the next run. Thanks to @d01 for the report (#184, #187)
- When a webhook or BYOS server cannot be reached for a moment, for example while it restarts, the upload now tries again after 5, 15 and 40 seconds instead of failing at once. A newer capture of the same schedule replaces a send still waiting to retry, so an older image never lands after a newer one. Thanks to @d01 (#186)
- Stopping or restarting the app no longer cuts off a capture that is uploading, and no longer hangs when the browser will not close. Thanks to @d01 (#185)

## [0.15.6] - 2026-11-26

### Fixed

- When a BYOS server (Terminus) has forgotten your sign-in, for example after a reinstall, the app no longer tries the same refresh every minute forever with two warnings each time. It stops, and shows the "sign in to your BYOS server" notice once (#183)
- When Terminus cannot load the screenshot from the App URL, the "screen not delivered" notice now says so and points at the App URL setting. Before, the upload failed with only "HTTP 500" in the app and no notice (#183)

## [0.15.5] - 2026-11-26

### Fixed

- When a BYOS server (Terminus) refuses a screen, the "screen not delivered" notice now says why, for example "Unable to find model for model ID (99999)" or that the server could not read the image. Before, it said only "HTTP 422: Unprocessable Content", and once the screen existed it could blame a name clash instead of the real cause. Any address in the reason is left out, because it can carry the app's access secret. Thanks to @d01 (#178)
- A successful send no longer asks Home Assistant each time to remove notices that are not there, so a home with many schedules makes far fewer Home Assistant calls and recorder database rows. Thanks to @d01 (#179)

## [0.15.4] - 2026-11-25

### Changed

- A scheduled capture that gives the same image as the last one sent is no longer uploaded, so an unchanged dashboard does not use up TRMNL's 12 uploads an hour. The same image is still sent every four hours, and Send Now always sends (#180)

## [0.15.3] - 2026-11-23

### Fixed

- A dashboard that has not changed no longer makes your TRMNL redraw on every send. Each picture carried the time it was made, so TRMNL saw new bytes every time and treated them as a new image (#177)
- Sending to a BYOS server (Terminus) now takes one request instead of three once the screen exists, and no longer logs an error each time. The app remembers the screen after the first send (#175)

## [0.15.2] - 2026-11-19

### Fixed

- A card that loads its data after the dashboard opens, such as a weather forecast, no longer stays on its grey loading placeholders when the schedule has a theme or dark mode. The app blocked Home Assistant from saving the theme to your profile for 2 seconds, and a card that asked for data in that time never got its answer, whatever the Wait setting (#171)

## [0.15.1] - 2026-11-17

### Changed

- When port 10000 refuses a request and points you to the Home Assistant sidebar, it now also says where to turn on "Show in sidebar" if TRMNL HA is not there, which Home Assistant OS leaves off when the app is installed (#168)

## [0.15.0] - 2026-11-16

### Security

- As a Home Assistant app, port 10000 no longer serves the settings page or saved schedules to anything on the network. The settings page now opens only from the Home Assistant sidebar, and the API on port 10000 needs the new `direct_access_secret` option. Fetch URL images keep working as before until you set a secret; with one set, every request to port 10000 needs it, as `?secret=` or an `Authorization: Bearer` header. Standalone Docker has no sidebar and is unchanged. Thanks to @jkufner for raising it (#106, #167)

### Changed

- **Action needed** if a `rest_command` or script calls `/api/` on port 10000 (for example `/api/schedules/<id>/send`): set `direct_access_secret` and send it as an `Authorization: Bearer` header. The docs have an updated `rest_command` example.

## [0.14.8] - 2026-11-16

### Fixed

- Screenshots no longer take up to 12 seconds longer in a home with sensors that update often. The app waited for Home Assistant to go quiet before each capture, and every sensor update counted, so devices with a short download timeout could miss refreshes. Thanks to @tomaszf75 for the timings that found it (#128, #165)

## [0.14.7] - 2026-11-16

### Fixed

- A long-lived BYOS sign-in no longer shows "sign in to your BYOS server" after 30 minutes. The app now reads the token's own expiry, shows the notice only when the server refuses the sign-in or the token has really expired, and removes the notice once sending works again. Thanks to @jezdez (#163, #164)

## [0.14.6] - 2026-11-16

### Fixed

- Stopping or updating the app no longer hangs once it has taken a screenshot, so the Supervisor stops warning that the app did not handle SIGTERM. Thanks to @DennisAppelman (#149)

## [0.14.5] - 2026-11-15

### Fixed

- A fetch URL with `format=bmp` returns a BMP again, for devices such as ESPHome that fetch the image themselves. It is 1-bit for the black and white palette and 24-bit for the others, the depths ESPHome can read. BMP is never chosen by default, and schedules still send PNG because TRMNL does not accept BMP uploads. Thanks to @tschoehuijs (#158)

## [0.14.4] - 2026-11-15

### Changed

- Updated the remaining add-on wording in startup messages
- Renamed add-on to app in the TRMNL HA web UI and notifications
- Renamed add-ons to apps in the docs, following Home Assistant 2026.2
## [0.14.3] - 2026-11-13

### Fixed

- Webhook addresses, server replies and sign-in errors no longer appear in the add-on log, where they could expose upload credentials when a log is shared. The log keeps the HTTP status or the kind of error (for example ECONNREFUSED), and the add-on page still shows the full detail. Thanks to @lunaroja (#135)

## [0.14.2] - 2026-11-13

### Fixed

- New Home Assistant OS installs serve Home Assistant on port 80, where the add-on's default address (port 8123) was refused, so every capture failed until the address was changed by hand. With the address left at its default, the add-on now asks Home Assistant which port it uses. An address you typed is kept (#147)

## [0.14.1] - 2026-11-13

### Fixed

- Signing in to a local Terminus whose devices use more than one model, or have none yet, left the Model ID at 1 without saying so. The sign-in message now says why the Model ID was not filled in and asks for it (#146)

## [0.14.0] - 2026-11-12

### Added

- Send to local server. When the Terminus or LaraPaper add-on from this repository runs on the same Home Assistant, the schedule editor offers a button for each. For LaraPaper, paste the UUID of an Image Webhook plugin; for Terminus, sign in once. The add-on fills in the webhook address, the Add-on URL and the Terminus model ID, so screens stay on your own network (#144)

## [0.13.0] - 2026-11-12

### Added

- A Home Assistant notification when the server refuses a screen, quoting the server's reason (for example the wrong bit depth for the device). Before this, a refused upload only reached the add-on log, and the device kept showing an old screen. One notification per schedule, cleared when a screen is delivered again. An expired BYOS login keeps its own sign-in notification (#142)

### Removed

- BMP output. TRMNL has refused BMP uploads since July, so the default "TRMNL OG" preset never reached the device. Schedules saved as BMP now send PNG with no action needed, and a fetch URL asking for BMP gets PNG (#142)
- The "TRMNL RGB", "TRMNL OG (1-bit)" and "Classic Macintosh" presets. Schedules saved with them keep their settings and show as custom (#142)

## [0.12.0] - 2026-11-03

### Added

- Captures timed to the TRMNL device's check-in. trmnl.com now answers each image upload with the time a device next asks for that image, and the add-on captures again just before it, so the device no longer shows an image from the previous cycle. Cron fires while a timed capture is pending are skipped, so uploads drop to one per device check-in. On for every schedule, with a "Capture just before the TRMNL device checks in" checkbox to turn it off; a reply without a time (Terminus, custom endpoints, an older server) keeps the schedule on its cron (#133)
- A `check_in_lead_seconds` add-on option (default 120) for how long before the check-in the capture runs. A schedule whose recent captures were slow grows its own lead to twice the slowest of its last five runs plus 30 seconds, capped at 15 minutes (#133)

## [0.11.1] - 2026-10-16

### Fixed

- The add-on logged the full webhook URL on every send. A TRMNL webhook URL carries the plugin's write credential, so anyone shown the logs could push images to that plugin. The URL is now left out of logs and error messages (#130)

## [0.11.0] - 2026-09-28

### Added

- A "Fit crop to viewport" option that scales a cropped capture up to the screen size, padded with white, so clients that draw the image as-is (like the Kindle client) fill the screen (#118)
- A choice of corner for the capture time, and the stamp now grows on wider screens so it stays readable (#119)

### Fixed

- Clocks showed 12-hour time and numbers used US decimals when a Home Assistant profile was set to "Use system locale", because the add-on's browser always reports US English. They now follow the user's language (#122, #123)
- Picking a device preset lost its PNG bit depth when the schedule was saved, so Kindles were sent images they can't show and stayed blank (#118)
- Clearing a device preset kept the old device and its bit depth on the schedule (#124)

## [0.10.3] - 2026-08-31

### Fixed

- New Terminus schedules were preset to send base64, which Terminus has refused since 0.52.0, so the very first send failed (#115)

### Changed

- The webhook guide and the add-on UI say Terminus rather than BYOS Hanami, and the guide now covers asking Terminus for tokens over its API (#115)

## [0.10.2] - 2026-08-24

### Fixed

- Fixed a capture beating a late frontend restyle (#112)
- Fixed a dashboard reloading mid-capture losing its zoom (#111)

## [0.10.1] - 2026-08-24

### Fixed

- Schedules never fired on an interval longer than ten minutes: refreshing a BYOS token counted as a schedule edit, and the reload it triggered restarted the interval timer before it could reach a fire (#109)
- A routine browser close was logged as a crash, so an idle cleanup read as a capture having brought the browser down (#110)

## [0.10.0] - 2026-08-19

### Added

- Added a notification for an expired BYOS session (#105)
- Added an option to stay signed in to a BYOS server (#104)

## [0.9.5] - 2026-08-03

### Fixed

- Energy and history cards were captured before their data arrived, showing "Loading" or empty axes. Navigation now waits for the Home Assistant websocket to go quiet, and restores waiting for the network to settle, before capturing (#87, #84)

## [0.9.4] - 2026-08-02

### Added

- A `rest_command` recipe for calling a schedule's send endpoint from a Home Assistant automation, so on-demand captures no longer need a `shell_command` or curl (#25)

### Fixed

- Dashboards were captured before they finished drawing, coming back blank or missing cards. The readiness check only looked for loading indicators, and there are none while Home Assistant sits between removing its launch screen and mounting a panel, nor while a mounted panel is still building its cards. It now also waits for a panel that reports itself loaded and for every card a view has declared (#87)
- Energy cards were captured showing "Loading". They render it as plain text with no element or class to match on, so the check now reads the data the cards hold instead (#87)
- Energy charts were captured with empty axes, because their bars grow from zero as the data arrives. Pages now render with reduced motion (#87)
- Cards were left rebuilding when the screenshot was taken. The retry for the WebSocket subscription race re-mounted the panel by routing to `/` and back, which lands on the default dashboard rather than unmounting, and it triggered on a warning Home Assistant also raises for ordinary unmounts. The retry has been removed (#84)

### Changed

- A `wait` value is now added to the readiness checks rather than replacing them, so it can lengthen a capture but never shorten the checks. Setting one previously skipped readiness detection altogether (#84, #87)

### Removed

- The 50KB warning on the preview, since the upload endpoint validates image size itself

## [0.9.3] - 2026-07-17

### Added

- Node runtime fallback for CPUs that Bun's baseline build cannot run on: the image ships Node alongside Bun and the entrypoint falls back to it automatically when Bun fails to start (#24). Set the `RUNTIME` environment variable to `node` or `bun` to force a choice.
- The AppArmor profile is fixed and enabled: it now grants the paths the current image needs and runs in enforce mode, blocking access to `/config`, `/ssl`, and execution from `/data` (#27)
- Troubleshooting entry for a blank add-on page or stalled scheduler, covering the recovery steps for the symptom reported in #46

## [0.9.2] - 2026-07-17

### Added

- Pipeline timing metrics: every capture stage (browser launch, navigation, readiness waits, screenshot, dithering, webhook upload) is timed, with rolling p50/p95 summaries exposed on `/health` — slow installs can now be diagnosed from data (#57)

### Changed

- Navigation waits for the page load event instead of network idle, cutting ~400ms from every capture. Readiness is detected by the checks that follow (hass state, loading indicators, paint stability), which the network-idle window duplicated
- The Home Assistant readiness check now logs a warning when it times out instead of a debug line — a capture that always spends the full 5s timeout is the usual cause of slow-capture reports (#57)
- Webhook delivery and browser request serialization were restructured for maintainability, and the test suite was consolidated with coverage added for previously untested retry and error paths

### Fixed

- Captures without a theme or dark-mode setting no longer pay a 500ms "theme changed" settle wait on every screenshot — a fresh page compared `false` against `undefined` and re-applied the default theme each time
- A malformed webhook URL now surfaces the connection error naming the URL, instead of failing with a bare TypeError while composing that message

## [0.9.1] - 2026-07-17

### Added

- `timestamp_12h` add-on option (`TIMESTAMP_12H` environment variable in standalone) to render the capture-time overlay in 12-hour AM/PM format instead of the 24-hour default (#68)

### Changed

- Webhook connection failures now name the unreachable host and point at the usual culprit — local hostnames that don't resolve inside the add-on container (#71)
- The preview's over-50KB warning is now spelled out next to the file size instead of hiding in a hover tooltip — oversized images can crash-loop TRMNL devices (#70)

### Fixed

- Orphaned Chromium/crashpad processes are now reaped: the container runs under `tini` as PID 1, so periodic browser restarts no longer accumulate zombie processes (#72)
- A failed BYOS token refresh no longer discards the stored access token, which turned a refresh 400 (Terminus rotates refresh tokens on use) into an unauthenticated push and a 401 on nearly every scheduled cycle. The push now falls back to the stored token, which stock Terminus keeps valid (#75)
- BYOS URI delivery no longer renders every dashboard twice: the URI sent to the BYOS server now points at the capture saved by that run (served at `/output/`), instead of a live screenshot endpoint that triggered a second full Chromium render when fetched (#74)
- Dashboard paths with query params like Kiosk Mode's `?kiosk` no longer fail with HTTP 400: previews join system params with `&` instead of a second `?`, and unknown query params on screenshot requests are forwarded to the Home Assistant page URL instead of being dropped (#44)
- WebSocket-driven cards (weather forecasts, render templates) intermittently rendered empty when the HA frontend lost its `subscribeMessage` registration race and discarded the subscription data. Navigation now watches for the orphaned-subscription console warning and soft-retries by re-mounting the panel on the live page, preserving the warm WebSocket connection that wins the race — thanks @michael-fritzsch (#55)
- "Send Now" on a disabled schedule no longer deletes the capture it just saved when no other schedules are enabled — the retention limit previously computed to zero files

## [0.9.0] - 2026-06-24

### Added

- Interval-based scheduling — pick a simple "every N minutes/hours" cadence instead of writing cron. Cron remains as an advanced escape hatch for specific times and weekdays, and existing cron schedules that map to a simple interval are migrated automatically on load
- Schedule jitter — a small random delay (up to 30s, configurable via `SCHEDULER_JITTER_MAX_MS`) before each capture, so installs don't all hit the TRMNL server on the same second

### Changed

- The scheduler now backs off when the TRMNL server returns 429 or 503, honouring the `Retry-After` header (5-minute default when absent), instead of retrying on the next tick

## [0.8.2] - 2026-06-12

### Added

- Optional capture-time overlay: a small timestamp in the bottom-right corner of the screenshot, enabled globally via the `timestamp_overlay` add-on option, per schedule, or with the `timestamp` URL parameter, so stale screens are visible at a glance
- Configurable navigation timeout: `navigation_timeout_ms` add-on option (`NAVIGATION_TIMEOUT` environment variable in standalone) for complex dashboards on slower hardware (#58)

### Changed

- BYOS tokens now refresh once they are 10 minutes old (was 25), so restarts and outages of up to ~20 minutes no longer kill the refresh chain
- When stored BYOS tokens expire beyond the refresh window, the scheduler logs one clear re-authenticate warning instead of failing silently at send time
- Failed previews now show the server's failure details instead of only the HTTP status

### Fixed

- BYOS token operations (login, logout, manual save) no longer reset Delivery Mode to legacy or clear the Add-on URL (#62)
- BYOS access tokens are refreshed proactively on the scheduler tick. Terminus only accepts refreshes while the 30-minute access token is still valid, so the previous send-time-only refresh failed with 401s for any schedule running less often than every 30 minutes
- Scheduler reload no longer re-registers cron jobs and logs every 60 seconds when schedules are unchanged (#64)
- Replaced cron jobs are now destroyed instead of stopped, preventing unbounded task accumulation in node-cron's registry
- Device preset selection is now saved on the schedule and restored on every render — it previously reset to "Custom Configuration" immediately, inviting re-picks that overwrote customised viewport, crop, rotation and format values
- Timezone validation no longer warns on valid zone aliases like Etc/UTC, the Docker image's default TZ
- A non-numeric NAVIGATION_TIMEOUT value no longer disables the navigation timeout entirely

## [0.8.1] - 2026-04-16

### Added

- Add colour palletes and new devices

### Changed

- Update kobo device rotation
- Fixed PNG chunk stripping breaking TRMNL firmware

### Fixed

- Use -colors 2 instead of -monochrome for Floyd-Steinberg 1-bit dithering
## [0.8.0] - 2026-04-14

### Changed

- Added BYOS Hanami URI delivery mode
- Change viewport size for TRMNL X
## [0.7.0] - 2026-03-06

### Changed

- Updated dashboard dropdown to use HA panels API
## [0.6.9] - 2026-02-12

### Changed

- Fixed BYOS JWT token refresh not persisting
- Increase spec coverage
## [0.6.8] - 2026-02-11

### Changed

- Refactored header crop to user-controlled preset
- Fixed screenshot clip height being 56px too short
## [0.6.7] - 2026-02-11

### Changed

- Added DismissToasts command to screenshot pipeline
## [0.6.6] - 2026-02-11

### Changed

- Lint and type check
## [0.6.5] - 2026-02-11

### Changed

- Refactored browser to fresh-page-per-request model
## [0.6.4] - 2026-02-11

### Changed

- Fixed stale dashboard rendering with panel remount
## [0.6.3] - 2026-02-09

### Changed

- Fixed stale dashboard screenshots on repeated requests
## [0.6.2] - 2026-02-07

### Changed

- Fixed theme persistence leaking to user profile
## [0.6.1] - 2026-02-05

### Changed

- Fixed Fetch URL to use server port instead of ingress origin
## [0.6.0] - 2026-02-05

### Changed

- Added configurable server port for standalone mode
- Refactored BYOS 422 handling to use PATCH instead of delete and recreate
- Added Fetch URL feature for pull-mode integration
## [0.5.0] - 2026-01-31

### Changed

- Added BYOS Hanami webhook format with JWT authentication
- Added startup logging and safe config parsing
## [0.4.12] - 2026-01-20

### Changed

- Added color-7b and color-8a palettes with dynamic UI
## [0.4.11] - 2026-01-20

### Changed

- Fixed wait parameter to use explicit fixed delay
## [0.4.10] - 2026-01-20

### Changed

- Added smart wait detection for slow-loading widgets
- Fixed trailing slash in Home Assistant URL causing connection failures
## [0.4.9] - 2026-01-19

### Changed

- Added explicit invalid token detection and user guidance
## [0.4.8] - 2026-01-19

### Changed

- Fixed HTTPS connections with self-signed and real certificates
## [0.4.7] - 2026-01-15

### Fixed

- Correct ImageMagick level args
## [0.4.6] - 2026-01-12

### Changed

- Added Docker Container support with environment variables
## [0.4.5] - 2026-01-09

### Changed

- Added ImageMagick 7 Q16-HDRI for consistent dithering
- Added Cyan and 8-color palette support for e-ink displays
## [0.4.4] - 2026-01-09

### Changed

- Fixed washed-out gray output by enabling normalize for all palettes
## [0.4.3] - 2026-01-09

### Changed

- Added main branch validation to release script
- Refactored Bun installation to use official Docker image
- Updated docker scripts to auto-copy config example
- Fixed Bun installation for CPUs without AVX2 support
## [0.4.2] - 2026-01-07

### Added

- Add Claude Code GitHub Action (collaborators only)

### Changed

- Fixed color palette dithering to preserve PLTE chunk
## [0.4.1] - 2026-01-05

### Changed

- Update docs with absolute links
- Update docs to explain push vs pull architecture
- Update docs for non-ha setup clarity
## [0.4.0] - 2026-01-04

### Changed

- Updated schedule execution to return detailed webhook results
- Manual black/white level adjustments with `levels_enabled` toggle
- PNG compression level control (`compression_level` parameter)
- Added Generic URL mode for capturing any website
- Updated image processing to use ImageMagick
- Removed dead code and consolidated duplicate functionality
- Fix failing spec due to CI timing

## [0.3.2] - 2025-12-30

### Changed

- Revert "Simulates TRMNL firmware inversion in preview UI"
## [0.3.1] - 2025-12-30

### Changed

- Simulates TRMNL firmware inversion in preview UI
## [0.3.0] - 2025-12-30

### Changed

- Adds structured logging with LogTape
- Fix cli release script
## [0.2.2] - 2025-12-30

### Changed

- Update readme, metadata, hass support
## [0.2.1] - 2025-12-29

### Added

- Type-safe JSON serialization utility

## [0.2.0] - 2025-12-29

### Changed

- Rewritten in TypeScript for improved type safety and maintainability

## [0.1.0] - 2025-12-27

### Added

- Initial public release of TRMNL Home Assistant Add-on
- Screenshot capture of Home Assistant dashboards with headless Chromium
- Advanced e-ink optimized dithering (Floyd-Steinberg, Ordered algorithms)
- ImageMagick image processing with strategy pattern
- Bun runtime for high performance and low memory usage
- Web UI for interactive screenshot preview and configuration
- Cron-based schedule management with Web UI
- Device presets for popular e-ink displays
- TRMNL webhook integration for automated uploads
- Browser health monitoring and automatic crash recovery
- Process supervision with built-in log rotation
- API endpoint with configurable parameters
- Home Assistant ingress support for sidebar integration
- Health endpoint for monitoring system status

### Attribution

Based on the [puppet](https://github.com/balloob/home-assistant-addons/tree/main/puppet) Home Assistant add-on by Paulus Schoutsen.

---

[0.2.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.2.0...v0.2.1
[0.2.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.2.1...v0.2.2
[0.3.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.2.2...v0.3.0
[0.3.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.3.0...v0.3.1
[0.3.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.3.1...v0.3.2
[0.4.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.3.2...v0.4.0
[0.4.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.0...v0.4.1
[0.4.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.1...v0.4.2
[0.4.3]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.2...v0.4.3
[0.4.4]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.3...v0.4.4
[0.4.5]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.4...v0.4.5
[0.4.6]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.5...v0.4.6
[0.4.7]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.6...v0.4.7
[0.4.8]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.7...v0.4.8
[0.4.9]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.8...v0.4.9
[0.4.10]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.9...v0.4.10
[0.4.11]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.10...v0.4.11
[0.4.12]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.11...v0.4.12
[0.5.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.4.12...v0.5.0
[0.6.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.5.0...v0.6.0
[0.6.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.0...v0.6.1
[0.6.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.1...v0.6.2
[0.6.3]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.2...v0.6.3
[0.6.4]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.3...v0.6.4
[0.6.5]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.4...v0.6.5
[0.6.6]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.5...v0.6.6
[0.6.7]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.6...v0.6.7
[0.6.8]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.7...v0.6.8
[0.6.9]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.8...v0.6.9
[0.7.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.6.9...v0.7.0
[0.8.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.7.0...v0.8.0
[0.8.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.8.0...v0.8.1
[0.8.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.8.1...v0.8.2
[0.9.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.8.2...v0.9.0
[0.9.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.9.0...v0.9.1
[0.9.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.9.1...v0.9.2
[0.9.3]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.9.2...v0.9.3
[0.9.4]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.9.3...v0.9.4
[0.9.5]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.9.4...v0.9.5
[0.10.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.9.5...v0.10.0
[0.10.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.10.0...v0.10.1
[0.10.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.10.1...v0.10.2
[0.10.3]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.10.2...v0.10.3
[0.11.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.10.3...v0.11.0
[0.12.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.11.1...v0.12.0
[0.14.4]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.14.3...v0.14.4
[0.14.5]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.14.4...v0.14.5
[0.14.6]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.14.5...v0.14.6
[0.14.7]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.14.6...v0.14.7
[0.14.8]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.14.7...v0.14.8
[0.15.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.14.8...v0.15.0
[0.15.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.15.1...v0.15.2
[0.15.10]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.15.9...v0.15.10
[0.16.1]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.16.0...v0.16.1
[0.16.2]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.16.1...v0.16.2
[0.16.3]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.16.2...v0.16.3
[0.2.0]: https://github.com/usetrmnl/trmnl-home-assistant/compare/v0.1.0...v0.2.0
