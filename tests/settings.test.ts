import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLANTUML_MAX_SVG_SIZE,
  normalizePlantUmlMaxSvgSize,
} from '../packages/workspace/src/services/settings';

describe('normalizePlantUmlMaxSvgSize', () => {
  it('defaults to 8192 for missing, negative, or non-finite values', () => {
    expect(DEFAULT_PLANTUML_MAX_SVG_SIZE).toBe(8192);
    expect(normalizePlantUmlMaxSvgSize(undefined)).toBe(8192);
    expect(normalizePlantUmlMaxSvgSize(null)).toBe(8192);
    expect(normalizePlantUmlMaxSvgSize(-1)).toBe(8192);
    expect(normalizePlantUmlMaxSvgSize(Number.NaN)).toBe(8192);
    expect(normalizePlantUmlMaxSvgSize('not-a-number')).toBe(8192);
  });

  it('accepts zero (disabled) and floors finite positive numbers/strings', () => {
    expect(normalizePlantUmlMaxSvgSize(0)).toBe(0);
    expect(normalizePlantUmlMaxSvgSize('0')).toBe(0);
    expect(normalizePlantUmlMaxSvgSize(4096.9)).toBe(4096);
    expect(normalizePlantUmlMaxSvgSize('2048')).toBe(2048);
  });
});
