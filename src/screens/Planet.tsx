import { useEffect, useRef } from 'react';
import { geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { GeoPermissibleObjects } from 'd3-geo';
import type { CitySpot } from '../lib/cities';
import { HOME } from '../lib/arc';
import { PLANE } from '../lib/plane';
import { between, clusters, projector, turn, vec, type LonLat, type View } from '../lib/sphere';

export type PlanetTrip = { id: string; name: string; lat: number; lon: number; color: string };
type Props = {
  trips: PlanetTrip[];
  spots: CitySpot[];
  /** Voyage de la carte affichée ; `null` : aucun. */
  focus: string | null;
  /** Prochain voyage : tant que sa carte est affichée, l'avion attend à la maison. */
  next: string | null;
  /** Haut des cartes, en pixels : le globe se place au-dessus. */
  floor: number;
  paused: boolean;
  onTrip: (id: string) => void;
  onSpot: (s: CitySpot) => void;
};
type Light = { v: [number, number, number]; pop: number; m: number };
type Flight = { from: LonLat; /** `null` : tour du monde */ to: LonLat | null; /** Décollage, après la mise des gaz */ t0: number; dur: number };
type Shot = { url: string; spot: CitySpot };
type Pin = { el: HTMLButtonElement; at: LonLat; trip: string; spot: CitySpot | null; own: Shot[]; list: Shot[]; i: number; now: CitySpot | null; label: HTMLElement; color: string };

const home: LonLat = [HOME.lon, HOME.lat];
const REST = 1900; // durée d'une photo sur le globe
const GAS = 1100; // mise des gaz avant le décollage, en ms

/** Lumière d'une ville, dessinée une seule fois puis copiée. */
function glow(center: string, mid: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, center); q.addColorStop(0.22, mid); q.addColorStop(1, 'rgba(255,150,50,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return c;
}

function makePin(name: string, at: LonLat, trip: string, color: string, spot: CitySpot | null): Pin {
  const el = document.createElement('button'), label = document.createElement('b');
  el.type = 'button'; label.textContent = name;
  const own = spot ? spot.thumbs.map((t) => ({ url: t.url, spot })) : [];
  el.className = 'pin' + (own.length ? ' snap' : '');
  el.setAttribute('aria-label', spot ? `${name} : photos et tampons` : `Ouvrir ${name}`);
  if (own.length) {
    const box = document.createElement('span'); box.className = 'ph';
    for (const k of ['', 'next']) { const m = new Image(); m.alt = ''; m.decoding = 'async'; m.draggable = false; m.className = k; m.src = own[0].url; box.append(m); }
    el.append(box);
  }
  el.append(label);
  return { el, at, trip, spot, own, list: own, i: 0, now: spot, label, color };
}

/** Passe à la photo suivante : elle glisse, l'ancienne sort. */
function slide(p: Pin) {
  if (p.list.length < 2) return;
  const n = p.list[(p.i + 1) % p.list.length], [a, b] = Array.from(p.el.querySelectorAll('img'));
  const cur = a.className ? b : a, nx = cur === a ? b : a;
  nx.style.transition = 'none'; nx.className = 'next'; nx.src = n.url; void nx.offsetWidth; nx.style.transition = '';
  nx.className = ''; cur.className = 'gone';
  p.i = (p.i + 1) % p.list.length; p.now = n.spot; p.label.textContent = n.spot.city;
}

/** Globe de l'accueil : villes allumées, trajets, photos à leur place et avion. Dessiné sur le téléphone, donc visible sans réseau. */
export default function Planet(props: Props) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), layer = useRef<HTMLDivElement>(null), tap = useRef<HTMLButtonElement>(null);
  const latest = useRef(props); latest.current = props;
  const pins = useRef<Pin[]>([]);
  const flight = useRef<Flight | null>(null);
  const last = useRef<LonLat>(home); // là où l'avion est garé
  const goal = useRef({ zoom: 1, moved: true });
  const { trips, spots, focus } = props;

  /** Un appui sur l'avion : il met les gaz et part vers le voyage. Déjà arrivé, il rentre à la maison. */
  const fly = () => {
    if (flight.current) return;
    const t = latest.current.trips.find((x) => x.id === latest.current.focus), back = last.current !== home;
    flight.current = { from: last.current, to: back ? home : t ? [t.lon, t.lat] : null, t0: performance.now() + GAS, dur: back || t ? 3000 : 4200 };
    goal.current = { zoom: 1, moved: true };
  };

  // Autre carte : le globe y va, et l'avion est de nouveau garé à la maison.
  const target = trips.find((t) => t.id === focus);
  useEffect(() => { flight.current = null; last.current = home; goal.current = { zoom: 1, moved: true }; }, [focus, target?.lat, target?.lon]);

  useEffect(() => {
    const seen = new Set(spots.filter((s) => s.thumbs.length || s.stamps).map((s) => s.tripId));
    const list = [
      ...spots.filter((s) => s.thumbs.length || s.stamps).map((s) => makePin(s.city, [s.lon, s.lat], s.tripId, trips.find((t) => t.id === s.tripId)?.color ?? '#FF4A1C', s)),
      ...trips.filter((t) => !seen.has(t.id)).map((t) => makePin(t.name, [t.lon, t.lat], t.id, t.color, null))
    ];
    for (const p of list) p.el.onclick = () => (p.now ? latest.current.onSpot(p.now) : latest.current.onTrip(p.trip));
    pins.current = list;
    layer.current?.replaceChildren(...list.map((p) => p.el));
  }, [trips, spots]);

  useEffect(() => {
    const cv = canvas.current!, g = cv.getContext('2d');
    if (!g) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const core = glow('rgba(255,246,220,1)', 'rgba(255,205,120,.75)'), halo = glow('rgba(255,190,100,.5)', 'rgba(255,160,70,.2)');
    let W = 0, H = 0, land: GeoPermissibleObjects | null = null, fine: GeoPermissibleObjects | null = null, asked = false, lights: Light[] = [], lit = 0;
    let view: View | null = null, raf = 0, before = 0, slid = 0, touched = -1e9, spin = 0, ring: { at: LonLat; t: number } | null = null, alive = true, roof = 0, nose = 0;
    const jet = PLANE.map((p) => ({ fill: p.fill, path: new Path2D(p.d) }));
    const shape = (j: unknown) => { const t = j as Topology; return feature(t, t.objects.land) as GeoPermissibleObjects; };
    import('../assets/globe/land.json').then((m) => { if (alive) land = shape(m.default); }).catch(() => { /* globe sans continents */ });
    import('../assets/globe/lights.json').then((m) => {
      const a = m.default as number[];
      for (let i = 0; i < a.length; i += 3) lights.push({ v: vec([a[i], a[i + 1]]), pop: a[i + 2], m: Math.min(1, Math.sqrt(a[i + 2] / 12000)) });
    }).catch(() => { /* globe sans lumières */ });

    const size = () => {
      const r = box.current!.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
    };
    const place = () => {
      const safe = parseFloat(getComputedStyle(box.current!).getPropertyValue('padding-top')) || 0, top = safe + 60;
      roof = top;
      const floor = latest.current.floor || H * 0.58, r = Math.max(110, Math.min(W * 0.47, (floor - top) * 0.52));
      return { x: W / 2, y: top + (floor - top) * 0.5, r: r * goal.current.zoom };
    };

    const draw = (now: number, v: View) => {
      const { x, y, r } = v, P = projector(v), seen = (q: number[]) => q[2] > 0 || Math.hypot(q[0] - x, q[1] - y) > r;
      g.clearRect(0, 0, W, H);
      const a = g.createRadialGradient(x, y, r * 0.96, x, y, r * 1.32);
      a.addColorStop(0, 'rgba(120,165,180,.34)'); a.addColorStop(0.25, 'rgba(70,110,125,.13)'); a.addColorStop(1, 'rgba(70,110,125,0)');
      g.fillStyle = a; g.fillRect(0, 0, W, H);
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#0A1317'; g.fill();
      const ground = (goal.current.zoom > 1.7 && fine) || land;
      if (ground) {
        const p = geoOrthographic().scale(r).translate([x, y]).rotate([-v.lon, -v.lat]).clipAngle(90).clipExtent([[-10, -10], [W + 10, H + 10]]).precision(0.6);
        g.beginPath(); geoPath(p, g)(ground); g.fillStyle = '#1B2121'; g.fill(); g.lineWidth = 0.7; g.strokeStyle = '#344041'; g.stroke();
      }
      const s = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r);
      s.addColorStop(0, 'rgba(255,255,255,.03)'); s.addColorStop(0.7, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.5)');
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = s; g.fill();
      const e = g.createLinearGradient(x - r, y - r, x + r * 0.3, y + r * 0.3);
      e.addColorStop(0, 'rgba(190,225,235,.75)'); e.addColorStop(0.6, 'rgba(190,225,235,0)'); g.strokeStyle = e; g.lineWidth = 1.6; g.stroke();

      // Villes : les plus grandes s'allument d'abord, et scintillent.
      g.globalCompositeOperation = 'lighter';
      const z = Math.pow(r / 240, 0.55), n = Math.floor(lights.length * lit * lit);
      g.fillStyle = '#FFCB80';
      for (let i = 0; i < n; i++) {
        const c = lights[i], q = P(c.v);
        if (q[2] < 0.03 || q[0] < -30 || q[0] > W + 30 || q[1] < -30 || q[1] > H + 30) continue;
        const f = Math.min(1, q[2] * 2.6);
        if (c.pop > 400) { const h = (5 + c.m * 9) * z; g.globalAlpha = f * (0.3 + 0.35 * c.m); g.drawImage(halo, q[0] - h, q[1] - h, h * 2, h * 2); }
        const k = (0.8 + c.m * 2.7) * z;
        if (k < 1.05) { g.globalAlpha = f * 0.42; g.fillRect(q[0] - 0.5, q[1] - 0.5, 1, 1); continue; }
        g.globalAlpha = f * (0.42 + 0.58 * c.m) * (i < 140 && !calm ? 0.78 + 0.22 * Math.sin(now / 500 + i * 2.1) : 1);
        g.drawImage(core, q[0] - k, q[1] - k, k * 2, k * 2);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineCap = 'round';

      const F = flight.current, u = F ? Math.max(0, Math.min(1, (now - F.t0) / F.dur)) : 0, ease = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
      const way = (to: LonLat | null, from: LonLat, k: number): LonLat => (to ? between(from, to, k) : [home[0] + 360 * k, home[1] * Math.cos(k * 2 * Math.PI)]);
      const lift = (from: LonLat, to: LonLat | null) => (to ? Math.min(0.2, 0.02 + Math.hypot(turn(from[0], to[0]), to[1] - from[1]) / 700) : 0.12);
      const line = (from: LonLat, to: LonLat | null, upTo: number, from0 = 0) => {
        const h = lift(from, to); let pen = false; g.beginPath();
        for (let k = 0; k <= 70; k++) {
          const w = from0 + (upTo - from0) * (k / 70), q = P(vec(way(to, from, w)), 1 + h * Math.sin(Math.PI * w));
          if (!seen(q)) { pen = false; continue; }
          if (pen) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]);
          pen = true;
        }
        g.stroke();
      };
      // Trajets depuis la maison
      g.lineWidth = 2;
      for (const t of latest.current.trips) { g.strokeStyle = t.color; g.globalAlpha = t.id === latest.current.focus ? 0.9 : 0.35; line(home, [t.lon, t.lat], 1); }
      g.globalAlpha = 1;
      const dot = (q: number[], c: string, k: number) => { g.beginPath(); g.arc(q[0], q[1], k + 2.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(q[0], q[1], k, 0, 7); g.fillStyle = c; g.fill(); };
      const wait = !flight.current && waiting(), h = P(vec(home)); if (h[2] > 0.02 && !wait) dot(h, '#0E0E0E', 3);
      if (ring) {
        const k = (now - ring.t) / 1300, q = P(vec(ring.at));
        if (k >= 1) ring = null; else if (q[2] > 0) for (const o of [0, 0.25]) if (k > o) { g.beginPath(); g.arc(q[0], q[1], 8 + (k - o) * 90, 0, 7); g.strokeStyle = `rgba(255,214,150,${(1 - k) * 0.9})`; g.lineWidth = 2.5; g.stroke(); }
      }

      // Étiquettes et photos : une par endroit, les villes voisines partagent la même. Rien ne passe sur le titre.
      const at = pins.current.map((p) => { const q = P(vec(p.at)); return { p, x: q[0], y: q[1], z: q[2] }; });
      // L'avion garé à la maison reste toujours visible et touchable : une photo qui le couvrirait devient un point.
      const free = (o: { x: number; y: number }) => !(wait || (F && now < F.t0 && F.from === home)) || Math.abs(o.x - h[0]) > 84 || o.y < h[1] - 44 || o.y > h[1] + 210;
      const front = at.filter((o) => free(o) && o.z > 0.12 && o.x > -20 && o.x < W + 20 && o.y > roof + (o.p.own.length ? 112 : 34) && o.y < H).sort((m, o) => Number(o.p.trip === latest.current.focus) - Number(m.p.trip === latest.current.focus) || o.p.own.length - m.p.own.length);
      const groups = clusters(front, 62), heads = new Set(groups.map((c) => c[0].p));
      for (const o of at) { if (!heads.has(o.p)) o.p.el.style.visibility = 'hidden'; if (o.z > 0.05) dot([o.x, o.y], o.p.color, 5); }
      for (const [o, ...rest] of groups) {
        const p = o.p, list = p.own.length ? [...p.own, ...rest.flatMap((c) => c.p.own)] : p.own;
        if (list.length !== p.list.length) { p.list = list; p.i = Math.min(p.i, Math.max(0, list.length - 1)); }
        p.el.style.visibility = 'visible';
        p.el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) translate(-50%,-100%) scale(${Math.min(1, 0.55 + o.z * 0.6).toFixed(3)})`;
      }
      if (now - slid > REST && !calm) { slid = now; for (const p of heads) slide(p); }

      // Avion : garé, gaz, puis en vol.
      const btn = tap.current!, landed = !F && last.current !== home, dest = latest.current.trips.find((t) => t.id === latest.current.focus);
      let q: number[] | null = null;
      if (F && now >= F.t0) {
        const k = ease, alt = lift(F.from, F.to), pos = (w: number) => P(vec(way(F.to, F.from, w)), 1 + alt * Math.sin(Math.PI * w)), b = pos(Math.max(0, k - 0.015)), c = pos(Math.min(1, k + 0.015));
        q = pos(k); if (Math.hypot(c[0] - b[0], c[1] - b[1]) > 0.5) nose = Math.atan2(c[1] - b[1], c[0] - b[0]);
        for (let j = 0; j < 8; j++) { g.strokeStyle = `rgba(255,240,214,${0.12 + j * 0.1})`; g.lineWidth = 1 + j * 0.35; const m = Math.max(0, k - 0.32), d = (k - m) / 8; line(F.from, F.to, m + d * (j + 1), m + d * j); }
        if (seen(q)) plane(q, 1 + 0.5 * Math.sin(Math.PI * k), 1 - k, now);
        if (u >= 1) { flight.current = null; last.current = F.to && F.to !== home ? F.to : home; ring = { at: last.current, t: now }; }
      } else if (F || wait || landed) {
        const at = F ? F.from : last.current, to: LonLat = F ? F.to ?? [at[0] + 10, at[1]] : landed ? home : dest ? [dest.lon, dest.lat] : [at[0] + 10, at[1]];
        const n = P(vec(between(at, to, 0.03))); q = P(vec(at)); nose = Math.atan2(n[1] - q[1], n[0] - q[0]);
        const gas = F ? 1 - (F.t0 - now) / GAS : 0, shake = gas * 1.6;
        if (q[2] > 0.05) plane([q[0] + Math.sin(now / 9) * shake, q[1] + Math.cos(now / 7) * shake], 1, gas, now); else q = null;
      }
      const show = !!q && !F && q[1] > roof;
      btn.style.visibility = show ? 'visible' : 'hidden'; btn.classList.toggle('home-base', wait);
      if (q && show) { btn.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`; btn.setAttribute('aria-label', landed ? 'Faire rentrer l’avion' : dest ? `Faire décoller l’avion vers ${dest.name}` : 'Faire décoller l’avion'); }
    };
    /** L'avion n'attend à la maison que sur la carte du prochain voyage, ou sans voyage à montrer. */
    const waiting = () => { const p = latest.current; return last.current === home && (p.focus === p.next || !p.trips.some((t) => t.id === p.focus)); };
    /** `gas` : puissance des réacteurs, de 0 à 1. */
    const plane = (q: number[], grow: number, gas: number, now: number) => {
      g.save(); g.translate(q[0], q[1]); g.rotate(nose + Math.PI / 2); g.scale(0.72 * grow, 0.72 * grow);
      if (gas > 0) {
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, gas * 1.3);
        const f = 10 + gas * 26 + (calm ? 0 : Math.sin(now / 24) * 4);
        for (const x of [-12, 12]) { g.drawImage(core, x - 6, 2 - 6, 12, f + 6); g.drawImage(halo, x - 13, -8, 26, f + 22); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; g.shadowOffsetY = 6;
      jet.forEach((p, i) => { if (i === 3) g.shadowColor = 'transparent'; g.fillStyle = p.fill; g.fill(p.path); });
      if (!calm && now % 1400 < 160) { g.globalCompositeOperation = 'lighter'; g.drawImage(core, -9, -7, 18, 18); } // feu clignotant
      g.restore();
    };

    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      const p = latest.current;
      if (document.hidden || p.paused) { before = now; return; }
      const busy = !!flight.current || fingers.size > 0 || now - touched < 1500 || lit < 1 || goal.current.moved;
      if (now - before < (busy ? 16 : 45)) return; // au repos, moins d'images : la batterie tient mieux
      const dt = Math.min(120, now - before); before = now;
      const to = place();
      const t = p.trips.find((x) => x.id === p.focus), F = flight.current;
      if (!view) view = { lon: home[0], lat: 24, ...to, r: to.r * 0.8 };
      if (lights.length) { lit = calm ? 1 : Math.min(1, lit + dt / 2200); }
      const k = calm ? 1 : 1 - Math.exp(-dt / 260);
      view.x += (to.x - view.x) * k; view.y += (to.y - view.y) * k; view.r += (to.r - view.r) * k;
      if (calm && F) { flight.current = null; last.current = F.to ?? home; }
      if (!fingers.size && now - touched > (goal.current.zoom > 1.15 ? 15_000 : 3500)) {
        if (goal.current.zoom > 1.15 && !flight.current) goal.current.zoom = 1;
        const u = F ? Math.max(0, Math.min(1, (now - F.t0) / F.dur)) : 0, e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), sway = calm ? 0 : Math.sin(now / 7000) * 7;
        const at: LonLat = F ? (F.to ? between(F.from, F.to, e) : [home[0] + 360 * e, home[1] * Math.cos(e * 2 * Math.PI)]) : !t || waiting() ? home : [t.lon, t.lat];
        const aim: LonLat = [at[0] + (F ? 0 : sway), at[1] - (at === home ? 14 : 8)];
        const c = calm ? 1 : 1 - Math.exp(-dt / (F ? 260 : 500));
        view.lon += turn(view.lon, aim[0]) * c; view.lat += (aim[1] - view.lat) * c;
      } else if (!fingers.size) { view.lon += spin; spin *= 0.94; }
      goal.current.moved = Math.abs(to.r - view.r) > 1;
      draw(now, view);
    };

    // Un doigt tourne le globe, deux doigts l'agrandissent.
    const fingers = new Map<number, [number, number]>();
    const apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const down = (e: PointerEvent) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); spin = 0; try { cv.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ } };
    const move = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId); if (!f || !view) return;
      touched = performance.now();
      if (fingers.size === 2) {
        const was = apart(); fingers.set(e.pointerId, [e.clientX, e.clientY]);
        goal.current.zoom = Math.max(1, Math.min(7, goal.current.zoom * (apart() / Math.max(1, was)))); goal.current.moved = true;
        if (goal.current.zoom > 1.7 && !asked) { asked = true; import('../assets/globe/land-fine.json').then((m) => { if (alive) fine = shape(m.default); }).catch(() => { asked = false; }); }
        return;
      }
      const s = 57 / view.r; spin = -(e.clientX - f[0]) * s; view.lon += spin; view.lat = Math.max(-70, Math.min(78, view.lat + (e.clientY - f[1]) * s));
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    };
    const up = (e: PointerEvent) => { fingers.delete(e.pointerId); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    size(); const ro = new ResizeObserver(size); ro.observe(box.current!);
    raf = requestAnimationFrame(step);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
  }, []);

  return (
    <div ref={box} className="planet" role="region" aria-label={`Globe de vos voyages : ${trips.map((t) => t.name).join(', ') || 'aucun voyage placé'}`}>
      <canvas ref={canvas} />
      <button ref={tap} type="button" className="plane-btn" onClick={fly}><b>Décoller</b></button>
      <div ref={layer} className="pins" />
    </div>
  );
}
