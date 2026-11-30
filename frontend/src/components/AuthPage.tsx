import { FormEvent, useState } from 'react';
import { api, ApiError, setAuthSession } from '../api/client';
import { User } from '../types';

interface AuthPageProps {
  onLoginSuccess: (user: User) => void;
}

export function AuthPage({ onLoginSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      if (mode === 'register') {
        await api.register({ name, email, password });
        setSuccess('Registrasi berhasil! Silakan login dengan akun baru Anda.');
        setMode('login');
        setPassword('');
      } else {
        const res = await api.login({ email, password });
        setAuthSession(res.accessToken, res.user);
        onLoginSuccess(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError(
            'Terlalu banyak percobaan login (HTTP 429 Too Many Requests). Tunggu 1 menit sebelum mencoba lagi.',
          );
        } else {
          setError(`${err.message} (HTTP ${err.status})`);
        }
      } else {
        setError('Gagal terhubung ke server backend.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-badge">JWT Auth + Security</div>
          <h1>TaskVault</h1>
          <p>Aplikasi Manajemen Tugas dengan NestJS, React & PostgreSQL</p>
        </div>

        <div className="tab-group">
          <button
            type="button"
            className={mode === 'login' ? 'tab active' : 'tab'}
            onClick={() => {
              setMode('login');
              setError(null);
              setSuccess(null);
            }}
          >
            Login
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'tab active' : 'tab'}
            onClick={() => {
              setMode('register');
              setError(null);
              setSuccess(null);
            }}
          >
            Register
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <form onSubmit={handleSubmit} className="form">
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="name">Nama Lengkap</label>
              <input
                id="name"
                type="text"
                placeholder="Contoh: Budi Santoso"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Minimal 6 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading
              ? 'Memproses...'
              : mode === 'login'
                ? 'Masuk'
                : 'Buat Akun'}
          </button>
        </form>
      </div>
    </div>
  );
}
