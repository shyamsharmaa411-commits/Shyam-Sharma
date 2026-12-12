import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Cpu, Heart, Minus, Plus, ShieldCheck, ShoppingBag, Star, Tag } from 'lucide-react';
import type { CustomerUser, Product, Promotion, Review } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { calcDiscountPercent, formatDateTime, formatInr } from '../lib/format.ts';
import { ProductCard } from './ProductCard.tsx';

interface ProductDetailViewProps {
  productIdOrSlug: string | number;
  customer: CustomerUser | null;
  wishlistIds: Set<number>;
  onBack: () => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product, quantity: number) => void;
  onBuyNow: (p: Product, quantity: number) => void;
  onToggleWishlist: (p: Product) => void;
  onOpenAuth: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  productIdOrSlug,
  customer,
  wishlistIds,
  onBack,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onOpenAuth,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [offers, setOffers] = useState<Promotion[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [quantity, setQuantity] = useState(1);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewNotice, setReviewNotice] = useState('');

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{
        product: Product;
        reviews: Review[];
        related: Product[];
        offers: Promotion[];
      }>(`/api/products/${productIdOrSlug}`);
      setProduct(data.product);
      setReviews(data.reviews);
      setRelated(data.related);
      setOffers(data.offers);
      setActiveImageIdx(0);
      setFailedImages({});
      setQuantity(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load product.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [productIdOrSlug]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!customer) {
      onOpenAuth();
      return;
    }
    setReviewSaving(true);
    setReviewNotice('');
    try {
      await apiRequest(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewNotice('Review published.');
      await loadDetail();
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : 'Failed to publish review.');
    } finally {
      setReviewSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="animate-pulse grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div className="aspect-[4/3] bg-zinc-200 rounded-2xl" />
          <div className="space-y-4">
            <div className="h-4 w-32 bg-zinc-200 rounded" />
            <div className="h-8 w-3/4 bg-zinc-200 rounded" />
            <div className="h-10 w-44 bg-zinc-200 rounded" />
            <div className="h-32 w-full bg-zinc-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-red-600">{error || 'Product not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-xs font-semibold bg-[#141414] text-white rounded-lg cursor-pointer"
        >
          Return to Catalogue
        </button>
      </div>
    );
  }

  const discountPct = calcDiscountPercent(product.original_price_paise, product.selling_price_paise);
  const outOfStock = product.stock_quantity <= 0;
  const activeImageObj = product.images[activeImageIdx];
  const activeImage = activeImageObj && !failedImages[activeImageIdx] ? activeImageObj.image_url : null;
  const specEntries = Object.entries(product.specifications || {});

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 hover:text-[#141414] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Catalogue
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Sticky HD Product Gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
            <div className="aspect-[4/3] bg-[#F4F4F5] border border-zinc-200 rounded-2xl flex items-center justify-center p-6 overflow-hidden">
              {activeImage ? (
                <img
                  src={activeImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((prev) => ({ ...prev, [activeImageIdx]: true }))}
                  className="max-w-full max-h-full w-auto h-auto object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-400">
                  <Cpu className="w-12 h-12 stroke-[1.4]" />
                  <span className="text-xs font-mono uppercase tracking-wider">{product.sku}</span>
                </div>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-20 h-20 rounded-xl border bg-[#F4F4F5] p-1.5 shrink-0 flex items-center justify-center cursor-pointer transition-all ${
                      idx === activeImageIdx ? 'border-[#FF5A1F] ring-2 ring-[#FF5A1F]/20' : 'border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {!failedImages[idx] ? (
                      <img
                        src={img.image_url}
                        alt={`${product.name} view ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [idx]: true }))}
                        className="max-w-full max-h-full w-auto h-auto object-contain"
                      />
                    ) : (
                      <Cpu className="w-5 h-5 text-zinc-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <span className="font-semibold text-[#141414]">{product.brand}</span>
                <span aria-hidden="true">·</span>
                <span>{product.category_name}</span>
                {product.model && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-zinc-700">{product.model}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#141414] leading-tight">
                {product.name}
              </h1>
            </div>

            <div className="pb-5 border-b border-zinc-200 space-y-2.5">
              {product.is_demo_pricing && (
                <div className="bg-amber-50 border-l-4 border-[#FF5A1F] px-3.5 py-2.5 text-xs text-zinc-800 leading-relaxed">
                  <span className="font-mono font-bold uppercase tracking-wider text-[#FF5A1F] block mb-0.5">
                    Demo / Sample Pricing
                  </span>
                  This sample catalogue product is priced at ₹1 for demonstration and test checkout. Set real commercial INR pricing in the Admin Console before accepting live customer orders.
                </div>
              )}

              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="text-3xl font-bold text-[#141414] tabular-nums">
                  {formatInr(product.selling_price_paise)}
                </span>
                {discountPct > 0 && (
                  <>
                    <span className="text-base text-zinc-400 line-through tabular-nums">
                      {formatInr(product.original_price_paise)}
                    </span>
                    <span className="text-sm font-semibold text-[#FF5A1F] tabular-nums">
                      Save {discountPct}%
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-zinc-500">Inclusive of all Indian GST taxes</p>
            </div>

            {product.description && (
              <p className="text-sm text-zinc-700 leading-relaxed">{product.description}</p>
            )}

            {/* Offers */}
            {offers.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#141414]">Available Checkout Offers</div>
                <div className="space-y-2">
                  {offers.map((offer) => (
                    <div key={offer.id} className="flex items-start gap-2.5 p-3 bg-zinc-50 border border-zinc-200 rounded-lg text-xs">
                      <Tag className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[#141414] font-mono">{offer.discount_code}</span>
                        <span className="text-zinc-600"> — {offer.discount_percent}% off ({offer.title})</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stock & Warranty */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <span className={`font-semibold ${outOfStock ? 'text-red-600' : 'text-emerald-700'}`}>
                  {outOfStock ? 'Currently Out of Stock' : `In Stock (${product.stock_quantity} available)`}
                </span>
              </div>
              <div className="flex items-center gap-2 text-zinc-600">
                <ShieldCheck className="w-4 h-4 text-zinc-700 shrink-0" />
                <span>{product.warranty_info}</span>
              </div>
            </div>

            {/* Quantity + CTAs */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-4">
                <span className="text-xs font-semibold text-zinc-700">Quantity</span>
                <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                  <button
                    type="button"
                    disabled={quantity <= 1 || outOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-zinc-600 hover:text-[#141414] disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-4 text-sm font-mono font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    disabled={quantity >= product.stock_quantity || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(product.stock_quantity, q + 1))}
                    className="p-2.5 text-zinc-600 hover:text-[#141414] disabled:opacity-40 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onAddToCart(product, quantity)}
                  className="py-3 px-5 text-sm font-semibold rounded-lg border border-[#141414] text-[#141414] hover:bg-zinc-50 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Add to Cart
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onBuyNow(product, quantity)}
                  className="py-3 px-5 text-sm font-semibold rounded-lg bg-[#FF5A1F] hover:bg-[#E5480F] text-white disabled:opacity-40 cursor-pointer"
                >
                  Buy Now
                </button>
              </div>

              <button
                type="button"
                onClick={() => onToggleWishlist(product)}
                className="w-full py-2.5 px-4 text-xs font-semibold text-zinc-700 hover:text-[#141414] border border-zinc-200 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${wishlistIds.has(product.id) ? 'fill-[#FF5A1F] text-[#FF5A1F]' : ''}`} />
                {wishlistIds.has(product.id) ? 'Saved in Wishlist' : 'Add to Wishlist'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Specifications & Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#141414]">Technical Specifications</h2>
          {specEntries.length > 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200">
              {product.model && (
                <div className="grid grid-cols-2 gap-4 px-4 py-3 text-xs">
                  <span className="font-medium text-zinc-500">Model Number</span>
                  <span className="font-mono text-[#141414] text-right">{product.model}</span>
                </div>
              )}
              {specEntries.map(([k, v]) => (
                <div key={k} className="grid grid-cols-2 gap-4 px-4 py-3 text-xs">
                  <span className="font-medium text-zinc-500">{k}</span>
                  <span className="font-mono text-[#141414] text-right">{String(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-zinc-500 bg-white border border-zinc-200 rounded-xl p-5">
              Detailed manufacturer specification sheet has not been attached to this SKU yet.
            </p>
          )}
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#141414]">
              Customer Reviews ({reviews.length})
            </h2>
          </div>

          {reviews.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-6 text-sm text-zinc-500">
              No customer reviews yet. Only genuine customer submissions appear here.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#141414]">{rev.customer_name}</span>
                      {rev.is_verified_purchase && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Check className="w-3.5 h-3.5" />
                          Verified Buyer
                        </span>
                      )}
                      <span className="text-zinc-400">·</span>
                      <span className="text-zinc-500">{formatDateTime(rev.created_at)}</span>
                    </div>
                    <div className="flex items-center gap-0.5 text-[#FF5A1F]">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="w-3.5 h-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <h4 className="text-sm font-semibold text-[#141414]">{rev.title}</h4>
                  <p className="text-sm text-zinc-600 leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}

          {/* Review Submission Form */}
          <form onSubmit={handleSubmitReview} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#141414]">Write a Review</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-600">Rating:</span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className={`p-1 cursor-pointer ${star <= reviewRating ? 'text-[#FF5A1F]' : 'text-zinc-300'}`}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              placeholder="Headline (e.g., Solid build quality & battery life)"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg outline-none focus:border-zinc-400"
            />
            <textarea
              required
              rows={3}
              placeholder="Share your genuine hands-on experience..."
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg outline-none focus:border-zinc-400"
            />
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-zinc-500">{reviewNotice}</span>
              <button
                type="submit"
                disabled={reviewSaving}
                className="px-4 py-2 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
              >
                {customer ? (reviewSaving ? 'Submitting...' : 'Submit Review') : 'Sign In to Review'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <div className="space-y-6 pt-6 border-t border-zinc-200">
          <h2 className="font-display text-xl font-bold text-[#141414]">Related Hardware</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                isWishlisted={wishlistIds.has(item.id)}
                onSelect={onSelectProduct}
                onAddToCart={(p) => onAddToCart(p, 1)}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
