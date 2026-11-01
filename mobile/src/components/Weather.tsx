import { useEffect, useState } from 'react'; import { Text } from 'react-native'; import { Card, H2, Muted, s } from './ui';
/** Open-Meteo (free, no key). Hidden entirely if there are no coordinates or the fetch fails, so no placeholder is ever shown. */
const WIND = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export function Weather({ lat, lng }: { lat?: number | null; lng?: number | null }) {
  const [w, setW] = useState<any>(null);
  useEffect(() => { if (lat == null || lng == null) return; let off = false;
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,wind_speed_10m,wind_direction_10m,surface_pressure&hourly=surface_pressure&forecast_hours=6&wind_speed_unit=mph&timezone=Europe%2FLondon`)
      .then(r => r.ok ? r.json() : null).then(j => { if (!off && j?.current) setW(j); }).catch(() => {}); return () => { off = true; }; }, [lat, lng]);
  if (!w) return null; const c = w.current; const p = w.hourly?.surface_pressure || []; const trend = p.length > 1 ? (p[p.length - 1] - p[0] > 1 ? 'rising' : p[0] - p[p.length - 1] > 1 ? 'falling' : 'steady') : '';
  return <Card testID="weather"><H2>Weather now</H2><Text style={s.t}>{Math.round(c.temperature_2m)}°C · {WIND[Math.round(c.wind_direction_10m / 45) % 8]} wind {Math.round(c.wind_speed_10m)} mph · {Math.round(c.surface_pressure)} mb{trend ? `, ${trend}` : ''}</Text><Muted>From Open-Meteo.</Muted></Card>; }
