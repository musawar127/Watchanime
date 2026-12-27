import { describe, expect, it } from 'vitest';
import { mapAniListMedia, stripHtml } from '../src/services/anilist';

const RAW = {
  id: 1535,
  title: { romaji: 'Tomo to Momo no Monogatari', english: 'Tomo & Momo', native: 'トモとモモの物語' },
  description: 'A <b>fixture</b> description.<br />Second line &amp; more.',
  coverImage: { extraLarge: 'https://s4.anilist.co/file/cover-xl.jpg', large: 'https://s4.anilist.co/file/cover-l.jpg' },
  bannerImage: 'https://s4.anilist.co/file/banner.jpg',
  genres: ['Action', 'Sci-Fi'],
  seasonYear: 2026,
  startDate: { year: 2026 },
  status: 'RELEASING',
  format: 'TV',
  episodes: 12,
  averageScore: 82,
  popularity: 90_000,
};

describe('mapAniListMedia', () => {
  it('maps all fields into our model with a generated slug', () => {
    const anime = mapAniListMedia(RAW);
    expect(anime.anilistId).toBe(1535);
    expect(anime.slug).toBe('tomo-to-momo-no-monogatari');
    expect(anime.title).toBe('Tomo to Momo no Monogatari');
    expect(anime.altTitles.english).toBe('Tomo & Momo');
    expect(anime.altTitles.native).toBe('トモとモモの物語');
    expect(anime.description).not.toContain('<b>');
    expect(anime.description).toContain('Second line');
    expect(anime.description).toContain('&');
    expect(anime.poster).toBe('https://s4.anilist.co/file/cover-xl.jpg');
    expect(anime.banner).toBe('https://s4.anilist.co/file/banner.jpg');
    expect(anime.genres).toEqual(['Action', 'Sci-Fi']);
    expect(anime.releaseYear).toBe(2026);
    expect(anime.status).toBe('RELEASING');
    expect(anime.averageScore).toBe(82);
    expect(anime.episodesPlanned).toBe(12);
  });

  it('falls back to startDate.year when seasonYear is missing', () => {
    const anime = mapAniListMedia({ ...RAW, seasonYear: null });
    expect(anime.releaseYear).toBe(2026);
  });

  it('normalizes unknown statuses and handles null covers', () => {
    const anime = mapAniListMedia({
      ...RAW,
      status: 'SOMETHING_ELSE',
      coverImage: null,
      bannerImage: null,
      description: null,
      episodes: null,
      averageScore: null,
      popularity: null,
    });
    expect(['FINISHED', 'RELEASING', 'NOT_YET_RELEASED', 'CANCELLED', 'HIATUS']).toContain(anime.status);
    expect(anime.poster).toBe('');
    expect(anime.banner).toBe('');
    expect(anime.description).toBe('');
    expect(anime.episodesPlanned).toBeNull();
    expect(anime.averageScore).toBeNull();
  });

  it('falls back to the english title when romaji is missing', () => {
    const anime = mapAniListMedia({ ...RAW, title: { english: 'English Only Title' } });
    expect(anime.title).toBe('English Only Title');
    expect(anime.slug).toBe('english-only-title');
  });
});

describe('stripHtml', () => {
  it('converts br tags to newlines and strips other tags', () => {
    expect(stripHtml('Line1<br>Line2<br/>Line3')).toBe('Line1\nLine2\nLine3');
    expect(stripHtml('<i>italic</i> plain')).toBe('italic plain');
  });

  it('decodes common entities', () => {
    expect(stripHtml('&quot;quoted&quot;')).toBe('"quoted"');
    expect(stripHtml('a &amp; b')).toBe('a & b');
    expect(stripHtml('&#039;x&#039;')).toBe("'x'");
  });

  it('truncates very long descriptions', () => {
    expect(stripHtml('x'.repeat(3000)).length).toBeLessThanOrEqual(2000);
  });
});
