import { useState } from 'react';
import {
  BookMarked,
  Compass,
  Download,
  Heart,
  Home,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/PwaContext';
import { useTheme } from '../context/ThemeContext';
import Logo from './Logo';

export default function CustomerLayout() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isInstalled, promptInstall, showInstallHelp, setShowInstallHelp } = usePwa();
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  const navItems = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/explore', label: 'Explore', icon: Compass },
    { to: '/library', label: 'Library', icon: BookMarked },
    { to: '/wishlist', label: 'Wishlist', icon: Heart },
    { to: '/account', label: user ? 'Account' : 'Login', icon: User },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-obsidian-900 text-slate-900 dark:text-slate-100">
      {/* Futuristic Ambient Glow (subtle, GPU-safe) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="hidden dark:block absolute -top-40 -right-40 w-96 h-96 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="hidden dark:block absolute top-1/3 -left-40 w-96 h-96 rounded-full bg-violet-600/10 blur-3xl" />
      </div>

      {/* Top App Bar (Desktop + Android Top Bar) */}
      <header className="sticky top-0 z-40 glass-panel border-x-0 border-t-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Logo showTagline={false} compact />

          {/* Desktop Search Bar */}
          <form onSubmit={handleSearchSubmit} className="hidden md:flex flex-1 max-w-md relative mx-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search eBooks, authors, topics..."
              className="w-full pl-10 pr-4 py-2 rounded-full text-sm bg-slate-100 dark:bg-obsidian-950/80 border border-slate-200 dark:border-white/10 focus:outline-none focus:border-cyan-400 transition-colors"
            />
          </form>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.slice(0, 4).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/5'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <Link
              to="/explore"
              className="md:hidden p-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 active:scale-95"
              aria-label="Search eBooks"
            >
              <Search className="w-5 h-5" />
            </Link>

            {!isInstalled && (
              <button
                onClick={promptInstall}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 shadow-neon-cyan active:scale-95 transition-transform"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install App</span>
                <span className="sm:hidden">App</span>
              </button>
            )}

            <button
              onClick={toggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:text-cyan-400 active:scale-95 transition-all"
              aria-label="Toggle dark/light theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to={user ? '/account' : '/login'}
              className="hidden md:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-slate-900 text-white dark:bg-white/10 dark:hover:bg-white/15 transition-colors"
            >
              <User className="w-4 h-4 text-cyan-400" />
              <span className="max-w-[110px] truncate">{user ? user.name.split(' ')[0] : 'Sign In'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 pb-24 lg:pb-10">
        <Outlet />
      </main>

      {/* Desktop Footer */}
      <footer className="relative z-10 hidden lg:block border-t border-slate-200 dark:border-white/10 bg-white/60 dark:bg-obsidian-950/80">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <Logo showTagline compact />
            <span className="hidden xl:inline text-xs text-slate-400">Digital eBooks in INR (₹) • Powered by Razorpay</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/explore" className="hover:text-cyan-400">Explore Catalog</Link>
            <Link to="/library" className="hover:text-cyan-400">My Library</Link>
            <Link to="/about" className="hover:text-cyan-400">About</Link>
            <Link to="/contact" className="hover:text-cyan-400">Contact</Link>
            <Link to="/account" className="hover:text-cyan-400">Account</Link>
            <Link to="/admin/login" className="inline-flex items-center gap-1 hover:text-cyan-400">
              <ShieldCheck className="w-4 h-4" /> Admin Portal
            </Link>
          </div>
        </div>
      </footer>

      {/* Android-Style Bottom Navigation Bar (Mobile & Tablet) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 glass-panel border-x-0 border-b-0 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 max-w-xl mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl my-1 transition-all active:scale-90 ${
                    isActive
                      ? 'text-cyan-500 dark:text-cyan-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`px-3 py-1 rounded-full transition-colors ${
                        isActive ? 'bg-cyan-500/15' : ''
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* PWA Install Instructions Modal */}
      {showInstallHelp && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl glass-panel p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-lg">Install E-BOOKS App</h3>
              <button onClick={() => setShowInstallHelp(false)} className="p-2 rounded-xl hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
              Install E-BOOKS for an instant full-screen Android & desktop app experience with quick access to your library:
            </p>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li className="p-3 rounded-xl bg-slate-100 dark:bg-white/5">
                <strong>Android Chrome:</strong> Tap the <strong>⋮ Menu</strong> in the top-right corner and select <strong>&ldquo;Install app&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong>.
              </li>
              <li className="p-3 rounded-xl bg-slate-100 dark:bg-white/5">
                <strong>Desktop Chrome / Edge:</strong> Click the <strong>Install icon</strong> in the browser address bar.
              </li>
            </ul>
            <button
              onClick={() => setShowInstallHelp(false)}
              className="mt-5 w-full py-3 rounded-xl font-semibold bg-cyan-400 text-slate-950"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
