import React, { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('login');
  const [loginType, setLoginType] = useState('student');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryOtp, setRecoveryOtp] = useState('');
  const [form, setForm] = useState({ full_name: '', email: '', password: '', matric_number: '', level: '' });

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      setSession(next);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user || !supabase) { setProfile(null); return; }
    let active = true;
    supabase.from('fuoye_profiles').select('full_name,email,matric_number,faculty,department,level,role')
      .eq('id', session.user.id).single()
      .then(({ data, error }) => { if (active && !error) setProfile(data); });
    return () => { active = false; };
  }, [session]);

  const signInWithGoogle = async () => {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin }
      });
      if (error) throw error;
    } catch (error) {
      setMessage(error.message || 'Google sign-in could not be started. Please try again.');
      setBusy(false);
    }
  };

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const requestPasswordReset = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      setMode('reset-verify');
      setMessage('If an account exists for that email, a password-reset code has been sent. Check your inbox and spam folder.');
    } catch (error) {
      setMessage(error.message || 'We could not send the reset code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const verifyPasswordResetOtp = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: form.email.trim(),
        token: recoveryOtp.trim(),
        type: 'recovery'
      });
      if (error) throw error;
      if (!data.session) throw new Error('The code was accepted but no recovery session was returned. Please request a new code.');
      setSession(data.session);
      setRecoveryMode(true);
      setMessage('');
    } catch (error) {
      setMessage(error.message || 'That code is invalid or expired. Request a new code and try again.');
    } finally {
      setBusy(false);
    }
  };
  const saveNewPassword = async (e) => {
    e.preventDefault();
    if (form.password.length < 8) {
      setMessage('Your new password must contain at least 8 characters.');
      return;
    }
    if (form.password !== confirmPassword) {
      setMessage('The passwords do not match. Please check and try again.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ password: form.password });
      if (error) throw error;
      setRecoveryMode(false);
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setForm((current) => ({ ...current, password: '' }));
      setMessage('Your password has been updated successfully.');
    } catch (error) {
      setMessage(error.message || 'Password update failed. Please request a new reset link.');
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setMessage('');
    try {
      if (mode === 'signup') {
        if (form.password.length < 8) throw new Error('Your password must contain at least 8 characters.');
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: { data: { full_name: form.full_name.trim(), matric_number: form.matric_number.trim(), level: form.level } }
        });
        if (error) throw error;
        setMessage(data.session ? 'Account created. You can now enter the hub.' : 'Account created. Check your email to confirm your address, then sign in.');
        if (!data.session) setMode('login');
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password });
        if (error) throw error;
        const { data: account, error: profileError } = await supabase.from('fuoye_profiles')
          .select('role').eq('id', data.user.id).single();
        if (profileError) {
          await supabase.auth.signOut();
          throw new Error('We could not verify your account role. Please try again or contact the department administrator.');
        }
        const allowed = loginType === 'admin'
          ? account?.role === 'department_admin'
          : account?.role === 'student';
        if (!allowed) {
          await supabase.auth.signOut();
          throw new Error(loginType === 'admin'
            ? 'This account does not have department administrator access. Please use Student Login or contact the department.'
            : 'This is not a student account. Please use Admin Login or contact the department.');
        }
      }
    } catch (error) { setMessage(error.message || 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  };

  if (!supabase) return <div className="auth-screen"><div className="auth-card"><div className="logo">M<span>.</span></div><p className="auth-kicker">FUOYE MICRO HUB</p><h1>Almost ready.</h1><p>Supabase connection settings are missing from this Netlify site. Add the two Vite environment variables and redeploy to activate accounts.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div></div>;
  if (recoveryMode && session) return <div className="auth-screen"><form className="auth-card" onSubmit={saveNewPassword}>
    <div className="logo">M<span>.</span></div>
    <p className="auth-kicker">FUOYE MICRO HUB</p>
    <h1>Set a new password.</h1>
    <p className="auth-sub">Choose a new password with at least 8 characters.</p>
    <label>New password<div className="password-field"><input type={showNewPassword ? 'text' : 'password'} value={form.password} onChange={(e) => setForm((current) => ({ ...current, password: e.target.value }))} minLength={8} required autoComplete="new-password" placeholder="At least 8 characters" /><button className="password-toggle" type="button" onClick={() => setShowNewPassword((visible) => !visible)} aria-label={showNewPassword ? 'Hide new password' : 'Show new password'} aria-pressed={showNewPassword}>{showNewPassword ? 'Hide' : 'Show'}</button></div></label>
    <label>Confirm new password<div className="password-field"><input type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} required autoComplete="new-password" placeholder="Enter the same password again" /><button className="password-toggle" type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword}>{showConfirmPassword ? 'Hide' : 'Show'}</button></div></label>
    {message && <p className="auth-message" role="status">{message}</p>}
    <button className="auth-submit" disabled={busy}>{busy ? 'Updating…' : 'Update password →'}</button>
  </form></div>;

  if (session) return <><div className="account-strip"><span>Signed in{profile?.full_name ? `, ${profile.full_name}` : ''} · FUOYE Microbiology</span><button onClick={() => supabase.auth.signOut()}>Sign out</button></div>{React.cloneElement(children,{profile,session,onProfileUpdate:setProfile})}</>;

  if (mode === 'reset-verify') return <div className="auth-screen"><form className="auth-card" onSubmit={verifyPasswordResetOtp}>
    <div className="logo">M<span>.</span></div>
    <p className="auth-kicker">FUOYE MICRO HUB</p>
    <h1>Enter your reset code.</h1>
    <p className="auth-sub">Enter the one-time code sent to {form.email}. The code expires, so use the newest email.</p>
    <label>Verification code<input type="text" inputMode="numeric" autoComplete="one-time-code" value={recoveryOtp} onChange={(e) => setRecoveryOtp(e.target.value.replace(/\s/g, ''))} required maxLength={12} placeholder="Enter the code from your email" /></label>
    {message && <p className="auth-message" role="status">{message}</p>}
    <button className="auth-submit" disabled={busy}>{busy ? 'Verifying…' : 'Verify code →'}</button>
    <p className="auth-switch"><button type="button" onClick={() => { setMode('reset'); setRecoveryOtp(''); setMessage(''); }}>← Send a new code</button></p>
  </form></div>;
  if (mode === 'reset') return <div className="auth-screen"><form className="auth-card" onSubmit={requestPasswordReset}>
    <div className="logo">M<span>.</span></div>
    <p className="auth-kicker">FUOYE MICRO HUB</p>
    <h1>Reset your password.</h1>
    <p className="auth-sub">Enter the email address linked to your account. We'll send you a one-time password-reset code.</p>
    <label>Email address<input type="email" name="email" value={form.email} onChange={change} required autoComplete="email" placeholder="you@example.com" /></label>
    {message && <p className="auth-message" role="status">{message}</p>}
    <button className="auth-submit" disabled={busy}>{busy ? 'Sending…' : 'Send reset code →'}</button>
    <p className="auth-switch"><button type="button" onClick={() => { setMode('login'); setMessage(''); }}>← Back to sign in</button></p>
  </form></div>;

  return <div className="auth-screen"><form className="auth-card" onSubmit={submit}>
    <div className="logo">M<span>.</span></div><p className="auth-kicker">FEDERAL UNIVERSITY OYE-EKITI</p>
    {mode === 'login' && <div className="auth-login-types" role="group" aria-label="Choose account type">
      <button type="button" className={loginType === 'student' ? 'active' : ''} onClick={() => { setLoginType('student'); setMessage(''); }}>Student Login</button>
      <button type="button" className={loginType === 'admin' ? 'active' : ''} onClick={() => { setLoginType('admin'); setMessage(''); }}>Admin Login</button>
    </div>}
    <h1>{mode === 'login' ? (loginType === 'admin' ? 'Administrator access.' : 'Welcome back.') : 'Join your department.'}</h1>
    <p className="auth-sub">{mode === 'login' ? (loginType === 'admin' ? 'Sign in to manage the FUOYE Micro Hub.' : 'Sign in to continue to your student academic space.') : 'Create your student account to access the hub.'}</p>
    {mode === 'signup' && <>
      <label>Full name<input name="full_name" value={form.full_name} onChange={change} required placeholder="Your full name" /></label>
      <label>Matric number <span className="optional">(optional)</span><input name="matric_number" value={form.matric_number} onChange={change} placeholder="e.g. MCB/..." /></label>
      <label>Current level<select name="level" value={form.level} onChange={change}><option value="">Select level</option><option>100 Level</option><option>200 Level</option><option>300 Level</option><option>400 Level</option><option>500 Level</option><option>Postgraduate</option></select></label>
    </>}
    <label>Email address<input type="email" name="email" value={form.email} onChange={change} required placeholder="you@example.com" autoComplete="email" /></label>
    <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} name="password" value={form.password} onChange={change} required minLength={mode === 'signup' ? 8 : undefined} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? 'Hide' : 'Show'}</button></div></label>
    {mode === 'login' && <p className="auth-switch auth-forgot"><button type="button" onClick={() => { setMode('reset'); setMessage(''); }}>Forgot password?</button></p>}
    {mode === 'login' && loginType === 'student' && <>
      <div className="auth-divider"><span>OR</span></div>
      <button className="google-submit" type="button" onClick={signInWithGoogle} disabled={busy}>
        <span className="google-mark" aria-hidden="true">G</span>
        Continue with Google
      </button>
    </>}
    {message && <p className="auth-message" role="status">{message}</p>}
    <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? (loginType === 'admin' ? 'Sign in as administrator →' : 'Sign in as student →') : 'Create student account →'}</button>
    <p className="auth-switch">{mode === 'login' ? "New to the hub?" : 'Already have an account?'} <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); }}> {mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
    <small className="auth-foot">Lecturer and departmental-admin access is granted separately by an authorised administrator.</small>
  </form></div>;
}
