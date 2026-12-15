'use client';

import { useState } from 'react';

export default function LoginPage() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    const endpoint = mode === 'signin'
      ? '/api/auth/login'
      : '/api/auth/signup';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json();

    if (!response.ok) {
      setError(result.error || 'Authentication failed');
      setLoading(false);
      return;
    }

    window.location.href = '/studio';
  }

  return (
    <main className="min-h-screen bg-[#050505] text-white flex items-center justify-center px-5">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d0d10] p-6 shadow-2xl shadow-black/40">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#22d3ee] shadow-lg shadow-[#22d3ee]/20">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold">AdCanvas AI</h1>
          <p className="mt-2 text-sm text-white/50">Sign in to your creative studio</p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-lg bg-white/5 p-1">
          <button type="button" onClick={() => setMode('signin')} className={`rounded-md px-3 py-2 text-sm font-semibold transition ${mode === 'signin' ? 'bg-white text-black' : 'text-white/60 hover:text-white'}`}>
            Sign In
          </button>
          <button type="button" onClick={() => setMode('signup')} className={`rounded-md px-3 py-2 text-sm font-semibold transition ${mode === 'signup' ? 'bg-white text-black' : 'text-white/60 hover:text-white'}`}>
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-white/70">Email</span>
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="w-full rounded-lg border border-white/10 bg-black/30 px-3.5 py-3 text-sm outline-none transition placeholder:text-white/25 focus:border-[#22d3ee]/60" placeholder="you@example.com" />
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-white/70">Password</span>
            <input type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className="w-full rounded-lg border border-white/10 bg-black/30 px-3.5 py-3 text-sm outline-none transition placeholder:text-white/25 focus:border-[#22d3ee]/60" placeholder="Minimum 6 characters" />
          </label>

          {error && <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
          {message && <p className="rounded-lg border border-[#22d3ee]/20 bg-[#22d3ee]/10 px-3 py-2 text-sm text-[#67e8f9]">{message}</p>}

          <button type="submit" disabled={loading} className="w-full rounded-lg bg-[#22d3ee] px-4 py-3 text-sm font-bold text-black transition hover:bg-[#67e8f9] disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </main>
  );
}
