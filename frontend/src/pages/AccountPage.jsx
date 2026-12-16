import { useEffect, useState } from 'react';
import {
  BookMarked,
  CreditCard,
  Heart,
  KeyRound,
  LogOut,
  Receipt,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatInr } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

export default function AccountPage() {
  const { user, loadingUser, setUser, logoutCustomer } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState('profile');
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [profileForm, setProfileForm] = useState({ name: '', phone: '', bio: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        phone: user.phone || '',
        bio: user.bio || '',
      });
    }
  }, [user]);

  useEffect(() => {
    if (user && tab === 'orders') {
      setLoadingOrders(true);
      api
        .get('/api/orders/my')
        .then((res) => setOrders(res.data.orders || []))
        .catch(() => {})
        .finally(() => setLoadingOrders(false));
    }
  }, [user, tab]);

  if (!loadingUser && !user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-600 text-slate-950 flex items-center justify-center mx-auto shadow-neon-cyan">
          <User className="w-8 h-8" />
        </div>
        <h1 className="font-display font-bold text-2xl">E-BOOKS Account</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in or create an account to purchase eBooks, track reading progress, and view Razorpay payment receipts.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/login"
            className="px-6 py-3 rounded-2xl font-display font-bold bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950"
          >
            Sign In
          </Link>
          <Link to="/register" className="px-6 py-3 rounded-2xl font-semibold glass-panel">
            Create Account
          </Link>
        </div>
        <div className="pt-4">
          <Link to="/admin/login" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-400">
            <ShieldCheck className="w-4 h-4" /> Admin Portal Login
          </Link>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.put('/api/auth/profile', {
        ...profileForm,
        theme_preference: theme,
      });
      setUser(res.data.user);
      showToast('Profile saved.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await api.put('/api/auth/password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      showToast('Password updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="page-enter max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl glass-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-600 text-slate-950 font-display font-bold text-xl flex items-center justify-center shrink-0">
            {user.name?.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl">{user.name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/library" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold glass-panel">
            <BookMarked className="w-4 h-4 text-cyan-400" /> My Library
          </Link>
          <Link to="/wishlist" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold glass-panel">
            <Heart className="w-4 h-4 text-rose-400" /> Wishlist
          </Link>
          <button
            onClick={() => {
              logoutCustomer();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: 'profile', label: 'Profile & Settings', icon: Settings },
          { id: 'orders', label: 'Purchases & Payments', icon: Receipt },
          { id: 'security', label: 'Security', icon: KeyRound },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                tab === item.id
                  ? 'bg-cyan-400 text-slate-950'
                  : 'glass-panel text-slate-500 dark:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="rounded-3xl glass-panel p-6 space-y-4 max-w-2xl">
          <h2 className="font-display font-bold text-lg">Edit Profile & Preferences</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Phone (for Razorpay Pre-fill)</label>
              <input
                type="tel"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Bio</label>
            <textarea
              rows={3}
              value={profileForm.bio}
              onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))}
              placeholder="Tell us about your reading interests..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">Appearance Theme</label>
            <div className="inline-flex gap-2">
              {['dark', 'light'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold capitalize border ${
                    theme === mode
                      ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  {mode} Mode
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-6 py-3 rounded-xl font-display font-bold text-sm bg-cyan-400 text-slate-950 active:scale-95 disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-cyan-400" /> Purchase & Payment History
          </h2>
          {loadingOrders ? (
            <div className="p-8 text-center text-sm text-slate-400">Loading order history...</div>
          ) : orders.length === 0 ? (
            <div className="rounded-3xl glass-panel p-8 text-center text-sm text-slate-400">
              No orders recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div key={ord.id} className="rounded-2xl glass-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-cyan-400">{ord.order_number}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          ord.status === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : ord.status === 'failed'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                    <Link to={`/books/${ord.book_slug || ord.book_id}`} className="font-display font-bold text-base hover:text-cyan-400">
                      {ord.book_title}
                    </Link>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {new Date(ord.created_at).toLocaleString('en-IN')}
                      {ord.razorpay_payment_id && ` • Razorpay ID: ${ord.razorpay_payment_id}`}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-display font-bold text-lg">{formatInr(ord.final_amount_inr)}</div>
                    {ord.payment_mode && (
                      <div className="text-[11px] uppercase text-slate-400">{ord.payment_mode} mode</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'security' && (
        <form onSubmit={handleChangePassword} className="rounded-3xl glass-panel p-6 space-y-4 max-w-md">
          <h2 className="font-display font-bold text-lg">Change Password</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingPw}
            className="px-6 py-3 rounded-xl font-display font-bold text-sm bg-cyan-400 text-slate-950 disabled:opacity-50"
          >
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      )}
    </div>
  );
}
