/**
 * Aviation write-up vocabulary.
 *
 * Squawks are written in a mix of ALL-CAPS shorthand and plain English.
 * Every token is mapped to a canonical term so "HYD PRESS LO" and
 * "hydraulic pressure low" share the same tokens.
 */

/** Abbreviation -> one or more expanded words. Keys are lowercase. */
export const ABBREVIATIONS: Record<string, string> = {
  // systems
  hyd: 'hydraulic',
  hydr: 'hydraulic',
  press: 'pressure',
  pres: 'pressure',
  psi: 'pressure',
  sys: 'system',
  eng: 'engine',
  apu: 'apu',
  elec: 'electrical',
  gen: 'generator',
  idg: 'generator',
  bat: 'battery',
  batt: 'battery',
  cb: 'circuit breaker',
  cbs: 'circuit breaker',
  xfr: 'transfer',
  xfer: 'transfer',
  vlv: 'valve',
  pmp: 'pump',
  qty: 'quantity',
  temp: 'temperature',
  tmp: 'temperature',
  wx: 'weather',
  wxr: 'weather radar',
  rad: 'radar',
  ant: 'antenna',
  xpdr: 'transponder',
  xpndr: 'transponder',
  comm: 'communication',
  com: 'communication',
  nav: 'navigation',
  ap: 'autopilot',
  at: 'autothrottle',
  fd: 'flight director',
  fmc: 'flight management computer',
  fms: 'flight management computer',
  cmptr: 'computer',
  comp: 'computer',
  xmtr: 'transmitter',
  rcvr: 'receiver',
  ind: 'indication',
  indic: 'indication',
  ldg: 'landing',
  lg: 'landing gear',
  gr: 'gear',
  mlg: 'main landing gear',
  nlg: 'nose landing gear',
  brk: 'brake',
  brks: 'brake',
  whl: 'wheel',
  tire: 'tire',
  tyre: 'tire',
  flt: 'flight',
  ctrl: 'control',
  ctl: 'control',
  sw: 'switch',
  wshld: 'windshield',
  wndshld: 'windshield',
  ws: 'windshield',
  ht: 'heat',
  htr: 'heater',
  ox: 'oxygen',
  oxy: 'oxygen',
  o2: 'oxygen',
  pax: 'passenger',
  pa: 'passenger address',
  lav: 'lavatory',
  galy: 'galley',
  fa: 'flight attendant',
  ckpt: 'cockpit',
  fltdk: 'cockpit',
  pack: 'pack',
  acm: 'air cycle machine',
  bld: 'bleed',
  bl: 'bleed',
  stab: 'stabilizer',
  trim: 'trim',
  spd: 'speed',

  // conditions
  lo: 'low',
  hi: 'high',
  inop: 'inoperative',
  'u/s': 'inoperative',
  us: 'inoperative',
  fail: 'fail',
  flr: 'fail',
  intmt: 'intermittent',
  intermit: 'intermittent',
  intmtly: 'intermittent',
  illum: 'illuminated',
  caut: 'caution',
  msg: 'message',
  lt: 'light',
  lts: 'light',
  ann: 'annunciator',
  annun: 'annunciator',
  def: 'deferred',
  defd: 'deferred',
  chk: 'check',
  ck: 'check',
  ops: 'operational',
  opchk: 'operational check',
  rplcd: 'replaced',
  repl: 'replaced',
  rr: 'replaced',

  // positions
  l: 'left',
  lh: 'left',
  r: 'right',
  rh: 'right',
  fwd: 'forward',
  ctr: 'center',
  ctrs: 'center',
  no: 'number',
  nr: 'number',
  'no.': 'number',
  ob: 'outboard',
  ib: 'inboard',
  clb: 'climb',
  dsc: 'descent',
  des: 'descent',
  crz: 'cruise',
  tko: 'takeoff',
  to: 'takeoff',
  lndg: 'landing',
  aft: 'aft',
};

/**
 * Synonym groups. After abbreviation expansion, each word in a group is
 * replaced by the group's canonical form so different phrasings converge.
 */
