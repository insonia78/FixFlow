import React, { useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, Wrench } from 'lucide-react';
import { api } from './api.js';
import { Brand, Field } from './ui.jsx';
import { validateNewPassword } from './password.js';

export default function Auth({ onSession }) {
  const [mode, setMode] = useState('login');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setNotice('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password') || '');
    try {
      if (mode === 'signup') validateNewPassword(password, String(form.get('confirm_password') || ''));
      if (mode === 'reset') {
        await api.reset(email);
        setNotice('If this account exists, a reset link has been sent.');
      } else {
        const result = mode === 'signup' ? await api.signUp(email, password) : await api.signIn(email, password);
        if (result.user) onSession(result);
        else setNotice('Check your email to confirm your account, then sign in.');
      }
    } catch (error) {
      setNotice(error?.message || String(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-brand">
        <Brand />
        <div>
          <div className="auth-kicker">MAINTENANCE, MADE SIMPLE</div>
          <h1>
            Keep everything
            <br />
            moving.
          </h1>
          <p>One place for your equipment, your team, and all the work that keeps you going.</p>
          <div className="auth-illustration">
            <Wrench size={52} />
            <Activity size={80} />
            <CheckCircle2 size={54} />
          </div>
        </div>
        <small>Built for the people who keep things running.</small>
      </div>
      <div className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <div className="eyebrow">WELCOME TO FIXFLOW</div>
          <h2>
            {mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password'}
          </h2>
          <p>
            {mode === 'reset'
              ? 'We’ll send you a link to reset your password.'
              : 'Your maintenance workspace is just a few clicks away.'}
          </p>
          <Field label="Email address" name="email" type="email" placeholder="you@company.com" required />
          {mode !== 'reset' && (
            <Field label="Password" name="password" type="password" placeholder="At least 8 characters" required />
          )}
          {mode === 'signup' && (
            <Field
              label="Confirm password"
              name="confirm_password"
              type="password"
              placeholder="Re-enter your password"
              required
            />
          )}
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          <button className="button primary wide" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Send reset link'}{' '}
            <ArrowRight size={17} />
          </button>
          <div className="auth-links">
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setNotice('');
                }}
              >
                Forgot password?
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signup' ? 'login' : 'signup');
                setNotice('');
              }}
            >
              {mode === 'signup' ? 'Already have an account? Sign in' : 'New to FixFlow? Create an account'}
            </button>
            {mode === 'reset' && (
              <button type="button" onClick={() => setMode('login')}>
                Back to sign in
              </button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
