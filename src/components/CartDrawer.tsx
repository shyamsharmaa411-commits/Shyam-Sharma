import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, Cpu, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartSummary } from '../types.ts';
import { formatInr } from '../lib/format.ts';

interface CartDrawerProps {
  open: boolean;
  cart: CartSummary | null;
  promoCode: string;
  onPromoChange: (code: string) => void;
  onApplyPromo: () => void;
  onUpdateQty: (productId: number, qty: number) => void;
  onRemoveItem: (productId: number) => void;
  onClose: () => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  cart,
  promoCode,
  onPromoChange,
  onApplyPromo,
  onUpdateQty,
  onRemoveItem,
  onClose,
  onCheckout,
}) => {
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});
  if (!open) return null;

  const items = cart?.items || [];
  const remainingForFreeShipping = Math.max(
    0,
    (cart?.free_shipping_threshold_paise || 199900) - (cart?.subtotal_paise || 0)
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-zinc-200">
        <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#141414]" />
            <h2 className="font-display text-lg font-bold text-[#141414]">
              Shopping Cart ({items.reduce((acc, i) => acc + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-1.5 text-zinc-500 hover:text-[#141414] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {items.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-zinc-300 mx-auto" />
              <p className="text-sm font-medium text-zinc-700">Your GadgetKart bag is empty.</p>
              <p className="text-xs text-zinc-500">Explore our hardware catalogue to add items.</p>
            </div>
          ) : (
            <>
              {cart?.has_demo_pricing && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 leading-relaxed">
                  <strong>Demo / Sample Pricing:</strong> Sample catalogue items are priced at ₹1 for demonstration. Update real INR prices in Admin Console before accepting commercial orders.
                </div>
              )}

              <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-xs text-zinc-700">
                {remainingForFreeShipping === 0
                  ? 'Your order qualifies for complimentary insured India delivery.'
                  : `Add ${formatInr(remainingForFreeShipping)} more for complimentary shipping.`}
              </div>

              <div className="divide-y divide-zinc-200">
                {items.map((item) => {
                  const p = item.product;
                  return (
                    <div key={p.id} className="py-4 flex gap-4">
                      <div className="w-20 h-20 rounded-xl bg-[#F4F4F5] border border-zinc-200 p-2 flex items-center justify-center shrink-0">
                        {p.primary_image && !imgErrors[p.id] ? (
                          <img
                            src={p.primary_image}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            onError={() => setImgErrors((prev) => ({ ...prev, [p.id]: true }))}
                            className="max-w-full max-h-full w-auto h-auto object-contain"
                          />
                        ) : (
                          <Cpu className="w-6 h-6 text-zinc-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] text-zinc-500 truncate">
                              {p.brand} {p.model ? `· ${p.model}` : ''}
                            </div>
                            <div className="text-sm font-semibold text-[#141414] line-clamp-2">{p.name}</div>
                            {p.is_demo_pricing && (
                              <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#FF5A1F] mt-0.5">
                                Demo / Sample Pricing
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(p.id)}
                            aria-label={`Remove ${p.name}`}
                            className="text-zinc-400 hover:text-red-600 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {!item.in_stock && (
                          <div className="flex items-center gap-1.5 text-[11px] text-red-600 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Only {p.stock_quantity} available
                          </div>
                        )}

                        <div className="flex items-center justify-between">
                          <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(p.id, item.quantity - 1)}
                              className="p-1.5 text-zinc-600 hover:text-[#141414] cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-mono font-semibold tabular-nums">{item.quantity}</span>
                            <button
                              type="button"
                              disabled={item.quantity >= p.stock_quantity}
                              onClick={() => onUpdateQty(p.id, item.quantity + 1)}
                              className="p-1.5 text-zinc-600 hover:text-[#141414] disabled:opacity-40 cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-sm font-semibold text-[#141414] tabular-nums">
                            {formatInr(item.line_total_paise)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {items.length > 0 && cart && (
          <div className="border-t border-zinc-200 px-6 py-5 bg-zinc-50 space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Promo code (e.g. STUDIO10)"
                value={promoCode}
                onChange={(e) => onPromoChange(e.target.value.toUpperCase())}
                className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-white border border-zinc-200 rounded-lg outline-none focus:border-zinc-400"
              />
              <button
                type="button"
                onClick={onApplyPromo}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-zinc-300 hover:border-[#141414] rounded-lg cursor-pointer"
              >
                Apply
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#141414]">{formatInr(cart.subtotal_paise)}</span>
              </div>
              {cart.discount_paise > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo ({cart.applied_promo?.code})</span>
                  <span className="tabular-nums font-semibold">-{formatInr(cart.discount_paise)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Shipping</span>
                <span className="tabular-nums font-medium text-[#141414]">
                  {cart.shipping_paise === 0 ? 'Free' : formatInr(cart.shipping_paise)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#141414] pt-2 border-t border-zinc-200">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatInr(cart.total_paise)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={cart.has_stock_issue}
              onClick={onCheckout}
              className="w-full py-3 px-5 text-sm font-semibold bg-[#FF5A1F] hover:bg-[#E5480F] text-white rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
