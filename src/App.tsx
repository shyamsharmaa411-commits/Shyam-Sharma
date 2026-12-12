import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Tag } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CatalogSection } from './components/CatalogSection.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { apiRequest, setCustomerToken } from './lib/api.ts';
import { signOutFirebaseClient } from './lib/firebase.ts';
import { safeHref } from './lib/format.ts';
import type {
  AppNotification,
  CartSummary,
  CustomerUser,
  Product,
  StorefrontPayload,
} from './types.ts';

type ActiveView = 'home' | 'product' | 'checkout' | 'profile' | 'admin';

export default function App() {
  const [view, setView] = useState<ActiveView>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'home'
  );
  const [selectedProductSlug, setSelectedProductSlug] = useState<string | number | null>(null);
  const [buyNowItem, setBuyNowItem] = useState<{ product: Product; quantity: number } | null>(null);

  const [storefront, setStorefront] = useState<StorefrontPayload | null>(null);
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [promoCode, setPromoCode] = useState('');

  // Catalog filters & pagination
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogTotalPages, setCatalogTotalPages] = useState(1);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [brandFacets, setBrandFacets] = useState<Array<{ brand: string; count: number }>>([]);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedFlag, setSelectedFlag] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [searchQuery, setSearchQuery] = useState('');

  // Homepage curated shelves
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [trendingProducts, setTrendingProducts] = useState<Product[]>([]);
  const [bestSellerProducts, setBestSellerProducts] = useState<Product[]>([]);
  const [newArrivalProducts, setNewArrivalProducts] = useState<Product[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<Product[]>([]);

  const loadStorefrontAndAuth = useCallback(async () => {
    const [sf, me] = await Promise.all([
      apiRequest<StorefrontPayload>('/api/storefront'),
      apiRequest<{ user: CustomerUser | null }>('/api/customer/me'),
    ]);
    setStorefront(sf);
    setCustomer(me.user);
  }, []);

  const loadCart = useCallback(async (code = promoCode) => {
    const summary = await apiRequest<CartSummary>(`/api/cart?promo=${encodeURIComponent(code)}`);
    setCart(summary);
  }, [promoCode]);

  const loadCustomerExtras = useCallback(async (user: CustomerUser | null) => {
    if (!user) {
      setWishlist([]);
      setNotifications([]);
      return;
    }
    const [wl, notifs] = await Promise.all([
      apiRequest<{ items: Product[] }>('/api/wishlist'),
      apiRequest<{ notifications: AppNotification[] }>('/api/notifications'),
    ]);
    setWishlist(wl.items);
    setNotifications(notifs.notifications);
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(catalogPage),
        limit: '12',
        category: selectedCategory,
        brand: selectedBrand,
        flag: selectedFlag,
        sort: sortBy,
        search: searchQuery,
      });
      if (minPrice) qs.set('minPrice', minPrice);
      if (maxPrice) qs.set('maxPrice', maxPrice);

      const data = await apiRequest<{
        items: Product[];
        total: number;
        page: number;
        totalPages: number;
        facets: { brands: Array<{ brand: string; count: number }> };
      }>(`/api/products?${qs.toString()}`);

      setCatalogProducts(data.items);
      setCatalogTotal(data.total);
      setCatalogTotalPages(data.totalPages);
      setBrandFacets(data.facets.brands);
    } finally {
      setCatalogLoading(false);
    }
  }, [catalogPage, selectedCategory, selectedBrand, selectedFlag, minPrice, maxPrice, sortBy, searchQuery]);

  const loadCuratedShelves = useCallback(async () => {
    const [feat, trend, best, arrivals, rec] = await Promise.all([
      apiRequest<{ items: Product[] }>('/api/products?flag=featured&limit=4'),
      apiRequest<{ items: Product[] }>('/api/products?flag=trending&limit=4'),
      apiRequest<{ items: Product[] }>('/api/products?flag=best_seller&limit=4'),
      apiRequest<{ items: Product[] }>('/api/products?flag=new_arrival&limit=4'),
      apiRequest<{ items: Product[] }>('/api/products?flag=recommended&limit=4'),
    ]);
    setFeaturedProducts(feat.items);
    setTrendingProducts(trend.items);
    setBestSellerProducts(best.items);
    setNewArrivalProducts(arrivals.items);
    setRecommendedProducts(rec.items);
  }, []);

  useEffect(() => {
    void loadStorefrontAndAuth();
    void loadCart('');
    void loadCuratedShelves();
  }, [loadStorefrontAndAuth, loadCuratedShelves]);

  useEffect(() => {
    void loadCustomerExtras(customer);
  }, [customer, loadCustomerExtras]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.id)), [wishlist]);

  const handleNavigate = (target: 'home' | 'catalog' | 'categories' | 'deals' | 'new_arrivals' | 'profile' | 'admin') => {
    if (target === 'admin') {
      setView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (target === 'profile') {
      if (!customer) {
        setAuthModalOpen(true);
        return;
      }
      setView('profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setView('home');
    if (target === 'home') {
      setSelectedFlag('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'catalog') {
      setSelectedFlag('');
      setCatalogPage(1);
      setTimeout(() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else if (target === 'categories') {
      setTimeout(() => document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else if (target === 'deals') {
      setSelectedFlag('deals');
      setCatalogPage(1);
      setTimeout(() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else if (target === 'new_arrivals') {
      setSelectedFlag('new_arrival');
      setCatalogPage(1);
      setTimeout(() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  const handleAddToCart = async (product: Product, quantity = 1) => {
    const updated = await apiRequest<CartSummary>('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ productId: product.id, quantity }),
    });
    setCart(updated);
    setCartDrawerOpen(true);
  };

  const handleBuyNow = (product: Product, quantity = 1) => {
    setBuyNowItem({ product, quantity });
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWishlist = async (product: Product) => {
    if (!customer) {
      setAuthModalOpen(true);
      return;
    }
    if (wishlistIds.has(product.id)) {
      await apiRequest(`/api/wishlist/${product.id}`, { method: 'DELETE' });
    } else {
      await apiRequest(`/api/wishlist/${product.id}`, { method: 'POST' });
    }
    await loadCustomerExtras(customer);
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    await signOutFirebaseClient();
    setCustomerToken(null);
    setCustomer(null);
    setView('home');
    await loadCart('');
  };

  const settings = storefront?.settings || {};
  const brandsShowcase: string[] = useMemo(() => {
    try {
      const parsed = JSON.parse(settings.brands_showcase_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [settings.brands_showcase_json]);

  const featuredCategories = useMemo(() => {
    const allCats = storefront?.categories || [];
    try {
      const slugs = JSON.parse(settings.featured_categories_json || '[]');
      if (Array.isArray(slugs) && slugs.length > 0) {
        const matched = slugs
          .map((s) => allCats.find((c) => c.slug === s))
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        if (matched.length > 0) return matched;
      }
    } catch {
      // fallback to first 4 categories
    }
    return allCats.slice(0, 4);
  }, [storefront?.categories, settings.featured_categories_json]);

  const hasDemoItems = useMemo(
    () =>
      catalogProducts.some((p) => p.is_demo_pricing) ||
      featuredProducts.some((p) => p.is_demo_pricing),
    [catalogProducts, featuredProducts]
  );

  const cartCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) || 0;
  const unreadNotifs = notifications.filter((n) => !n.is_read).length;

  if (view === 'admin') {
    return (
      <AdminDashboard
        categories={storefront?.categories || []}
        onBackToStore={() => setView('home')}
        onStorefrontUpdated={() => {
          void loadStorefrontAndAuth();
          void loadCatalog();
          void loadCuratedShelves();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#141414]">
      <Navbar
        settings={settings}
        customer={customer}
        cartCount={cartCount}
        wishlistCount={wishlist.length}
        unreadNotifications={unreadNotifs}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCatalogPage(1);
        }}
        onNavigate={handleNavigate}
        onOpenCart={() => setCartDrawerOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="flex-1">
        {view === 'home' && (
          <>
            {/* Editorial Hero Section */}
            <section className="bg-[#141414] text-white border-b border-zinc-800">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <div className="text-xs font-mono tracking-wider uppercase text-[#FF5A1F]">
                    {settings.hero_kicker || 'Precision Consumer Hardware · India'}
                  </div>
                  <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-balance">
                    {settings.hero_title || 'Engineered electronics, delivered with verified warranty.'}
                  </h1>
                  <p className="text-base text-zinc-300 leading-relaxed max-w-xl">
                    {settings.hero_subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleNavigate('catalog')}
                      className="px-6 py-3 text-sm font-semibold bg-[#FF5A1F] hover:bg-[#E5480F] text-white rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {settings.hero_cta_label || 'Explore Catalogue'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <a
                      href={safeHref(settings.hero_secondary_link || '#offers')}
                      className="px-6 py-3 text-sm font-semibold border border-zinc-700 hover:border-zinc-400 text-zinc-100 rounded-lg transition-colors"
                    >
                      {settings.hero_secondary_label || 'View Active Offers'}
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900">
                    {settings.hero_image_url && (
                      <img
                        src={settings.hero_image_url}
                        alt={settings.hero_title || 'GadgetKart Hardware Studio'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Demo Pricing Transparency Notice (shown when ₹1 sample items are active) */}
            {hasDemoItems && settings.demo_pricing_banner_text && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-3">
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-800">
                  <div>
                    <span className="font-mono font-bold uppercase tracking-wider text-[#FF5A1F] mr-2">
                      Demo / Sample Pricing
                    </span>
                    <span>{settings.demo_pricing_banner_text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className="font-semibold text-[#141414] hover:text-[#FF5A1F] underline whitespace-nowrap cursor-pointer"
                  >
                    Manage Pricing in Admin
                  </button>
                </div>
              </div>
            )}

            {/* Featured Categories Spotlight */}
            {featuredCategories.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
                <div className="flex items-end justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#141414]">Featured Departments</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">Quick jump to flagship electronics categories</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('categories')}
                    className="text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                  >
                    All {storefront?.categories.length || 20} categories
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {featuredCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.slug);
                        setCatalogPage(1);
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="group bg-white border border-zinc-200 hover:border-zinc-400 rounded-2xl p-4 flex items-center gap-4 text-left transition-all hover:shadow-sm cursor-pointer"
                    >
                      <div className="w-20 h-16 rounded-xl bg-[#F4F4F5] p-2 flex items-center justify-center shrink-0 overflow-hidden">
                        {cat.image_url && (
                          <img
                            src={cat.image_url}
                            alt={cat.name}
                            className="max-w-full max-h-full object-contain transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-[#141414] group-hover:text-[#FF5A1F] transition-colors truncate">
                          {cat.name}
                        </div>
                        <div className="text-xs text-zinc-500 line-clamp-1 mt-0.5">{cat.description}</div>
                        <div className="text-[11px] font-mono text-zinc-600 mt-1 tabular-nums">
                          {cat.product_count} products
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Curated Hardware Shelves */}
            {(trendingProducts.length > 0 ||
              bestSellerProducts.length > 0 ||
              newArrivalProducts.length > 0 ||
              recommendedProducts.length > 0) && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-12">
                {[
                  {
                    flag: 'trending',
                    title: settings.trending_section_title || 'Trending Releases',
                    cta: 'View all trending',
                    items: trendingProducts,
                  },
                  {
                    flag: 'best_seller',
                    title: settings.bestseller_section_title || 'Best-Selling Hardware',
                    cta: 'View all best sellers',
                    items: bestSellerProducts,
                  },
                  {
                    flag: 'new_arrival',
                    title: settings.new_arrivals_section_title || 'New Arrivals',
                    cta: 'View all new arrivals',
                    items: newArrivalProducts,
                  },
                  {
                    flag: 'recommended',
                    title: settings.recommended_section_title || 'Recommended Hardware',
                    cta: 'View all recommended',
                    items: recommendedProducts,
                  },
                ]
                  .filter((shelf) => shelf.items.length > 0)
                  .map((shelf) => (
                    <div key={shelf.flag} className="space-y-5">
                      <div className="flex items-end justify-between">
                        <h2 className="font-display text-2xl font-bold text-[#141414]">{shelf.title}</h2>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFlag(shelf.flag);
                            setCatalogPage(1);
                            document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                        >
                          {shelf.cta}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {shelf.items.map((p) => (
                          <ProductCard
                            key={p.id}
                            product={p}
                            isWishlisted={wishlistIds.has(p.id)}
                            onSelect={(prod) => {
                              setSelectedProductSlug(prod.slug);
                              setView('product');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            onAddToCart={(prod) => handleAddToCart(prod, 1)}
                            onToggleWishlist={handleToggleWishlist}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
              </section>
            )}

            {/* Full Paginated Catalogue & 20 Categories */}
            <CatalogSection
              categories={storefront?.categories || []}
              products={catalogProducts}
              total={catalogTotal}
              page={catalogPage}
              totalPages={catalogTotalPages}
              loading={catalogLoading}
              brands={brandFacets}
              selectedCategory={selectedCategory}
              selectedBrand={selectedBrand}
              selectedFlag={selectedFlag}
              minPrice={minPrice}
              maxPrice={maxPrice}
              sortBy={sortBy}
              searchQuery={searchQuery}
              wishlistIds={wishlistIds}
              onCategoryChange={(slug) => {
                setSelectedCategory(slug);
                setCatalogPage(1);
              }}
              onBrandChange={(b) => {
                setSelectedBrand(b);
                setCatalogPage(1);
              }}
              onFlagChange={(f) => {
                setSelectedFlag(f);
                setCatalogPage(1);
              }}
              onPriceChange={(min, max) => {
                setMinPrice(min);
                setMaxPrice(max);
                setCatalogPage(1);
              }}
              onSortChange={(s) => {
                setSortBy(s);
                setCatalogPage(1);
              }}
              onSearchChange={(q) => {
                setSearchQuery(q);
                setCatalogPage(1);
              }}
              onPageChange={(p) => setCatalogPage(p)}
              onClearFilters={() => {
                setSelectedCategory('all');
                setSelectedBrand('all');
                setSelectedFlag('');
                setMinPrice('');
                setMaxPrice('');
                setSearchQuery('');
                setCatalogPage(1);
              }}
              onSelectProduct={(prod) => {
                setSelectedProductSlug(prod.slug);
                setView('product');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAddToCart={(prod) => handleAddToCart(prod, 1)}
              onToggleWishlist={handleToggleWishlist}
              onOpenAdmin={() => handleNavigate('admin')}
            />

            {/* Editable Special Offers Section */}
            {storefront && storefront.promotions.length > 0 && (
              <section id="offers" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
                <h2 className="font-display text-2xl font-bold text-[#141414]">
                  {settings.offers_section_title || 'Active Storefront Offers'}
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {storefront.promotions.map((offer) => (
                    <div
                      key={offer.id}
                      className="lg:col-span-12 bg-white border border-zinc-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
                    >
                      <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-between space-y-5">
                        <div className="space-y-3">
                          {offer.badge_text && (
                            <div className="text-xs font-mono font-semibold text-[#FF5A1F]">
                              {offer.badge_text}
                            </div>
                          )}
                          <h3 className="font-display text-2xl font-bold text-[#141414]">{offer.title}</h3>
                          <p className="text-sm text-zinc-600 leading-relaxed">{offer.subtitle}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {offer.discount_code && (
                            <button
                              type="button"
                              onClick={() => {
                                setPromoCode(offer.discount_code);
                                void loadCart(offer.discount_code);
                                setCartDrawerOpen(true);
                              }}
                              className="px-4 py-2.5 text-xs font-mono font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#141414] rounded-lg inline-flex items-center gap-2 cursor-pointer"
                            >
                              <Tag className="w-3.5 h-3.5 text-[#FF5A1F]" />
                              Apply {offer.discount_code}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleNavigate('catalog')}
                            className="px-5 py-2.5 text-xs font-semibold bg-[#141414] hover:bg-[#FF5A1F] text-white rounded-lg transition-colors cursor-pointer"
                          >
                            {offer.cta_label || 'Shop Offer'}
                          </button>
                        </div>
                      </div>
                      <div className="lg:col-span-6 min-h-[220px] bg-zinc-100">
                        <img
                          src={offer.image_url || settings.offer_banner_image_url}
                          alt={offer.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Brand Showcase */}
            {brandsShowcase.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
                <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-5">
                  <div className="text-xs font-semibold text-zinc-500">Supported Hardware Brands</div>
                  <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                    {brandsShowcase.map((brand) => (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => {
                          setSelectedBrand(brand);
                          setCatalogPage(1);
                          document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="font-display text-lg font-bold text-zinc-700 hover:text-[#FF5A1F] transition-colors cursor-pointer"
                      >
                        {brand}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        {view === 'product' && selectedProductSlug && (
          <ProductDetailView
            productIdOrSlug={selectedProductSlug}
            customer={customer}
            wishlistIds={wishlistIds}
            onBack={() => setView('home')}
            onSelectProduct={(prod) => {
              setSelectedProductSlug(prod.slug);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {view === 'checkout' && (
          <CheckoutView
            customer={customer}
            cart={cart}
            buyNowItem={buyNowItem}
            promoCode={promoCode}
            paymentProvider={storefront?.paymentConfig.provider || 'manual'}
            onBack={() => {
              setBuyNowItem(null);
              setView('home');
            }}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOrderCompleted={async () => {
              setBuyNowItem(null);
              await loadCart('');
              await loadCustomerExtras(customer);
              setView('profile');
            }}
          />
        )}

        {view === 'profile' && customer && (
          <ProfileView
            customer={customer}
            wishlist={wishlist}
            wishlistIds={wishlistIds}
            onUpdateCustomer={(u) => setCustomer(u)}
            onLogout={handleLogout}
            onSelectProduct={(prod) => {
              setSelectedProductSlug(prod.slug);
              setView('product');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onAddToCart={(prod) => handleAddToCart(prod, 1)}
            onToggleWishlist={handleToggleWishlist}
          />
        )}
      </main>

      <Footer settings={settings} onNavigate={handleNavigate} />

      <CartDrawer
        open={cartDrawerOpen}
        cart={cart}
        promoCode={promoCode}
        onPromoChange={setPromoCode}
        onApplyPromo={() => void loadCart(promoCode)}
        onUpdateQty={async (productId, qty) => {
          const updated = await apiRequest<CartSummary>(`/api/cart/${productId}`, {
            method: 'PATCH',
            body: JSON.stringify({ quantity: qty }),
          });
          setCart(updated);
        }}
        onRemoveItem={async (productId) => {
          const updated = await apiRequest<CartSummary>(`/api/cart/${productId}`, { method: 'DELETE' });
          setCart(updated);
        }}
        onClose={() => setCartDrawerOpen(false)}
        onCheckout={() => {
          setCartDrawerOpen(false);
          setBuyNowItem(null);
          setView('checkout');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <AuthModal
        open={authModalOpen}
        devOtpMode={Boolean(storefront?.authConfig.devOtpMode)}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={async (user) => {
          setCustomer(user);
          await loadCart(promoCode);
          await loadCustomerExtras(user);
        }}
      />
    </div>
  );
}
