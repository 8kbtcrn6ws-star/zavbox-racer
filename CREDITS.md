# Credits

Everything in Zavbox Racer is original and generated in code. No image, model, sound or font files are bundled.

- Cars (Zavbox H-08, Vireo GT, Kestrel R, Mako RS, Atlas V8) and their cockpits: original designs, built procedurally in `js/cars.js` and `js/hypercar.js`. No real-world brands or shapes copied.
- Circuits (Solent Park, Ember Valley, Riviera Harbour, Forest Ridge, City Curves, Hautvale Ring, Castelmoor Old Town; names, scenery and buildings original; Hautvale Ring's corner sequence is inspired by a real circuit's layout, with no real names or logos), harbour, yachts, city blocks, street furniture, stands, buildings, trees and terrain: procedural (`js/track.js`).
- Scenery textures for v3 (tree foliage cards, clouds, rubber line, skid marks) and the live cockpit display: drawn on canvas at runtime (`js/scenery.js`).
- Textures (asphalt, grass, kerbs, sponsor boards, crowd, windows, gravel): drawn on canvas at runtime (`js/textures.js`). Lighting and environment look per circuit: `js/look.js`. Sponsor names (APEX OIL, NORTHLINE, VOLTA) are made up.
- Sounds: WebAudio oscillators and noise (`js/audio.js`).
- Libraries loaded from jsDelivr: three.js 0.170 (MIT), including the Sky shader addon (MIT); PeerJS 1.5.5 (MIT), used only for the optional phone controller; qrcode-generator 2.0.4 (MIT); MQTT.js 5.10.1 (MIT), used only for the phone relay fallback.
- Phone relay fallback: the free public MQTT broker at `public.cloud.shiftr.io` (shiftr.io), used with its public guest account.
