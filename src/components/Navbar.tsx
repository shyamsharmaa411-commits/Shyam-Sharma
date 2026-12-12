import React, { useState } from 'react';
import { Bell, Heart, Menu, Search, ShoppingBag, ShieldCheck, User, X } from 'lucide-react';
import type { CustomerUser } from '../types.ts';
import { safeHref } from '../lib/format.ts';

interface NavbarProps {
  settings: Record<string, string>;
  customer: CustomerUser | null;
  cartCount: number;
  wishlistCount: number;
  unreadNotifications: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (view: 'home' | 'catalog' | 'categories' | 'deals' | 'new_arrivals' | 'profile' | 'admin') => void;
  onOpenCart: () => void;
  onOpenAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  settings,
  customer,
  cartCount,
  wishlistCount,
  unreadNotifications,
  searchQuery,
  onSearchChange,
  onNavigate,
  onOpenCart,
  onOpenAuth,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);

  const showAnnouncement = settings.announcement_enabled === '1' && !announcementDismissed && Boolean(settings.announcement_text);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate('catalog');
    setSearchOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200">
      {showAnnouncement && (
        <div className="bg-[#141414] text-white text-xs py-2 px-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="w-4 hidden sm:block" />
            <a
              href={safeHref(settings.announcement_link || '#catalog')}
              onClick={(e) => {
                if ((settings.announcement_link || '#catalog').startsWith('#')) {
                  e.preventDefault();
                  onNavigate('catalog');
                }
              }}
              className="text-center font-medium tracking-wide text-zinc-100 hover:text-[#FF5A1F] transition-colors truncate"
            >
              {settings.announcement_text}
            </a>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-zinc-400 hover:text-white transition-colors shrink-0 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 -ml-2 text-zinc-700 hover:text-[#141414] rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-xl font-extrabold tracking-tight text-[#141414] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.site_name || 'GadgetKart'}
          </button>
        </div>

        {/* Zone 2: Primary Navigation Links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-zinc-600">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            All Products
          </button>
          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className="hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => onNavigate('deals')}
            className="hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            Deals
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new_arrivals')}
            className="hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            New Arrivals
          </button>
        </nav>

        {/* Zone 3: Search, Wishlist, Cart, Account */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products, brands..."
              aria-label="Search products, brands, categories"
              className="w-48 xl:w-64 pl-9 pr-3 py-1.5 text-sm bg-zinc-100 border border-transparent focus:border-zinc-300 focus:bg-white rounded-lg outline-none transition-all text-[#141414] placeholder:text-zinc-500"
            />
          </form>

          <button
            type="button"
            onClick={() => setSearchOpen(!searchOpen)}
            aria-label="Search"
            className="md:hidden p-2.5 text-zinc-700 hover:text-[#141414] rounded-lg"
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => (customer ? onNavigate('profile') : onOpenAuth())}
            aria-label="Wishlist"
            className="relative p-2.5 text-zinc-700 hover:text-[#141414] transition-colors rounded-lg cursor-pointer"
          >
            <Heart className="w-5 h-5" />
            {wishlistCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 text-[10px] font-mono font-semibold bg-[#141414] text-white rounded-full flex items-center justify-center tabular-nums">
                {wishlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Shopping cart"
            className="relative p-2.5 text-zinc-700 hover:text-[#141414] transition-colors rounded-lg cursor-pointer"
          >
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 text-[10px] font-mono font-semibold bg-[#FF5A1F] text-white rounded-full flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          {customer ? (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="relative flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#141414] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline max-w-[110px] truncate">{customer.name || customer.mobile}</span>
              {unreadNotifications > 0 && (
                <span className="flex items-center gap-0.5 text-[#FF5A1F] font-mono tabular-nums">
                  <Bell className="w-3.5 h-3.5" />
                  {unreadNotifications}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#141414] hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Mobile Expandable Search */}
      {searchOpen && (
        <div className="md:hidden px-4 pb-3 border-t border-zinc-100 bg-white">
          <form onSubmit={handleSearchSubmit} className="relative pt-2">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products, brands, categories..."
              autoFocus
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-zinc-100 rounded-lg outline-none text-[#141414]"
            />
          </form>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-zinc-200 bg-white px-4 py-4 space-y-1">
          {[
            { label: 'Home', target: 'home' as const },
            { label: 'All Products', target: 'catalog' as const },
            { label: 'Categories', target: 'categories' as const },
            { label: 'Deals', target: 'deals' as const },
            { label: 'New Arrivals', target: 'new_arrivals' as const },
          ].map((item) => (
            <button
              key={item.target}
              type="button"
              onClick={() => {
                onNavigate(item.target);
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3 py-3 text-sm font-medium text-zinc-800 hover:bg-zinc-50 rounded-lg"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => {
                onNavigate('admin');
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-3 text-sm font-medium text-zinc-600 hover:text-[#141414] rounded-lg"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin Console
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
