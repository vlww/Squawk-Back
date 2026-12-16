/**
 * Fictional sample fleet for demos and tests.
 *
 * 10 aircraft (N401SB–N410SB), ~150 write-ups over the last 60 days.
 * Eight repeat-defect patterns are planted, each written in different
 * words, plus decoys that must NOT be flagged:
 *   - same tail + same ATA chapter but a different fault
 *   - the same fault outside the 30-day window
 *   - the same wording on a different tail
 *
 * All data is invented. No real airline, aircraft or crew data.
 */

import { MEL_DAYS } from '../domain/mel';

export type DeferralCategory = 'A' | 'B' | 'C' | 'D';
export type SquawkStatus = 'open' | 'deferred' | 'closed';

export interface SampleSquawk {
  /** Stable id used to make loading idempotent. */
  key: string;
  tail: string;
  ata: string;
  station: string;
  summary: string;
  description: string;
  /** Days before load time the defect was reported. */
  daysAgo: number;
  status: SquawkStatus;
  /** What maintenance did about it (absent while open). */
  correctiveAction?: string;
  /** dueInDays is derived from the MEL category (B 3, C 10, D 120 days from the report) unless A. */
  deferral?: { category: DeferralCategory; dueInDays?: number };
  /** Planted repeat pattern this squawk belongs to, if any. */
  plantedGroup?: string;
  /** Why this record exists, for decoys. */
  decoy?: 'same-tail-different-fault' | 'outside-window' | 'different-tail';
}

export const FLEET = [
  'N401SB', 'N402SB', 'N403SB', 'N404SB', 'N405SB',
  'N406SB', 'N407SB', 'N408SB', 'N409SB', 'N410SB',
] as const;

const STATIONS = ['DEN', 'SLC', 'PHX', 'BOI', 'SEA', 'PDX', 'LAS', 'SFO', 'ABQ', 'OAK'];

type Planted = Omit<SampleSquawk, 'key' | 'tail' | 'ata' | 'plantedGroup'>;

interface PlantedPattern {
  group: string;
  tail: string;
  ata: string;
  title: string;
  squawks: Planted[];
}

