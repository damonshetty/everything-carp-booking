'use client';
import Link from 'next/link'; import { usePathname } from 'next/navigation'; import { useEffect, useRef } from 'react';
// Venue mode (dashboard, setup): angler tabs are hidden so venue owners only see their own tools.
export default function Tabs() {
  const p = usePathname() || '/'; const venue = p.startsWith('/dashboard') || p.startsWith('/onboarding');
  const t = venue ? [['/dashboard', 'Diary'], ['/dashboard/import', 'Import'], ['/onboarding', 'Setup'], ['/account', 'Account']]
    : [['/', 'Find'], ['/map', 'Map'], ['/bookings', 'Bookings'], ['/account', 'Account'], ['/dashboard', 'Venue']];
  const ref = useRef<HTMLElement>(null);
  // Keep --nav-h equal to the real bottom-nav height (excluding the safe-area inset) so venue screens and angler search pad exactly that much.
  useEffect(() => { const el = ref.current; if (!el) return; const set = () => { const cs = getComputedStyle(el); document.documentElement.style.setProperty('--nav-h', (el.offsetHeight - parseFloat(cs.paddingBottom || '0')) + 'px'); };
    set(); const ro = new ResizeObserver(set); ro.observe(el); document.body.classList.toggle('venue-mode', venue); document.body.classList.toggle('search-mode', p === '/');
    return () => ro.disconnect(); }, [venue, p]);
  const on = (h: string) => h === '/' ? p === '/' || p.startsWith('/venue') : h === '/dashboard' && venue ? p === '/dashboard' : p.startsWith(h);
  return <nav ref={ref} className="tabs" data-testid={venue ? 'tabs-venue' : 'tabs-angler'}>{t.map(([h, l]) => <Link key={h} href={h} className={on(h) ? 'on' : ''}>{l}</Link>)}</nav>;
}
