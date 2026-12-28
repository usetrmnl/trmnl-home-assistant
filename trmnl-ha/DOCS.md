# TRMNL HA Documentation

## Overview

The app runs as a supervised Docker container that:

1. **Authenticates** using a Home Assistant long-lived access token
2. **Navigates** to dashboards using headless Chromium
3. **Captures** screenshots with configurable viewport, theme, and wait times
4. **Processes** images with e-ink optimized dithering via ImageMagick
5. **Uploads** via webhooks at scheduled times

Schedules and configuration persist in `/data` (mounted by Home Assistant Supervisor).

---

## Quick Start

### Home Assistant App (HA OS)

1. Install from the app store
2. Create token: **Profile** → **Long-Lived Access Tokens** → **Create Token**
3. Add token to app configuration
4. Start app and open Web UI

> **⚠️ Connection Issues?** If you can't connect, check the `home_assistant_url` in your app config. Use the default `http://homeassistant:8123` (internal Docker name) — NOT `homeassistant.local:8123` (mDNS name). If that still fails, use your device's IP address: `http://192.168.x.x:8123`

### Home Assistant Container (Docker)

> **Note:** HA Container doesn't have an app store. Like other apps (Mosquitto, Zigbee2MQTT, Node-RED), you run TRMNL HA as a separate container alongside Home Assistant.

> **⚠️ Important: Use IP Address, Not Hostname**
>
> You MUST use your device's actual IP address (e.g., `http://192.168.1.100:8123`), NOT `homeassistant.local:8123`. The `.local` mDNS name doesn't resolve from inside Docker containers.
>
> **Find your IP:** Run `hostname -I` on Linux/Pi, or check your router's device list.

**Add to your existing `docker-compose.yml`:**

Most HA Container users manage services via docker-compose. Just add TRMNL HA as another service:

```yaml
services:
  # Your existing HA service (typically uses network_mode: host)
  homeassistant:
    image: ghcr.io/home-assistant/home-assistant:stable
    container_name: homeassistant
    volumes:
      - /PATH_TO_YOUR_CONFIG:/config
      - /etc/localtime:/etc/localtime:ro
    restart: unless-stopped
    privileged: true
    network_mode: host

  # Add TRMNL HA alongside your other services
  trmnl-ha:
    image: ghcr.io/usetrmnl/trmnl-ha-amd64:latest
    # ARM64 (Pi 4/5, Apple Silicon): ghcr.io/usetrmnl/trmnl-ha-aarch64:latest
    container_name: trmnl-ha
    restart: unless-stopped
    ports:
      - "10000:10000"
    environment:
      # Use your host's IP since HA uses network_mode: host (see note below)
      - HOME_ASSISTANT_URL=http://192.168.1.x:8123
      - ACCESS_TOKEN=your_long_lived_access_token
      - KEEP_BROWSER_OPEN=true
      - TZ=America/New_York
    volumes:
      - ./trmnl-data:/data

volumes:
  trmnl-data:
```

Then run:
```bash
docker compose up -d
```

**Or quick setup with `docker run`:**

```bash
docker run -d --name trmnl-ha \
  --restart unless-stopped \
  -e HOME_ASSISTANT_URL=http://192.168.1.x:8123 \
  -e ACCESS_TOKEN=your_long_lived_access_token \
  -e TZ=America/New_York \
  -p 10000:10000 \
  -v ./trmnl-data:/data \
  ghcr.io/usetrmnl/trmnl-ha-amd64:latest
```

**Data Persistence:**

Schedules and output screenshots are stored in a persistent data directory. Two volume mount options are supported:

| Mount | Example | Notes |
|-------|---------|-------|
| `/data` (recommended) | `-v ./trmnl-data:/data` | Matches docs, used by HA app |
| `/app/data` (also works) | `-v ./trmnl-data:/app/data` | Legacy alternative |

Both options work — the app auto-detects which path is available. If you're already using `/app/data`, there's no need to change.

**Environment Variables:**