/** The repeat patterns the demo is built around. */
export const PLANTED_PATTERNS: PlantedPattern[] = [
  {
    group: 'hyd-left-press',
    tail: 'N403SB',
    ata: '29',
    title: 'Left hydraulic system pressure low',
    squawks: [
      {
        daysAgo: 26, station: 'DEN', status: 'closed',
        summary: 'HYD PRESS LO L SYS',
        description: 'HYD PRESS LO L SYS caution in cruise FL350. Cleared after approx 2 min.',
        correctiveAction: 'Ops check on ground run normal. Could not duplicate.',
      },
      {
        daysAgo: 20, station: 'SLC', status: 'closed',
        summary: 'Left hydraulic pressure low light',
        description: 'Left hydraulic pressure low light illuminated on descent. L system gauge fluctuating 2400-2900 psi.',
        correctiveAction: 'Replaced L hyd system pressure switch. Ops check good.',
      },
      {
        daysAgo: 14, station: 'PHX', status: 'closed',
        summary: 'L hyd caution illuminated',
        description: 'L hyd caution illuminated on takeoff roll, went out after gear up.',
        correctiveAction: 'Replaced L hyd system pressure switch. Leak check and ops check good.',
      },
      {
        daysAgo: 8, station: 'DEN', status: 'closed',
        summary: 'L HYD PRESS LO caution on descent',
        description: 'L HYD PRESS LO caution on descent, pressure dropped to 2200 psi for 30 sec.',
        correctiveAction: 'Cleaned and secured pressure switch connector. Ops check good.',
      },
      {
        daysAgo: 2, station: 'DEN', status: 'open',
        summary: 'L SYS HYD PRESS LO LT ON DURING TAXI',
        description: 'L SYS HYD PRESS LO light on during taxi in. Fifth event this month per crew.',
      },
    ],
  },
  {
    group: 'pack-2-trip',
    tail: 'N407SB',
    ata: '21',
    title: 'Right pack tripping off in climb',
    squawks: [
      {
        daysAgo: 24, station: 'SEA', status: 'closed',
        summary: '#2 PACK TRIP IN CLIMB',
        description: 'Right pack tripped off passing FL200. Reset per QRH, normal after.',
        correctiveAction: 'Reset pack, ops check good on ground run.',
      },
      {
        daysAgo: 15, station: 'PDX', status: 'closed',
        summary: 'Right air conditioning pack tripped off during climb',
        description: 'R pack tripped off in climb, cabin got warm. Reset successful.',
        correctiveAction: 'Cleaned R pack ram air inlet. Replaced pack outlet temp sensor.',
      },
      {
        daysAgo: 5, station: 'SEA', status: 'deferred',
        summary: 'R PACK FAULT LT ILLUM CLB',
        description: 'R PACK FAULT light illuminated in climb. Pack would not reset.',
        deferral: { category: 'C' },
      },
    ],
  },
  {
    group: 'wx-radar',
    tail: 'N401SB',
    ata: '34',
    title: 'Weather radar inoperative',
    squawks: [
      {
        daysAgo: 21, station: 'LAS', status: 'closed',
        summary: 'WX RADAR INOP',
        description: 'WX radar inop on both NDs, no returns.',
        correctiveAction: 'Cycled WXR circuit breaker. Ops check good.',
      },
      {
        daysAgo: 12, station: 'SFO', status: 'closed',
        summary: 'Weather radar display blank',
        description: 'Weather radar display blank on captain and FO side after takeoff.',
        correctiveAction: 'Replaced weather radar transceiver. Ops check good.',
      },
      {
        daysAgo: 3, station: 'LAS', status: 'deferred',
        summary: 'WXR FAIL MSG ON ND',
        description: 'WXR FAIL message on ND, radar not working in cruise.',
        deferral: { category: 'C' },
      },
    ],
  },
  {
    group: 'brake-3-temp',
    tail: 'N405SB',
    ata: '32',
    title: '#3 brake temperature high',
    squawks: [
      {
        daysAgo: 19, station: 'BOI', status: 'closed',
        summary: '#3 BRAKE TEMP HI',
        description: '#3 brake temp high after landing, other brakes normal.',
        correctiveAction: 'Cleaned and secured #3 brake temp sensor connector.',
      },
      {
        daysAgo: 11, station: 'DEN', status: 'closed',
        summary: 'Brake 3 temperature high after landing',
        description: 'Brake 3 temperature high indication after landing.',
        correctiveAction: 'Replaced #3 brake temperature sensor.',
      },
      {
        daysAgo: 4, station: 'BOI', status: 'closed',
        summary: 'BRK 3 TEMP HOT AFTER LDG',
        description: 'BRK 3 temp hot after ldg. Suspect dragging brake.',
        correctiveAction: 'Replaced #3 brake assembly. Taxi check good.',
      },
    ],
  },
  {
    group: 'bleed-left',
    tail: 'N409SB',
    ata: '36',
    title: 'Left engine bleed fault',
    squawks: [
      {
        daysAgo: 28, station: 'ABQ', status: 'closed',
        summary: 'L ENG BLEED FAULT',
        description: 'L ENG BLEED FAULT caution in climb. Reset successful.',
        correctiveAction: 'Reset bleed, ops check good.',
      },
      {
        daysAgo: 20, station: 'PHX', status: 'closed',
        summary: 'Left engine bleed air fault caution',
        description: 'Left engine bleed air fault caution at top of climb.',
        correctiveAction: 'Replaced L high-pressure bleed valve solenoid.',
      },
      {
        daysAgo: 13, station: 'ABQ', status: 'closed',
        summary: 'Bleed fault light L engine',
        description: 'Bleed fault light for L engine came on in cruise, would not reset.',
        correctiveAction: 'Replaced L precooler control valve.',
      },
      {
        daysAgo: 6, station: 'PHX', status: 'deferred',
        summary: 'Left bleed fault at top of descent',
        description: 'Left bleed fault light illuminated at top of descent.',
        deferral: { category: 'C' },
      },
    ],
  },
  {
    group: 'aft-lav-light',
    tail: 'N402SB',
    ata: '33',
    title: 'Aft lavatory lighting inoperative',
    squawks: [
      {
        daysAgo: 22, station: 'OAK', status: 'closed',
        summary: 'AFT LAV LT INOP',
        description: 'Aft lav light inop.',
        correctiveAction: 'Replaced lamp.',
      },
      {
        daysAgo: 14, station: 'SFO', status: 'closed',
        summary: 'Aft lavatory light not working',
        description: 'Aft lavatory light not working, lav dark on entry.',
        correctiveAction: 'Replaced aft lav light ballast.',
      },
      {
        daysAgo: 7, station: 'OAK', status: 'deferred',
        summary: 'Rear lav lighting inoperative',
        description: 'Rear lavatory lighting inoperative. Lav placarded.',
        deferral: { category: 'D' },
      },
    ],
  },
  {
    group: 'pa-fwd-handset',
    tail: 'N406SB',
    ata: '23',
    title: 'PA inoperative from forward handset',
    squawks: [
      {
        daysAgo: 25, station: 'SEA', status: 'closed',
        summary: 'PA INOP FROM FWD FA HANDSET',
        description: 'PA inop from fwd FA handset, aft handset ok.',
        correctiveAction: 'Reseated handset connector. Ops check good.',
      },
      {
        daysAgo: 16, station: 'SLC', status: 'closed',
        summary: 'Passenger address inoperative from forward attendant handset',
        description: 'Passenger address inoperative from forward attendant handset.',
        correctiveAction: 'Replaced fwd attendant handset.',
      },
      {
        daysAgo: 9, station: 'SEA', status: 'closed',
        summary: 'PA not working from front FA station',
        description: 'PA announcements not working from front flight attendant station.',
        correctiveAction: 'Replaced PA amplifier.',
      },
      {
        daysAgo: 1, station: 'SLC', status: 'deferred',
        summary: 'Fwd PA handset intermittent',
        description: 'Forward PA handset intermittent, cuts out mid announcement.',
        deferral: { category: 'C' },
      },
    ],
  },
  {
    group: 'r-windshield-heat',
    tail: 'N408SB',
    ata: '30',
    title: 'Right windshield heat inoperative',
    squawks: [
      {
        daysAgo: 27, station: 'BOI', status: 'closed',
        summary: 'R WINDSHIELD HEAT INOP',
        description: 'R windshield heat inop, light on.',
        correctiveAction: 'Reset windshield heat circuit breaker. Ops check good.',
      },
      {
        daysAgo: 18, station: 'DEN', status: 'closed',
        summary: 'Right windshield heat fail light',
        description: 'Right windshield heat fail light on in climb.',
        correctiveAction: 'Reset R windshield heat circuit breaker. Ops check good.',
      },
      {
        daysAgo: 10, station: 'BOI', status: 'deferred',
        summary: 'R WSHLD HT FAIL',
        description: 'R WSHLD HT FAIL light, no heat on R windshield.',
        deferral: { category: 'C' },
      },
    ],
  },
];

