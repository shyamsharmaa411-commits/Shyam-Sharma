import React, { useState } from 'react';
import { Cpu, Heart, Plus } from 'lucide-react';
import type { Product } from '../types.ts';
import { calcDiscountPercent, formatInr } from '../lib/format.ts';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  onSelect,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const discountPct = calcDiscountPercent(product.original_price_paise, product.selling_price_paise);
  const outOfStock = product.stock_quantity <= 0;

  return (
    <article className="group bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-zinc-300">
      <div className="relative aspect-[4/3] bg-[#F4F4F5] flex items-center justify-center overflow-hidden p-4 border-b border-zinc-100">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="w-full h-full flex items-center justify-center cursor-pointer"
          aria-label={`View ${product.name}`}
        >
          {product.primary_image && !imgFailed ? (
            <img
              src={product.primary_image}
              alt={product.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="max-w-full max-h-full w-auto h-auto object-contain transition-transform duration-300 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-zinc-400 gap-2">
              <Cpu className="w-9 h-9 stroke-[1.5]" />
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                {product.sku}
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(product);
          }}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute top-3 right-3 p-2 rounded-lg border transition-colors cursor-pointer ${
            isWishlisted
              ? 'bg-[#141414] text-white border-[#141414]'
              : 'bg-white/95 text-zinc-600 border-zinc-200 hover:text-[#141414]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 truncate">
            <span className="font-semibold text-zinc-700">{product.brand}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{product.category_name}</span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left block w-full cursor-pointer"
          >
            <h3 className="font-display text-[15px] font-semibold text-[#141414] leading-snug line-clamp-2 group-hover:text-[#FF5A1F] transition-colors">
              {product.name}
            </h3>
          </button>

          {product.model && (
            <div className="text-[11px] font-mono text-zinc-500 truncate">
              Model {product.model}
            </div>
          )}
        </div>

        <div className="space-y-3">
          {product.is_demo_pricing && (
            <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#FF5A1F] border-l-2 border-[#FF5A1F] pl-2">
              Demo / Sample Pricing
            </div>
          )}

          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-lg font-bold text-[#141414] tabular-nums">
                {formatInr(product.selling_price_paise)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-xs text-zinc-400 line-through tabular-nums">
                    {formatInr(product.original_price_paise)}
                  </span>
                  <span className="text-xs font-semibold text-[#FF5A1F] tabular-nums">
                    {discountPct}% off
                  </span>
                </>
              )}
            </div>
            <span className={`text-[11px] font-medium whitespace-nowrap tabular-nums ${outOfStock ? 'text-red-600' : 'text-zinc-500'}`}>
              {outOfStock ? 'Out of stock' : `${product.stock_quantity} in stock`}
            </span>
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => onAddToCart(product)}
            className={`w-full py-2.5 px-4 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              outOfStock
                ? 'bg-zinc-100 text-zinc-400 cursor-not-allowed'
                : 'bg-[#141414] hover:bg-[#FF5A1F] text-white cursor-pointer'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            {outOfStock ? 'Unavailable' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </article>
  );
};
