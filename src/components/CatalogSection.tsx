import React, { useState } from 'react';
import {
  BatteryCharging,
  Cable,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Gamepad2,
  HardDrive,
  Headphones,
  Home,
  Keyboard,
  Laptop,
  Monitor,
  Printer,
  Router,
  SlidersHorizontal,
  Smartphone,
  Speaker,
  Tablet,
  Watch,
} from 'lucide-react';
import type { Category, Product } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface CatalogSectionProps {
  categories: Category[];
  products: Product[];
  total: number;
  page: number;
  totalPages: number;
  loading: boolean;
  brands: Array<{ brand: string; count: number }>;
  selectedCategory: string;
  selectedBrand: string;
  selectedFlag: string;
  minPrice: string;
  maxPrice: string;
  sortBy: string;
  searchQuery: string;
  wishlistIds: Set<number>;
  onCategoryChange: (slug: string) => void;
  onBrandChange: (brand: string) => void;
  onFlagChange: (flag: string) => void;
  onPriceChange: (min: string, max: string) => void;
  onSortChange: (sort: string) => void;
  onSearchChange: (q: string) => void;
  onPageChange: (p: number) => void;
  onClearFilters: () => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product) => void;
  onToggleWishlist: (p: Product) => void;
  onOpenAdmin: () => void;
}

