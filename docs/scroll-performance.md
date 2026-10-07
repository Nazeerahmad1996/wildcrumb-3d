# WildCrumb scroll review

## Causes found

WildCrumb uses a real Three.js model, rather than a sequence of frames. Its old loop rendered continuously at display refresh rate, including while idle. Every frame rewrote hero and hotspot styles, then read `offsetHeight` and `scrollHeight` on the next frame. Projected hotspot positions used layout-affecting `left` and `top` writes. A fixed 0.07 scroll interpolation factor delayed the scene behind native scrolling, with different response times at different refresh rates. The below-fold cacao image began downloading when reached by scrolling.

## Changes

- Prepare and decode the four used page images, load the three original PBR textures and model, and compile/draw the opening scene behind a genuine loading indicator. Failed assets keep entry closed and offer retry.
- Schedule at most one scene frame per input batch. Continue only while mouse tilt is settling; stop GPU work when idle or when the document is hidden.
- Map native scroll positions directly to the scene. Keep smoothing only for mouse tilt, using elapsed time rather than a fixed factor per frame.
- Cache layout dimensions outside the drawing loop and refresh them on resize, font readiness or actual layout size changes.
- Position hotspots with compositor transforms and update their matrices before projecting this frame's positions. Skip their updates once the hero hotspots are hidden.
- Update hero typography/backdrop styles only when hero progress changes. Remove the additional CSS opacity transition on the already scroll-driven backdrop crossfade.
- Blend the small post-hero rotation so crossing the section boundary no longer introduces a rotation snap.
- Preserve the original static images, model, PBR maps, lighting and pixel ratio cap of 2. The gentle cookie float runs while interacting and holds its position at rest.
- Keep shopping controls available through an original-image fallback if WebGL cannot be created.

## Verification

Browser comparison used headless Chrome at 1440 × 900 / DPR 1.25 and mobile emulation at 390 × 844 / DPR 3 (renderer cap remains 2). Rapid full-page forward/reverse scrolling ran for 4.4 seconds after switching the browser offline.

| Measurement | Before | After |
| --- | --- | --- |
| GPU draws over an idle 1.2 seconds | 72–74 | 0 |
| Scene height reads over an idle 1.2 seconds | 144–148 | 0 |
| Scene style writes over an idle 1.2 seconds | 219–296 | 0 |
| Layout passes while rapid scrolling | 9–13 | 0 |
| New asset requests during offline scrolling | 1 lazy cacao image request | 0 |
| Scene position after a scroll jump | Interpolated catch-up | Matches current native scroll within the next frame |

Both viewport checks retained the original canvas dimensions, no horizontal overflow and no runtime exceptions. A missing texture kept the loader closed; retry restored all eight assets and the complete scene. Resize kept the original DPR cap. Reduced motion stopped continuous animation. A simulated WebGL failure showed the original static cookie image and left the cart usable.

Six Node regression tests cover input coalescing, idle suspension, hidden-page cancellation, immediate forward/reverse scroll mapping, equal 60 Hz/120 Hz tilt damping and settling without overshoot.

These checks establish removal of unnecessary work and download waits. Mobile emulation does not measure a physical phone's GPU. Existing translucent card/backdrop effects are retained and can still be expensive on older GPUs; the fix does not lower image or rendering quality.
