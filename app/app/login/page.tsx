'use client';
import { useState } from 'react'; import { useRouter, useSearchParams } from 'next/navigation'; import { Suspense } from 'react'; import { sb } from '@/lib/sb';
function Login() {
  const r = useRouter(); const next = useSearchParams().get('next') || '/'; const [msg, setMsg] = useState(''); const [email, setEmail] = useState('');
  async function test(who: string) {
    setMsg('Signing in…'); const res = await fetch('/api/test-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) });
    const j = await res.json(); if (!res.ok) return setMsg(j.error);
    await sb().auth.setSession(j); r.push(next);
  }
  async function magic() { const { error } = await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + next } }); setMsg(error ? error.message : 'Magic link sent (check your email).'); }
  return <><header className="h">Sign in</header><main>
    <div className="card"><b>Test users (fake @example.com accounts)</b>
      <button className="btn" data-testid="login-a" onClick={() => test('a')}>Angler A (angler-a@example.com)</button>
      <button className="btn" data-testid="login-b" onClick={() => test('b')}>Angler B (angler-b@example.com)</button>
      <button className="btn sec" data-testid="login-staff" onClick={() => test('staff')}>Venue staff (staff-test@example.com)</button>
      <button className="btn sec" data-testid="login-owner" onClick={() => test('owner')}>New venue owner (owner-new@example.com)</button>
      <button className="btn sec" data-testid="login-admin" onClick={() => test('admin')}>Admin (admin-test@example.com)</button></div>
    <div className="card"><b>Email magic link</b><div className="muted">Uses Supabase's built-in email, which has low limits on the free plan. Don't enter real addresses in this test build.</div>
      <input placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} /><button className="btn sec" onClick={magic} disabled={!email}>Send magic link</button></div>
    {msg && <div className="muted" data-testid="login-msg">{msg}</div>}</main></>;
}
export default function P() { return <Suspense><Login /></Suspense>; }
