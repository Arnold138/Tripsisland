import { describe, expect, it } from 'vitest';
import { everyDays, findMissing, opensOn, toBook, type Act } from '../../supabase/functions/push/missing';
import { reminderNotice } from '../../supabase/functions/push/text';

const act = (day: string | null, title: string, tag: string | null = null, notes: string | null = null, more: Partial<Act> = {}): Act => ({ day, title, tag, notes, done: false, ...more });
const trip = { id: 't', title: 'Japon', start_date: '2027-02-22', end_date: '2027-03-04' };
const plans = [['2027-02-22', 'Vol'], ['2027-02-23', 'Tokyo'], ['2027-03-02', 'Osaka'], ['2027-03-03', 'Osaka']].map(([day, city]) => ({ day, city }));
const days = Array.from({ length: 11 }, (_, i) => new Date(Date.UTC(2027, 1, 22 + i)).toISOString().slice(0, 10)).map((d) => act(d, 'Balade'));
const flat = act('2027-02-23', 'Appartement', 'LOGEMENT', 'Réservé sur Airbnb. Départ le 1er mars.');
const inn = act('2027-03-01', 'Ryokan (nuit du 1er au 2)', 'RYOKAN', 'Réservé sur Booking.com.');
const texts = (acts: Act[], today = '2026-12-25') => findMissing(trip, acts, plans, today).map((m) => m.text);

describe('ce qui manque au voyage', () => {
  it('trouve les nuits sans logement, sans compter la nuit en avion ni le dernier jour', () => {
    expect(texts([...days, flat, inn])).toEqual(['Pas de logement du 2 au 4 mars (Osaka)']);
    expect(texts([...days, flat])).toEqual(['Pas de logement du 1er au 4 mars']);
  });
  it('sans date de départ, un logement dure jusqu’au suivant', () => {
    expect(texts([...days, act('2027-02-23', 'Appart', 'LOGEMENT'), act('2027-03-01', 'Hôtel', 'HÔTEL')])).toEqual([]);
  });
  it('signale ce qui est à réserver et les jours vides', () => {
    const hana = act('2027-03-02', 'Appart de Hana (nuits du 2 au 4)', 'LOGEMENT', 'À réserver : 158 €');
    expect(texts([...days.filter((d) => d.day !== '2027-02-26'), flat, inn, hana])).toEqual(['À réserver : Appart de Hana', 'Rien de prévu le 26 février']);
  });
  it('ignore ce qui est fait ou passé', () => {
    const all = [...days, act('2027-02-24', 'Sumo', null, 'Réserver sur place'), flat, inn, act('2027-03-02', 'Appart', 'LOGEMENT')];
    expect(texts(all)).toEqual(['À réserver : Sumo']);
    expect(texts(all, '2027-02-25')).toEqual([]);
  });
  it('attend l’ouverture des billets et prévient la veille', () => {
    const g = act('2027-02-25', 'Musée Ghibli', null, 'Billets : 10 janvier à 2h (heure de Paris)');
    const all = [...days, flat, inn, act('2027-03-02', 'Appart', 'LOGEMENT'), g];
    expect(opensOn(g)).toBe('2027-01-10');
    expect(texts(all)).toEqual([]);
    expect(texts(all, '2027-01-09')).toEqual(['Musée Ghibli : ouverture demain']);
    expect(texts(all, '2027-01-11')).toEqual(['À réserver : Musée Ghibli']);
    expect(opensOn(act('2027-02-25', 'x', null, 'Billets : 20 novembre'))).toBe('2026-11-20');
    expect(opensOn({ ...g, booking_opens_at: '2027-01-09T23:30:00Z' })).toBe('2027-01-10'); // déjà le 10 à Paris
  });
  it('suit le choix fait à la main avant les notes', () => {
    expect(toBook({ notes: 'À réserver', booking: 'booked' })).toBe(false);
    expect(toBook({ notes: null, booking: 'todo' })).toBe(true);
    expect(toBook({ notes: 'Pas encore réservé sur Airbnb' })).toBe(true);
  });
  it('rappelle plus souvent à l’approche du départ', () => {
    expect([everyDays('2027-02-22', '2026-12-25'), everyDays('2027-02-22', '2027-02-01'), everyDays('2027-02-22', '2027-02-20'), everyDays('2027-02-22', '2027-02-28')]).toEqual([7, 3, 1, 1]);
  });
  it('résume en trois points et ouvre le premier jour concerné', () => {
    const m = [1, 2, 3, 4].map((n) => ({ kind: 'booking' as const, day: `2027-02-2${n}`, text: `À réserver : ${n}` }));
    expect(reminderNotice(trip, m)).toMatchObject({ title: 'Japon : il manque 4 choses', body: 'À réserver : 1. À réserver : 2. À réserver : 3. Et 1 autre.', day: '2027-02-21', tab: 'days' });
    expect(reminderNotice(trip, [])).toBeNull();
  });
});
