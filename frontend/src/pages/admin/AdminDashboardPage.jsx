import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  FolderTree,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  Share2,
  ShieldAlert,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { adminApi, apiUrl, assetUrl, formatInr, getAdminToken } from '../../api/client';
import Logo from '../../components/Logo';
import PdfViewer from '../../components/PdfViewer';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { shareBookLink } from '../../utils/shareBook';
import AdminBookModal from './AdminBookModal';

export default function AdminDashboardPage() {
  const { admin, loadingAdmin, logoutAdmin, setAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [section, setSection] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState(null);
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [settingsData, setSettingsData] = useState({ settings: {}, razorpayStatus: {} });

  const [loading, setLoading] = useState(true);
  const [bookModalTarget, setBookModalTarget] = useState(undefined); // undefined=closed, null=new, obj=edit
  const [previewBook, setPreviewBook] = useState(null);
  const [customerPurchasesModal, setCustomerPurchasesModal] = useState(null);

  const [catForm, setCatForm] = useState({ id: null, name: '', description: '' });
  const [authorForm, setAuthorForm] = useState({ id: null, name: '', bio: '' });
  const [couponForm, setCouponForm] = useState({
    code: '',
    description: '',
    discount_type: 'percent',
    discount_value: 20,
    min_order_inr: 0,
  });
  const [adminProfileForm, setAdminProfileForm] = useState({
    name: '',
    email: '',
    currentPassword: '',
    newPassword: '',
  });

  useEffect(() => {
    if (!loadingAdmin && !admin) {
      navigate('/admin/login', { replace: true });
    }
  }, [admin, loadingAdmin, navigate]);

  useEffect(() => {
    if (admin) {
      setAdminProfileForm((f) => ({ ...f, name: admin.name || '', email: admin.email || '' }));
    }
  }, [admin]);

  const loadAll = useCallback(async () => {
    if (!admin) return;
    setLoading(true);
    try {
      const [dashRes, booksRes, catRes, authRes, ordRes, custRes, coupRes, setRes] = await Promise.all([
        adminApi.get('/api/admin/dashboard'),
        adminApi.get('/api/admin/books'),
        adminApi.get('/api/admin/categories'),
        adminApi.get('/api/admin/authors'),
        adminApi.get('/api/admin/orders'),
        adminApi.get('/api/admin/customers'),
        adminApi.get('/api/admin/coupons'),
        adminApi.get('/api/admin/settings'),
      ]);
      setDashboard(dashRes.data);
      setBooks(booksRes.data.books || []);
      setCategories(catRes.data.categories || []);
      setAuthors(authRes.data.authors || []);
      setOrders(ordRes.data.orders || []);
      setCustomers(custRes.data.customers || []);
      setCoupons(coupRes.data.coupons || []);
      setSettingsData(setRes.data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [admin, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loadingAdmin || !admin) {
    return (
      <div className="min-h-screen bg-obsidian-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  const togglePublishBook = async (book) => {
    try {
      const res = await adminApi.patch(`/api/admin/books/${book.id}/publish`, {
        is_published: !book.is_published,
      });
      setBooks((prev) =>
        prev.map((b) => (b.id === book.id ? { ...b, is_published: res.data.is_published } : b))
      );
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteBook = async (book) => {
    if (!window.confirm(`Delete "${book.title}" permanently?`)) return;
    try {
      await adminApi.delete(`/api/admin/books/${book.id}`);
      showToast('Book deleted.', 'success');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleCustomerStatus = async (customer) => {
    const nextStatus = customer.status === 'active' ? 'suspended' : 'active';
    try {
      await adminApi.patch(`/api/admin/customers/${customer.id}/status`, { status: nextStatus });
      showToast(`Customer ${nextStatus}.`, 'success');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const viewCustomerPurchases = async (customer) => {
    try {
      const res = await adminApi.get(`/api/admin/customers/${customer.id}/purchases`);
      setCustomerPurchasesModal(res.data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    try {
      if (catForm.id) {
        await adminApi.put(`/api/admin/categories/${catForm.id}`, {
          name: catForm.name,
          description: catForm.description,
        });
        showToast('Category updated.', 'success');
      } else {
        await adminApi.post('/api/admin/categories', {
          name: catForm.name,
          description: catForm.description,
        });
        showToast('Category created.', 'success');
      }
      setCatForm({ id: null, name: '', description: '' });
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteCategory = async (id) => {
    try {
      await adminApi.delete(`/api/admin/categories/${id}`);
      showToast('Category deleted.', 'success');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveAuthor = async (e) => {
    e.preventDefault();
    try {
      if (authorForm.id) {
        await adminApi.put(`/api/admin/authors/${authorForm.id}`, {
          name: authorForm.name,
          bio: authorForm.bio,
        });
        showToast('Author updated.', 'success');
      } else {
        await adminApi.post('/api/admin/authors', {
          name: authorForm.name,
          bio: authorForm.bio,
        });
        showToast('Author created.', 'success');
      }
      setAuthorForm({ id: null, name: '', bio: '' });
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveCoupon = async (e) => {
    e.preventDefault();
    try {
      await adminApi.post('/api/admin/coupons', {
        ...couponForm,
        discount_value: Number(couponForm.discount_value),
        min_order_inr: Number(couponForm.min_order_inr || 0),
      });
      showToast('Coupon created.', 'success');
      setCouponForm({ code: '', description: '', discount_type: 'percent', discount_value: 20, min_order_inr: 0 });
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    try {
      await adminApi.put('/api/admin/settings', settingsData.settings);
      showToast('Store settings saved.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveAdminProfile = async (e) => {
    e.preventDefault();
    try {
      const payload = { name: adminProfileForm.name, email: adminProfileForm.email };
      if (adminProfileForm.newPassword) {
        payload.currentPassword = adminProfileForm.currentPassword;
        payload.newPassword = adminProfileForm.newPassword;
      }
      const res = await adminApi.put('/api/admin/auth/profile', payload);
      setAdmin(res.data.admin);
      setAdminProfileForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
      showToast('Admin profile updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'books', label: 'Books & Uploads', icon: BookOpen },
    { id: 'orders', label: 'Orders', icon: Receipt },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'taxonomy', label: 'Categories & Authors', icon: FolderTree },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const stats = dashboard?.stats || {};
  const maxMonthRev = Math.max(1, ...(dashboard?.monthlyRevenue || []).map((m) => m.revenueInr));

  return (
    <div className="min-h-screen bg-obsidian-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between px-4 h-16 bg-obsidian-900/95 border-b border-white/10 backdrop-blur-xl">
        <Logo to="/admin" compact />
        <div className="flex items-center gap-2">
          <button
            onClick={() => setBookModalTarget(null)}
            className="px-3 py-1.5 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Book
          </button>
          <button onClick={() => setMobileMenuOpen((v) => !v)} className="p-2 rounded-xl bg-white/5">
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 bg-obsidian-900 border-b lg:border-b-0 lg:border-r border-white/10 p-4 flex flex-col justify-between`}
      >
        <div className="space-y-6">
          <div className="hidden lg:block px-2 pt-1">
            <Logo to="/admin" showTagline />
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    section === item.id
                      ? 'bg-gradient-to-r from-cyan-400/20 to-violet-500/20 text-cyan-300 border border-cyan-400/30'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 mt-6 border-t border-white/10 space-y-2">
          <Link to="/" className="block px-3.5 py-2 rounded-xl text-xs text-slate-400 hover:bg-white/5">
            View Customer Storefront →
          </Link>
          <button
            onClick={() => {
              logoutAdmin();
              navigate('/admin/login');
            }}
            className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
          >
            <LogOut className="w-4 h-4" /> Sign Out ({admin.name})
          </button>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 p-4 sm:p-8 overflow-y-auto space-y-6">
        {loading && !dashboard ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
          </div>
        ) : (
          <>
            {/* A. DASHBOARD */}
            {section === 'dashboard' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display font-bold text-2xl sm:text-3xl">Admin Overview</h1>
                    <p className="text-sm text-slate-400">
                      Real-time E-BOOKS store metrics in INR (₹)
                    </p>
                  </div>
                  <button
                    onClick={() => setBookModalTarget(null)}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" /> Upload New eBook
                  </button>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
                  {[
                    { label: 'Total Customers', value: stats.totalCustomers ?? 0, icon: Users },
                    { label: 'Total Books', value: stats.totalBooks ?? 0, icon: BookOpen },
                    { label: 'Total Sales', value: stats.totalSales ?? 0, icon: CheckCircle2 },
                    { label: 'Total Revenue', value: formatInr(stats.totalRevenueInr || 0), icon: IndianRupee },
                    { label: "Today's Orders", value: stats.todayOrders ?? 0, icon: Receipt },
                    { label: 'Monthly Revenue', value: formatInr(stats.monthlyRevenueInr || 0), icon: BarChart3 },
                  ].map((kpi) => {
                    const Icon = kpi.icon;
                    return (
                      <div key={kpi.label} className="rounded-2xl bg-obsidian-900 border border-white/10 p-4">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>{kpi.label}</span>
                          <Icon className="w-4 h-4 text-cyan-400" />
                        </div>
                        <div className="font-display font-bold text-xl sm:text-2xl mt-2 text-white">
                          {kpi.value}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Monthly Revenue Chart + Popular Books */}
                <div className="grid lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 rounded-2xl bg-obsidian-900 border border-white/10 p-5 space-y-4">
                    <h2 className="font-display font-bold text-lg">Monthly Revenue (INR)</h2>
                    {dashboard?.monthlyRevenue?.length ? (
                      <div className="flex items-end gap-3 h-48 pt-4">
                        {dashboard.monthlyRevenue.map((m) => (
                          <div key={m.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                            <div className="text-[11px] font-semibold text-cyan-300">
                              {formatInr(m.revenueInr)}
                            </div>
                            <div
                              className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-violet-600 to-cyan-400"
                              style={{ height: `${Math.max(8, (m.revenueInr / maxMonthRev) * 100)}%` }}
                            />
                            <div className="text-[11px] text-slate-400">{m.month}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400 py-10 text-center">
                        Revenue bars will appear as paid orders complete.
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-5 rounded-2xl bg-obsidian-900 border border-white/10 p-5 space-y-3">
                    <h2 className="font-display font-bold text-lg">Popular eBooks</h2>
                    <div className="space-y-2.5">
                      {(dashboard?.popularBooks || []).map((b) => (
                        <div key={b.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-obsidian-950/70">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">{b.title}</div>
                            <div className="text-xs text-slate-400">{b.sales_count} sales • {b.views_count} views</div>
                          </div>
                          <div className="font-display font-bold text-sm text-emerald-400 shrink-0">
                            {formatInr(b.revenue_inr)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Recent Transactions */}
                <div className="rounded-2xl bg-obsidian-900 border border-white/10 p-5 space-y-3">
                  <h2 className="font-display font-bold text-lg">Recent Transactions</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase text-slate-400 border-b border-white/10">
                        <tr>
                          <th className="py-2.5 pr-4">Order</th>
                          <th className="py-2.5 pr-4">Customer</th>
                          <th className="py-2.5 pr-4">Book</th>
                          <th className="py-2.5 pr-4">Amount</th>
                          <th className="py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(dashboard?.recentTransactions || []).map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-2.5 pr-4 font-mono text-xs text-cyan-300">{tx.order_number}</td>
                            <td className="py-2.5 pr-4">{tx.customer_name}</td>
                            <td className="py-2.5 pr-4">{tx.book_title}</td>
                            <td className="py-2.5 pr-4 font-semibold">{formatInr(tx.amount_inr)}</td>
                            <td className="py-2.5">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/10 uppercase">
                                {tx.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {!dashboard?.recentTransactions?.length && (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-400">
                              No transactions yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* B. BOOK MANAGEMENT */}
            {section === 'books' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display font-bold text-2xl">eBook Catalog & Uploads</h1>
                    <p className="text-sm text-slate-400">
                      Upload PDFs & cover art, manage prices/discounts, preview PDFs, and publish live.
                    </p>
                  </div>
                  <button
                    onClick={() => setBookModalTarget(null)}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" /> Add & Upload eBook
                  </button>
                </div>

                <div className="grid gap-3">
                  {books.map((book) => (
                    <div
                      key={book.id}
                      className="rounded-2xl bg-obsidian-900 border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-14 h-20 rounded-xl overflow-hidden bg-obsidian-950 shrink-0">
                          {book.cover_url && (
                            <img src={assetUrl(book.cover_url)} alt={book.title} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display font-bold text-base truncate">{book.title}</h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                book.is_published
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {book.is_published ? 'Published' : 'Draft'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {book.author_name} • {book.category_name} • {book.pages_count} pages
                          </div>
                          <div className="text-sm font-bold text-cyan-300 mt-1">
                            {book.is_free
                              ? 'Free'
                              : book.discount_price_inr !== null
                                ? `${formatInr(book.discount_price_inr)} (MRP ${formatInr(book.price_inr)})`
                                : formatInr(book.price_inr)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => setPreviewBook(book)}
                          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5 text-cyan-400" /> Preview PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => shareBookLink(book, showToast, { pdfPreview: true })}
                          className="p-2 rounded-xl bg-white/5 hover:bg-white/10"
                          title="Share PDF Preview Link"
                          aria-label="Share PDF Preview Link"
                        >
                          <Share2 className="w-4 h-4 text-cyan-400" />
                        </button>
                        <button
                          onClick={() => togglePublishBook(book)}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                            book.is_published
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {book.is_published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          onClick={() => setBookModalTarget(book)}
                          className="p-2 rounded-xl bg-white/5 hover:bg-white/10"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteBook(book)}
                          className="p-2 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* C. ORDER MANAGEMENT */}
            {section === 'orders' && (
              <div className="space-y-4">
                <h1 className="font-display font-bold text-2xl">Orders & Razorpay Transactions</h1>
                <div className="rounded-2xl bg-obsidian-900 border border-white/10 p-4 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase text-slate-400 border-b border-white/10">
                      <tr>
                        <th className="py-3 pr-4">Order ID</th>
                        <th className="py-3 pr-4">Customer</th>
                        <th className="py-3 pr-4">Book</th>
                        <th className="py-3 pr-4">Amount</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Razorpay Ref</th>
                        <th className="py-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 pr-4 font-mono text-xs text-cyan-300">{o.order_number}</td>
                          <td className="py-3 pr-4">
                            <div>{o.customer_name}</div>
                            <div className="text-xs text-slate-400">{o.customer_email}</div>
                          </td>
                          <td className="py-3 pr-4">{o.book_title}</td>
                          <td className="py-3 pr-4 font-bold">{formatInr(o.amount_inr)}</td>
                          <td className="py-3 pr-4">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-white/10">
                              {o.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-300">
                            {o.razorpay_payment_id || o.razorpay_order_id || '—'}
                          </td>
                          <td className="py-3 text-xs text-slate-400">
                            {new Date(o.created_at).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                      {!orders.length && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            No orders recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* D. CUSTOMER MANAGEMENT */}
            {section === 'customers' && (
              <div className="space-y-4">
                <h1 className="font-display font-bold text-2xl">Customer Accounts</h1>
                <div className="grid gap-3">
                  {customers.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl bg-obsidian-900 border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-base">{c.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              c.status === 'active'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-rose-500/20 text-rose-400'
                            }`}
                          >
                            {c.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          {c.email} • {c.purchases_count} purchases • Spent {formatInr(c.total_spent_inr)}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => viewCustomerPurchases(c)}
                          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold"
                        >
                          View Purchases
                        </button>
                        <button
                          onClick={() => toggleCustomerStatus(c)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                            c.status === 'active'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {c.status === 'active' ? (
                            <>
                              <ShieldAlert className="w-3.5 h-3.5" /> Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Activate
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* E. CATEGORIES, AUTHORS & COUPONS */}
            {section === 'taxonomy' && (
              <div className="grid lg:grid-cols-3 gap-6">
                {/* Categories */}
                <div className="rounded-2xl bg-obsidian-900 border border-white/10 p-5 space-y-4">
                  <h2 className="font-display font-bold text-lg">Categories</h2>
                  <form onSubmit={saveCategory} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Category name"
                      value={catForm.name}
                      onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Description"
                      value={catForm.description}
                      onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                    <div className="flex gap-2">
                      <button type="submit" className="flex-1 py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold">
                        {catForm.id ? 'Update Category' : 'Add Category'}
                      </button>
                      {catForm.id && (
                        <button
                          type="button"
                          onClick={() => setCatForm({ id: null, name: '', description: '' })}
                          className="px-3 py-2 rounded-xl bg-white/10 text-xs"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {categories.map((cat) => (
                      <div key={cat.id} className="flex items-center justify-between p-2.5 rounded-xl bg-obsidian-950/60 text-sm">
                        <span>
                          {cat.name} <span className="text-xs text-slate-400">({cat.books_count})</span>
                        </span>
                        <div className="flex gap-1">
                          <button
                            onClick={() => setCatForm({ id: cat.id, name: cat.name, description: cat.description || '' })}
                            className="p-1.5 text-slate-400 hover:text-cyan-400"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => deleteCategory(cat.id)} className="p-1.5 text-slate-400 hover:text-rose-400">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Authors */}
                <div className="rounded-2xl bg-obsidian-900 border border-white/10 p-5 space-y-4">
                  <h2 className="font-display font-bold text-lg">Authors</h2>
                  <form onSubmit={saveAuthor} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Author name"
                      value={authorForm.name}
                      onChange={(e) => setAuthorForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                    <textarea
                      rows={2}
                      placeholder="Short author bio"
                      value={authorForm.bio}
                      onChange={(e) => setAuthorForm((f) => ({ ...f, bio: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                    <button type="submit" className="w-full py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold">
                      {authorForm.id ? 'Update Author' : 'Add Author'}
                    </button>
                  </form>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {authors.map((a) => (
                      <div key={a.id} className="flex items-center justify-between p-2.5 rounded-xl bg-obsidian-950/60 text-sm">
                        <span>
                          {a.name} <span className="text-xs text-slate-400">({a.books_count})</span>
                        </span>
                        <button
                          onClick={() => setAuthorForm({ id: a.id, name: a.name, bio: a.bio || '' })}
                          className="p-1.5 text-slate-400 hover:text-cyan-400"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Promo Coupons */}
                <div className="rounded-2xl bg-obsidian-900 border border-white/10 p-5 space-y-4">
                  <h2 className="font-display font-bold text-lg flex items-center gap-2">
                    <Tag className="w-4 h-4 text-emerald-400" /> Promo Coupons
                  </h2>
                  <form onSubmit={saveCoupon} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Code (e.g. FESTIVE25)"
                      value={couponForm.code}
                      onChange={(e) => setCouponForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm uppercase"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={couponForm.discount_type}
                        onChange={(e) => setCouponForm((f) => ({ ...f, discount_type: e.target.value }))}
                        className="px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                      >
                        <option value="percent">Percent (%)</option>
                        <option value="flat">Flat (₹)</option>
                      </select>
                      <input
                        type="number"
                        required
                        min={1}
                        value={couponForm.discount_value}
                        onChange={(e) => setCouponForm((f) => ({ ...f, discount_value: e.target.value }))}
                        className="px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                      />
                    </div>
                    <button type="submit" className="w-full py-2 rounded-xl bg-emerald-400 text-slate-950 text-xs font-bold">
                      Create Coupon
                    </button>
                  </form>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {coupons.map((cp) => (
                      <div key={cp.id} className="flex items-center justify-between p-2.5 rounded-xl bg-obsidian-950/60 text-sm">
                        <div>
                          <div className="font-mono font-bold text-emerald-400">{cp.code}</div>
                          <div className="text-xs text-slate-400">
                            {cp.discount_type === 'percent' ? `${cp.discount_value}% OFF` : `₹${cp.discount_value} OFF`} • Used {cp.used_count}x
                          </div>
                        </div>
                        <button
                          onClick={async () => {
                            await adminApi.delete(`/api/admin/coupons/${cp.id}`);
                            loadAll();
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* F. SETTINGS */}
            {section === 'settings' && (
              <div className="grid lg:grid-cols-2 gap-6">
                <form onSubmit={saveSettings} className="rounded-2xl bg-obsidian-900 border border-white/10 p-6 space-y-4">
                  <h2 className="font-display font-bold text-xl">Store, Currency & Upload Settings</h2>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {[
                      { key: 'store_name', label: 'Store Name' },
                      { key: 'store_tagline', label: 'Tagline' },
                      { key: 'support_email', label: 'Support Email' },
                      { key: 'support_phone', label: 'Support Phone' },
                      { key: 'currency_code', label: 'Currency Code' },
                      { key: 'currency_symbol', label: 'Currency Symbol' },
                      { key: 'max_pdf_size_mb', label: 'Max PDF Upload (MB)' },
                      { key: 'max_cover_size_mb', label: 'Max Cover Upload (MB)' },
                    ].map((field) => (
                      <div key={field.key}>
                        <label className="block text-xs font-semibold text-slate-400 mb-1">{field.label}</label>
                        <input
                          type="text"
                          value={settingsData.settings[field.key] || ''}
                          onChange={(e) =>
                            setSettingsData((prev) => ({
                              ...prev,
                              settings: { ...prev.settings, [field.key]: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="p-3.5 rounded-xl bg-obsidian-950 border border-white/10 text-xs space-y-1">
                    <div className="font-bold text-cyan-300">
                      Razorpay Gateway Status ({settingsData.razorpayStatus?.mode?.toUpperCase()} MODE)
                    </div>
                    <div className="text-slate-400">
                      Active Key ID: {settingsData.razorpayStatus?.keyIdPreview} •{' '}
                      {settingsData.razorpayStatus?.isConfigured ? 'Ready' : 'Configure keys in .env'}
                    </div>
                  </div>
                  <button type="submit" className="px-6 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-sm">
                    Save Store Settings
                  </button>
                </form>

                <form onSubmit={saveAdminProfile} className="rounded-2xl bg-obsidian-900 border border-white/10 p-6 space-y-4 self-start">
                  <h2 className="font-display font-bold text-xl">Admin Profile & Password</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Admin Name</label>
                    <input
                      type="text"
                      required
                      value={adminProfileForm.name}
                      onChange={(e) => setAdminProfileForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Admin Email</label>
                    <input
                      type="email"
                      required
                      value={adminProfileForm.email}
                      onChange={(e) => setAdminProfileForm((f) => ({ ...f, email: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      placeholder="Current password (if changing)"
                      value={adminProfileForm.currentPassword}
                      onChange={(e) => setAdminProfileForm((f) => ({ ...f, currentPassword: e.target.value }))}
                      className="px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                    <input
                      type="password"
                      placeholder="New password (min 8 chars)"
                      value={adminProfileForm.newPassword}
                      onChange={(e) => setAdminProfileForm((f) => ({ ...f, newPassword: e.target.value }))}
                      className="px-3 py-2 rounded-xl bg-obsidian-950 border border-white/10 text-sm"
                    />
                  </div>
                  <button type="submit" className="px-6 py-2.5 rounded-xl bg-violet-500 text-white font-bold text-sm">
                    Update Admin Profile
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </main>

      {/* Book Add/Edit Modal */}
      {bookModalTarget !== undefined && (
        <AdminBookModal
          book={bookModalTarget}
          categories={categories}
          authors={authors}
          onClose={() => setBookModalTarget(undefined)}
          onSaved={() => {
            setBookModalTarget(undefined);
            loadAll();
          }}
        />
      )}

      {/* Admin Uploaded PDF Preview Modal */}
      {previewBook && (
        <div className="fixed inset-0 z-[90] bg-black/85 flex flex-col">
          <PdfViewer
            url={apiUrl(`/api/admin/books/${previewBook.id}/preview`)}
            authToken={getAdminToken()}
            title={`Admin Preview: ${previewBook.title}`}
            headerExtra={
              <button
                onClick={() => setPreviewBook(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            }
          />
        </div>
      )}

      {/* Customer Purchases Modal */}
      {customerPurchasesModal && (
        <div className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-obsidian-900 border border-white/10 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Purchases: {customerPurchasesModal.customer.name}
              </h3>
              <button onClick={() => setCustomerPurchasesModal(null)} className="p-2 rounded-xl bg-white/5">
                <X className="w-4 h-4" />
              </button>
            </div>
            {customerPurchasesModal.purchases.length === 0 ? (
              <p className="text-sm text-slate-400">No purchases yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {customerPurchasesModal.purchases.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl bg-obsidian-950 flex justify-between items-center text-sm">
                    <div>
                      <div className="font-semibold">{p.title}</div>
                      <div className="text-xs text-slate-400">
                        {p.order_number || 'Free'} • {new Date(p.purchased_at).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <div className="font-bold text-cyan-300">{formatInr(p.amount_paid_inr)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
