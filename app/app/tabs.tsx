'use client';
import Link from 'next/link'; import { usePathname } from 'next/navigation';
export default function Tabs() {
  const p = usePathname() || '/';
  const t = [['/', 'Find'], ['/map', 'Map'], ['/bookings', 'Bookings'], ['/account', 'Account'], ['/dashboard', 'Venue']];
  return <nav className="tabs">{t.map(([h, l]) => <Link key={h} href={h} className={(h === '/' ? p === '/' || p.startsWith('/venue') : p.startsWith(h)) ? 'on' : ''}>{l}</Link>)}</nav>;
}