| Variable | Required | Description |
|----------|----------|-------------|
| `HOME_ASSISTANT_URL` | Yes | Your HA URL (use host IP, e.g., `http://192.168.1.100:8123`) |
| `ACCESS_TOKEN` | Yes* | Long-lived access token (*optional for non-HA sites) |
| `KEEP_BROWSER_OPEN` | No | Keep browser alive between requests (default: `false`) |
| `TZ` | No | Timezone for scheduled captures (e.g., `America/New_York`) |
| `DEBUG_LOGGING` | No | Enable verbose logging (default: `false`) |
| `RUNTIME` | No | Force the runtime: `bun` or `node`. Default auto-detects and falls back to Node when Bun cannot start (older CPUs) |

Access the Web UI at `http://localhost:10000/`

### Docker (Standalone - Development)

```bash
cd trmnl-ha
cp ha-trmnl/options-dev.json.example ha-trmnl/options-dev.json
```

Edit `options-dev.json`:
```json
{
  "home_assistant_url": "https://your-website.com",
  "keep_browser_open": true
}
```

> **Note:** `home_assistant_url` works with any website. Omit `access_token` for non-HA sites.

```bash
# Development (hot-reload)
./ha-trmnl/scripts/docker-dev.sh

# Production (background)
./ha-trmnl/scripts/docker-build.sh && ./ha-trmnl/scripts/docker-run.sh
```

### Native Bun

```bash
cd trmnl-ha/ha-trmnl
bun install
cp options-dev.json.example options-dev.json
bun run dev
```

---

## Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `access_token` | string | *required* | HA long-lived access token |
| `home_assistant_url` | string | `http://homeassistant:8123` | Base URL (works with any website). Left at the default, the app asks Home Assistant which port it serves on, since new installs use port 80. |
| `timezone` | string | (system) | Timezone for scheduled captures (e.g., `America/New_York`) |
| `keep_browser_open` | bool | `false` | Keep browser alive between requests (faster, more memory) |
| `timestamp_overlay` | bool | `false` | Stamp the capture time in the bottom-right corner of every screenshot. Can also be enabled per schedule ("Show Capture Time") or per request with the `timestamp` URL parameter. |
| `timestamp_12h` | bool | `false` | Render the capture-time overlay in 12-hour format (`2026-07-16 2:30 PM`) instead of the 24-hour default (`TIMESTAMP_12H` environment variable in standalone). |
| `direct_access_secret` | password | (empty) | Guards port 10000. Empty: Fetch URL images still work there, but the settings page and `/api/` only open from the Home Assistant sidebar. Set: every request to port 10000 needs it, as `?secret=<secret>` or an `Authorization: Bearer <secret>` header, and the copyable Fetch URL includes it. The sidebar never needs it. Standalone Docker has no sidebar and stays open. |
| `navigation_timeout_ms` | int | `30000` | Maximum time in ms puppeteer will wait for a page navigation to complete before erroring. Matches puppeteer's default; bump to `60000`, `90000`, or `120000` if your Home Assistant dashboard takes longer than 30s to load on your hardware (e.g. Pi 4 with many custom Lovelace cards). Min `10000`, max `180000`. |

> **Timezone Note:** Without a timezone set, scheduled captures run in UTC. Use an [IANA timezone name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones) like `America/New_York`, `Europe/London`, or `Asia/Tokyo`. Invalid values silently fall back to UTC (check logs for warnings).

---

## Web UI

Open it from the Home Assistant sidebar. If TRMNL HA is not there, turn on **Show in sidebar** on the app's Info tab. Port 10000 serves images and, with `direct_access_secret`, the `/api/` endpoints, but not this page.

**Features:**

- Interactive screenshot preview with timing/size info
- Schedule management (create/edit/delete)
- Device preset picker (24+ e-ink displays)
- Copyable **Fetch URL** for pull-mode integration (ESPHome, custom setups)
- Manual "Send Now" trigger

**HA Mode Toggle** (when HA is connected):

| Mode | Description |
|------|-------------|
| **ON** | Captures HA dashboards with theme, language, dark mode support |
| **OFF** | Captures any URL (shows Full URL input instead of dashboard path) |

---

## API Reference

### Endpoints

