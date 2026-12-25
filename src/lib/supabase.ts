import { createClient } from '@supabase/supabase-js';
import { watchedFetch } from './offline';

// Clé publiable : prévue pour le navigateur, les données sont protégées par RLS.
const url = 'https://hoegrbocscopeautmsvh.supabase.co';
const key = 'sb_publishable_E2GLnC_Icf0Df0asHix4VQ_MW8012W_';

export const FUNCTIONS_URL = `${url}/functions/v1`;

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: watchedFetch }
});

/** Compte connecté sur ce téléphone, lu sans réseau. Reste connu quand la session a expiré hors ligne. */
export function storedUserId(): string | null {
  try { return JSON.parse(localStorage.getItem(`sb-${new URL(url).hostname.split('.')[0]}-auth-token`) ?? 'null')?.user?.id ?? null; } catch { return null; }
}

export type Profile = { id: string; name: string | null; avatar_url: string | null; tastes: string[]; pace: 'calme' | 'eq' | 'intense' };
export type Island = { id: string; name: string; invite_code: string; created_by: string };
export type Trip = {
  id: string; island_id: string; title: string; country: string | null;
  start_date: string | null; end_date: string | null; status: 'upcoming' | 'past'; color: string;
  lat: number | null; lon: number | null; why?: string | null;
};
/** Ville du jour + explication du choix (bouton « i »). */
export type DayPlan = { trip_id: string; day: string; city: string | null; why: string | null };
export type Activity = {
  id: string; trip_id: string; day: string | null; time: string | null; title: string; place_id: string | null;
  address: string | null; lat: number | null; lon: number | null; notes: string | null; tag: string | null; done: boolean;
  created_by: string | null; station: string | null; query: string | null; geo_tried: boolean;
  done_at: string | null; created_at: string; updated_at: string | null; crowd?: unknown | null; why?: string | null;
  city?: string | null; source_url?: string | null;
  booking?: Booking | null; booking_opens_at?: string | null; booking_url?: string | null;
};
/** État choisi à la main ; vide = déduit des notes (voir lib/booking.ts). */
export type Booking = 'none' | 'todo' | 'booked';
/** Billet, QR code ou confirmation rangé dans une activité (fichier en stockage privé). */
export type Ticket = { id: string; trip_id: string; activity_id: string; path: string; name: string; mime: string; created_by: string | null; created_at: string };
/** Un lieu repéré par l'IA dans un post, vérifié (ou non) par Google. */
export type FoundPlace = { name: string; city: string; tag: string; summary: string; query: string; place: Place | null; state?: 'added' | 'skipped' };
export type Capture = {
  id: string; trip_id: string; user_id: string; source_url: string | null; summary: string | null; places: FoundPlace[];
  status: 'waiting' | 'analyzing' | 'pending' | 'failed' | 'done'; created_at: string;
};
export type Message = { id: string; trip_id: string; user_id: string; body: string; created_at: string };
export type Idea = {
  id: string; trip_id: string; title: string; city: string | null; why: string | null; tag: string | null;
  price: string | null; duration: string | null; query: string | null; matched: boolean; day: string | null; station: string | null;
};
export type Place = { id: string; name: string; address: string; lat: number | null; lon: number | null; status: string | null; type: string | null };
export type Swipe = { idea_id: string; user_id: string; vote: 'yes' | 'no'; created_at?: string };
export type Photo = { id: string; trip_id: string; path: string; lat: number | null; lon: number | null; taken_at: string | null; created_by: string | null };
