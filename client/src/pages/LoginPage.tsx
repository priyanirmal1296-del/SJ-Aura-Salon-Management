import { useState, type FormEvent } from 'react';
import { Sparkles, Lock, User as UserIcon, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { User } from '../types';

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#FDFBF7] via-[#FDF5F7] to-[#F8F1DE] p-4">
      <div className="animate-fade-up w-full max-w-md bg-white/95 backdrop-blur-md rounded-[2rem] border border-[#DFC78B]/80 shadow-2xl shadow-[#E5B2C3]/25 p-8 sm:p-10">
        {/* Salon Brand */}
        <div className="text-center mb-8">
          <div className="mx-auto w-16 h-16 rounded-3xl bg-gradient-to-br from-[#D1849E] via-[#C9A45C] to-[#B0883D] p-[2px] shadow-lg shadow-[#E5B2C3]/40 mb-4">
            <div className="w-full h-full rounded-[22px] bg-white flex items-center justify-center">
              <Sparkles className="w-7 h-7 text-[#B0883D]" />
            </div>
          </div>
          <h1 className="font-display text-4xl font-bold text-[#2C2225] tracking-wide">
            SJ Aura
          </h1>
          <p className="text-xs uppercase tracking-[0.2em] text-[#B0883D] font-semibold mt-1">
            Beauty, Elegance &amp; Care
          </p>
          <p className="text-xs text-[#6E5D62] mt-3">
            Sign in to access the Salon Daily Entry Register &amp; Billing System
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Username
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Password / PIN
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-10 pr-11 py-3 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C767D] hover:text-[#2C2225] p-1 cursor-pointer"
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-lg shadow-[#E5B2C3]/40 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer mt-2"
          >
            {loading ? 'Signing In...' : 'Enter Salon Register'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#EDE0BD]/70 text-center">
          <p className="text-[11px] text-[#6E5D62]">
            Default Owner Login: <span className="font-semibold text-[#2C2225]">admin</span> /{' '}
            <span className="font-semibold text-[#2C2225]">sjaura123</span>
          </p>
          <p className="text-[11px] text-[#8C767D] mt-0.5">
            You can change your password anytime inside Settings.
          </p>
        </div>
      </div>
    </div>
  );
}
