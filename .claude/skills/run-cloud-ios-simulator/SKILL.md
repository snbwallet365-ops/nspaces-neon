---
name: run-cloud-ios-simulator
description: Operate run.cloud iOS simulator and Android emulator sessions with the CLI or TypeScript SDK. Use for creating, installing, inspecting accessibility or logs, controlling, embedding, smoke-testing, connecting local Metro, taking screenshots or screen recordings, injecting iOS media, or releasing remote mobile sessions.
---

# Operate run.cloud Mobile Sessions

Use the `runcloud` CLI for terminal workflows, `@run-cloud/sdk` for TypeScript,
and `@run-cloud/ui` for React embeds.

## Authenticate

- Install the CLI with `npm install -g runcloud`.
- Use `runcloud login`; add `--manual` when a local callback cannot open.
- In CI, set `RUN_CLOUD_API_KEY`. `RUN_CLOUD_API_TOKEN` is an equivalent alias.
- Set `RUN_CLOUD_API_URL` only to override `https://api.run.cloud`.
- Require Node.js 20 or newer.
- Never print, commit, or place credentials in a skill file. Treat signed session
  and tunnel URLs as bearer secrets.

Check access and credit before starting metered work:

```bash
runcloud account --json
```

The SDK equivalents are `cloud.account()` and `cloud.usage({ orgId? })`.

## Create and Release Sessions

```bash
SESSION_ID=$(runcloud ios create \
  --install ./build/MyApp.tar.gz \
  --inactivity-timeout 60s \
  --hard-timeout 10m \
  --json | jq -r '.id')

trap 'runcloud ios delete "$SESSION_ID" >/dev/null 2>&1 || true' EXIT
runcloud ios get "$SESSION_ID" --json
```

Replace `ios` with `android` for an Android artifact. The shared lifecycle is
`create`, `list`, `get`, `open-url`, `location set|clear`, `settings`, `appearance`, `permissions`, `logs`, and `delete` (with `--save-state`; `push` on iOS). Use `--json` whenever
another program consumes output, and inspect `runcloud ios|android --help` for
create and log options.

iOS needs an Apple Silicon simulator-compatible `.app`, `.zip`, `.tar.gz`, or
`.ipa`; a device-signed App Store IPA is not a substitute. Android needs an
emulator-compatible APK.

## Save and Restore State (Stay Signed In)

Sign in once, save the device state as you release it, and start later sessions
from that state:

```bash
STATE_ID=$(runcloud ios delete "$SESSION_ID" --save-state --wait --json | jq -r '.stateId')
runcloud ios create --restore-state "$STATE_ID" --json | jq '.stateRestore'
runcloud states get "$STATE_ID" --json
runcloud states delete "$STATE_ID"
```

- Works on `ios` and `android`; a state restores only onto its own platform.
- iOS saves apps, app data, app groups and the keychain; Android saves apps and
  package data. Permission grants, location and appearance are not saved.
- A state is kept 30 days (a restore does not extend it) and is capped at
  1 GiB compressed.
- Only the principal (user or API key) that saved a state can read, restore, or
  delete it. Save with the same key that later restores.
- A create always returns a session. Check `stateRestore.status`: anything but
  `restored` means a clean device; read `code` instead of retrying blindly.
- SDK: `delete(id, { saveState: true })`, `create({ restoreState })`,
  `cloud.states.get(stateId, { waitMs })`, and `cloud.states.delete(stateId)`.

## Appearance, Permissions, and Push

```bash
runcloud ios appearance "$SESSION_ID" dark --json
runcloud ios permissions grant "$SESSION_ID" --app com.example.App camera location notifications --json
runcloud ios permissions reset "$SESSION_ID" --app com.example.App camera --json
runcloud ios push "$SESSION_ID" --app com.example.App payload.json --json
```

- `appearance` takes `light` or `dark`; `permissions grant|revoke|reset` takes
  `--app` (bundle id or Android package) and one or more of `camera`,
  `microphone`, `location`, `location-always`, `notifications`, `photos`,
  `contacts`, `calendar`, `reminders`, `motion`, `media-library`, `siri`.
- Grant permissions before the app asks, so no system prompt blocks a run.
  On Android the app must declare the permission (`permission_not_declared`).
- `push` is iOS only: an APNs JSON object with `aps`, at most 4 KiB, from a
  file or `-` for stdin. Android returns `push_unsupported` (501): emulators
  have no FCM delivery, so send a real FCM message from your server instead.
- SDK: `setAppearance(id, mode)`, `setPermission(id, { app, service, action })`,
  `grantPermissions(id, app, services)`, and `sendPush(id, { app, payload })`.

