import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  Palette,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { AppNotification, Category, Order, Product, Promotion } from '../types.ts';
import { apiRequest, setAdminToken } from '../lib/api.ts';
import { formatDateTime, formatInr } from '../lib/format.ts';

interface AdminDashboardProps {
  categories: Category[];
  onBackToStore: () => void;
  onStorefrontUpdated: () => void;
}

interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: string;
}

interface InventoryLogRow {
  id: number;
  sku: string | null;
  product_name: string | null;
  delta: number;
  reason: string;
  created_at: string;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  categories,
  onBackToStore,
  onStorefrontUpdated,
}) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [admin, setAdmin] = useState<AdminUser | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupName, setSetupName] = useState('Store Administrator');
  const [authError, setAuthError] = useState('');

  const [section, setSection] = useState<
    'overview' | 'products' | 'categories' | 'orders' | 'customers' | 'promotions' | 'cms' | 'notifications'
  >('overview');

  // Overview state
  const [kpis, setKpis] = useState({
    totalOrders: 0,
    totalSalesPaise: 0,
    pendingOrders: 0,
    completedOrders: 0,
    totalProducts: 0,
    totalCategories: 0,
    demoPricedProducts: 0,
    lowStockCount: 0,
    unreadAlerts: 0,
  });
  const [lowStockProducts, setLowStockProducts] = useState<
    Array<{ id: number; sku: string; name: string; stock_quantity: number; selling_price_paise: number }>
  >([]);
  const [recentOrders, setRecentOrders] = useState<
    Array<{
      id: number;
      order_number: string;
      customer_name: string;
      mobile: string;
      total_paise: number;
      payment_status: string;
      order_status: string;
      created_at: string;
    }>
  >([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLogRow[]>([]);

  // Products state
  const [products, setProducts] = useState<Product[]>([]);
  const [prodPage, setProdPage] = useState(1);
  const [prodTotalPages, setProdTotalPages] = useState(1);
  const [prodTotal, setProdTotal] = useState(0);
  const [prodSearch, setProdSearch] = useState('');
  const [prodCategoryFilter, setProdCategoryFilter] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<{ mode: 'single'; id: number; name: string } | { mode: 'bulk'; ids: number[] } | null>(null);
  const [editingProduct, setEditingProduct] = useState<
    | (Partial<Product> & {
        specsText?: string;
        original_price_inr?: string;
        selling_price_inr?: string;
        imagesList?: string[];
      })
    | null
  >(null);
  const [prodStatusMsg, setProdStatusMsg] = useState('');
  const [csvImportMsg, setCsvImportMsg] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);

  // Categories state
  const [adminCategories, setAdminCategories] = useState<Category[]>([]);
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);
  const [catStatusMsg, setCatStatusMsg] = useState('');
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<Category | null>(null);
  const [uploadingCatImg, setUploadingCatImg] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderPayFilter, setOrderPayFilter] = useState('all');

  // Customers state
  const [customers, setCustomers] = useState<
    Array<{
      id: number;
      mobile: string;
      name: string;
      email: string;
      is_disabled: boolean;
      order_count: number;
      total_spent_paise: number;
      created_at: string;
    }>
  >([]);

  // Promotions state
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [newPromo, setNewPromo] = useState({
    title: '',
    subtitle: '',
    badge_text: 'Featured Offer',
    cta_label: 'Shop Offer',
    cta_link: '#catalog',
    image_url: '',
    discount_code: '',
    discount_percent: 10,
    min_order_inr: 0,
    is_active: true,
  });

  // CMS state
  const [cmsSettings, setCmsSettings] = useState<Record<string, string>>({});
  const [cmsSavedMsg, setCmsSavedMsg] = useState('');

  // Notifications
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const checkSession = async () => {
    setAuthLoading(true);
    try {
      const boot = await apiRequest<{ needsSetup: boolean }>('/api/admin/bootstrap-status', { isAdmin: true });
      setNeedsSetup(boot.needsSetup);
      if (!boot.needsSetup) {
        try {
          const me = await apiRequest<{ admin: AdminUser }>('/api/admin/me', { isAdmin: true });
          setAdmin(me.admin);
        } catch {
          setAdmin(null);
        }
      }
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    void checkSession();
  }, []);

  const loadSectionData = async () => {
    if (!admin) return;
    if (section === 'overview') {
      const [data, logsRes] = await Promise.all([
        apiRequest<{
          kpis: typeof kpis;
          lowStockProducts: typeof lowStockProducts;
          recentOrders: typeof recentOrders;
        }>('/api/admin/dashboard', { isAdmin: true }),
        apiRequest<{ logs: InventoryLogRow[] }>('/api/admin/inventory-logs', { isAdmin: true }),
      ]);
      setKpis(data.kpis);
      setLowStockProducts(data.lowStockProducts);
      setRecentOrders(data.recentOrders);
      setInventoryLogs(logsRes.logs);
    } else if (section === 'products') {
      const qs = new URLSearchParams({
        page: String(prodPage),
        limit: '25',
        search: prodSearch,
      });
      if (prodCategoryFilter) qs.set('category_id', prodCategoryFilter);
      const [data, catData] = await Promise.all([
        apiRequest<{ items: Product[]; total: number; page: number; totalPages: number }>(
          `/api/admin/products?${qs.toString()}`,
          { isAdmin: true }
        ),
        apiRequest<{ categories: Category[] }>('/api/admin/categories', { isAdmin: true }),
      ]);
      setProducts(data.items);
      setProdTotal(data.total);
      setProdTotalPages(data.totalPages);
      setAdminCategories(catData.categories);
      setSelectedProductIds(new Set());
    } else if (section === 'categories') {
      const data = await apiRequest<{ categories: Category[] }>('/api/admin/categories', { isAdmin: true });
      setAdminCategories(data.categories);
    } else if (section === 'orders') {
      const data = await apiRequest<{ orders: Order[] }>(
        `/api/admin/orders?search=${encodeURIComponent(orderSearch)}&status=${encodeURIComponent(orderStatusFilter)}&paymentStatus=${encodeURIComponent(orderPayFilter)}`,
        { isAdmin: true }
      );
      setOrders(data.orders);
    } else if (section === 'customers') {
      const data = await apiRequest<{ customers: typeof customers }>('/api/admin/customers', { isAdmin: true });
      setCustomers(data.customers);
    } else if (section === 'promotions') {
      const data = await apiRequest<{ promotions: Promotion[] }>('/api/admin/promotions', { isAdmin: true });
      setPromotions(data.promotions);
    } else if (section === 'cms') {
      const data = await apiRequest<{ settings: Record<string, string> }>('/api/admin/settings', { isAdmin: true });
      setCmsSettings(data.settings);
    } else if (section === 'notifications') {
      const data = await apiRequest<{ notifications: AppNotification[] }>('/api/admin/notifications', { isAdmin: true });
      setNotifications(data.notifications);
    }
  };

  useEffect(() => {
    void loadSectionData();
  }, [admin, section, prodPage, prodSearch, prodCategoryFilter, orderSearch, orderStatusFilter, orderPayFilter]);

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/admin/setup', {
        method: 'POST',
        isAdmin: true,
        body: JSON.stringify({ name: setupName, email: loginEmail, password: loginPassword }),
      });
      setAdminToken(res.token);
      setNeedsSetup(false);
      setAdmin(res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/admin/login', {
        method: 'POST',
        isAdmin: true,
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAdminToken(res.token);
      setAdmin(res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    }
  };

  const handleAdminLogout = async () => {
    await apiRequest('/api/admin/logout', { method: 'POST', isAdmin: true });
    setAdminToken(null);
    setAdmin(null);
  };

  const handleProductImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !editingProduct) return;
    setUploadingImages(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append('images', f));
      const res = await apiRequest<{ urls: string[] }>('/api/admin/upload/product-images', {
        method: 'POST',
        isAdmin: true,
        body: fd,
      });
      setEditingProduct({
        ...editingProduct,
        imagesList: [...(editingProduct.imagesList || []), ...res.urls],
      });
    } catch (err) {
      setProdStatusMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setProdStatusMsg('');

    let parsedSpecs: Record<string, string> = {};
    if (editingProduct.specsText?.trim()) {
      try {
        parsedSpecs = JSON.parse(editingProduct.specsText);
      } catch {
        setProdStatusMsg('Specifications must be valid JSON (e.g. {"Processor":"M4","RAM":"16GB"}).');
        return;
      }
    }

    const sellingInr = Number(editingProduct.selling_price_inr || 0);
    const payload = {
      sku: editingProduct.sku,
      name: editingProduct.name,
      brand: editingProduct.brand,
      model: editingProduct.model || '',
      category_id: editingProduct.category_id || (adminCategories[0]?.id ?? categories[0]?.id),
      description: editingProduct.description || '',
      original_price_inr: Number(editingProduct.original_price_inr || 0),
      selling_price_inr: sellingInr,
      stock_quantity: Number(editingProduct.stock_quantity || 0),
      warranty_info: editingProduct.warranty_info || '1 Year Manufacturer Warranty',
      specifications: parsedSpecs,
      images: editingProduct.imagesList || [],
      is_featured: Boolean(editingProduct.is_featured),
      is_trending: Boolean(editingProduct.is_trending),
      is_best_seller: Boolean(editingProduct.is_best_seller),
      is_new_arrival: Boolean(editingProduct.is_new_arrival),
      is_recommended: Boolean(editingProduct.is_recommended),
      is_demo_pricing: Boolean(editingProduct.is_demo_pricing),
      is_active: editingProduct.is_active !== false,
    };

    try {
      if (editingProduct.id) {
        await apiRequest(`/api/admin/products/${editingProduct.id}`, {
          method: 'PATCH',
          isAdmin: true,
          body: JSON.stringify(payload),
        });
        setProdStatusMsg(`Updated ${editingProduct.name}.`);
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          isAdmin: true,
          body: JSON.stringify(payload),
        });
        setProdStatusMsg('Product published to catalogue.');
      }
      setEditingProduct(null);
      await loadSectionData();
      onStorefrontUpdated();
    } catch (err) {
      setProdStatusMsg(err instanceof Error ? err.message : 'Unable to save product.');
    }
  };

  const handleToggleProductQuick = async (p: Product, field: 'is_active' | 'is_featured') => {
    const nextVal = !p[field];
    await apiRequest(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      isAdmin: true,
      body: JSON.stringify({
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        model: p.model || '',
        category_id: p.category_id,
        description: p.description,
        original_price_inr: p.original_price_paise / 100,
        selling_price_inr: p.selling_price_paise / 100,
        stock_quantity: p.stock_quantity,
        warranty_info: p.warranty_info,
        specifications: p.specifications || {},
        is_featured: field === 'is_featured' ? nextVal : p.is_featured,
        is_trending: p.is_trending,
        is_best_seller: p.is_best_seller,
        is_new_arrival: p.is_new_arrival,
        is_recommended: p.is_recommended,
        is_demo_pricing: p.is_demo_pricing,
        is_active: field === 'is_active' ? nextVal : p.is_active,
      }),
    });
    await loadSectionData();
    onStorefrontUpdated();
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.mode === 'single') {
      const res = await apiRequest<{ archived?: boolean }>(`/api/admin/products/${confirmDelete.id}`, {
        method: 'DELETE',
        isAdmin: true,
      });
      setProdStatusMsg(
        res.archived
          ? `"${confirmDelete.name}" has historical orders and was archived from storefront.`
          : `"${confirmDelete.name}" permanently deleted.`
      );
    } else {
      const res = await apiRequest<{ deleted: number; archived: number }>('/api/admin/products/bulk-delete', {
        method: 'POST',
        isAdmin: true,
        body: JSON.stringify({ ids: confirmDelete.ids }),
      });
      setProdStatusMsg(
        `Bulk delete completed: ${res.deleted} deleted, ${res.archived} archived (referenced by existing orders).`
      );
    }
    setConfirmDelete(null);
    setSelectedProductIds(new Set());
    await loadSectionData();
    onStorefrontUpdated();
  };

  const handleCsvFileImport = async (file: File | undefined) => {
    if (!file) return;
    setCsvImportMsg('');
    const text = await file.text();
    try {
      const res = await apiRequest<{ created: number; updated: number; errors: string[]; totalProcessed: number }>(
        '/api/admin/products/csv-import',
        {
          method: 'POST',
          isAdmin: true,
          body: JSON.stringify({ csv: text }),
        }
      );
      setCsvImportMsg(
        `Processed ${res.totalProcessed} rows: ${res.created} created, ${res.updated} updated.${
          res.errors.length > 0 ? ` ${res.errors.length} row(s) skipped: ${res.errors[0]}` : ''
        }`
      );
      await loadSectionData();
      onStorefrontUpdated();
    } catch (err) {
      setCsvImportMsg(err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setCatStatusMsg('');
    try {
      if (editingCategory.id) {
        await apiRequest(`/api/admin/categories/${editingCategory.id}`, {
          method: 'PATCH',
          isAdmin: true,
          body: JSON.stringify(editingCategory),
        });
        setCatStatusMsg(`Category "${editingCategory.name}" updated.`);
      } else {
        await apiRequest('/api/admin/categories', {
          method: 'POST',
          isAdmin: true,
          body: JSON.stringify(editingCategory),
        });
        setCatStatusMsg(`Category "${editingCategory.name}" created.`);
      }
      setEditingCategory(null);
      await loadSectionData();
      onStorefrontUpdated();
    } catch (err) {
      setCatStatusMsg(err instanceof Error ? err.message : 'Unable to save category.');
    }
  };

  const handleCategoryImageUpload = async (file: File | undefined) => {
    if (!file || !editingCategory) return;
    setUploadingCatImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload/site-image', {
        method: 'POST',
        isAdmin: true,
        body: fd,
      });
      setEditingCategory({ ...editingCategory, image_url: res.url });
    } catch (err) {
      setCatStatusMsg(err instanceof Error ? err.message : 'Category image upload failed.');
    } finally {
      setUploadingCatImg(false);
    }
  };

  const handleReorderCategory = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= adminCategories.length) return;
    const copy = [...adminCategories];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setAdminCategories(copy);
    await apiRequest('/api/admin/categories/reorder', {
      method: 'POST',
      isAdmin: true,
      body: JSON.stringify({ orderedIds: copy.map((c) => c.id) }),
    });
    await loadSectionData();
    onStorefrontUpdated();
  };

  const handleDeleteCategoryConfirmed = async () => {
    if (!confirmDeleteCat) return;
    setCatStatusMsg('');
    try {
      await apiRequest(`/api/admin/categories/${confirmDeleteCat.id}`, {
        method: 'DELETE',
        isAdmin: true,
      });
      setCatStatusMsg(`Deleted category "${confirmDeleteCat.name}".`);
      setConfirmDeleteCat(null);
      await loadSectionData();
      onStorefrontUpdated();
    } catch (err) {
      setCatStatusMsg(err instanceof Error ? err.message : 'Cannot delete category.');
      setConfirmDeleteCat(null);
    }
  };

  const handleVerifyPayment = async (orderId: number, action: 'mark_paid' | 'mark_failed' | 'mark_refunded') => {
    await apiRequest(`/api/admin/orders/${orderId}/verify-payment`, {
      method: 'POST',
      isAdmin: true,
      body: JSON.stringify({ action }),
    });
    await loadSectionData();
  };

  const handleUpdateOrderStatus = async (orderId: number, status: string, trackingCode: string, trackingCarrier: string) => {
    await apiRequest(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      isAdmin: true,
      body: JSON.stringify({ order_status: status, tracking_code: trackingCode, tracking_carrier: trackingCarrier }),
    });
    await loadSectionData();
  };

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsSavedMsg('');
    await apiRequest('/api/admin/settings', {
      method: 'PUT',
      isAdmin: true,
      body: JSON.stringify({ settings: cmsSettings }),
    });
    setCmsSavedMsg('Website content saved and published to live storefront.');
    onStorefrontUpdated();
  };

  const handleSiteImageUpload = async (settingKey: string, file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await apiRequest<{ url: string }>('/api/admin/upload/site-image', {
      method: 'POST',
      isAdmin: true,
      body: fd,
    });
    setCmsSettings((prev) => ({ ...prev, [settingKey]: res.url }));
  };

  if (authLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-sm text-zinc-500">
        Verifying admin session...
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-[#FF5A1F]" />
              <h1 className="font-display text-xl font-bold text-[#141414]">
                {needsSetup ? 'Claim Primary Admin Account' : 'GadgetKart Admin Portal'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs font-semibold text-zinc-500 hover:text-[#141414] cursor-pointer"
            >
              Storefront
            </button>
          </div>

          <p className="text-xs text-zinc-600 leading-relaxed">
            {needsSetup
              ? 'First-run security setup: create the initial super-admin credentials. Once claimed, this setup form permanently locks.'
              : 'Separate role-based administrator authentication. Customer mobile accounts cannot access this console.'}
          </p>

          {authError && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-3">{authError}</div>}

          <form onSubmit={needsSetup ? handleAdminSetup : handleAdminLogin} className="space-y-4">
            {needsSetup && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Admin Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@gadgetkart.in"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">
                Password {needsSetup && '(min 8 characters)'}
              </label>
              <input
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 text-sm font-semibold bg-[#141414] hover:bg-[#FF5A1F] text-white rounded-lg transition-colors cursor-pointer"
            >
              {needsSetup ? 'Create Admin Account' : 'Sign In to Console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const allOnPageSelected = products.length > 0 && products.every((p) => selectedProductIds.has(p.id));
  const categoryList = adminCategories.length > 0 ? adminCategories : categories;

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col lg:flex-row">
      {/* Confirmation Modal for Single / Bulk Product Delete */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#141414]">
                  {confirmDelete.mode === 'bulk'
                    ? `Delete ${confirmDelete.ids.length} Selected Products?`
                    : `Delete "${confirmDelete.name}"?`}
                </h3>
                <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
                  Products without order history will be permanently removed. Any product referenced by past customer orders will be safely archived to preserve order records.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-semibold border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedDelete}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Category Delete */}
      {confirmDeleteCat && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#141414]">
                  Delete Category "{confirmDeleteCat.name}"?
                </h3>
                <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
                  Categories containing products cannot be deleted until their products are reassigned or removed.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCat(null)}
                className="px-4 py-2 text-xs font-semibold border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCategoryConfirmed}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
              >
                Delete Category
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Sidebar */}
      <aside className="w-full lg:w-64 bg-[#141414] text-white shrink-0 flex flex-col justify-between p-5">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-extrabold tracking-tight">GadgetKart Admin</span>
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Store
            </button>
          </div>

          <nav className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1.5">
            {[
              { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
              { id: 'products' as const, label: 'Products & CSV', icon: Package },
              { id: 'categories' as const, label: 'Categories', icon: FolderTree },
              { id: 'orders' as const, label: 'Orders & Payments', icon: ShoppingCart },
              { id: 'customers' as const, label: 'Customers', icon: Users },
              { id: 'promotions' as const, label: 'Promotions', icon: Megaphone },
              { id: 'cms' as const, label: 'Website Content', icon: Palette },
              { id: 'notifications' as const, label: 'Alerts', icon: Bell },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    section === item.id ? 'bg-[#FF5A1F] text-white' : 'text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 mt-6 border-t border-zinc-800 flex items-center justify-between text-xs">
          <div className="min-w-0">
            <div className="font-semibold truncate">{admin.name}</div>
            <div className="text-zinc-400 truncate">{admin.email}</div>
          </div>
          <button
            type="button"
            onClick={handleAdminLogout}
            aria-label="Admin logout"
            className="p-2 text-zinc-400 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10 space-y-8 overflow-x-auto">
        {section === 'overview' && (
          <div className="space-y-8">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#141414]">Operations Overview</h1>
              <p className="text-xs text-zinc-500 mt-1">
                Real-time totals across catalogue, categories, orders, verified payments, and inventory movement
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {[
                { label: 'Verified Sales', value: formatInr(kpis.totalSalesPaise) },
                { label: 'Total Orders', value: String(kpis.totalOrders) },
                { label: 'Pending Orders', value: String(kpis.pendingOrders) },
                { label: 'Active Products', value: String(kpis.totalProducts) },
                { label: 'Categories', value: String(kpis.totalCategories) },
                { label: '₹1 Demo SKUs', value: String(kpis.demoPricedProducts) },
              ].map((stat) => (
                <div key={stat.label} className="bg-white border border-zinc-200 rounded-xl p-5">
                  <div className="text-xs text-zinc-500">{stat.label}</div>
                  <div className="text-2xl font-bold text-[#141414] mt-1 tabular-nums">{stat.value}</div>
                </div>
              ))}
            </div>

            {kpis.demoPricedProducts > 0 && (
              <div className="bg-amber-50 border-l-4 border-[#FF5A1F] rounded-r-xl p-4 text-xs text-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <strong className="font-mono uppercase text-[#FF5A1F] mr-2">Demo / Sample Pricing Active</strong>
                  {kpis.demoPricedProducts} active products currently use ₹1 demonstration pricing. Edit individual SKUs or upload a CSV with commercial INR prices before launch.
                </div>
                <button
                  type="button"
                  onClick={() => setSection('products')}
                  className="font-semibold text-[#141414] hover:text-[#FF5A1F] underline cursor-pointer"
                >
                  Open Product Catalogue
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#141414]">Recent Orders</h2>
                {recentOrders.length === 0 ? (
                  <p className="text-xs text-zinc-500">No orders placed yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-200 text-xs">
                    {recentOrders.map((o) => (
                      <div key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono font-semibold text-[#141414]">{o.order_number}</div>
                          <div className="text-zinc-500">
                            {o.customer_name} · {o.order_status}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold tabular-nums">{formatInr(o.total_paise)}</div>
                          <div className={o.payment_status === 'Paid' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                            {o.payment_status}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#141414]">Low Stock &amp; Out-of-Stock SKUs (&le; 5)</h2>
                {lowStockProducts.length === 0 ? (
                  <p className="text-xs text-zinc-500">All active products are adequately stocked.</p>
                ) : (
                  <div className="divide-y divide-zinc-200 text-xs">
                    {lowStockProducts.map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#141414]">{p.name}</div>
                          <div className="font-mono text-zinc-500">{p.sku}</div>
                        </div>
                        <span className={`font-mono font-bold tabular-nums ${p.stock_quantity === 0 ? 'text-red-600' : 'text-amber-700'}`}>
                          {p.stock_quantity} left
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#141414]">Recent Inventory Logs</h2>
              {inventoryLogs.length === 0 ? (
                <p className="text-xs text-zinc-500">No inventory stock adjustments recorded yet.</p>
              ) : (
                <div className="divide-y divide-zinc-200 text-xs max-h-72 overflow-y-auto">
                  {inventoryLogs.map((log) => (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="font-semibold text-[#141414]">{log.product_name || 'Product'}</span>
                        {log.sku && <span className="font-mono text-zinc-500 ml-2">({log.sku})</span>}
                        <span className="text-zinc-500 ml-2">— {log.reason}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`font-mono font-bold tabular-nums ${log.delta >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                          {log.delta > 0 ? `+${log.delta}` : log.delta}
                        </span>
                        <span className="text-zinc-400">{formatDateTime(log.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'products' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#141414]">
                  Product Catalogue &amp; Bulk CSV ({prodTotal})
                </h1>
                <p className="text-xs text-zinc-500 mt-1">
                  Add, edit, toggle visibility, upload HD images, bulk delete, or import/export CSV catalogues
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/admin/products/csv-template"
                  className="px-3.5 py-2 text-xs font-semibold bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV Template
                </a>
                <a
                  href="/api/admin/products/csv-export"
                  className="px-3.5 py-2 text-xs font-semibold bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export CSV
                </a>
                <label className="px-3.5 py-2 text-xs font-semibold bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  Bulk Import CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => handleCsvFileImport(e.target.files?.[0])}
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setEditingProduct({
                      sku: '',
                      name: '',
                      brand: '',
                      model: '',
                      category_id: categoryList[0]?.id,
                      description: '',
                      original_price_inr: '',
                      selling_price_inr: '',
                      stock_quantity: 25,
                      warranty_info: '1 Year Manufacturer Warranty in India',
                      specsText: '{"Warranty":"1 Year"}',
                      imagesList: [],
                      is_featured: false,
                      is_trending: false,
                      is_best_seller: false,
                      is_new_arrival: true,
                      is_recommended: false,
                      is_demo_pricing: false,
                      is_active: true,
                    })
                  }
                  className="px-4 py-2 text-xs font-semibold bg-[#FF5A1F] text-white rounded-lg hover:bg-[#E5480F] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Product
                </button>
              </div>
            </div>

            {csvImportMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl p-3.5">
                {csvImportMsg}
              </div>
            )}
            {prodStatusMsg && (
              <div className="bg-zinc-100 border border-zinc-300 text-[#141414] text-xs rounded-xl p-3.5">
                {prodStatusMsg}
              </div>
            )}

            {editingProduct && (
              <form onSubmit={handleSaveProduct} className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#141414]">
                    {editingProduct.id ? `Edit ${editingProduct.name}` : 'Create New Product'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="text-xs font-semibold text-zinc-500 hover:text-[#141414] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">SKU *</label>
                    <input
                      type="text"
                      required
                      placeholder="GK-LAP-001"
                      value={editingProduct.sku || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Product Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Product Name"
                      value={editingProduct.name || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Brand *</label>
                    <input
                      type="text"
                      required
                      placeholder="Brand"
                      value={editingProduct.brand || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Model</label>
                    <input
                      type="text"
                      placeholder="e.g. A3113 / SM-S938B"
                      value={editingProduct.model || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, model: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Category *</label>
                    <select
                      value={editingProduct.category_id || categoryList[0]?.id}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category_id: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                    >
                      {categoryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Original MRP (₹) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      value={editingProduct.original_price_inr ?? ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, original_price_inr: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Selling Price (₹) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      value={editingProduct.selling_price_inr ?? ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, selling_price_inr: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-600">Stock Quantity *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={editingProduct.stock_quantity ?? 0}
                      onChange={(e) => setEditingProduct({ ...editingProduct, stock_quantity: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <textarea
                  rows={3}
                  placeholder="Product description..."
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    placeholder="Warranty Info"
                    value={editingProduct.warranty_info || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, warranty_info: e.target.value })}
                    className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder='Specifications JSON e.g. {"Display":"OLED"}'
                    value={editingProduct.specsText || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, specsText: e.target.value })}
                    className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>

                {/* High-res Image Uploader */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-700">
                      Product Photographs (JPG, PNG, WEBP up to 5MB)
                    </span>
                    <label className="px-3 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingImages ? 'Uploading...' : 'Upload / Add Images'}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => handleProductImageUpload(e.target.files)}
                      />
                    </label>
                  </div>
                  {(editingProduct.imagesList || []).length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {(editingProduct.imagesList || []).map((url, idx) => (
                        <div key={idx} className="relative w-20 h-20 border border-zinc-200 rounded-lg bg-[#F4F4F5] p-1 flex items-center justify-center">
                          <img src={url} alt="" className="max-w-full max-h-full object-contain" />
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                imagesList: (editingProduct.imagesList || []).filter((_, i) => i !== idx),
                              })
                            }
                            aria-label="Remove image"
                            className="absolute -top-2 -right-2 w-5 h-5 bg-[#141414] text-white rounded-full text-[10px] cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-4 text-xs pt-1">
                  {[
                    { key: 'is_active', label: 'Enabled / Active' },
                    { key: 'is_demo_pricing', label: 'Demo / Sample Pricing' },
                    { key: 'is_featured', label: 'Featured' },
                    { key: 'is_trending', label: 'Trending' },
                    { key: 'is_best_seller', label: 'Best Seller' },
                    { key: 'is_new_arrival', label: 'New Arrival' },
                    { key: 'is_recommended', label: 'Recommended' },
                  ].map((flag) => (
                    <label key={flag.key} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          flag.key === 'is_active'
                            ? editingProduct.is_active !== false
                            : Boolean((editingProduct as Record<string, unknown>)[flag.key])
                        }
                        onChange={(e) => setEditingProduct({ ...editingProduct, [flag.key]: e.target.checked })}
                      />
                      <span>{flag.label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-[#FF5A1F] cursor-pointer"
                >
                  Save Product
                </button>
              </form>
            )}

            <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-3 min-w-[240px]">
                  <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                  <input
                    type="search"
                    placeholder="Search catalogue by SKU, name, brand, or model..."
                    value={prodSearch}
                    onChange={(e) => {
                      setProdSearch(e.target.value);
                      setProdPage(1);
                    }}
                    className="flex-1 text-xs outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={prodCategoryFilter}
                    onChange={(e) => {
                      setProdCategoryFilter(e.target.value);
                      setProdPage(1);
                    }}
                    className="px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                  >
                    <option value="">All Categories</option>
                    {categoryList.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name} ({c.product_count})
                      </option>
                    ))}
                  </select>

                  {selectedProductIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          mode: 'bulk',
                          ids: Array.from(selectedProductIds),
                        })
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Selected ({selectedProductIds.size})
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                    <tr>
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={allOnPageSelected}
                          aria-label="Select all products on page"
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedProductIds(new Set(products.map((p) => p.id)));
                            } else {
                              setSelectedProductIds(new Set());
                            }
                          }}
                        />
                      </th>
                      <th className="px-4 py-3 font-semibold">SKU / Model</th>
                      <th className="px-4 py-3 font-semibold">Product</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold text-right">Price</th>
                      <th className="px-4 py-3 font-semibold text-right">Stock</th>
                      <th className="px-4 py-3 font-semibold text-center">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-zinc-500">
                          No products match your search/filter.
                        </td>
                      </tr>
                    ) : (
                      products.map((p) => (
                        <tr key={p.id} className={`hover:bg-zinc-50 ${!p.is_active ? 'opacity-60' : ''}`}>
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedProductIds.has(p.id)}
                              aria-label={`Select ${p.name}`}
                              onChange={(e) => {
                                const next = new Set(selectedProductIds);
                                if (e.target.checked) next.add(p.id);
                                else next.delete(p.id);
                                setSelectedProductIds(next);
                              }}
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-zinc-600">
                            <div>{p.sku}</div>
                            {p.model && <div className="text-[11px] text-zinc-400">{p.model}</div>}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#141414]">
                            <div className="flex items-center gap-2.5">
                              {p.primary_image && (
                                <img
                                  src={p.primary_image}
                                  alt=""
                                  className="w-9 h-9 rounded bg-[#F4F4F5] object-contain p-0.5 shrink-0"
                                />
                              )}
                              <div>
                                <div>{p.name}</div>
                                <span className="font-normal text-zinc-500">
                                  {p.brand}
                                  {p.is_demo_pricing && ' · DEMO PRICE'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-zinc-600">{p.category_name}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {formatInr(p.selling_price_paise)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{p.stock_quantity}</td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleProductQuick(p, 'is_active')}
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                                  p.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-600'
                                }`}
                              >
                                {p.is_active ? 'Enabled' : 'Disabled'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleProductQuick(p, 'is_featured')}
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                                  p.is_featured ? 'bg-amber-100 text-[#FF5A1F]' : 'bg-zinc-100 text-zinc-500'
                                }`}
                              >
                                {p.is_featured ? 'Featured' : 'Standard'}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct({
                                  ...p,
                                  original_price_inr: String(p.original_price_paise / 100),
                                  selling_price_inr: String(p.selling_price_paise / 100),
                                  specsText: JSON.stringify(p.specifications || {}),
                                  imagesList: p.images.map((i) => i.image_url),
                                })
                              }
                              className="text-xs font-semibold text-[#141414] hover:text-[#FF5A1F] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ mode: 'single', id: p.id, name: p.name })}
                              className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {prodTotalPages > 1 && (
                <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
                  <span className="tabular-nums">
                    Page {prodPage} of {prodTotalPages} · {prodTotal} total SKUs
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={prodPage <= 1}
                      onClick={() => setProdPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 border border-zinc-300 rounded-lg disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={prodPage >= prodTotalPages}
                      onClick={() => setProdPage((p) => Math.min(prodTotalPages, p + 1))}
                      className="px-3 py-1.5 border border-zinc-300 rounded-lg disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'categories' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#141414]">
                  Hardware Categories ({adminCategories.length})
                </h1>
                <p className="text-xs text-zinc-500 mt-1">
                  Create, edit, reorder, upload category thumbnails, or toggle storefront visibility
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingCategory({
                    name: '',
                    slug: '',
                    description: '',
                    image_url: '',
                    sort_order: adminCategories.length + 1,
                    is_visible: true,
                  })
                }
                className="px-4 py-2 text-xs font-semibold bg-[#FF5A1F] text-white rounded-lg hover:bg-[#E5480F] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Category
              </button>
            </div>

            {catStatusMsg && (
              <div className="bg-zinc-100 border border-zinc-300 text-[#141414] text-xs rounded-xl p-3.5">
                {catStatusMsg}
              </div>
            )}

            {editingCategory && (
              <form onSubmit={handleSaveCategory} className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#141414]">
                    {editingCategory.id ? `Edit Category: ${editingCategory.name}` : 'New Category'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingCategory(null)}
                    className="text-xs font-semibold text-zinc-500 hover:text-[#141414] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Category Name"
                    value={editingCategory.name || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                    className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="URL Slug (auto-generated if blank)"
                    value={editingCategory.slug || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, slug: e.target.value })}
                    className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                  <input
                    type="number"
                    placeholder="Sort Order"
                    value={editingCategory.sort_order ?? 1}
                    onChange={(e) => setEditingCategory({ ...editingCategory, sort_order: Number(e.target.value) })}
                    className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>

                <input
                  type="text"
                  placeholder="Short description shown on category cards"
                  value={editingCategory.description || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    placeholder="Category Image URL (or upload file ->)"
                    value={editingCategory.image_url || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, image_url: e.target.value })}
                    className="flex-1 min-w-[220px] px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                  <label className="px-3.5 py-2 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingCatImg ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleCategoryImageUpload(e.target.files?.[0])}
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCategory.is_visible !== false}
                      onChange={(e) => setEditingCategory({ ...editingCategory, is_visible: e.target.checked })}
                    />
                    <span>Visible on Storefront</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-[#FF5A1F] cursor-pointer"
                >
                  Save Category
                </button>
              </form>
            )}

            <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Description</th>
                    <th className="px-4 py-3 font-semibold text-right">Products</th>
                    <th className="px-4 py-3 font-semibold text-center">Visibility</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {adminCategories.map((cat, idx) => (
                    <tr key={cat.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleReorderCategory(idx, -1)}
                            className="p-1 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer"
                            aria-label="Move up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === adminCategories.length - 1}
                            onClick={() => handleReorderCategory(idx, 1)}
                            className="p-1 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer"
                            aria-label="Move down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-zinc-500 ml-1 tabular-nums">{idx + 1}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {cat.image_url && (
                            <img
                              src={cat.image_url}
                              alt={cat.name}
                              className="w-10 h-10 rounded-lg bg-[#F4F4F5] object-contain p-1 shrink-0"
                            />
                          )}
                          <div>
                            <div className="font-bold text-[#141414]">{cat.name}</div>
                            <div className="font-mono text-[11px] text-zinc-400">{cat.slug}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-600 max-w-xs truncate">{cat.description}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{cat.product_count}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/categories/${cat.id}`, {
                              method: 'PATCH',
                              isAdmin: true,
                              body: JSON.stringify({ is_visible: !cat.is_visible }),
                            });
                            await loadSectionData();
                            onStorefrontUpdated();
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            cat.is_visible ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-600'
                          }`}
                        >
                          {cat.is_visible ? 'Visible' : 'Hidden'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingCategory({ ...cat })}
                          className="font-semibold text-[#141414] hover:text-[#FF5A1F] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCat(cat)}
                          className="font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'orders' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#141414]">Order &amp; Payment Verification</h1>
              <p className="text-xs text-zinc-500 mt-1">
                Verify manual UPI UTR references independently before marking Paid, and manage fulfillment tracking
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <input
                type="search"
                placeholder="Search order #, customer, mobile, or UTR..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="flex-1 min-w-[220px] px-3.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
              />
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
              >
                <option value="all">All Order Statuses</option>
                {['Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={orderPayFilter}
                onChange={(e) => setOrderPayFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
              >
                <option value="all">All Payment Statuses</option>
                {['Pending', 'Processing', 'Paid', 'Failed', 'Refunded'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center text-xs text-zinc-500">
                  No matching orders found.
                </div>
              ) : (
                orders.map((ord) => (
                  <OrderAdminCard
                    key={ord.id}
                    order={ord}
                    onVerifyPayment={handleVerifyPayment}
                    onUpdateStatus={handleUpdateOrderStatus}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {section === 'customers' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-[#141414]">Registered Customers</h1>
            <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Mobile</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold text-right">Orders</th>
                    <th className="px-4 py-3 font-semibold text-right">Verified Spend</th>
                    <th className="px-4 py-3 font-semibold text-right">Account Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{c.mobile}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#141414]">{c.name || '—'}</div>
                        <div className="text-zinc-500">{c.email || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{c.order_count}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatInr(c.total_spent_paise)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/customers/${c.id}/status`, {
                              method: 'PATCH',
                              isAdmin: true,
                              body: JSON.stringify({ is_disabled: !c.is_disabled }),
                            });
                            await loadSectionData();
                          }}
                          className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                            c.is_disabled ? 'bg-red-100 text-red-700' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                          }`}
                        >
                          {c.is_disabled ? 'Disabled (Re-enable)' : 'Active (Disable)'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'promotions' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-[#141414]">Promotions &amp; Discount Codes</h1>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/admin/promotions', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify(newPromo),
                });
                setNewPromo({ ...newPromo, title: '', subtitle: '', discount_code: '', image_url: '' });
                await loadSectionData();
                onStorefrontUpdated();
              }}
              className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-sm font-bold text-[#141414]">Create Promotion Banner / Offer</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Headline"
                  value={newPromo.title}
                  onChange={(e) => setNewPromo({ ...newPromo, title: e.target.value })}
                  className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Promo Code (e.g. LAUNCH10)"
                  value={newPromo.discount_code}
                  onChange={(e) => setNewPromo({ ...newPromo, discount_code: e.target.value.toUpperCase() })}
                  className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                />
                <input
                  type="number"
                  min="0"
                  max="80"
                  placeholder="Discount %"
                  value={newPromo.discount_percent}
                  onChange={(e) => setNewPromo({ ...newPromo, discount_percent: Number(e.target.value) })}
                  className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Badge label (e.g. Weekend Deal)"
                  value={newPromo.badge_text}
                  onChange={(e) => setNewPromo({ ...newPromo, badge_text: e.target.value })}
                  className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="CTA label (e.g. Shop Offer)"
                  value={newPromo.cta_label}
                  onChange={(e) => setNewPromo({ ...newPromo, cta_label: e.target.value })}
                  className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Banner Image URL (optional)"
                  value={newPromo.image_url}
                  onChange={(e) => setNewPromo({ ...newPromo, image_url: e.target.value })}
                  className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                placeholder="Subtitle / offer terms"
                value={newPromo.subtitle}
                onChange={(e) => setNewPromo({ ...newPromo, subtitle: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-[#FF5A1F] cursor-pointer"
              >
                Publish Promotion
              </button>
            </form>

            <div className="space-y-3">
              {promotions.map((pr) => (
                <div key={pr.id} className="bg-white border border-zinc-200 rounded-xl p-5 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-bold text-sm text-[#141414]">
                      {pr.title}
                      {pr.discount_code && (
                        <span className="font-mono text-[#FF5A1F] ml-2">
                          {pr.discount_code} ({pr.discount_percent}% off)
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-600 mt-1">{pr.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/promotions/${pr.id}`, {
                          method: 'PATCH',
                          isAdmin: true,
                          body: JSON.stringify({ ...pr, min_order_inr: pr.min_order_paise / 100, is_active: !pr.is_active }),
                        });
                        await loadSectionData();
                        onStorefrontUpdated();
                      }}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        pr.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {pr.is_active ? 'Active' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/promotions/${pr.id}`, { method: 'DELETE', isAdmin: true });
                        await loadSectionData();
                        onStorefrontUpdated();
                      }}
                      className="text-red-600 p-1.5 cursor-pointer"
                      aria-label="Delete promotion"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'cms' && (
          <form onSubmit={handleSaveCms} className="space-y-6 max-w-4xl">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#141414]">Website Content Management</h1>
                <p className="text-xs text-zinc-500 mt-1">
                  All storefront headlines, announcement bars, featured sections, banners, and footer details save directly to the database
                </p>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-xs font-semibold bg-[#FF5A1F] text-white rounded-lg hover:bg-[#E5480F] cursor-pointer"
              >
                Save All Changes
              </button>
            </div>

            {cmsSavedMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl p-3.5">
                {cmsSavedMsg}
              </div>
            )}

            <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4 text-xs">
              <h2 className="font-bold text-sm text-[#141414]">Announcement Bar, Hero &amp; Storefront Copy</h2>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cmsSettings.announcement_enabled === '1'}
                  onChange={(e) => setCmsSettings({ ...cmsSettings, announcement_enabled: e.target.checked ? '1' : '0' })}
                />
                <span className="font-semibold">Show Top Announcement Bar</span>
              </label>

              {[
                { key: 'announcement_text', label: 'Announcement Text' },
                { key: 'demo_pricing_banner_text', label: 'Demo Pricing Transparency Banner Text' },
                { key: 'hero_kicker', label: 'Hero Eyebrow Text' },
                { key: 'hero_title', label: 'Homepage Hero Title' },
                { key: 'hero_subtitle', label: 'Homepage Hero Subtitle' },
                { key: 'hero_cta_label', label: 'Primary CTA Label' },
                { key: 'hero_cta_link', label: 'Primary CTA Link' },
                { key: 'trending_section_title', label: 'Trending Section Title' },
                { key: 'bestseller_section_title', label: 'Best Sellers Section Title' },
                { key: 'new_arrivals_section_title', label: 'New Arrivals Section Title' },
                { key: 'recommended_section_title', label: 'Recommended Section Title' },
                { key: 'offers_section_title', label: 'Offers Section Heading' },
                { key: 'featured_categories_json', label: 'Featured Category Slugs JSON Array (4 slugs)' },
                { key: 'brands_showcase_json', label: 'Brand Showcase JSON Array' },
                { key: 'footer_about', label: 'Footer About Copy' },
                { key: 'contact_email', label: 'Contact Email' },
                { key: 'contact_phone', label: 'Contact Phone' },
                { key: 'contact_address', label: 'Store / HQ Address' },
                { key: 'social_instagram', label: 'Instagram URL' },
                { key: 'social_youtube', label: 'YouTube URL' },
                { key: 'social_x', label: 'X / Twitter URL' },
              ].map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="font-semibold text-zinc-700">{field.label}</label>
                  <input
                    type="text"
                    value={cmsSettings[field.key] || ''}
                    onChange={(e) => setCmsSettings({ ...cmsSettings, [field.key]: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                  />
                </div>
              ))}

              <div className="space-y-2 pt-2">
                <label className="font-semibold text-zinc-700 block">Hero Banner Image</label>
                <div className="flex items-center gap-4">
                  <input
                    type="text"
                    value={cmsSettings.hero_image_url || ''}
                    onChange={(e) => setCmsSettings({ ...cmsSettings, hero_image_url: e.target.value })}
                    className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg font-mono"
                  />
                  <label className="px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-semibold cursor-pointer">
                    Upload New Hero Image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleSiteImageUpload('hero_image_url', e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="font-semibold text-zinc-700 block">Default Offer Banner Image</label>
                <div className="flex items-center gap-4">
                  <input
                    type="text"
                    value={cmsSettings.offer_banner_image_url || ''}
                    onChange={(e) => setCmsSettings({ ...cmsSettings, offer_banner_image_url: e.target.value })}
                    className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg font-mono"
                  />
                  <label className="px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-semibold cursor-pointer">
                    Upload Banner Image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleSiteImageUpload('offer_banner_image_url', e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            </div>
          </form>
        )}

        {section === 'notifications' && (
          <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-xl font-bold text-[#141414]">Admin Operational Alerts</h1>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/admin/notifications/read-all', { method: 'POST', isAdmin: true });
                  await loadSectionData();
                }}
                className="text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-zinc-500">No operational alerts yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 text-xs">
                {notifications.map((n) => (
                  <div key={n.id} className="py-3 space-y-1">
                    <div className="flex justify-between font-semibold text-[#141414]">
                      <span>{n.title}</span>
                      <span className="text-zinc-400 font-normal">{formatDateTime(n.created_at)}</span>
                    </div>
                    <p className="text-zinc-600">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

const OrderAdminCard: React.FC<{
  order: Order;
  onVerifyPayment: (orderId: number, action: 'mark_paid' | 'mark_failed' | 'mark_refunded') => Promise<void>;
  onUpdateStatus: (orderId: number, status: string, trackingCode: string, trackingCarrier: string) => Promise<void>;
}> = ({ order, onVerifyPayment, onUpdateStatus }) => {
  const [status, setStatus] = useState(order.order_status);
  const [trackingCode, setTrackingCode] = useState(order.tracking_code || '');
  const [trackingCarrier, setTrackingCarrier] = useState(order.tracking_carrier || '');

  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-zinc-200">
        <div>
          <span className="font-mono font-bold text-sm text-[#141414]">{order.order_number}</span>
          <span className="text-zinc-400 mx-2">·</span>
          <span className="text-zinc-600">
            {order.customer_name} ({order.mobile})
          </span>
          <span className="text-zinc-400 mx-2">·</span>
          <span className="text-zinc-500">{formatDateTime(order.created_at)}</span>
        </div>
        <div className="text-sm font-bold tabular-nums text-[#141414]">{formatInr(order.total_paise)}</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1 text-zinc-600">
          <div className="font-semibold text-[#141414]">Items &amp; Delivery Address</div>
          {order.items.map((it) => (
            <div key={it.id}>
              {it.product_name} ({it.sku}) × {it.quantity}
            </div>
          ))}
          <div className="pt-1 text-zinc-500">
            {order.address?.line1}, {order.address?.city}, {order.address?.state} - {order.address?.pin_code}
          </div>
        </div>

        <div className="space-y-2 bg-zinc-50 border border-zinc-200 rounded-lg p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#141414]">
              Payment: {order.payment_method} ({order.payment_provider || 'manual'})
            </span>
            <span className={order.payment_status === 'Paid' ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
              {order.payment_status}
            </span>
          </div>
          {order.upi_utr_reference && <div className="font-mono text-[#141414]">Customer UTR: {order.upi_utr_reference}</div>}
          {order.payment_verified_at && <div className="text-emerald-700">Verified: {formatDateTime(order.payment_verified_at)}</div>}
          <div className="flex flex-wrap gap-2 pt-1">
            {order.payment_status !== 'Paid' && (
              <button
                type="button"
                onClick={() => onVerifyPayment(order.id, 'mark_paid')}
                className="px-3 py-1.5 bg-emerald-700 text-white font-semibold rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verify &amp; Mark Paid
              </button>
            )}
            {order.payment_status === 'Pending' && (
              <button
                type="button"
                onClick={() => onVerifyPayment(order.id, 'mark_failed')}
                className="px-3 py-1.5 bg-white border border-red-300 text-red-700 font-semibold rounded-md cursor-pointer"
              >
                Mark Failed
              </button>
            )}
            {order.payment_status === 'Paid' && (
              <button
                type="button"
                onClick={() => onVerifyPayment(order.id, 'mark_refunded')}
                className="px-3 py-1.5 bg-white border border-zinc-300 text-zinc-700 font-semibold rounded-md cursor-pointer"
              >
                Mark Refunded
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-1.5 border border-zinc-300 rounded-lg bg-white"
        >
          {['Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Courier (e.g. BlueDart)"
          value={trackingCarrier}
          onChange={(e) => setTrackingCarrier(e.target.value)}
          className="px-3 py-1.5 border border-zinc-300 rounded-lg"
        />
        <input
          type="text"
          placeholder="Tracking AWB Number"
          value={trackingCode}
          onChange={(e) => setTrackingCode(e.target.value)}
          className="px-3 py-1.5 border border-zinc-300 rounded-lg font-mono"
        />
        <button
          type="button"
          onClick={() => onUpdateStatus(order.id, status, trackingCode, trackingCarrier)}
          className="px-4 py-1.5 bg-[#141414] text-white font-semibold rounded-lg hover:bg-[#FF5A1F] cursor-pointer"
        >
          Save Fulfillment
        </button>
      </div>
    </div>
  );
};