/** Records that look related but must not be flagged as repeats. */
const DECOYS: Array<Omit<SampleSquawk, 'key'>> = [
  {
    decoy: 'same-tail-different-fault',
    tail: 'N403SB', ata: '29', station: 'SLC', daysAgo: 12, status: 'closed',
    summary: 'Hydraulic fluid seep at right main gear brake line',
    description: 'Hydraulic fluid seep at right main gear brake line fitting, within limits.',
    correctiveAction: 'Tightened B-nut, cleaned area. Leak check good.',
  },
  {
    decoy: 'same-tail-different-fault',
    tail: 'N407SB', ata: '21', station: 'PDX', daysAgo: 10, status: 'closed',
    summary: 'Aft cabin too warm, zone temp selector unresponsive',
    description: 'Aft cabin zone too warm. Zone temp selector unresponsive in auto.',
    correctiveAction: 'Replaced aft zone temperature selector.',
  },
  {
    decoy: 'same-tail-different-fault',
    tail: 'N405SB', ata: '32', station: 'DEN', daysAgo: 15, status: 'closed',
    summary: 'Nose wheel steering jerky on taxi',
    description: 'Nose wheel steering jerky at low speed on taxi.',
    correctiveAction: 'Lubricated steering collar. Taxi check good.',
  },
  {
    decoy: 'outside-window',
    tail: 'N404SB', ata: '31', station: 'PHX', daysAgo: 58, status: 'closed',
    summary: 'FDR FAIL LT ON OVHD',
    description: 'FDR FAIL light on overhead panel after engine start.',
    correctiveAction: 'Replaced flight data recorder. Ops check good.',
  },
  {
    decoy: 'outside-window',
    tail: 'N404SB', ata: '31', station: 'LAS', daysAgo: 12, status: 'closed',
    summary: 'Flight data recorder fail light illuminated',
    description: 'Flight data recorder fail light illuminated on overhead after engine start.',
    correctiveAction: 'Reseated FDR connector. Ops check good.',
  },
  {
    decoy: 'different-tail',
    tail: 'N410SB', ata: '29', station: 'DEN', daysAgo: 14, status: 'closed',
    summary: 'HYD PRESS LO L SYS',
    description: 'HYD PRESS LO L SYS caution on taxi in, momentary.',
    correctiveAction: 'Serviced L hydraulic reservoir. Ops check good.',
  },
];