## Control a Session

Both platform groups expose acknowledged controls:

```bash
runcloud ios tap "$SESSION_ID" 0.5 0.3 --json
runcloud ios swipe "$SESSION_ID" 0.5 0.8 0.5 0.2 --duration 300 --json
runcloud ios type-text "$SESSION_ID" 'hello' --json
runcloud ios press-key "$SESSION_ID" enter --json
runcloud ios press-button "$SESSION_ID" home --json
runcloud ios accessibility-tree "$SESSION_ID" --json
runcloud ios screenshot "$SESSION_ID" --output ios.png --json
```

The full control set is `tap`, `swipe`, `gesture`, `type-text`, `press-key`,
`press-button`, `rotate`, `reload`, `scroll`, `toggle-software-keyboard`,
`simulate-memory-warning`, `rotate-digital-crown`, `set-render-debug`, and
`screenshot`. Every interaction accepts `--request-id`, `--timeout`, and
`--json`; use `runcloud <platform> <control> --help` for its typed arguments.

Coordinates use the current display orientation: `(0, 0)` is top-left and
`(1, 1)` is bottom-right. Gesture steps use one or two points with `begin`,
`move`, and `end` phases. Each `delayMs` is the pause before the next step, so
the final `end` step must use `0`. Key names are semantic US-keyboard names;
modifiers are `shift`, `control`, `alt`, and `meta`. Current mobile sessions do
not support Digital Crown input, and Android does not support iOS render-debug
controls or the `capsLock`, `numLock`, and `scrollLock` keys. Handle structured
`unsupported_action` errors instead of retrying them.

Current iPhone Simulator sessions support `portrait`, `landscape_left`, and
`landscape_right`. The shared `portrait_upside_down` value is supported on
Android and returns a non-retryable `unsupported_action` on iOS.

An acknowledgement means input dispatch completed. Confirm visible app effects
with a screenshot or the signed viewer when the outcome matters.

## Inject Deterministic Media

Both platforms accept prerecorded camera and microphone input:

```bash
runcloud ios camera inject "$SESSION_ID" ./pattern.mp4 --bundle-id com.example.Camera --json
runcloud android microphone inject "$SESSION_ID" ./tone.wav --bundle-id com.example.Recorder --json
```

`microphone` has the `mic` alias. Arm the native camera or microphone receiver
before injecting, then verify app-owned frame or sample state; the service
acknowledgement alone does not prove capture. Delete the returned media asset
with `runcloud asset delete <asset-id>` after the proof.

## Inspect Accessibility

Use `runcloud ios|android accessibility-tree <id> --json` to read the current
nested role, label, value, state, bounds, identifier, and child hierarchy. Read
again after a control when the task depends on a state or navigation change.
Check `truncated` before asserting that an element is absent. Prefer app-owned
identifiers when available; generated node ids and paths can change with the
hierarchy. Secure field values are always `null`.

## Record the Screen

Both platforms expose the same session-scoped recording lifecycle:

```bash
RECORDING_ID=$(runcloud ios recording start "$SESSION_ID" \
  --idempotency-key "task-${TASK_ID:-manual}" --json | jq -r '.id')
runcloud ios recording stop "$SESSION_ID" "$RECORDING_ID" --json
runcloud ios recording download "$SESSION_ID" "$RECORDING_ID" \
  --output ./recording.mp4 --json
```

Use `recording list` and `recording status` to inspect retained state,
lifecycle events, and actionable failures. Replace `ios` with `android` for an
Android session. Reuse the idempotency key when retrying `start`.

## Use the TypeScript SDK

```bash
npm install @run-cloud/sdk
```

Always release metered sessions in `finally`:

```ts
import { writeFile } from "node:fs/promises";
import { Client } from "@run-cloud/sdk";

const cloud = new Client();
const session = await cloud.android.create({
  inactivityTimeout: "60s",
  hardTimeout: "10m",
  tags: { owner: "agent" },
});

try {
  await cloud.android.tap(session.id, { x: 0.5, y: 0.3 });
  await cloud.android.typeText(session.id, "hello");
  await cloud.android.pressKey(session.id, "enter");
  const screenshot = await cloud.android.screenshot(session.id);
  await writeFile("android.png", screenshot);
} finally {
  await cloud.android.delete(session.id);
}
```

`cloud.ios`, `cloud.android`, and the platform-selectable `cloud.simulators`
expose `interact` plus convenience methods matching every CLI control above.
Interaction options accept `requestId`, `timeoutMs`, and `signal`; results are
typed acknowledgements. Use `RunCloudError` fields such as `code`, `retryable`,
`requestId`, and `action` when reporting API failures.

