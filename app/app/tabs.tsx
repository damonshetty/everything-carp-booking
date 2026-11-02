'use client';
import Link from 'next/link'; import { usePathname } from 'next/navigation';
// Venue mode (dashboard, setup): angler tabs are hidden so venue owners only see their own tools.
export default function Tabs() {
  const p = usePathname() || '/'; const venue = p.startsWith('/dashboard') || p.startsWith('/onboarding');
  const t = venue ? [['/dashboard', 'Diary'], ['/dashboard/import', 'Import'], ['/onboarding', 'Setup'], ['/account', 'Account']]
    : [['/', 'Find'], ['/map', 'Map'], ['/bookings', 'Bookings'], ['/account', 'Account'], ['/dashboard', 'Venue']];
  const on = (h: string) => h === '/' ? p === '/' || p.startsWith('/venue') : h === '/dashboard' && venue ? p === '/dashboard' : p.startsWith(h);
  return <nav className="tabs" data-testid={venue ? 'tabs-venue' : 'tabs-angler'}>{t.map(([h, l]) => <Link key={h} href={h} className={on(h) ? 'on' : ''}>{l}</Link>)}</nav>;
}
