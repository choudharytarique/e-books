import { useState } from 'react';
import { Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import Logo from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function AdminLoginPage() {
  const { loginAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await loginAdmin(email, password);
      showToast('Admin portal unlocked.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-obsidian-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl glass-panel p-7 sm:p-8 space-y-6 shadow-2xl border-cyan-500/20">
        <div className="text-center space-y-2">
          <Logo showTagline />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-300 text-xs font-bold mt-2">
            <ShieldCheck className="w-3.5 h-3.5" /> Secure Admin Console
          </div>
          <h1 className="font-display font-bold text-2xl pt-1">Administrator Sign In</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Admin Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@bookora.in"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-obsidian-900 border border-white/10 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-obsidian-900 border border-white/10 text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl font-display font-bold bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 shadow-neon-cyan inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Authenticating...' : 'Access Admin Dashboard'}</span>
          </button>
        </form>

        <div className="text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-cyan-400">
            ← Return to Customer Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