The lifecycle surface also includes `create`, `list`, `get`, `openUrl`, `logs`,
`followLogs`, and `delete`. Both platforms expose `screenshot`,
`accessibilityTree`,
`startRecording`, `listRecordings`, `getRecording`, `stopRecording`, and
`downloadRecording`, `uploadCameraVideo`, and `uploadMicrophoneAudio`; iOS
additionally supports `uploadVideo` for Photos imports. Inspect the installed
types for complete create, asset, log, recording, and media options.

In compact form, `cloud.ios`: `create`, `list`, `get`, `openUrl`, `logs`,
`followLogs`, `screenshot`, and the five recording methods above.
`cloud.android` provides the same shared lifecycle, media, and control operations.

## Diagnose App Failures

```bash
runcloud ios logs "$SESSION_ID" --tail 1000
runcloud android logs "$SESSION_ID" --tail 1000
```

Use `--follow` while reproducing an issue. Before releasing a failed session,
capture a bounded retained snapshot; a follow stream contains only new entries.

## Connect Local Development

Connect a local Metro or mock server through the supported sidecar flow:

```bash
runcloud ios tunnel "$SESSION_ID" --local-port 8081 --service metro --json
runcloud ios tunnel-status --json
```

Do not expose an unauthenticated third-party tunnel. If the sidecar is
unavailable, report that requirement instead of guessing a public URL.

## Stream Codec and Browsers

Keep the default codec, `auto`. It selects the run.cloud streaming protocol:
low-latency H.264 over MoQ, with H.264 over HTTP as the fallback. Do not set
`--codec mjpeg` unless the client cannot decode H.264. MJPEG is a fallback
only. On Android it sends PNG screenshots at approximately 1.5 fps. It does not
turn off MoQ; codec and transport are separate choices.

To see or check the device, use `screenshot`, `accessibility-tree`, or
`recording`. These do not need a browser.

To watch a session in an automated browser, open the signed session URL as
the page itself. This works in installed Chrome, also headless. Do not build
an automated page that embeds viewers in iframes, especially in headless
Chrome:

- Chrome can stop painting a cross-origin iframe that is hidden or off-screen,
  for example with `display: none`. Do not wait for a live status to show it.
- A `first_frame` report or live status does not prove that a picture is
  visible. A hidden iframe can decode H.264 and report both. Check a screenshot.
- A localStorage `SecurityError` in a viewer iframe does not by itself stop the
  video. Look for another cause.
- Check H.264 support with `VideoDecoder.isConfigSupported`, not by browser
  name. `VideoDecoder` can exist without the codec, and builds differ.
- Playwright's bundled Chromium does not play the `auto` stream reliably. Use
  installed Chrome (Playwright `channel: 'chrome'`).

If you must embed viewers, use installed Chrome in a visible window, keep each
iframe visible, and serve the page from an `http://` or `https://` origin.

## Embed a Session

- Use `RemoteControl` from `@run-cloud/ui` with the signed session URL.
- Its ref exposes promise-based `interact` and convenience methods matching the
  SDK controls, plus `accessibilityTree`. Handle `onInteractionResult` for
  inspectable acknowledgements and `onAccessibilityResult` for tree reads.
- Add `embed=1` to raw iframe URLs. Add `loadingGuard=1` when interaction should
  wait for streaming and app readiness.
- Raw iframe requests use `run-cloud:interaction`; acknowledgements use
  `run-cloud:interaction-result`. Correlate them by `requestId`. To stop a
  pending request, post `run-cloud:interaction-cancel` with the same
  `requestId` and `action`.
- Verify `event.source` and the exact signed-URL origin, and use that origin as
  the `postMessage` target.
- Legacy `ios-simulator:command` messages remain compatibility-only. Prefer the
  generic acknowledged interaction channel for new code.
- Create a new session after an `ios-simulator:session-restart-requested`
  message; never reuse an ended URL.

## Assets, Samples, and Demos

```bash
runcloud sample download ios
runcloud asset push ./build/MyApp.tar.gz --name my-app --json
runcloud asset pull <asset-id>
runcloud ios create --install-asset my-app --json
runcloud demo run eight-device-mosaic --open
runcloud demo run live-camera-relay --open
```

Delete uploaded assets when no longer needed. Bundled demos release their
sessions automatically.

## Guardrails

- Release every session created during a task unless asked to keep it open.
- Use inactivity and hard timeouts for unattended work.
- Verify artifact/platform compatibility before changing app code after an
  install failure.
- Do not expose credentials, signed viewer URLs, tunnel URLs, or simulator
  tokens in logs, screenshots, PR comments, or chat output.
