import { useEffect, useState } from 'react';
import { Mail, MapPin, Phone, Send } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';

export default function ContactPage() {
  const { showToast } = useToast();
  const [storeInfo, setStoreInfo] = useState({
    support_email: 'support@ebooks-store.in',
    support_phone: '+91 98765 43210',
  });
  const [form, setForm] = useState({ name: '', email: '', message: '' });

  useEffect(() => {
    api
      .get('/api/settings/public', { token: null })
      .then((res) => {
        if (res?.data?.settings) {
          setStoreInfo((prev) => ({ ...prev, ...res.data.settings }));
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    showToast('Thank you! Please reach us directly via the support email shown for fastest assistance.', 'success');
    setForm({ name: '', email: '', message: '' });
  };

  return (
    <div className="page-enter max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div>
        <h1 className="font-display font-bold text-3xl">Contact E-BOOKS</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Questions about orders, Razorpay receipts, or eBook publishing? Reach out to our team.
        </p>
      </div>

      <div className="grid md:grid-cols-12 gap-6">
        <div className="md:col-span-5 space-y-3">
          <div className="rounded-2xl glass-panel p-5 flex items-start gap-3">
            <Mail className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Support Email</div>
              <div className="font-semibold text-sm">{storeInfo.support_email}</div>
            </div>
          </div>
          <div className="rounded-2xl glass-panel p-5 flex items-start gap-3">
            <Phone className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Phone / WhatsApp</div>
              <div className="font-semibold text-sm">{storeInfo.support_phone}</div>
            </div>
          </div>
          <div className="rounded-2xl glass-panel p-5 flex items-start gap-3">
            <MapPin className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Region</div>
              <div className="font-semibold text-sm">India (INR ₹ Digital Store)</div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="md:col-span-7 rounded-3xl glass-panel p-6 space-y-4">
          <h2 className="font-display font-bold text-lg">Send a Message</h2>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Your Name"
            className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
          />
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="Your Email"
            className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
          />
          <textarea
            rows={4}
            required
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
            placeholder="How can E-BOOKS help you?"
            className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-white/10 text-sm"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-2xl font-display font-bold text-sm bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 inline-flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" /> Send Message
          </button>
        </form>
      </div>
    </div>
  );
}
