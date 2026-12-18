/** Where a flight begins: on the floor at x, z (metres), facing `yawDeg` (0 looks along -z, 270 along +x). All found by tools/find_start.ts: real floor, room to take off and a decent view ahead. `score` is its view score in dB. */
export interface StartPad { id: string; name: string; about: string; x: number; z: number; yawDeg: number; score: number }
export const STARTS: readonly StartPad[] = [
  { id: 'main', name: 'Main hall', about: 'Looking down the length of the hall. The clearest picture.', x: -2, z: -1, yawDeg: 270, score: 15.6 },
  { id: 'open', name: 'Open floor', about: 'The widest empty space, good for a first hover.', x: 2.5, z: -0.5, yawDeg: 90, score: 15.9 },
  { id: 'door', name: 'Side room', about: 'Facing the big doorway into the hall. A gap to aim for.', x: -10, z: -2, yawDeg: 270, score: 14 },
  { id: 'window', name: 'Window benches', about: 'A long straight beside the windows.', x: 16, z: 2, yawDeg: 90, score: 13 },
  { id: 'back', name: 'Back aisle', about: 'The narrow aisle along the other windows.', x: 14.5, z: -6, yawDeg: 270, score: 11.8 },
  { id: 'doors', name: 'Far doors', about: 'The far end, by the double doors. Weak signal.', x: 29, z: 2, yawDeg: 270, score: 11.3 },
];
/** A hit harder than CONTACT.crashSpeed stops the motors. The brief leaves this optional; lighter hits just bounce. */
export const CRASH_DISARM = true;