export function getCategoryIcon(slug: string) {
  switch (slug) {
    case 'smartphones':
    case 'mobile-accessories':
      return Smartphone;
    case 'laptops':
      return Laptop;
    case 'tablets':
      return Tablet;
    case 'smart-watches':
      return Watch;
    case 'headphones':
    case 'earbuds':
      return Headphones;
    case 'bluetooth-speakers':
    case 'speakers':
      return Speaker;
    case 'gaming-accessories':
    case 'gaming-consoles':
      return Gamepad2;
    case 'computer-accessories':
    case 'monitors':
      return Monitor;
    case 'keyboards-and-mice':
      return Keyboard;
    case 'printers':
      return Printer;
    case 'cameras':
      return Camera;
    case 'power-banks':
      return BatteryCharging;
    case 'chargers-and-cables':
      return Cable;
    case 'storage-devices':
      return HardDrive;
    case 'smart-home-devices':
      return Home;
    case 'networking-devices':
      return Router;
    default:
      return Cpu;
  }
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  categories,
  products,
  total,
  page,
  totalPages,
  loading,
  brands,
  selectedCategory,
  selectedBrand,
  selectedFlag,
  minPrice,
  maxPrice,
  sortBy,
  searchQuery,
  wishlistIds,
  onCategoryChange,
  onBrandChange,
  onFlagChange,
  onPriceChange,
  onSortChange,
  onSearchChange,
  onPageChange,
  onClearFilters,
  onSelectProduct,
  onAddToCart,
  onToggleWishlist,
  onOpenAdmin,
}) => {
  const [catImgErrors, setCatImgErrors] = useState<Record<number, boolean>>({});
  const hasActiveFilters = Boolean(
    (selectedCategory && selectedCategory !== 'all') ||
      (selectedBrand && selectedBrand !== 'all') ||
      selectedFlag ||
      minPrice ||
      maxPrice ||
      searchQuery
  );

  return (
    <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-14">
      {/* 20 Hardware Categories Visual Showcase */}
      <div id="categories" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#141414]">
              Explore by Hardware Category
            </h2>
            <p className="text-sm text-zinc-500 mt-1">
              {categories.length} specialized electronics &amp; accessories departments
            </p>
          </div>
          {selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => onCategoryChange('all')}
              className="text-xs font-semibold text-[#FF5A1F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Show all categories
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {categories.map((cat) => {
            const Icon = getCategoryIcon(cat.slug);
            const isActive = selectedCategory === cat.slug;
            const showImage = Boolean(cat.image_url) && !catImgErrors[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(isActive ? 'all' : cat.slug)}
                className={`group text-left rounded-xl border transition-all cursor-pointer overflow-hidden flex flex-col ${
                  isActive
                    ? 'bg-[#141414] text-white border-[#141414] shadow-md'
                    : 'bg-white text-[#141414] border-zinc-200 hover:border-zinc-400 hover:shadow-sm'
                }`}
              >
                <div
                  className={`h-24 w-full flex items-center justify-center p-3 overflow-hidden ${
                    isActive ? 'bg-zinc-900' : 'bg-[#F4F4F5]'
                  }`}
                >
                  {showImage ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setCatImgErrors((prev) => ({ ...prev, [cat.id]: true }))}
                      className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <Icon className={`w-7 h-7 ${isActive ? 'text-[#FF5A1F]' : 'text-zinc-600'}`} />
                  )}
                </div>
                <div className="p-3.5 space-y-1 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-bold leading-snug line-clamp-1">{cat.name}</div>
                    {cat.description && (
                      <p className={`text-[11px] line-clamp-1 mt-0.5 ${isActive ? 'text-zinc-300' : 'text-zinc-500'}`}>
                        {cat.description}
                      </p>
                    )}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums pt-1 ${isActive ? 'text-[#FF5A1F]' : 'text-zinc-500'}`}>
                    {cat.product_count} {cat.product_count === 1 ? 'product' : 'products'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-zinc-200">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: '', label: 'All Hardware' },
              { id: 'featured', label: 'Featured' },
              { id: 'trending', label: 'Trending' },
              { id: 'best_seller', label: 'Best Sellers' },
              { id: 'new_arrival', label: 'New Arrivals' },
              { id: 'recommended', label: 'Recommended' },
              { id: 'deals', label: 'Deals' },
            ].map((tab) => (
              <button
                key={tab.id || 'all'}
                type="button"
                onClick={() => onFlagChange(tab.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedFlag === tab.id
                    ? 'bg-[#141414] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="tabular-nums font-medium text-zinc-700">{total} products</span>
            </div>

            <select
              value={selectedBrand}
              onChange={(e) => onBrandChange(e.target.value)}
              aria-label="Filter by brand"
              className="px-3 py-2 text-xs font-medium bg-white border border-zinc-200 rounded-lg text-[#141414] outline-none"
            >
              <option value="all">All Brands</option>
              {brands.map((b) => (
                <option key={b.brand} value={b.brand}>
                  {b.brand} ({b.count})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                placeholder="Min ₹"
                value={minPrice}
                onChange={(e) => onPriceChange(e.target.value, maxPrice)}
                className="w-24 px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg tabular-nums outline-none"
              />
              <span className="text-zinc-400 text-xs">–</span>
              <input
                type="number"
                min="0"
                placeholder="Max ₹"
                value={maxPrice}
                onChange={(e) => onPriceChange(minPrice, e.target.value)}
                className="w-24 px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg tabular-nums outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              aria-label="Sort products"
              className="px-3 py-2 text-xs font-medium bg-white border border-zinc-200 rounded-lg text-[#141414] outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="popularity">Sort: Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="text-xs font-semibold text-[#FF5A1F] hover:underline whitespace-nowrap cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Search query status */}
        {searchQuery && (
          <div className="flex items-center justify-between bg-zinc-100 px-4 py-2.5 rounded-lg text-xs">
            <span>
              Showing results for <strong className="text-[#141414]">"{searchQuery}"</strong>
            </span>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
            >
              Clear search
            </button>
          </div>
        )}

        {/* Product Grid / Loading / Empty State */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="bg-white border border-zinc-200 rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-zinc-100" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-zinc-200 rounded" />
                  <div className="h-4 w-3/4 bg-zinc-200 rounded" />
                  <div className="h-9 w-full bg-zinc-200 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-4">
            <div className="w-12 h-12 rounded-xl bg-zinc-100 text-zinc-600 flex items-center justify-center mx-auto">
              <Cpu className="w-6 h-6" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#141414]">
              {hasActiveFilters ? 'No matching hardware found' : 'No active listings in this view'}
            </h3>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {hasActiveFilters
                ? 'Try clearing or adjusting your active category, brand, or price range filters.'
                : 'Add products or import your bulk CSV inventory via the GadgetKart Admin Console.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Clear All Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#FF5A1F] text-white rounded-lg hover:bg-[#E5480F] transition-colors cursor-pointer"
                >
                  Open Admin Console
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isWishlisted={wishlistIds.has(product.id)}
                  onSelect={onSelectProduct}
                  onAddToCart={onAddToCart}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-zinc-200">
                <span className="text-xs text-zinc-500 tabular-nums">
                  Page {page} of {totalPages} · {total} products
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="px-3 py-2 text-xs font-medium bg-white border border-zinc-200 rounded-lg disabled:opacity-40 hover:bg-zinc-50 flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="px-3 py-2 text-xs font-medium bg-white border border-zinc-200 rounded-lg disabled:opacity-40 hover:bg-zinc-50 flex items-center gap-1 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
