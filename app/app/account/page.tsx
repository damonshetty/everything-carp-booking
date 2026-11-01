'use client';
import Link from 'next/link'; import { sb } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
export default function Account() { const u = useUser();
  return <><header className="h">Account</header><main>{u ? <><div className="card"><b data-testid="who">{u.email}</b><div className="muted">Fake test account</div></div>
    <div className="card">Payment cards: stored by Stripe later, never by us</div><div className="card">Privacy and data (test build)</div>
    <button className="btn sec" data-testid="signout" onClick={() => sb().auth.signOut()}>Sign out</button></> : <Link className="btn" href="/login?next=/account">Sign in</Link>}</main></>; }
