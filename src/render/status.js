// The icon over a station that needs a look (out of render/Scene.js in v7.0.0, so the 3D map shows the same ones
// without Pixi): stopped by the player, an event's pest, a full yard, short of input, or sending elsewhere.
import { STATIONS_BY_ID } from '../data/stations.js';
import { EVENTS_BY_ID } from '../data/events.js';
import { slowConsumers } from '../sim/transport.js';
import { alerts } from '../sim/alerts.js';
import { resting } from '../sim/calendar.js';
import { eventPenalty } from '../sim/events.js';

// Status icon over station: ⛔ yard full, ⏸️ waiting input, ↪ diverting to warehouse.
// Only for persistent faults (see alerts.js): brief balanced waits aren't flagged.
export function statusIcon(state, id) {
  const st = state.stations[id];
  // Stopped by the player (v5.14): shown day and night, it is a choice and not a fault.
  if (st?.stopped) return '⏹️';
  if (!st || resting(state)) return null; // at night all stations rest: nothing to warn
  // On event board, pest icon over afflicted station until controlled (v2.0).
  if (state.event && eventPenalty(state, id) < 0.999) return EVENTS_BY_ID[state.event.id].icon;
  const a = alerts(st);
  // Full Compostera means spare compost (healthy): never flagged as warning.
  if (STATIONS_BY_ID[id].side && a.blocked) return null;
  // Full yard caused by lagging downstream: diverting, so downstream needs upgrading.
  if (a.blocked) return a.waiting === 'mules' && slowConsumers(state, id).length ? '↪' : '⛔';
  if (a.starved) return '⏸️';
  if (a.diverting) return '↪';
  return null;
}