/** One-off defects, each written once per aircraft at most. */
const ONE_OFFS: Array<[ata: string, summary: string, description: string, correctiveAction: string]> = [
  ['21', 'Cockpit too cold, temp control stuck in manual', 'Cockpit too cold, temperature control stuck full cold in manual.', 'Replaced cockpit temperature control valve actuator.'],
  ['21', 'Recirc fan noisy in aft cargo area', 'Recirculation fan noisy, loud whine from aft cargo area.', 'Replaced recirculation fan.'],
  ['22', 'Autopilot disconnects in turbulence', 'Autopilot disconnects in moderate turbulence, re-engaged normally.', 'Ran autopilot BITE, no faults stored. Ops check good.'],
  ['22', 'Autothrottle will not engage', 'Autothrottle will not engage on takeoff, manual thrust used.', 'Replaced autothrottle servo.'],
  ['23', 'VHF 1 static on all frequencies', 'VHF 1 static on all frequencies, VHF 2 normal.', 'Replaced VHF 1 antenna coax connector.'],
  ['23', 'Cockpit speaker volume knob loose', 'Captain side speaker volume knob loose and spinning freely.', 'Replaced volume knob.'],
  ['24', 'APU generator will not come online', 'APU generator will not come online, APU running normally.', 'Replaced APU generator control unit.'],
  ['24', 'Battery charger fault message', 'BAT CHARGER FAULT message after power up.', 'Reset battery charger, ops check good.'],
  ['25', 'Seat 14C recline inop', 'Seat 14C recline button broken, seat stuck upright.', 'Replaced recline actuator, seat placard removed.'],
  ['25', 'Galley oven 2 not heating', 'Fwd galley oven 2 not heating, no fault light.', 'Replaced oven 2 heating element.'],
  ['25', 'Overhead bin 22L latch broken', 'Overhead bin 22L latch broken, bin will not stay closed.', 'Replaced bin latch.'],
  ['25', 'Tray table 9A will not stow', 'Tray table 9A will not stow, hinge bent.', 'Replaced tray table.'],
  ['26', 'Cargo smoke detector test fail fwd', 'Fwd cargo smoke detector failed test on preflight.', 'Replaced fwd cargo smoke detector.'],
  ['26', 'Lav smoke detector chirping', 'Aft lavatory smoke detector chirping intermittently.', 'Replaced detector battery.'],
  ['27', 'Spoiler 4 slow to retract', 'Spoiler panel 4 slow to retract after landing.', 'Replaced spoiler 4 actuator.'],
  ['27', 'Rudder trim indicator stuck at zero', 'Rudder trim indicator stuck at zero while trim operates normally.', 'Replaced rudder trim position transmitter.'],
  ['27', 'Flap asymmetry message on approach', 'FLAP ASYM message on approach at flaps 15. Landed flaps 15.', 'Rigged flap position sensors, ops check good.'],
  ['28', 'Fuel quantity indication erratic center tank', 'Center tank fuel quantity indication erratic, jumping 500 lb.', 'Replaced center tank fuel probe connector.'],
  ['28', 'Fuel smell in cabin on refuel', 'Fuel odor in cabin during refueling.', 'Inspected vent system, found no leak. Odor dissipated.'],
  ['30', 'Pitot heat fail light FO side', 'FO pitot heat fail light on during preflight.', 'Replaced FO pitot probe heater relay.'],
  ['30', 'Wing anti-ice valve slow to open', 'Wing anti-ice valve slow to open, amber light 20 sec.', 'Replaced wing anti-ice valve.'],
  ['31', 'Clock on captain panel inop', 'Captain panel clock blank.', 'Replaced clock.'],
  ['31', 'Upper display unit flickering', 'Upper display unit flickering on power transfer.', 'Reseated display unit, ops check good.'],
  ['32', 'Tire 2 worn to limits', 'Main tire 2 worn to limits at walkaround.', 'Replaced #2 main wheel tire assembly.'],
  ['32', 'Gear door rub marks left main', 'Rub marks on left main gear door.', 'Adjusted gear door rigging.'],
  ['32', 'Autobrake disarms on touchdown', 'Autobrake disarms on touchdown at setting 2.', 'Replaced autobrake selector switch.'],
  ['33', 'Left landing light burnt out', 'Left landing light burnt out on walkaround.', 'Replaced left landing light lamp.'],
  ['33', 'Reading light 17F stays on', 'Passenger reading light 17F stays on, switch has no effect.', 'Replaced reading light switch.'],
  ['33', 'Logo light inop right side', 'Right logo light inop at night walkaround.', 'Replaced logo light lamp.'],
  ['34', 'Standby altimeter sticky', 'Standby altimeter sticking, needs tapping to move.', 'Replaced standby altimeter.'],
  ['34', 'TCAS fail message on ground', 'TCAS FAIL message on ground after engine start.', 'Reset TCAS computer, ops check good.'],
  ['34', 'Captain airspeed disagree in climb', 'IAS DISAGREE alert in climb, captain reads 10 kt low.', 'Drained pitot line, leak check good.'],
  ['35', 'Crew oxygen pressure low on preflight', 'Crew oxygen bottle pressure low on preflight, 1100 psi.', 'Serviced crew oxygen bottle.'],
  ['35', 'Pax oxygen mask door 24C loose', 'Passenger oxygen mask door 24C loose.', 'Re-latched door, secured.'],
  ['36', 'Duct leak message right wing', 'DUCT LEAK message right wing during climb.', 'Replaced clamp on right wing anti-ice duct.'],
  ['38', 'Lav water faucet drips aft', 'Aft lavatory faucet drips constantly.', 'Replaced faucet cartridge.'],
  ['38', 'Potable water quantity gauge inop', 'Potable water quantity gauge reads empty after servicing.', 'Replaced water quantity transmitter.'],
  ['38', 'Lav toilet will not flush fwd', 'Forward lavatory toilet will not flush.', 'Cleared vacuum line blockage.'],
  ['49', 'APU will not start on first attempt', 'APU start failed first attempt, started on second.', 'Replaced APU igniter plug.'],
  ['49', 'APU exhaust smoke on start', 'Light smoke from APU exhaust on start.', 'Inspected APU, oil level high. Drained to level.'],
  ['52', 'Aft entry door hard to close', 'Aft entry door hard to close, needs extra force.', 'Adjusted door latch rigging.'],
  ['52', 'Cargo door seal torn', 'Fwd cargo door seal torn at lower corner.', 'Replaced cargo door seal section.'],
  ['56', 'Cabin window 18A scratched', 'Cabin window 18A inner pane heavily scratched.', 'Replaced inner window pane.'],
  ['56', 'Captain side window chip', 'Small chip in captain sliding window outer ply.', 'Inspected, within limits. Monitoring.'],
  ['71', 'Cowl latch damaged engine 2', 'Engine 2 cowl latch damaged on inspection.', 'Replaced cowl latch.'],
  ['72', 'Engine 1 vibration indication high', 'Engine 1 N1 vibration indication 3.5 units in cruise.', 'Performed fan trim balance on engine 1.'],
  ['73', 'Engine 2 fuel flow fluctuating', 'Engine 2 fuel flow fluctuating 200 pph in cruise.', 'Replaced engine 2 fuel flow transmitter.'],
  ['74', 'Engine 1 ignition A fault', 'ENG 1 IGN A fault on start.', 'Replaced engine 1 ignition exciter A.'],
  ['75', 'Engine 2 bleed valve position message', 'ENG 2 START VALVE message on shutdown.', 'Replaced start valve position switch.'],
  ['77', 'EGT indication blank engine 2', 'Engine 2 EGT indication blank, other parameters normal.', 'Replaced EGT harness connector.'],
  ['78', 'Thrust reverser 1 unlocked message', 'REV 1 UNLOCKED message after landing for 5 sec.', 'Adjusted reverser lock switch.'],
  ['79', 'Oil quantity low engine 1', 'Engine 1 oil quantity low on preflight.', 'Serviced engine 1 oil, 2 quarts added.'],
  ['79', 'Oil pressure fluctuating engine 2', 'Engine 2 oil pressure fluctuating at idle.', 'Replaced oil pressure transmitter.'],
  ['80', 'Engine 1 slow to start', 'Engine 1 slow to light off, 45 sec to idle.', 'Replaced starter air valve.'],
];

