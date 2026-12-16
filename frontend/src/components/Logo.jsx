import { Link } from 'react-router-dom';

export default function Logo({ to = '/', showTagline = false, compact = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group select-none">
      <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-violet-600 p-[2px] shadow-neon-cyan transition-transform duration-200 group-active:scale-95">
        <div className="w-full h-full rounded-[10px] bg-obsidian-900 flex items-center justify-center font-display font-bold text-lg text-cyan-300">
          E
        </div>
      </div>
      <div className="leading-tight">
        <div className={`font-display font-bold tracking-wider ${compact ? 'text-base' : 'text-lg'} text-slate-900 dark:text-white`}>
          E-<span className="text-cyan-500 dark:text-cyan-400">BOOKS</span>
        </div>
        {showTagline && (
          <div className="text-[10px] tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
            Discover. Read. Grow.
          </div>
        )}
      </div>
    </Link>
  );
}