const SYNONYM_GROUPS: Array<[canonical: string, members: string[]]> = [
  ['alert', ['caution', 'warning', 'annunciator', 'light', 'message', 'msg', 'eicas', 'ecam', 'flag', 'alarm', 'master', 'lighting']],
  ['illuminated', ['illuminated', 'illuminate', 'lit', 'on', 'displayed', 'display', 'showing', 'shown', 'appeared']],
  ['inoperative', ['inoperative', 'inop', 'fail', 'failed', 'failure', 'fails', 'failing', 'dead', 'unserviceable', 'unusable', 'broken', 'working', 'work', 'works', 'blank']],
  ['fault', ['fault', 'faulted', 'faulty', 'malfunction', 'trip', 'tripped', 'trips', 'tripping', 'disconnect', 'disconnected', 'popped']],
  ['high', ['high', 'hot', 'elevated', 'overheat', 'over']],
  ['low', ['low', 'below', 'under']],
  ['intermittent', ['intermittent', 'intermittently', 'sporadic', 'occasionally', 'sometimes']],
  ['noise', ['noise', 'noisy', 'squeal', 'squealing', 'rattle', 'rattling', 'vibration', 'vibrating', 'buzz', 'buzzing', 'hum']],
  ['leak', ['leak', 'leaking', 'leaks', 'seep', 'seeping', 'weep', 'weeping', 'drip', 'dripping']],
  ['forward', ['forward', 'front', 'fore']],
  ['aft', ['aft', 'rear', 'back']],
  ['right', ['right', 'starboard']],
  ['left', ['left', 'port']],
  ['heat', ['heat', 'heater', 'heating', 'anti-ice', 'antiice']],
  ['landing', ['landing', 'touchdown', 'arrival']],
  ['passenger address', ['announcement']],
  ['flight attendant', ['attendant', 'stewardess', 'purser']],
  ['handset', ['handset', 'interphone', 'phone']],
];

export const SYNONYMS: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [canonical, members] of SYNONYM_GROUPS) {
    for (const m of members) map[m] = canonical;
  }
  return map;
})();

/** Words that carry no defect meaning in a write-up. */
export const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'in', 'at', 'by', 'for', 'from', 'with', 'without', 'into', 'onto',
  'is', 'was', 'were', 'be', 'been', 'being', 'are', 'has', 'had', 'have', 'it', 'its', 'this', 'that',
  'then', 'than', 'when', 'while', 'during', 'after', 'before', 'prior', 'upon', 'per', 'via', 'as', 'so',
  'not', 'did', 'does', 'do', 'again', 'also', 'still', 'only', 'just', 'once', 'twice', 'each', 'all',
  'crew', 'pilot', 'reports', 'reported', 'report', 'noted', 'observed', 'found', 'states', 'stated',
  'aircraft', 'acft', 'ac', 'a/c', 'itself', 'self', 'by', 'up', 'out', 'off', 'about',
  'number', 'phase', 'flight', 'leg', 'sector', 'seen', 'see', 'pls', 'please', 'came', 'went',
]);

/**
 * Canonical terms that describe a condition, position or flight phase
 * rather than the component at fault. They still count, but less, so
 * "pitot heat fail light" does not match "windshield heat fail light"
 * just because both failed and both have a light.
 */
export const GENERIC_TERMS = new Set([
  'alert', 'illuminated', 'inoperative', 'fault', 'high', 'low', 'intermittent', 'noise', 'leak',
  'left', 'right', 'forward', 'aft', 'center', 'inboard', 'outboard', 'upper', 'lower', 'side',
  'engine', 'system', 'unit', 'normal', 'good', 'ok', 'check', 'operational', 'reset', 'will', 'would',
  'cruise', 'climb', 'descent', 'takeoff', 'landing', 'taxi', 'ground', 'preflight', 'walkaround', 'start',
  'captain', 'fo', 'cockpit', 'cabin', 'panel', 'indication',
]);

/** Weight applied to generic terms relative to component terms. */
export const GENERIC_WEIGHT = 0.5;
