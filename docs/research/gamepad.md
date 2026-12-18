# Gamepad API and RC radios: research notes

Scope: input for the FPV sim calibration wizard. Labels: **[SRC]** = read on a page I opened; **[SNIPPET]** = seen only in search results, not opened; **UNVERIFIED** = not confirmed on any opened page.

## Part A1. Gamepad API basics

- **Axis range.** All axis values are "linearly normalized to the range [-1 .. 1]". Spring-loaded axes may have a "center position value" (the logical value at centre). [SRC] https://w3c.github.io/gamepad/ (Axes section)
- **Neutral value.** Centre is 0.0 for a centred axis. Spring-loaded axes report their centre via the optional center position value above. [SRC] https://w3c.github.io/gamepad/
- **Button value vs pressed.** `value` is 0 to 1 (analog); digital-only buttons give only 0 or 1. `pressed` is a boolean; for buttons without a digital switch "the user agent MUST choose a button press threshold". [SRC] https://w3c.github.io/gamepad/ (GamepadButton)
- **mapping.** `"standard"` means the controls were mapped to the Standard Gamepad layout. `""` means no mapping is in use. [SRC] https://w3c.github.io/gamepad/ (GamepadMappingType). MDN adds that only "standard" is a known layout. [SRC] https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
- **Mapping "" for unknown devices.** Consequence: for an RC radio in HID/gamepad mode, expect `mapping === ""` and raw indices. The calibration wizard must bind by index, not by standard-layout names. [SRC for the meaning of ""; the consequence is my inference]
- **id string.** Not strictly specified. In Firefox it contains three dash-separated fields. [SRC] https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
- **timestamp.** Set to the current high-resolution time each time the system receives new input. Before any data it holds the time the gamepad was first exposed. Minimum resolution 5 microseconds (SHOULD). Use it to detect whether anything changed. [SRC] https://w3c.github.io/gamepad/ ; MDN also describes it as the last update time. [SRC] MDN link above
- **Polling.** Call `navigator.getGamepads()` inside the loop each frame, do not keep a reference, and use `requestAnimationFrame`. The returned array is a static snapshot. Skip `null` slots. [SRC] https://web.dev/articles/gamepad ; https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
- **Array shape.** web.dev says the array "always has a fixed length of four items" (device slots, not axes). Chromium's gamepad.h caps axes at 16 and buttons at 32. [SRC] https://web.dev/articles/gamepad ; https://chromium.googlesource.com/chromium/src/+/main/device/gamepad/public/cpp/gamepad.h
- **gamepadconnected / disconnected.** Fired on `window`. The connection event is a MUST in the spec. A device connected before load may only fire the event after the user presses a button or moves an axis. Track devices by `index`. [SRC] https://w3c.github.io/gamepad/ ; https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
- **Secure context.** UNVERIFIED. The W3C spec IDL carries no [SecureContext] marking that I could find, and it does not discuss secure contexts. A search snippet (testmuai) claims HTTPS is required; not confirmed. Test over https or localhost, and verify in the target browser. [SRC for absence: https://w3c.github.io/gamepad/]
- **Permissions-Policy.** The feature name is "gamepad", default allowlist `*`. If disabled in a document, getGamepads() is unavailable there and connection events do not fire. [SRC] https://w3c.github.io/gamepad/ ; https://web.dev/articles/gamepad
- **iframe allow attribute.** UNVERIFIED for the attribute syntax. The spec page says nothing about iframes; the general rule is that a cross-origin iframe needs `allow="gamepad"`. Avoid iframes or confirm.

## Part A2. User input before exposure

- **Spec.** Until a user gesture is observed, getGamepads() returns an empty list (anti-fingerprinting). A gamepad "contains a gamepad user gesture" when the input state shows the user interacting with it. [SRC] https://w3c.github.io/gamepad/ (getGamepads, Receiving inputs)
- **Chrome.** Connected devices may show as `null` until you "wake" them by pressing any button. [SRC] https://web.dev/articles/gamepad
- **Firefox.** Gamepads are only exposed when the user interacts with one while the page is visible. [SRC] https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
- **What counts as input.** Any button press or axis movement past the device's own threshold. Chrome's exact threshold (a button over 50 percent) was seen only in a WebKit bug snippet, not opened. [SNIPPET] https://bugs.webkit.org/show_bug.cgi?id=217675 ; UNVERIFIED for Chrome's current threshold.
- **Implication.** The wizard must show a "press any button, move every stick" prompt before reading axes, and must handle empty arrays.

## Part A3. Chrome vs Firefox on Windows

- **Chrome Windows path (Raw Input).** Chrome normalises each axis from the HID report descriptor's logical min and max to -1..1 with `2*(v-min)/(max-min)-1`. If min equals max it returns 0. [SRC] https://chromium.googlesource.com/chromium/src/+/main/device/gamepad/raw_input_gamepad_device_win.cc (NormalizeAxis; QueryAxisCapabilities)
- **Physical bounds.** If the item has valid physical min and max, Chrome prefers `HidP_GetScaledUsageValue`, then falls back to logical bounds. [SRC] same file, UpdateAxisValue comments.
- **Hat switch (POV).** A hat as a single axis reports 0 to 7 for N through NW. The null state is outside the logical range (often 8) and normalises to a value above +1.0. Chrome deliberately preserves this so consumers can detect the null state. Do not clamp hat axes to [-1, 1]. [SRC] https://chromium.googlesource.com/chromium/src/+/main/device/gamepad/raw_input_gamepad_device_win.cc (lines near 620-650)
- **Axis cap and extra axes.** Chrome maps usages 0x30 onward to axes and puts out-of-cap usages into free slots, capped at 16 axes and 32 buttons. [SRC] same file (QueryAxisCapabilities) and https://chromium.googlesource.com/chromium/src/+/main/device/gamepad/public/cpp/gamepad.h
- **Firefox.** Firefox on Windows has had its own axis and hat handling. Bug 1291988 (arbitrary number of axes and buttons on Windows) was fixed for Firefox 51. [SNIPPET] https://bugzilla.mozilla.org/show_bug.cgi?id=1291988 . Bug 1465643 reported Firefox exposing more axes than Chrome for a DualShock 4 (18 buttons, 15 axes vs Chrome's 4); marked fixed in Firefox 68. [SNIPPET] https://bugzilla.mozilla.org/show_bug.cgi?id=1465643
- **Open Firefox hat bug.** Bug 952773 reports D-pad values mixing into other axes on Windows; a commenter suspects POV-to-axis mapping. Still open. [SNIPPET] https://bugzilla.mozilla.org/show_bug.cgi?id=952773
- **Chrome vs Firefox axis order.** UNVERIFIED. I did not find a page documenting the axis order difference. Bug 1027207 (snippet) says button and axis codes differ across every browser and OS combination. [SNIPPET] https://bugzilla.mozilla.org/show_bug.cgi?id=1027207
- **Deadzones.** Neither the spec nor the Chrome Windows source nor MDN defines a deadzone. Apply your own. EdgeTX applies deadzones on the radio side. [SRC] https://manual.edgetx.org/edgetx-how-to/joystick-mapping-information-for-game-developers ("dead bands")
- **Axes above 8 or 4.** Covered by the Chromium cap of 16 axes; Firefox counts are only in the snippets above. UNVERIFIED for current Firefox limits.

## Part A4. EdgeTX USB joystick mode

- **Modes.** Classic and Advanced. Classic sends output channels in numerical order to a preset axis/button layout. Manufacturer advice: try Classic first. [SRC] https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick
- **Classic defaults (Windows).** CH1 X, CH2 Y, CH3 Z, CH4 rotX, CH5 rotY, CH6 rotZ, CH7 Dial, CH8 Slider, CH9 to CH32 buttons 1 to 24. [SRC] https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick
- **Classic report.** 8 analog axes (11-bit) and 24 digital buttons; the same report format on all devices. [SRC] https://manual.edgetx.org/edgetx-how-to/joystick-mapping-information-for-game-developers
- **Classic on Windows, CH5 and CH8.** The page marks CH5 and CH8 as "(not available)" in the Windows Multimedia API; older joyGetPos only sees CH1 to CH3 and CH9 to CH32. [SRC] joystick-mapping page above
- **Advanced mode.** Each of 32 outputs is None, Btn, Axis, or Sim. Axis targets are X, Y, Z, rotX, rotY, rotZ. Sim targets are Ail, Ele, Rud, Thr, Acc, Brk, Steer, Dpad. Btn has Positions from Push to 8 POS. [SRC] https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick
- **Interface mode.** Joystick, Gamepad, MultiAxis. Gamepad is usually the right choice. Windows may still only detect the radio as a Joystick. [SRC] https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick ; https://manual.edgetx.org/edgetx-how-to/configure-advanced-joystick-with-edgetx
- **Mixing axis and sim on Windows.** Not always supported. Windows supports buttons 0 to 9 well. [SRC] https://manual.edgetx.org/edgetx-how-to/configure-advanced-joystick-with-edgetx
- **Safe layout.** Channels 1 to 8 as axes and 9 to 32 as buttons keeps Classic and Advanced compatible. [SRC] same advanced page
- **Reconnect.** Unplug and replug USB after changing the config, or the host keeps the old description. [SRC] same advanced page
- **Default channel order AETR / TAER.** UNVERIFIED. Not on any opened page. Check the radio model setup, and read the actual order from the live axes.
- **Identity.** VID 0x1209 and PID 0x4F54 (1209:4F54). DirectInput guidProduct starts with `4F541209-`. Linux name "EdgeTX [...] Joystick" or "OpenTX [...] Joystick". [SRC] https://manual.edgetx.org/edgetx-how-to/joystick-mapping-information-for-game-developers
- **Browser name.** UNVERIFIED for exact Chrome/Firefox `id` text. Expect the VID and PID to appear in the id; confirm in the browser by logging `id`.
- **Multi-position switch.** In Classic, a switch on an axis channel is an axis value at each position (inference). In Advanced, a switch can instead be a Btn with 2POS to 8POS, which gives buttons. The axis-level positions are UNVERIFIED.
- **Channel to axis mapping in Chrome.** The HID axis normalisation (Part A3) applies. Expect the radio's axis range to be the HID logical range (11-bit per the page), so the wizard should read min and max from the live values.

## Part A5. Other RC devices

- **BetaFPV LiteRadio 3.** Enter USB joystick mode by powering off, plugging in, and then powering on the radio. Powering on before plugging in disables the joystick. Joystick calibration is via holding SETUP at power-on: centre step, then boundary step. [SNIPPET] https://betafpv.com/collections/literadio-radio-transmitter/products/literadio-3-radio-transmitter and https://support.betafpv.com/hc/en-us/article_attachments/5987442217881 . Not opened; UNVERIFIED in detail. An Xbox mode for DJI's simulator is reported. [SNIPPET] same page.
- **Radiomaster Pocket.** Runs EdgeTX, so Part A4 applies. No Pocket-specific channel map was found. [SNIPPET] https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick
- **Driver issue.** One forum reported a libusb driver update that broke joystick mode for FrSky and Jumper radios. [SNIPPET] https://steamcommunity.com/app/1682970/discussions/0/599640247930735219 (UNVERIFIED)
- **ELRS USB-to-gamepad bridge.** kaack/elrs-joystick-control (GPL-3.0 with extra licence files) reads any gamepad-class USB device, maps raw to CRSF by a linear transform (RAW -32768..32767 to CRSF 0..1984, centre 992), and runs on Windows x86_64 and Linux arm. Calibration is not documented. [SRC] https://github.com/kaack/elrs-joystick-control
- **ELRS BLE joystick.** Built into ELRS TX firmware (needs V2.0 or newer and the ExpressLRS Lua script). Shows as "ExpressLRS Joystick". Channel count exposed is UNVERIFIED. [SNIPPET] https://oscarliang.com/expresslrs-bluetooth-joystick/ and https://github.com/ExpressLRS/ExpressLRS/releases/tag/3.4.0 (UNVERIFIED in detail)
- **Multi-position switches over HID.** Positions appear as discrete axis values on axis channels. UNVERIFIED on a page I opened; treat as hypothesis and check live.
- **Simulators with USB joystick mode.** BetaFPV's retailer listing names VelociDrone, Liftoff, TRYP, DRL, DCL, and DJI. [SNIPPET] https://betafpv.com/collections/literadio-radio-transmitter/products/literadio-3-radio-transmitter

## Part A6. Calibration in existing sims

- **AeroSIM.** Calibration moves each control so the simulator learns centre and end values. A non-spring throttle stays at the bottom during the centre step. [SNIPPET] https://www.aerosimrc.com/en/wiki_usb.htm (UNVERIFIED: not opened)
- **Liftoff.** Community guide: Options, Controls, Controller, Calibrate, then a hover check and fine-tune. [SNIPPET] (UNVERIFIED: no official doc found)
- **Mission Planner / ArduPilot.** Move every stick to its limits; the software records min and max and shows them as red lines. [SNIPPET] https://ardupilot.org/copter/docs/common-radio-control-calibration.html (UNVERIFIED: not opened). This is the closest documented pattern to a min/max/centre wizard.
- **Uncrashed and Velocidrone.** No official calibration docs found. UNVERIFIED.

## Design notes for the wizard (derived from the sources above)

1. Gate on a user gesture: prompt "press any button, move each stick".
2. Store the id string and the axis count per device; key profiles by VID:PID where present.
3. Calibrate per axis: record min, max and centre during a sweep; normalise with the Chrome formula so ranges match Chrome's output.
4. Treat any hat-like axis with values above +1.0 as a null state, not an error.
5. Expect `mapping === ""` and bind by index.
6. Re-read axes each frame; use `timestamp` to skip unchanged reads if needed.

## Gaps

- Secure-context requirement and iframe `allow` syntax: not confirmed on an opened page.
- Chrome's current gesture threshold: only in a snippet.
- Firefox axis and hat behaviour on Windows: only bug snippets; not opened.
- EdgeTX default AETR / TAER channel order: not found.
- Exact browser id strings for EdgeTX radios: not seen.
- Multi-position switch as an axis value on HID: not confirmed.
- LiteRadio 3 and ELRS BLE details: snippets only.
- No browser sim calibration docs opened.
