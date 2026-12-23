import React, { useState } from 'react';
import { 
  Lock, 
  Mail, 
  ArrowRight, 
  AlertCircle,
  Eye,
  EyeOff,
  WifiOff,
  Loader2
} from 'lucide-react';
import greetingLoginImg from '../assets/greeting-login.jpeg';
import goatLogo from '../assets/goat-logo.jpeg';

interface LoginViewProps {
  onLogin: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
}

export default function LoginView({ onLogin }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Detect offline connection status for offline banner
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    setErrorMessage(null);
    setIsLoading(true);

    try {
      const result = await onLogin(email.trim(), password);
      if (!result.success) {
        setErrorMessage(result.error || 'Login gagal. Coba lagi.');
      }
    } catch (err) {
      setErrorMessage('Terjadi kesalahan tidak terduga. Silakan coba lagi.');
      console.error('[LoginView] Unhandled error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4 antialiased font-sans relative overflow-hidden bg-background" 
      id="login-view"
    >
      {/* Split Card Container */}
      <div className="w-full max-w-[840px] bg-surface rounded-[32px] shadow-[0_20px_50px_rgba(15,23,42,0.08)] border border-border flex flex-col md:grid md:grid-cols-[1.15fr_0.85fr] relative overflow-hidden z-10 anim-zoom-in">
        
        {/* Left Side: Login Form */}
        <div className="p-8 md:p-12 flex flex-col justify-center">
          
          {/* Brand Logo & Header */}
          <div className="flex flex-col items-start mb-8 text-left">
            <div className="w-24 h-24 rounded-2xl bg-surface border border-border-brand-soft flex items-center justify-center mb-4 p-1 shadow-sm overflow-hidden">
              <img src={goatLogo} alt="Goat Barber Logo" className="w-full h-full object-contain" />
            </div>
            
            <h1 className="text-3xl font-extrabold text-ink tracking-tight leading-none">Goat Barber</h1>
            <p className="text-[10px] font-bold text-ink-muted uppercase tracking-widest mt-2">
              Barber &amp; Haircare Management System
            </p>
          </div>

          {/* Offline Banner */}
          {isOffline && (
            <div className="mb-6 bg-warning-soft border border-warning-border rounded-xl p-3 flex items-start gap-2.5">
              <WifiOff className="w-4 h-4 text-warning-ink flex-shrink-0 mt-0.5" />
              <div className="text-left">
                <p className="text-xs font-semibold text-warning-ink">Mode Offline Terdeteksi</p>
                <p className="text-[10px] text-warning-ink/90 leading-relaxed mt-0.5">
                  Login diverifikasi secara lokal menggunakan data yang tersimpan di perangkat ini.
                </p>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            
            {/* Email Input */}
            <div className="flex flex-col gap-1.5 text-left">
              <label className="text-[10px] font-bold text-ink-muted uppercase tracking-wider" htmlFor="login-email">
                Email Address
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted">
                  <Mail className="w-4 h-4" />
                </span>
                <input 
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setErrorMessage(null); }}
                  placeholder="username atau email"
                  disabled={isLoading}
                  className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl py-3 pl-10 pr-4 text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] focus:ring-2 focus:ring-[rgba(0,137,203,0.08)] transition-all disabled:opacity-60 disabled:cursor-not-allowed placeholder:text-ink-muted/50"
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="flex flex-col gap-1.5 text-left">
              <label className="text-[10px] font-bold text-ink-muted uppercase tracking-wider" htmlFor="login-password">
                Password
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted">
                  <Lock className="w-4 h-4" />
                </span>
                <input 
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrorMessage(null); }}
                  placeholder="••••••••••••"
                  disabled={isLoading}
                  className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl py-3 pl-10 pr-12 text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] focus:ring-2 focus:ring-[rgba(0,137,203,0.08)] transition-all disabled:opacity-60 disabled:cursor-not-allowed placeholder:text-ink-muted/50"
                />
                <button 
                  type="button" 
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[48px] min-h-[48px] flex items-center justify-center text-ink-muted hover:text-brand-text transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="bg-danger-soft border border-danger-border rounded-xl p-3.5 flex items-start gap-2.5 text-left">
                <AlertCircle className="text-danger-ink w-4 h-4 flex-shrink-0 mt-0.5" />
                <p className="text-danger-ink text-xs font-semibold leading-relaxed">{errorMessage}</p>
              </div>
            )}

            {/* Submit Button */}
            <button 
              id="login-submit-btn"
              type="submit"
              disabled={isLoading || !email || !password}
              className="w-full min-h-[48px] bg-[#0089CB] text-white font-bold text-xs h-12 rounded-xl hover:bg-[#006396] transition-all shadow-[0_4px_16px_rgba(15,23,42,0.10)] hover:shadow-[0_6px_22px_rgba(15,23,42,0.14)] flex justify-center items-center gap-2 mt-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none hover:-translate-y-0.5 active:translate-y-0 uppercase tracking-widest"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isOffline ? 'Memverifikasi Offline...' : 'Memverifikasi...'}
                </>
              ) : (
                <>
                  Masuk
                  <ArrowRight className="w-4.5 h-4.5" />
                </>
              )}
            </button>
          </form>

          {/* Security note */}
          <div className="flex items-center justify-center gap-1 mt-8 select-none text-ink-muted text-[9px] font-medium font-sans">
            <span>🔒 Dilindungi Supabase Auth + AES-GCM Offline Encryption</span>
          </div>
        </div>

        {/* Right Side: Greeting Illustration Area */}
        <div className="hidden md:block relative bg-[#0089CB]">
          <img 
            src={greetingLoginImg} 
            alt="Goat Barber — Look sharp, feel confident"
            className="w-full h-full object-cover object-center"
          />
          {/* Subtle overlay matching the card edges */}
          <div className="absolute inset-0 bg-gradient-to-l from-transparent to-[#0089CB]/10 pointer-events-none" />
        </div>

      </div>
    </div>
  );
}