| Mode | Endpoint | Auth | Theme/Lang/Dark |
|------|----------|------|-----------------|
| **HA Mode** | `GET /<dashboard-path>?viewport=...` | Token injected | Supported |
| **Generic** | `GET /?url=<full-url>&viewport=...` | None | N/A |

### Parameters

| Parameter | Required | Values | Description |
|-----------|----------|--------|-------------|
| `viewport` | Yes | `WxH` | Viewport dimensions, 1 to 4000 pixels per side and at most as many pixels as 3840x2160 (e.g., `800x480`) |
| `url` | No | URL | Full URL (overrides dashboard path, enables generic mode) |
| `dithering` | No | flag | Enable e-ink dithering |
| `dither_method` | No | `floyd-steinberg`, `ordered`, `none` | Algorithm (default: `floyd-steinberg`) |
| `palette` | No | `bw`, `gray-4`, `gray-16`, `gray-256` | Color palette |
| `compression_level` | No | `1-9` | PNG compression (default: `9`) |
| `levels_enabled` | No | flag | Enable black/white level adjustments |
| `black_level` | No | `0-100` | Black point (requires `levels_enabled`) |
| `white_level` | No | `0-100` | White point (requires `levels_enabled`) |
| `format` | No | `png`, `jpeg`, `bmp` | Output format (default: `png`). `bmp` is for devices that fetch the image, such as ESPHome; TRMNL refuses BMP uploads |
| `rotate` | No | `90`, `180`, `270` | Rotation degrees |
| `theme` | No | string | HA theme name (HA mode only) |
| `wait` | No | ms | Extra wait after the page is ready, at most `30000` (default: none) |
| `zoom` | No | number | Page zoom (default: `1.0`) |
| `lang` | No | string | UI language code (HA mode only) |
| `dark` | No | flag | Dark mode (HA mode only) |
| `invert` | No | flag | Invert colors |

### Examples

```bash
# HA dashboard (basic)
curl "http://localhost:10000/lovelace/0?viewport=800x480"

# HA dashboard (e-ink optimized)
curl "http://localhost:10000/lovelace/0?viewport=800x480&dithering&dither_method=floyd-steinberg"

# HA with theme + dark mode
curl "http://localhost:10000/lovelace/energy?viewport=480x800&theme=Graphite&dark&rotate=90"

# Any website (generic mode)
curl "http://localhost:10000/?url=https://grafana.local/dashboard&viewport=800x480&dithering"

# External image conversion
curl "http://localhost:10000/?url=https://images.unsplash.com/photo-example&viewport=800x480&dithering&palette=bw" -o dithered.png
```

### On-Demand Capture from Automations

To trigger a capture from a Home Assistant automation, define a `rest_command`
that posts to a schedule's send endpoint, then call it as an action. This needs
no extra integration — the `rest_command` is a first-class HA action.

Add to `configuration.yaml`:

```yaml
rest_command:
  trmnl_capture:
    url: "http://local-trmnl-ha:10000/api/schedules/{{ schedule_id }}/send"
    method: POST
    headers:
      Authorization: !secret trmnl_direct_access_secret
```

Set `direct_access_secret` in the app's Configuration tab first, and put
`trmnl_direct_access_secret: "Bearer <your secret>"` in `secrets.yaml`. Without
it the app refuses API calls on port 10000.

The host is the app's hostname on the Supervisor network: `local-trmnl-ha`
for a locally built app, or the slug of the app from the app store with underscores
replaced by dashes. Then in an automation:

```yaml
actions:
  - action: rest_command.trmnl_capture
    data:
      schedule_id: "your_schedule_id"  # from the app's schedule list
```

Create a disabled schedule in the app UI to capture only on demand — it
never runs on its own cron, but the action captures and delivers it whenever
called.

#### Send an image Home Assistant already has

The send endpoint also takes an `image_url`. The app then skips the dashboard
and sends that image instead, resized and dithered with the schedule's device
size and settings. Add a payload to the `rest_command`:

```yaml
rest_command:
  trmnl_send_image:
    url: "http://local-trmnl-ha:10000/api/schedules/{{ schedule_id }}/send"
    method: POST
    headers:
      Authorization: !secret trmnl_direct_access_secret
    content_type: application/json
    payload: '{"image_url": "{{ image_url }}"}'
```

