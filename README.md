# GORA V3 — Movement Lab 0.1.1

A single-player, VR-only WebXR movement prototype for tracked controllers. No gamepad/desktop locomotion, multiplayer, or monster mechanics are included in this build.

## GitHub Pages
1. Extract the ZIP into the root of your repository (not inside another folder).
2. Commit all the extracted files, including the single `Audio/` directory.
3. In your repository's Pages settings, publish from the branch and root directory containing `index.html`.
4. Open the resulting HTTPS Pages URL in your headset browser, then choose **ENTER VR** after the loading screen finishes. The game requires a WebXR browser supporting immersive VR and `local-floor`. Internet access is required for the pinned Three.js 0.160.0 module from jsDelivr.

## Controls
- Both hands are tracked spheres. The two-pass collision motor is adapted from Another Axiom’s published GorillaLocomotion. Surface contacts move the player opposite controller motion; release contacts to carry momentum. No joystick locomotion.
- The settings panel appears automatically on the first VR session. Point either controller and press its trigger to select a button.
- Press **Y** on the left Quest controller to open or close settings. `Y` uses the standard Quest WebXR gamepad face-button mapping.
- Adjust virtual eye height (0.75–2.10 m, in 0.05 m steps). The selected height calibrates the virtual floor against your current tracked eye position. Recalibrate after changing your playing posture if needed. Reset Position returns you to the spawn point.
- Height and hit-sound volume save in the browser's localStorage. Storage is per site/browser, not an online account. Clearing browser data resets onboarding. If storage is blocked, settings remain session-only.

## Test arena
Four floor materials, surrounding walls, wooden stairs, wooden ramp and raised landing, concrete/stone blocks, metal climbing wall, and grass blocks. Each material triggers its provided hit sound upon new hand contact. Contact sound playback is unlocked by the Enter VR button. Keep your physical play area clear, use your headset boundary, and stop if you feel uncomfortable.

## Validation
`npm test` runs 18 standalone tests of collision and locomotion math, including stationary hands, one- and two-hand strokes, release momentum, refresh-rate-independent velocity history, floor, ramp, walls and crouch. No npm packages are required to run these tests. The JavaScript syntax was checked with Node. Actual headset rendering, controller mapping, calibration and movement comfort have not been tested on hardware. If audio or the CDN cannot load, the page reports errors rather than silently claiming success.

Audio assets supplied by the project creator. `Grass.mp3` was renamed to `Grass Hit.mp3`; `Concrete:Stone Hit.mp3` was renamed to `Concrete Stone Hit.mp3` to avoid incompatible filename characters. All four original MP3 streams are unchanged.

## Locomotion attribution
The JavaScript motor in `physics.js` adapts the algorithm from [Another Axiom’s GorillaLocomotion](https://github.com/Another-Axiom/GorillaLocomotion/blob/main/Player.cs), released under the MIT license; see `LICENSE-GorillaLocomotion.txt`. Unity sphere casts and rigidbody simulation are replaced with WebXR tracking, oriented-box sweeps, and a custom body collision solver. The velocity thresholds, jump speed, and smoothing duration are GORA-specific choices, not verified current Gorilla Tag settings. This is not a byte-for-byte Unity port or a guarantee of identical headset behavior.
