import { useEffect, useState } from 'react';
import {
  api,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
} from './api/client';
import { AuthPage } from './components/AuthPage';
import { Dashboard } from './components/Dashboard';
import { User } from './types';

export function App() {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [checking, setChecking] = useState<boolean>(() => Boolean(getStoredToken()));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setChecking(false);
      return;
    }

    api
      .getProfile()
      .then((profile) => {
        setUser({
          id: profile.userId,
          name: profile.name,
          email: profile.email,
        });
      })
      .catch(() => {
        clearAuthSession();
        setUser(null);
      })
      .finally(() => {
        setChecking(false);
      });
  }, []);

  function handleLogout() {
    clearAuthSession();
    setUser(null);
  }

  if (checking) {
    return (
      <div className="auth-wrapper">
        <p className="muted">Memverifikasi sesi...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onLoginSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  return <Dashboard user={user} onLogout={handleLogout} />;
}

export default App;