`image_url` can be a camera or image entity (`/api/camera_proxy/camera.front_door`),
a file in `/config/www` (`/local/countdown.png`), the `url` that
`ai_task.generate_image` returns, or any `https://` image. Paths on Home
Assistant are fetched with the app's own access token; other hosts get no token.
An image can be at most 50 MB and 65 megapixels, and must arrive within 30 seconds.

```yaml
actions:
  - action: ai_task.generate_image
    data:
      task_name: countdown
      instructions: "A Christmas countdown for a child, black and white line art"
      entity_id: ai_task.openai
    response_variable: generated
  - action: rest_command.trmnl_send_image
    data:
      schedule_id: "your_schedule_id"
      image_url: "{{ generated.url }}"
```

### Pull vs Push

| Architecture | Description | Use Case |
|--------------|-------------|----------|
| **Pull (Fetch URL)** | Device requests image on-demand via HTTP GET | ESPHome, custom e-ink, Terminus, testing |
| **Push (Webhook)** | App POSTs to webhook on schedule | TRMNL devices, automated updates |

**Pull mode** generates a fresh screenshot on every request. The browser launches automatically if not already running.

**Push mode** captures on a schedule and POSTs the image to your webhook URL.

When the webhook URL is a TRMNL image endpoint, TRMNL answers each upload with the time the device will next ask for this image. The app then times the next capture to land `check_in_lead_seconds` (default 120) before that check-in, or earlier when the schedule's recent captures were slow, so the device always picks up a fresh picture, and the schedule's own interval only runs when TRMNL gives no time (a device asleep, or not yet claimed). This is on for every schedule; uncheck **Capture just before the TRMNL device checks in** on a schedule to always run on its interval instead.

Both modes can be used simultaneously on the same schedule — configure a webhook for push delivery while also using the fetch URL for on-demand access.

---

## Fetch URL (Pull Mode)

Each schedule in the Web UI displays a **Fetch URL** — a direct link that returns a screenshot image with all the schedule's current settings (viewport, dithering, format, etc.) applied.

### How It Works

1. Configure your schedule settings in the Web UI (viewport, dithering, palette, etc.)
2. The **Fetch URL** field shows the computed URL with all parameters
3. Click **Copy** to get the full URL
4. Configure your device or client to GET that URL

Any HTTP client that requests the URL receives the screenshot as a binary image response.

### URL Format

**HA mode (dashboard screenshots):**
```
http://<host>:10000/<dashboard-path>?viewport=800x480&dithering&dither_method=floyd-steinberg&palette=gray-4
```

**Generic mode (any website):**
```
http://<host>:10000/?url=https://example.com&viewport=800x480&dithering&palette=bw
```

### Use Cases

**ESPHome e-ink display:**
```yaml
display:
  - platform: waveshare_epaper
    # ...
    lambda: |-
      # Fetch image from TRMNL HA
      it.image(0, 0, id(ha_screenshot));

http_request:
  - url: "http://192.168.1.x:10000/lovelace/0?viewport=800x480&dithering&palette=gray-4"
    method: GET
```

**Cron job (Linux/macOS):**
```bash
# Save a screenshot every 15 minutes
*/15 * * * * curl -s "http://192.168.1.x:10000/lovelace/0?viewport=800x480&dithering" -o /tmp/dashboard.png
```

**Any HTTP client:**
```bash
# One-off fetch
curl "http://192.168.1.x:10000/lovelace/0?viewport=800x480&dithering&palette=bw" -o dashboard.png
```

### Performance Notes

- **Cold start:** First request launches the browser (~3-5s), subsequent requests reuse it
- **Idle timeout:** Browser shuts down after 60s of inactivity (configurable via `BROWSER_TIMEOUT`)
- **Keep warm:** Set `KEEP_BROWSER_OPEN=true` to keep the browser alive between requests
- **Concurrent requests:** Requests are queued and processed sequentially

---

## Scheduling

Create cron-based schedules via the Web UI for automatic captures.

