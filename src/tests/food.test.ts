import { describe, expect, it } from 'vitest';
import type { Activity, Idea, Swipe } from '../lib/supabase';
import { SPOTS, actOf, bites, wishes, type Here } from '../lib/food';
import { motifOf } from '../lib/stamps';
import { biteTitle } from '../lib/food';

const at = (lat: number, lon: number, accuracy = 30): Here => ({ lat, lon, accuracy });
const SHINJUKU = at(35.6896, 139.7006), SHIBUYA = at(35.658, 139.7016), DOTONBORI = at(34.6687, 135.5013), GION = at(35.0037, 135.7751), LYON = at(45.76, 4.84), YUMOTO = at(35.2333, 139.1036);
const day = (d: number, h: number, m = 0) => new Date(2027, 2, d, h, m); // mars 2027 : le 1er est un lundi
const first = (h: Here, now: Date, acts: { title: string; done: boolean }[] = []) => bites(h, acts, now)[0]?.spot.id;

describe('ici, on mange ça', () => {
  it('propose le plat du quartier', () => {
    expect(first(SHINJUKU, day(8, 12))).toBe('tsunahachi');
    expect(first(DOTONBORI, day(6, 12))).toBe('mizuno');
    expect(first(YUMOTO, day(1, 12))).toBe('hatsuhana');
    expect(bites(DOTONBORI, [], day(6, 12))[0].near).toBe(true);
  });
  it('sinon celui de la ville, et rien ailleurs', () => {
    const b = bites(SHIBUYA, [], day(8, 12))[0];
    expect([b.spot.city, b.near]).toEqual(['Tokyo', false]);
    expect(bites(LYON, [], day(8, 12))).toEqual([]);
  });
  it('position approximative : la ville seulement', () => expect(bites(at(34.6687, 135.5013, 4000), [], day(6, 12))[0].near).toBe(false));
  it('saute le jour de fermeture', () => {
    expect(bites(GION, [], day(3, 12)).map((b) => b.spot.id)).not.toContain('matsuba'); // mercredi
    expect(bites(GION, [], day(2, 12)).map((b) => b.spot.id)).not.toContain('izuu'); // mardi
  });
  it('trop tard pour arriver, trop tôt, ou bientôt ouvert', () => {
    const mizuno = (now: Date) => bites(DOTONBORI, [], now).find((b) => b.spot.id === 'mizuno');
    expect(mizuno(day(6, 21, 45))).toBeUndefined();
    expect(mizuno(day(6, 7))).toBeUndefined();
    expect(mizuno(day(6, 10, 15))?.opens).toBe(660);
    expect(mizuno(day(6, 12))?.opens).toBeNull();
  });
  it('entre deux services, annonce le suivant', () => {
    const r = bites(at(35.6727, 139.7659), [], day(8, 15, 45)).find((b) => b.spot.id === 'rengatei');
    expect(r?.opens).toBe(17.5 * 60);
  });
  it('un plat goûté laisse la place au suivant ; un plat prévu reste proposé', () => {
    expect(first(DOTONBORI, day(6, 12), [{ title: 'Okonomiyaki chez Mizuno', done: true }])).toBe('aizuya');
    expect(first(DOTONBORI, day(6, 12), [{ title: 'Dîner chez Mizuno', done: false }])).toBe('mizuno');
  });
  it('ne confond pas une maison avec un mot plus long', () => {
    const izuu = SPOTS.find((s) => s.id === 'izuu')!;
    expect(actOf(izuu, [{ title: 'Izuumi', done: true }])).toBeUndefined();
  });
  it('chaque adresse est complète, et « On l’a goûté » donne le tampon du bol', () => {
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(SPOTS.length);
    for (const s of SPOTS) {
      for (const [a, z] of s.hours) expect(a).toBeLessThan(z);
      expect(motifOf({ title: biteTitle(s), tag: 'RESTAURANT' }), s.id).toBe('bowl');
      expect(actOf(s, [{ title: biteTitle(s), done: true }]), s.id).toBeDefined();
    }
  });
});

describe('vos matchs tout près', () => {
  const act = (p: Partial<Activity>): Activity => ({
    id: p.title ?? 'x', trip_id: 't', day: null, time: null, title: 'Golden Gai', place_id: null, address: null, lat: 35.6938, lon: 139.7045, notes: null, tag: null, done: false,
    created_by: null, station: null, query: null, geo_tried: true, done_at: null, created_at: '', updated_at: null, ...p
  });
  const idea: Idea = { id: 'i', trip_id: 't', title: 'Golden Gai', city: 'Tokyo', why: null, tag: null, price: null, duration: null, query: null, matched: true, day: null, station: null };
  const yes = (user_id: string): Swipe => ({ idea_id: 'i', user_id, vote: 'yes' });
  const names = (p: Partial<Activity>, swipes = [yes('a'), yes('b')], here = SHINJUKU) => wishes(here, { acts: [act(p)], ideas: [idea], swipes, today: '2027-03-08' }).map((w) => w.act.title);
  it('ressort un match à pied d’ici', () => {
    expect(names({})).toEqual(['Golden Gai']);
    expect(names({ day: '2027-03-10' })).toEqual(['Golden Gai']);
  });
  it('se tait si c’est fait, loin, réservé, déjà prévu aujourd’hui ou voulu par un seul', () => {
    expect(names({ done: true })).toEqual([]);
    expect(names({}, undefined, SHIBUYA)).toEqual([]);
    expect(names({ booking: 'booked' })).toEqual([]);
    expect(names({ day: '2027-03-08' })).toEqual([]);
    expect(names({}, [yes('a')])).toEqual([]);
    expect(names({}, undefined, { ...SHINJUKU, accuracy: 4000 })).toEqual([]);
  });
});
