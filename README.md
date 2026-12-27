# Alex Hila / S14 cold start

## Local setup

Use Node.js 24. Run `npm ci` and `npm run dev`, then open the URL printed by Vite. Run `npm run build` to regenerate dist for the root of alexhila.com. Run `npm run deploy` to publish to GitHub Pages. Keep public/CNAME so each deployment retains the domain.

Keep your internet connection active for the car, gallery and playlist. The car comes directly from the existing Cloudflare R2 link in src/models.js. All three models and the tracks stay on R2.

## Try the car

1. Click the body to release the latch. The dome light comes on as the door opens. Click the doorway or press Enter to get in. The door closes, then the courtesy light fades. Look up to click the lens or switch for manual lighting.
2. Click the key, ring or tag beside the steering wheel once for accessory power. The chime plays, the gauges sweep and the stereo boots. You can explore the portfolio by clicking the display even with the car off.
3. Press the key again and hold. Release before 1.35 seconds to hear a failed start and keep accessory power. Hold through the catch for a running engine. Release and click once more to shut down. The I key supports the same sequence. Dragging away or switching windows cancels a crank.
4. Click the red hazard triangle below the climate panel or press H. The relay, green arrows and exterior lamps flash together. Hazards work with the ignition off. Toggle them again to stop.
5. With power on, tap the upper or lower half of the temperature digits for 0.5 °C steps between 16 and 32 °C. The + and - keys do the same. Tap the fan icon or press F to cycle four speeds and off. The physical AUTO, OFF, MODE, A/C, defrost and recirculation buttons respond too.
6. Start playback with the physical radio controls to show track details, progress and 28 bands. The idle and blower fade to 24% gain. If the music host restricts cross-origin analysis, the bars use decorative motion. 
7. Click the inside door handle to power down and return to the doorway. Escape from the cabin returns to the exterior.

## Sound and tuning

The accessory chime follows the key click by 180 ms. The second key movement leads into a solenoid and starter engagement after about 215 ms. Hold for 1.35 seconds for the engine to catch. The starter and fast idle share one audio source. The first part plays once and only the phase-matched sustain region repeats. The tach and playback rate follow the same 32-second warm-up curve from about 1,260 to 850 RPM. The water and oil gauges rise gradually. The sound fades to 24% of its current gain during music playback.

The two supplied videos provide the key, chime, failed attempt, starter, catch and core running sound. New generated door effects replace the earlier latch and closing sounds. A generated engine layer adds low frequencies and variation to the short running recording. The motor, rev and chime WAVs load from public/audio after scene setup. Short effects remain embedded in src/effectsData.js. The fan uses fresh filtered noise scheduled continuously in Web Audio. There is no fan recording to repeat. In browsers without Web Audio, basic media playback omits the blower and the idle seam may be audible.

For silence after an update, hard-refresh the local site, check tab and site sound permissions and confirm the dev server loaded the new src/effectsData.js. Test with a direct click on the car. The browser opens the audio context on a gesture. A hidden tab mutes effects.

Tune warm-up and engine gain in src/engine.js, fan levels in src/airflow.js and cue levels in src/cabinSounds.js. The hold threshold in src/ignitionCycle.js matches the onset of combustion in the motor sample. Keep the audio and threshold aligned if changing either. Use src/instruments.js for gauge and fan animation, src/dashControls.js for physical controls, and src/screenTexture.js for the stereo. Mesh names, triangle ranges and interaction positions match the supplied S14 export.

## Local checks

Run these from the source root with dependencies installed. The tests folder is for development only. npm test checks the intro, sounds, stereo and walking. The remaining checks use local model files. The website always uses the public URL.

```sh
npm test
node tests/stairs.mjs tests/fixtures/garage-nr-fast.glb
node tests/entry.mjs tests/fixtures/car-fast.glb
node tests/entry.mjs tests/fixtures/car-fast.glb 0.46 --reduced
node tests/lights.mjs tests/fixtures/car-fast.glb
node tests/instruments.mjs tests/fixtures/car-fast.glb
```