**Storage:** `schedules.json` in the data directory (persists across restarts when a volume is mounted — see [Data Persistence](#home-assistant-container-docker))

**Unchanged images:** A scheduled capture that gives the same image as the last one sent to that webhook URL is saved but not uploaded, so it does not use up TRMNL's limit of 12 uploads an hour. The same image is uploaded anyway once four hours have passed since the last upload, and after the app restarts. BYOS servers always receive every capture. While the image stays the same, TRMNL sends no check-in time, so the schedule runs on its own interval until the image changes.

**Manual Trigger:** Click **Send Now** to execute immediately. It always uploads, even when the image has not changed.

**Export / Import:** Use the **Export** and **Import** buttons in the Schedules tab to back up or restore schedules as JSON files. Import replaces all existing schedules.

### Cron Syntax

```
┌─ minute (0-59)
│ ┌─ hour (0-23)
│ │ ┌─ day of month (1-31)
│ │ │ ┌─ month (1-12)
│ │ │ │ ┌─ day of week (0-6, Sun=0)
* * * * *
```

| Expression | Meaning |
|------------|---------|
| `*/15 * * * *` | Every 15 minutes |
| `0 * * * *` | Every hour |
| `0 6-22 * * *` | Hourly, 6 AM - 10 PM |
| `0 8,18 * * *` | At 8 AM and 6 PM |

---

## Device Presets

The Web UI includes 24+ presets for common e-ink displays:

- TRMNL OG (800x480)
- Waveshare displays (various sizes)
- Generic e-paper panels

Presets auto-configure viewport, rotation, dithering, and format.

---

## Webhook Formats

A schedule can send its screenshot in one of two shapes:

| Format | Use Case |
|--------|----------|
| **Raw Image** (default) | TRMNL devices, custom endpoints |
| **Terminus** | Your own [Terminus](https://github.com/usetrmnl/terminus) server |

For Terminus, the app sends a short message naming the screen, and Terminus fetches the image from the app. That means **App URL** has to be an address **Terminus** can reach — often *not* `localhost`.

To keep screens on your own network, install the **Terminus** or **LaraPaper** app from this repository: the schedule editor then offers **Send to local server** and fills in the addresses for you ([details](docs/webhook-formats.md#send-to-a-local-server)).

See **[Sending screenshots to a server](docs/webhook-formats.md)** for:
- What to put in each field
- Signing in, and what to do when sessions expire
- Which App URL to use for your setup (Docker, LAN, reverse proxy)

---

## Troubleshooting

### Proxmox Users

Set VM CPU type to `host` (not `kvm64`) for Chromium sandbox compatibility.

### Browser Crashes

1. Check app logs for errors
2. Set `keep_browser_open: false` to enable auto-recovery
3. Ensure 512MB+ memory available

**Recovery system:** Stage 1 restarts browser → Stage 2 restarts container if Stage 1 fails repeatedly.

### Image Quality

1. Use e-ink theme ([Graphite](https://github.com/TilmanGriesel/graphite) recommended)
2. Enable dithering: `dithering&dither_method=floyd-steinberg`
3. Match viewport to display dimensions exactly
4. Increase `wait` if icons don't load: `wait=2000`

### Dashboard Not Loading

1. Verify access token is valid
2. Check dashboard path is correct
3. Increase `wait` for complex dashboards

### Blank UI or Schedules Stop Firing

Symptoms: the app page loads blank, scheduled captures stop, and the log repeats `[NODE-CRON] missed execution ... Possible blocking IO or high CPU`.

1. Update to 0.8.2 or later — the scheduler used to stop and recreate every cron job on each reload tick, which could kill scheduling entirely. That rework plus further scheduler fixes shipped in 0.8.2–0.9.2.
2. Restart the app. Schedules and settings survive restarts.
3. If it persists, copy your schedules from the UI (they also live in `/data/schedules.json`), reinstall the app, and re-import them.
4. Still stuck? Open an issue with the app log and the `timings` block from `GET /health`.

### "TRMNL: screen not delivered" Notification

The server refused the image, so retrying the same settings will not help. The notification quotes the server's reason, for example the wrong bit depth for your device. Change the schedule or the device setting it names; the notification clears itself on the next delivered screen.

### HA Connection Issues

**Most common cause:** Using `homeassistant.local:8123` instead of the IP address.

| URL Type | Works? | Use Case |
|----------|--------|----------|
| `http://192.168.x.x:8123` | ✅ Yes | Always works (recommended) |
| `http://homeassistant:8123` | ✅ Yes | HA OS app only (internal Docker name) |
| `http://homeassistant.local:8123` | ❌ No | mDNS doesn't resolve inside containers |

**To find your IP:**
- Linux/Pi: `hostname -I`
- macOS: `ipconfig getifaddr en0`
- Or check your router's connected devices list

The Web UI shows diagnostic banner with status, URL, and masked token. Add `?refresh=1` to force reconnection.

---

## Security

**Network:** Designed for trusted home networks only.

| Recommendation | Reason |
|----------------|--------|
| Use Ingress | The settings page only opens from the sidebar |
| Set `direct_access_secret` | Without it, port 10000 serves dashboard images to anyone who can reach it |
| Never expose port 10000 | No rate limiting |
| Use dedicated token | Revoke to disable access |

**Token handling:** Stored in HA config, passed in-memory only.

**AppArmor profile (TODO):** Restricts access to `/app`, `/data`, `/tmp`; blocks raw sockets and kernel modules.

---

## Health Monitoring

```bash
curl http://localhost:10000/health | jq
```

```json
{
  "status": "ok",
  "uptime": 3600,
  "browser": {
    "healthy": true,
    "consecutiveFailures": 0,
    "totalRecoveries": 0
  }
}
```

| Field | Description |
|-------|-------------|
| `status` | `ok` or `error` |
| `uptime` | Seconds since start |
| `browser.healthy` | Chromium responding |
| `browser.consecutiveFailures` | Sequential failures |
| `browser.totalRecoveries` | Total restarts |

---

## Local Development

### Requirements

- [Bun](https://bun.sh) 1.3.5+
- Docker (for container testing)
- [VS Code](https://code.visualstudio.com) with the Dev Containers extension (for the Home Assistant devcontainer)

### Setup

```bash
cd trmnl-ha/ha-trmnl
cp options-dev.json.example options-dev.json
# Edit with your target URL
```

### Development (Hot-Reload)

```bash
# Docker (recommended)
./scripts/docker-dev.sh --build   # First time
./scripts/docker-dev.sh           # Subsequent runs

# Native Bun (faster, requires local Chrome)
bun install && bun run dev
```

- `.ts` changes → auto-restart
- `html/` changes → refresh browser
- Data persists in `/tmp/trmnl-data/`

### Production Testing

```bash
./scripts/docker-build.sh && ./scripts/docker-run.sh
```

### Home Assistant devcontainer (test as a real app)

Runs the app inside a full Home Assistant + Supervisor, so you can verify the app lifecycle, options schema, and Ingress — not just the server on its own.

1. Open the `trmnl-ha` folder in VS Code and **Reopen in Container** when prompted.
2. Run the **Start Home Assistant** task (Terminal → Run Task).
3. Open Home Assistant at [http://localhost:7123](http://localhost:7123); the app appears under **Settings → Apps** as a local app.

To install your local changes instead of the published image, comment out the `image:` line in `config.yaml` before installing the app.

### Scripts

| Script | Purpose |
|--------|---------|
| `docker-dev.sh` | Hot-reload development |
| `docker-build.sh` | Build production image |
| `docker-run.sh` | Run in background |
| `docker-stop.sh` | Stop container |
| `docker-health.sh` | Check health |
| `docker-logs.sh` | View logs |

### Testing

```bash
bun test              # All tests
bun test --coverage   # With coverage
bun run lint          # ESLint
```

---

## Attribution

Based on [puppet](https://github.com/balloob/home-assistant-addons/tree/main/puppet) by [Paulus Schoutsen](https://github.com/balloob).

**Enhancements:**
- TypeScript rewrite with strict typing
- Bun runtime (from Node.js)
- ImageMagick dithering with strategy pattern (from Sharp)
- Cron scheduler with Web UI and webhooks
- Expanded from 1 to 24+ device presets
