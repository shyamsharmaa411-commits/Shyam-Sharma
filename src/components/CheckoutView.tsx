import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, CreditCard, Lock, MapPin, QrCode, Smartphone } from 'lucide-react';
import type { Address, CartSummary, CustomerUser, Product } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';

interface CheckoutViewProps {
  customer: CustomerUser | null;
  cart: CartSummary | null;
  buyNowItem: { product: Product; quantity: number } | null;
  promoCode: string;
  paymentProvider: 'razorpay' | 'cashfree' | 'manual';
  onBack: () => void;
  onOpenAuth: () => void;
  onOrderCompleted: (orderNumber: string) => void;
}

const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  customer,
  cart,
  buyNowItem,
  promoCode,
  paymentProvider,
  onBack,
  onOpenAuth,
  onOrderCompleted,
}) => {
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [fullName, setFullName] = useState(customer?.name || '');
  const [mobile, setMobile] = useState(customer?.mobile?.replace(/^\+91/, '') || '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Karnataka');
  const [pinCode, setPinCode] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [createdOrder, setCreatedOrder] = useState<{
    orderNumber: string;
    totalPaise: number;
    payment: {
      mode: string;
      upiId?: string;
      merchantName?: string;
      upiIntentUri?: string;
      amountInr?: string;
      keyId?: string;
      providerOrderId?: string;
      paymentSessionId?: string;
    };
  } | null>(null);

  const [utrInput, setUtrInput] = useState('');
  const [utrSubmitted, setUtrSubmitted] = useState(false);
  const [utrLoading, setUtrLoading] = useState(false);

  useEffect(() => {
    if (!customer) return;
    setFullName((prev) => prev || customer.name);
    setMobile((prev) => prev || customer.mobile.replace(/^\+91/, ''));
    apiRequest<{ addresses: Address[] }>('/api/customer/addresses')
      .then((res) => {
        setSavedAddresses(res.addresses);
        const def = res.addresses.find((a) => a.is_default) || res.addresses[0];
        if (def) {
          setFullName(def.full_name);
          setMobile(def.mobile.replace(/^\+91/, ''));
          setLine1(def.line1);
          setLine2(def.line2);
          setLandmark(def.landmark);
          setCity(def.city);
          setState(def.state);
          setPinCode(def.pin_code);
        }
      })
      .catch(() => undefined);
  }, [customer]);

  const applySavedAddress = (a: Address) => {
    setFullName(a.full_name);
    setMobile(a.mobile.replace(/^\+91/, ''));
    setLine1(a.line1);
    setLine2(a.line2);
    setLandmark(a.landmark);
    setCity(a.city);
    setState(a.state);
    setPinCode(a.pin_code);
  };

  const summaryItems = buyNowItem
    ? [
        {
          product: buyNowItem.product,
          quantity: buyNowItem.quantity,
          line_total_paise: buyNowItem.product.selling_price_paise * buyNowItem.quantity,
        },
      ]
    : cart?.items || [];

  const subtotalPaise = buyNowItem
    ? buyNowItem.product.selling_price_paise * buyNowItem.quantity
    : cart?.subtotal_paise || 0;
  const discountPaise = buyNowItem ? 0 : cart?.discount_paise || 0;
  const shippingPaise =
    subtotalPaise >= (cart?.free_shipping_threshold_paise || 199900) ? 0 : 9900;
  const totalPaise = Math.max(0, subtotalPaise - discountPaise + shippingPaise);
  const hasDemoPricing = summaryItems.some((item) => Boolean(item.product.is_demo_pricing));

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) {
      onOpenAuth();
      return;
    }
    setError('');
    if (!/^\d{6}$/.test(pinCode.trim())) {
      setError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const res = await apiRequest<{
        orderNumber: string;
        totalPaise: number;
        payment: Record<string, unknown>;
      }>('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          address: {
            full_name: fullName,
            mobile: `+91${mobile.replace(/\D/g, '').slice(-10)}`,
            line1,
            line2,
            landmark,
            city,
            state,
            pin_code: pinCode.trim(),
          },
          order_notes: orderNotes,
          promo_code: promoCode,
          payment_method: paymentMethod,
          buy_now_item: buyNowItem ? { productId: buyNowItem.product.id, quantity: buyNowItem.quantity } : undefined,
        }),
      });
      setCreatedOrder({
        orderNumber: res.orderNumber,
        totalPaise: res.totalPaise,
        payment: res.payment as NonNullable<typeof createdOrder>['payment'],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder) return;
    setError('');
    setUtrLoading(true);
    try {
      await apiRequest(`/api/orders/${createdOrder.orderNumber}/manual-utr`, {
        method: 'POST',
        body: JSON.stringify({ utr: utrInput.trim() }),
      });
      setUtrSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit UPI reference.');
    } finally {
      setUtrLoading(false);
    }
  };

  if (!customer) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <Lock className="w-10 h-10 text-[#141414] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#141414]">Verify Mobile Number to Checkout</h1>
        <p className="text-sm text-zinc-600">
          For order security and OTP delivery updates, please sign in with your Indian mobile number before placing an order.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2.5 text-xs font-semibold border border-zinc-300 rounded-lg cursor-pointer"
          >
            Go Back
          </button>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-xs font-semibold bg-[#FF5A1F] text-white rounded-lg cursor-pointer"
          >
            Sign In with Mobile OTP
          </button>
        </div>
      </div>
    );
  }

  if (createdOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-[#FF5A1F] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-mono text-zinc-500">Order Created · Payment Verification Pending</div>
              <h1 className="font-display text-2xl font-bold text-[#141414] mt-0.5">
                Order #{createdOrder.orderNumber}
              </h1>
              <p className="text-sm text-zinc-600 mt-1">
                Payable amount: <strong className="tabular-nums text-[#141414]">{formatInr(createdOrder.totalPaise)}</strong>
              </p>
              {hasDemoPricing && (
                <p className="text-xs font-mono text-[#FF5A1F] mt-1">
                  DEMO / SAMPLE PRICING · Test demonstration order
                </p>
              )}
            </div>
          </div>

          {createdOrder.payment.mode === 'manual' ? (
            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#141414]">
                  <QrCode className="w-4 h-4 text-[#FF5A1F]" />
                  Manual UPI Payment Mode
                </div>
                <span className="text-xs font-mono text-amber-700 font-semibold">Pending Verification</span>
              </div>

              <p className="text-xs text-zinc-600 leading-relaxed">
                Online payment gateway API keys are not configured on this server. Complete your transfer via any Indian UPI app (PhonePe, Google Pay, Paytm, BHIM) and submit your 12-digit UTR below. Your order stays <strong>Pending</strong> until an administrator independently verifies bank receipt.
              </p>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Merchant UPI ID</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(createdOrder.payment.upiId || '')}
                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#141414] hover:text-[#FF5A1F] cursor-pointer"
                  >
                    {createdOrder.payment.upiId}
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Merchant Name</span>
                  <span className="font-medium text-[#141414]">{createdOrder.payment.merchantName}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Exact Amount</span>
                  <span className="font-mono font-bold text-[#141414] tabular-nums">₹{createdOrder.payment.amountInr}</span>
                </div>
                {createdOrder.payment.upiIntentUri && (
                  <a
                    href={createdOrder.payment.upiIntentUri}
                    className="w-full mt-2 py-2.5 px-4 text-xs font-semibold bg-[#141414] text-white rounded-lg flex items-center justify-center gap-2 hover:bg-zinc-800"
                  >
                    <Smartphone className="w-4 h-4" />
                    Open Installed UPI App
                  </a>
                )}
              </div>

              {error && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">{error}</div>}

              {utrSubmitted ? (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg p-3.5">
                  UTR reference <strong className="font-mono">{utrInput}</strong> recorded. Our team will verify the settlement and confirm your order shortly.
                </div>
              ) : (
                <form onSubmit={handleSubmitUtr} className="space-y-3">
                  <label className="block text-xs font-semibold text-zinc-700">
                    Submit UPI Transaction Reference / UTR Number
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={10}
                      maxLength={32}
                      placeholder="e.g. 432198765432"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value.toUpperCase())}
                      className="flex-1 px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
                    />
                    <button
                      type="submit"
                      disabled={utrLoading}
                      className="px-4 py-2.5 text-xs font-semibold bg-[#FF5A1F] hover:bg-[#E5480F] text-white rounded-lg cursor-pointer"
                    >
                      {utrLoading ? 'Submitting...' : 'Submit UTR'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 space-y-3 text-xs text-zinc-700">
              <div className="font-semibold text-[#141414]">
                Gateway Order Initialized ({createdOrder.payment.mode.toUpperCase()})
              </div>
              <p>
                Provider Order ID: <span className="font-mono font-semibold">{createdOrder.payment.providerOrderId}</span>. Payment confirmation completes automatically upon cryptographic signature &amp; webhook verification.
              </p>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => onOrderCompleted(createdOrder.orderNumber)}
              className="px-5 py-2.5 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              View Order in Profile
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 hover:text-[#141414] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Shopping
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <form onSubmit={handlePlaceOrder} className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#141414]">Delivery &amp; Payment</h1>
            <p className="text-xs text-zinc-500 mt-1">
              Signed in with verified mobile <span className="font-mono font-semibold text-[#141414]">{customer.mobile}</span>
            </p>
          </div>

          {savedAddresses.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-700">Saved Addresses</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(addr)}
                    className="text-left p-3 border border-zinc-200 hover:border-[#141414] rounded-xl text-xs space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-[#141414]">
                      <MapPin className="w-3.5 h-3.5 text-[#FF5A1F]" />
                      {addr.full_name}
                    </div>
                    <div className="text-zinc-600 line-clamp-1">
                      {addr.line1}, {addr.city} - {addr.pin_code}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-3">{error}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Recipient Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Delivery Mobile (+91) *</label>
              <input
                type="tel"
                required
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700">Flat / House No., Building, Street *</label>
            <input
              type="text"
              required
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Area / Sector</label>
              <input
                type="text"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Landmark</label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">State *</label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none bg-white focus:border-[#141414]"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">PIN Code *</label>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={6}
                placeholder="560038"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700">Order Notes (Optional)</label>
            <input
              type="text"
              placeholder="Delivery instructions or GSTIN note"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-zinc-200">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-700">Payment Method (India)</label>
              <span className="text-[11px] font-mono text-zinc-500">
                Mode: {paymentProvider === 'manual' ? 'Manual UPI Verification' : paymentProvider.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {['UPI', 'UPI QR', 'UPI Intent', 'Debit Card', 'Credit Card', 'Net Banking'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                    paymentMethod === m
                      ? 'bg-[#141414] text-white border-[#141414]'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{m}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || summaryItems.length === 0}
            className="w-full py-3.5 px-6 text-sm font-semibold bg-[#FF5A1F] hover:bg-[#E5480F] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-40"
          >
            {submitting ? 'Creating Verified Order...' : `Place Order · ${formatInr(totalPaise)}`}
          </button>
        </form>

        {/* Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="font-display text-lg font-bold text-[#141414]">Order Summary</h2>
          {hasDemoPricing && (
            <div className="bg-amber-50 border-l-4 border-[#FF5A1F] p-3 text-xs text-zinc-800 leading-relaxed">
              <strong className="font-mono uppercase tracking-wider text-[#FF5A1F] block">Demo / Sample Pricing</strong>
              Your summary contains ₹1 demonstration sample products. Update commercial prices in Admin Console before accepting live orders.
            </div>
          )}
          <div className="divide-y divide-zinc-200">
            {summaryItems.map((item) => (
              <div key={item.product.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#141414] truncate">{item.product.name}</div>
                  <div className="text-zinc-500">
                    Qty {item.quantity} × {formatInr(item.product.selling_price_paise)}
                    {item.product.is_demo_pricing && (
                      <span className="ml-2 font-mono text-[10px] uppercase text-[#FF5A1F]">Demo Price</span>
                    )}
                  </div>
                </div>
                <span className="font-semibold text-[#141414] tabular-nums shrink-0">
                  {formatInr(item.line_total_paise)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-zinc-200 space-y-2 text-xs">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium text-[#141414]">{formatInr(subtotalPaise)}</span>
            </div>
            {discountPaise > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="tabular-nums font-semibold">-{formatInr(discountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-zinc-600">
              <span>Shipping</span>
              <span className="tabular-nums font-medium text-[#141414]">
                {shippingPaise === 0 ? 'Free' : formatInr(shippingPaise)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#141414] pt-2 border-t border-zinc-200">
              <span>Total Payable</span>
              <span className="tabular-nums">{formatInr(totalPaise)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
