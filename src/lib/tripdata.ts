import { supabase, type Activity, type Capture, type DayPlan, type Idea, type Message, type Swipe, type Ticket, type Trip } from './supabase';
import type { Expense } from './expenses';
import { readSnapshot, writeSnapshot, type Snapshot } from './offline';
import { keepTickets } from './tickets';

/** Tout ce qu'il faut pour afficher un voyage sans réseau. */
export type TripCopy = { trip: Trip; acts: Activity[]; captures: Capture[]; plans: DayPlan[]; ideas: Idea[]; swipes: Swipe[]; messages: Message[]; /** Absent : jamais lu. */ expenses?: Expense[]; tickets?: Ticket[] };

/**
 * Vrai si les requêtes partiront avec la session. Sans elle, la base répond « rien » sans erreur (RLS) :
 * il ne faut pas prendre cette réponse pour un programme vide.
 */
export async function authed(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

export const readTrip = (userId: string, tripId: string) => readSnapshot<TripCopy>(userId, 'voyage:' + tripId);

/** Lit un voyage et en garde une copie sur le téléphone. `null` si la lecture échoue : la copie d'avant reste. */
export async function fetchTrip(userId: string, tripId: string): Promise<Snapshot<TripCopy> | null> {
  if (!(await authed())) return null;
  const [t, a, i, m, p, c, x, k] = await Promise.all([
    supabase.from('trips').select('*').eq('id', tripId).single(),
    supabase.from('activities').select('*').eq('trip_id', tripId),
    supabase.from('ideas').select('*').eq('trip_id', tripId).order('created_at'),
    supabase.from('messages').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }).limit(150),
    supabase.from('day_plans').select('trip_id,day,city,why').eq('trip_id', tripId),
    supabase.from('captures').select('*').eq('trip_id', tripId).in('status', ['waiting', 'pending']).order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').eq('trip_id', tripId),
    supabase.from('tickets').select('*').eq('trip_id', tripId).order('created_at')
  ]);
  if (!t.data) return null;
  // Une partie illisible garde sa dernière copie, au lieu de disparaître.
  const old = readTrip(userId, tripId)?.data;
  const ideas = (i.data as Idea[] | null) ?? old?.ideas ?? [];
  const s = ideas.length ? await supabase.from('swipes').select('idea_id,user_id,vote,created_at').in('idea_id', ideas.map((x) => x.id)) : { data: [] };
  const data: TripCopy = {
    trip: t.data as Trip,
    acts: (a.data as Activity[] | null) ?? old?.acts ?? [],
    captures: (c.data as Capture[] | null) ?? old?.captures ?? [],
    plans: (p.data as DayPlan[] | null) ?? old?.plans ?? [],
    ideas,
    swipes: (s.data as Swipe[] | null) ?? old?.swipes ?? [],
    messages: (m.data as Message[] | null)?.reverse() ?? old?.messages ?? [],
    expenses: (x.data as Expense[] | null) ?? old?.expenses,
    tickets: (k.data as Ticket[] | null) ?? old?.tickets ?? []
  };
  if (k.data) void keepTickets(tripId, k.data as Ticket[]); // en arrière-plan
  return { at: writeSnapshot(userId, 'voyage:' + tripId, data), data };
}