/** Deterministic PRNG so the same fleet is generated every time. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ONE_OFFS_PER_TAIL = 12;

function buildFleet(): SampleSquawk[] {
  const rand = mulberry32(401);
  const out: SampleSquawk[] = [];

  for (const p of PLANTED_PATTERNS) {
    p.squawks.forEach((s, i) => {
      out.push({ ...s, key: `${p.group}-${i + 1}`, tail: p.tail, ata: p.ata, plantedGroup: p.group });
    });
  }
  DECOYS.forEach((d, i) => out.push({ ...d, key: `decoy-${i + 1}` }));

  // One-offs: on each tail, never two write-ups in the same ATA chapter
  // and never in a chapter already used by a planted pattern or decoy.
  // That keeps the planted patterns the only true repeats in the fleet.
  FLEET.forEach((tail, tailIndex) => {
    const usedAta = new Set(out.filter((s) => s.tail === tail).map((s) => s.ata));
    const pool = ONE_OFFS.map((_, i) => i);
    // shuffle (Fisher–Yates)
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let added = 0;
    for (const idx of pool) {
      if (added >= ONE_OFFS_PER_TAIL) break;
      const [ata, summary, description, correctiveAction] = ONE_OFFS[idx];
      if (usedAta.has(ata)) continue;
      usedAta.add(ata);
      const daysAgo = Math.floor(rand() * 60);
      const roll = rand();
      let status: SquawkStatus = 'closed';
      let deferral: SampleSquawk['deferral'];
      if (daysAgo <= 6 && roll < 0.35) {
        status = 'open';
      } else if (daysAgo <= 9 && roll < 0.7) {
        status = 'deferred';
        const r = rand();
        const category: DeferralCategory = r < 0.3 ? 'B' : r < 0.85 ? 'C' : 'D';
        deferral = { category };
      }
      out.push({
        key: `oneoff-${tail}-${idx + 1}`,
        tail,
        ata,
        station: STATIONS[(tailIndex + added * 3) % STATIONS.length],
        summary,
        description,
        daysAgo,
        status,
        correctiveAction: status === 'closed' ? correctiveAction : undefined,
        deferral,
      });
      added++;
    }
  });

  for (const s of out) {
    if (s.deferral && s.deferral.category !== 'A') {
      s.deferral = { ...s.deferral, dueInDays: MEL_DAYS[s.deferral.category] - s.daysAgo };
    }
  }
  return out.sort((a, b) => b.daysAgo - a.daysAgo || a.key.localeCompare(b.key));
}

/** The full sample fleet, oldest write-up first. */
export const SAMPLE_SQUAWKS: SampleSquawk[] = buildFleet();

/**
 * Write-up text the engine compares. The summary is the defect statement;
 * descriptions add circumstances ("cleared after 2 min", "on takeoff roll")
 * that blur matching, so they are shown to people but not scored.
 */
export function squawkText(s: Pick<SampleSquawk, 'summary'>): string {
  return s.summary;
}

/** ISO date `daysAgo` days before `now`, at a stable time of day per record. */
export function reportedAt(s: Pick<SampleSquawk, 'daysAgo' | 'key'>, now: Date): string {
  const d = new Date(now.getTime() - s.daysAgo * 24 * 60 * 60 * 1000);
  let h = 0;
  for (const ch of s.key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  d.setUTCHours(6 + (h % 14), h % 60, 0, 0);
  // never in the future for write-ups reported "today"
  if (d.getTime() > now.getTime()) d.setTime(now.getTime() - (1 + (h % 5)) * 60 * 60 * 1000);
  return d.toISOString();
}
