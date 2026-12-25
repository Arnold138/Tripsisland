import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localDay } from '../lib/logic';
import { clearSnapshots, readSnapshot, writeSnapshot } from '../lib/offline';

beforeEach(() => {
  // localStorage minimal : les clés sont des propriétés, comme dans un navigateur.
  const proto = {
    getItem(this: Record<string, string>, k: string) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; },
    setItem(this: Record<string, string>, k: string, v: string) { this[k] = v; },
    removeItem(this: Record<string, string>, k: string) { delete this[k]; }
  };
  vi.stubGlobal('localStorage', Object.create(proto));
});

describe('jour local', () => {
  it('suit l’heure du téléphone, pas UTC', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'Asia/Tokyo';
    try {
      const matin = new Date('2027-02-24T23:30:00Z'); // 25 février, 8 h 30 à Tokyo
      expect(matin.toISOString().slice(0, 10)).toBe('2027-02-24');
      expect(localDay(matin)).toBe('2027-02-25');
    } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  });
});

describe('copie hors ligne', () => {
  it('relit ce qui a été écrit, séparément pour chaque compte', () => {
    writeSnapshot('a', 'voyages', [1, 2]);
    expect(readSnapshot<number[]>('a', 'voyages')?.data).toEqual([1, 2]);
    expect(readSnapshot('b', 'voyages')).toBeNull();
  });
  it('ignore une copie abîmée', () => {
    localStorage.setItem('tripisland:copie:v1:a:ile', '{oups');
    expect(readSnapshot('a', 'ile')).toBeNull();
  });
  it('n’échoue pas quand le stockage est plein', () => {
    writeSnapshot('a', 'ile', 1);
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    expect(() => writeSnapshot('a', 'ile', 2)).not.toThrow();
    full.mockRestore();
    expect(readSnapshot('a', 'ile')?.data).toBe(1);
  });
  it('n’efface que ses propres clés', () => {
    localStorage.setItem('sb-session', 'x');
    writeSnapshot('a', 'voyage:1', 1);
    writeSnapshot('a', 'voyage:2', 1);
    clearSnapshots((k) => k === 'a:voyage:1');
    expect(readSnapshot('a', 'voyage:1')).not.toBeNull();
    expect(readSnapshot('a', 'voyage:2')).toBeNull();
    clearSnapshots();
    expect(readSnapshot('a', 'voyage:1')).toBeNull();
    expect(localStorage.getItem('sb-session')).toBe('x');
  });
});
