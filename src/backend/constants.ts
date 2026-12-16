export const PROJECT_KEY = 'TLOG';
export const FALLBACK_PROJECT_KEY = 'SQWK';
export const PROJECT_NAME = 'Tech Log';
/** Used if "Tech Log" is taken, e.g. by a project still in the trash. */
export const FALLBACK_PROJECT_NAME = 'Squawk Back Tech Log';

export const SQUAWK_TYPE = 'Squawk';
export const CHRONIC_TYPE = 'Chronic Defect';

export const LINK_TYPE = { name: 'Repeat Defect', outward: 'repeats', inward: 'is repeated by' };

export const SAMPLE_LABEL = 'squawk-back-sample';
export const CHRONIC_LABEL = 'chronic-defect';

/** Issue property keys. */
export const PROP_SAMPLE = 'squawk-back.sample';
export const PROP_REPEAT = 'squawk-back.repeat';

/** Forge custom field module keys (see manifest.yml). */
export const FIELD_KEYS = {
  tail: 'tail-number',
  ata: 'ata-chapter',
  station: 'station',
  deferralCategory: 'deferral-category',
  deferralDue: 'deferral-due-date',
  reported: 'reported-date',
  correctiveAction: 'corrective-action',
} as const;

export type FieldName = keyof typeof FIELD_KEYS;
export type FieldIds = Record<FieldName, string>;

/** Storage keys. */
export const KV = {
  setup: 'setup',
  config: 'config',
  job: 'job',
} as const;

export const DISCLAIMER =
  'Squawk Back is decision support for spotting repeat defects. It is not a certified maintenance record system; always follow your approved maintenance program.';

/** ATA 100 chapter titles, for display. */
export const ATA_TITLES: Record<string, string> = {
  '05': 'Time Limits / Maintenance Checks',
  '21': 'Air Conditioning',
  '22': 'Auto Flight',
  '23': 'Communications',
  '24': 'Electrical Power',
  '25': 'Equipment / Furnishings',
  '26': 'Fire Protection',
  '27': 'Flight Controls',
  '28': 'Fuel',
  '29': 'Hydraulic Power',
  '30': 'Ice and Rain Protection',
  '31': 'Indicating / Recording Systems',
  '32': 'Landing Gear',
  '33': 'Lights',
  '34': 'Navigation',
  '35': 'Oxygen',
  '36': 'Pneumatic',
  '38': 'Water / Waste',
  '45': 'Central Maintenance System',
  '46': 'Information Systems',
  '49': 'Airborne Auxiliary Power',
  '51': 'Standard Practices / Structures',
  '52': 'Doors',
  '53': 'Fuselage',
  '54': 'Nacelles / Pylons',
  '55': 'Stabilizers',
  '56': 'Windows',
  '57': 'Wings',
  '61': 'Propellers',
  '71': 'Power Plant',
  '72': 'Engine',
  '73': 'Engine Fuel and Control',
  '74': 'Ignition',
  '75': 'Air',
  '76': 'Engine Controls',
  '77': 'Engine Indicating',
  '78': 'Exhaust',
  '79': 'Oil',
  '80': 'Starting',
};
