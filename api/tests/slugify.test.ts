import { describe, expect, it } from 'vitest';
import { slugify } from '../src/lib/slugify';

describe('slugify', () => {
  it('converts titles to kebab-case slugs', () => {
    expect(slugify('Solo Leveling')).toBe('solo-leveling');
    expect(slugify('Attack on Titan')).toBe('attack-on-titan');
  });

  it('handles punctuation and collapses separators', () => {
    expect(slugify('Kono Subarashii Sekai ni Bakuen wo!')).toBe('kono-subarashii-sekai-ni-bakuen-wo');
    expect(slugify('Fate/Zero')).toBe('fate-zero');
    expect(slugify('UNDER THE DOG -- PROLOGUE')).toBe('under-the-dog-prologue');
  });

  it('strips diacritics from decomposed characters', () => {
    expect(slugify('Übel Blatt')).toBe('ubel-blatt');
    expect(slugify('Naoki Urasawa’s Monster')).toBe('naoki-urasawas-monster');
  });

  it('falls back when nothing slugifiable remains (e.g. CJK-only titles)', () => {
    expect(slugify('オーラ戦艦', 'anime-42')).toBe('anime-42');
    expect(slugify('？？？', 'anime-42')).toBe('anime-42');
  });

  it('caps the slug length at 80 characters', () => {
    const long = 'a'.repeat(200);
    expect(slugify(long).length).toBe(80);
  });

  it('trims leading and trailing hyphens', () => {
    expect(slugify('-.overlord..-')).toBe('overlord');
  });
});
