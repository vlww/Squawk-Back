import { SAMPLE_SQUAWKS, squawkText } from '../sample/fleet';

/**
 * Typical write-ups across many ATA chapters. Used only for IDF, so that
 * words like "light" or "fail" count less than "pitot" or "hydraulic"
 * even when a site has few squawks of its own.
 */
export const REFERENCE_CORPUS: string[] = [...new Set(SAMPLE_SQUAWKS.map(squawkText))];
