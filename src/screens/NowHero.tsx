import { useEffect, useMemo, useState } from 'react';
import type { Activity } from '../lib/supabase';
import { byTime, dirLink, estimateLeg, fmtMin } from '../lib/logic';
import { assumedMinutes, dayView, hhmm, isLogistics, minutesNow, minutesOf, settingOf, type Point } from '../lib/now';
import { firstWet, hourAt, isWet, useWeather, weatherLine, wetWord } from '../lib/weather';
import PlanB from './PlanB';
import type { TripData } from './Trip';

const at = (a: Activity) => (a.time ? a.time.slice(0, 5) + ' · ' : '');
const point = (a: Activity | null | undefined): Point | null => (a && a.lat != null && a.lon != null ? { lat: a.lat, lon: a.lon } : null);

/** Heure du téléphone, rafraîchie toutes les 30 s et au retour dans l'app. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

/** Pendant le voyage : ce qu'on fait là, ce qui suit, la météo, et le « Plan B ». */
export default function NowHero({ d, today }: { d: TripData; today: string }) {
  const { acts, days, plans, trip, ctx } = d;
  const now = useNow();
  const [open, setOpen] = useState(false);
  const min = minutesNow(now);
  const dayActs = useMemo(() => byTime(acts.filter((a) => a.day === today)), [acts, today]);
  const { current, next, free } = dayView(dayActs, min);

  // Où vous êtes, au mieux : étape en cours, sinon la dernière passée, sinon la dernière d'un jour d'avant.
  const here = useMemo(() => {
    const passed = dayActs.filter((a) => point(a) && (a.done || (a.time && minutesOf(a.time) <= min)));
    const before = acts.filter((a) => point(a) && a.day && a.day < today).sort((a, b) => (a.day! + (a.time ?? '')).localeCompare(b.day! + (b.time ?? '')));
    return point(current) ?? point(passed.pop()) ?? point(before.pop());
  }, [acts, dayActs, current, min, today]);
  const spot = point(current) ?? point(next) ?? here ?? point(dayActs.find((a) => point(a))) ?? (acts.some((a) => point(a)) || trip.lat == null || trip.lon == null ? null : { lat: trip.lat, lon: trip.lon });
  const weather = useWeather(ctx.me.id, spot);
  const line = weather && weatherLine(weather.hours, now.getTime());
  const old = weather && now.getTime() - Date.parse(weather.at) > 3 * 3600_000;

  // Pluie pendant l'étape en cours ou la prochaine, si elle n'est pas à l'abri.
  const focus = current ?? next;
  const wet = (() => {
    if (!weather || !focus?.time || isLogistics(focus) || settingOf(focus) === 'indoor') return null;
    const start = new Date(now); start.setHours(0, minutesOf(focus.time), 0, 0);
    const end = start.getTime() + Math.min(assumedMinutes(focus), focus === current && next ? minutesOf(next.time!) - minutesOf(focus.time) : Infinity) * 60_000;
    return firstWet(weather.hours, Math.max(now.getTime(), start.getTime()), end);
  })();
  const currentHour = weather && hourAt(weather.hours, now.getTime());
  const raining = !!currentHour && isWet(currentHour);

  const to = point(next);
  const leg = here && to ? estimateLeg(here, to) : null;
  const wait = next ? minutesOf(next.time!) - min : 0;
  const leave = next && leg ? Math.floor((minutesOf(next.time!) - leg.minutes) / 5) * 5 : null; // estimation : arrondie aux 5 minutes d'avant
  const tomorrow = days[days.indexOf(today) + 1];
  const first = tomorrow ? byTime(acts.filter((a) => a.day === tomorrow))[0] : null;
  const title = current ? 'En ce moment' : next ? 'Prochaine étape' : free.length ? 'Temps libre' : dayActs.length ? 'Journée terminée' : 'Journée libre';

  const city = plans[today]?.city;
  const places = useMemo(() => (city ? [city] : dayActs.flatMap((a) => [a.city, a.address]).filter((x): x is string => !!x)), [city, dayActs]);

  return (
    <>
      <div className="hero">
        <p className="mono hero-k"><span>Aujourd’hui · Jour {days.indexOf(today) + 1}</span><span>{hhmm(min)}</span></p>
        <p className="big" style={{ fontSize: 40 }}>{title}</p>
        {focus && <p className="hero-main">{at(focus)}{focus.title}</p>}
        {!focus && free[0] && <p className="hero-main">{free[0].title}</p>}
        {current && next && <p className="hero-sub">Ensuite, {at(next)}{next.title}</p>}
        {next && (
          <p className="hero-sub">
            {leave == null ? `Dans ${fmtMin(wait)}`
              : leave <= min ? <><b>Partez maintenant</b>, ≈ {fmtMin(leg!.minutes)} de trajet</>
              : <>Partez vers <b>{hhmm(leave)}</b>, ≈ {fmtMin(leg!.minutes)} de trajet</>}
            {' '}<a href={dirLink(next, null, leg?.mode)} target="_blank" rel="noopener">Itinéraire ›</a>
          </p>
        )}
        {!focus && !free.length && first && <p className="hero-sub">Demain, {at(first)}{first.title}</p>}
        {line && <p className="hero-sub">{line}{old && ` · prévision de ${new Date(weather!.at).getHours()} h`} <a className="credit" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></p>}
        <button className="hero-btn" onClick={() => setOpen(true)}>Plan B</button>
      </div>
      {wet && (
        <button className="todo-bar" onClick={() => setOpen(true)}>
          <span className="todo-txt"><b>{wetWord(wet)}</b> {wet.at <= now.getTime() ? 'en ce moment' : `vers ${new Date(wet.at).getHours()} h`} pour « {focus!.title} »</span> <span>Plan B ›</span>
        </button>
      )}
      {open && <PlanB d={d} today={today} now={now} from={here ?? spot} places={places} rain={raining || !!wet} replacing={current ?? (next && wait <= 120 ? next : null)} onClose={() => setOpen(false)} />}
    </>
  );
}
