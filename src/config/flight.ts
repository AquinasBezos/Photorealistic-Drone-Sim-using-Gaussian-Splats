/** Where a flight begins: on the floor at x, z (metres), facing `yawDeg` (0 looks along -z, 270 along +x). All found by tools/find_start.ts: real floor, room to take off and a decent view ahead. `score` is its view score in dB. */
export interface StartPad { id: string; name: string; about: string; x: number; z: number; yawDeg: number; score: number }
export const STARTS: readonly StartPad[] = [
  { id: 'main', name: 'Main hall', about: 'Looking down the length of the hall. The clearest picture.', x: -5.5, z: -1, yawDeg: 270, score: 19.9 },
  { id: 'open', name: 'Open floor', about: 'Wide empty space, good for a first hover.', x: 1, z: -3.5, yawDeg: 120, score: 19.0 },
  { id: 'door', name: 'Near end', about: 'A long run through the big doorway into the hall.', x: -19.5, z: -1.5, yawDeg: 270, score: 18.0 },
  { id: 'window', name: 'Window benches', about: 'A long straight beside the windows.', x: 13.75, z: 1.95, yawDeg: 90, score: 16.4 },
  { id: 'back', name: 'Back aisle', about: 'The narrow aisle along the other windows.', x: 7.25, z: -5.25, yawDeg: 270, score: 13.0 },
  { id: 'doors', name: 'Far doors', about: 'The far end, looking back down the hall. Weak signal.', x: 31.5, z: 1, yawDeg: 90, score: 14.7 },
];
/** A hit harder than CONTACT.crashSpeed stops the motors. The brief leaves this optional; lighter hits just bounce. */
export const CRASH_DISARM = true;
