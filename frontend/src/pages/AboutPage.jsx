import { BookOpen, Globe, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AboutPage() {
  return (
    <div className="page-enter max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div className="rounded-3xl glass-panel p-7 sm:p-10 space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-400/15 text-cyan-500 dark:text-cyan-300 text-xs font-bold uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" /> About E-BOOKS
        </div>
        <h1 className="font-display font-bold text-3xl sm:text-4xl">
          Discover. Read. <span className="neon-gradient-text">Grow.</span>
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          E-BOOKS is India&apos;s modern digital eBook store built for instant discovery, seamless INR (`₹`) payments via Razorpay, and distraction-free PDF reading across Android phones, tablets, and desktops.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        {[
          {
            icon: BookOpen,
            title: 'Instant PDF Library',
            text: 'Read purchased eBooks directly inside E-BOOKS with automatic page resume or download DRM-free PDFs anytime.',
          },
          {
            icon: ShieldCheck,
            title: 'Verified Razorpay Security',
            text: 'Every transaction is verified server-side with UPI, cards, and netbanking support in Indian Rupees.',
          },
          {
            icon: Globe,
            title: 'Built for Android & Web',
            text: 'Install E-BOOKS as a Progressive Web App for fast mobile reading even on slower connections.',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="rounded-2xl glass-panel p-5 space-y-2">
              <Icon className="w-6 h-6 text-cyan-400" />
              <h2 className="font-display font-bold text-base">{card.title}</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{card.text}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/explore" className="px-6 py-3 rounded-2xl font-display font-bold text-sm bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950">
          Explore Catalog
        </Link>
        <Link to="/contact" className="px-6 py-3 rounded-2xl font-semibold text-sm glass-panel">
          Contact Support
        </Link>
      </div>
    </div>
  );
}
