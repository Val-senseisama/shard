/**
 * Counts account changes on this device. Work that spans one (a request in
 * flight, the offline queue draining) notes the value when it starts and stops
 * if it has moved, so it can't act on, or save tokens for, the wrong account.
 */
let epoch = 0;

export const sessionEpoch = () => epoch;

export const advanceSessionEpoch = () => {
  epoch += 1;
};
