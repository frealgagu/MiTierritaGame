// Clock caps (v6.0.0): the clocks the save keeps never pass their cap (data/caps.js), so the stored numbers stay
// bounded however long the game is played.
//   - The country clock (the whole game's playTime, which sets the hour, the day and the season) stays under
//     CAPS.playHours: past it, whole game years are taken off, so the hour, the day and the season stay exactly the
//     same. What the whole game keeps as a moment of that clock moves back with it: the event slots, when each zone's
//     last event ended, and when each event board was minimized.
//   - The run clock of each region (its playTime: time played in this run) stays under CAPS.runHours the same way,
//     with the moments its stations keep.
// What was taken off is kept apart (root.clockShift, a region's runShift): «time played» keeps reading «∞» once its
// cap was reached, and the years lived count it (sim/logros.js), so neither stops at the cap.
import { CAPS } from '../data/caps.js';
import { DAY_LENGTH, YEAR_DAYS } from './calendar.js';

export const YEAR_SECONDS = YEAR_DAYS * DAY_LENGTH;
export const COUNTRY_CAP = CAPS.playHours * 3600;
export const RUN_CAP = CAPS.runHours * 3600;

// Whole years to take off a clock at `t` to bring it under `cap` (0 if already under).
const shiftFor = (t, cap) => (t < cap ? 0 : Math.ceil((t - cap + 1) / YEAR_SECONDS) * YEAR_SECONDS);

// The country clock under its cap. Returns the seconds taken off.
export function capCountryClock(root) {
  const shift = shiftFor(root.playTime ?? 0, COUNTRY_CAP);
  if (!shift) return 0;
  root.playTime -= shift;
  root.clockShift = (root.clockShift ?? 0) + shift;
  const ev = root.events;
  if (ev) {
    for (const slot of ev.slots ?? []) if (slot?.until !== undefined) slot.until -= shift;
    for (const k of Object.keys(ev.last ?? {})) ev.last[k] -= shift;
    for (const board of [...Object.values(ev.boards ?? {}), ...Object.values(ev.season?.boards ?? {})]) {
      if (board?.event?.away !== undefined) board.event.away -= shift;
    }
  }
  return shift;
}

// A region's run clock under its cap. Returns the seconds taken off.
export function capRunClock(state) {
  if (state.event) return 0; // event boards keep their own clock (its display stops at 999:59)
  const shift = shiftFor(state.playTime ?? 0, RUN_CAP);
  if (!shift) return 0;
  state.playTime -= shift;
  state.runShift = (state.runShift ?? 0) + shift;
  for (const st of Object.values(state.stations ?? {})) if (st.lastDiverted !== undefined) st.lastDiverted -= shift;
  return shift;
}

// Time played as the player sees it (with what the caps took off): the country's, and a region's run.
export const countryTimePlayed = (root, clock = root.playTime ?? 0) => clock + (root.clockShift ?? 0);
export const runTimePlayed = (state) => (state.playTime ?? 0) + (state.runShift ?? 0);
