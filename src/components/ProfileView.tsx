import React, { useEffect, useState } from 'react';
import { Bell, Heart, LogOut, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import type { Address, AppNotification, CustomerUser, Order, Product } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { formatDateTime, formatInr } from '../lib/format.ts';
import { ProductCard } from './ProductCard.tsx';

interface ProfileViewProps {
  customer: CustomerUser;
  wishlist: Product[];
  wishlistIds: Set<number>;
  onUpdateCustomer: (u: CustomerUser) => void;
  onLogout: () => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product) => void;
  onToggleWishlist: (p: Product) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  customer,
  wishlist,
  wishlistIds,
  onUpdateCustomer,
  onLogout,
  onSelectProduct,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [tab, setTab] = useState<'orders' | 'addresses' | 'wishlist' | 'notifications' | 'settings'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email);
  const [profileMsg, setProfileMsg] = useState('');

  const [newAddr, setNewAddr] = useState({
    full_name: customer.name || '',
    mobile: customer.mobile.replace(/^\+91/, ''),
    line1: '',
    line2: '',
    landmark: '',
    city: '',
    state: 'Karnataka',
    pin_code: '',
    is_default: true,
  });
  const [addrError, setAddrError] = useState('');

  const loadData = async () => {
    const [ordRes, addrRes, notifRes] = await Promise.all([
      apiRequest<{ orders: Order[] }>('/api/orders'),
      apiRequest<{ addresses: Address[] }>('/api/customer/addresses'),
      apiRequest<{ notifications: AppNotification[] }>('/api/notifications'),
    ]);
    setOrders(ordRes.orders);
    setAddresses(addrRes.addresses);
    setNotifications(notifRes.notifications);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    const res = await apiRequest<{ user: CustomerUser }>('/api/customer/me', {
      method: 'PATCH',
      body: JSON.stringify({ name, email }),
    });
    onUpdateCustomer(res.user);
    setProfileMsg('Account details updated.');
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError('');
    try {
      await apiRequest('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify(newAddr),
      });
      setNewAddr({
        full_name: customer.name || '',
        mobile: customer.mobile.replace(/^\+91/, ''),
        line1: '',
        line2: '',
        landmark: '',
        city: '',
        state: 'Karnataka',
        pin_code: '',
        is_default: false,
      });
      await loadData();
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Unable to save address.');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    await apiRequest(`/api/customer/addresses/${id}`, { method: 'DELETE' });
    await loadData();
  };

  const handleMarkNotificationsRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await loadData();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141414]">
            {customer.name || 'Customer Account'}
          </h1>
          <p className="text-xs font-mono text-zinc-500 mt-1">
            Verified Mobile: {customer.mobile} {customer.email ? `· ${customer.email}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-zinc-300 rounded-lg hover:bg-zinc-50 self-start cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'orders' as const, label: `Orders (${orders.length})`, icon: Package },
          { id: 'addresses' as const, label: `Saved Addresses (${addresses.length})`, icon: MapPin },
          { id: 'wishlist' as const, label: `Wishlist (${wishlist.length})`, icon: Heart },
          { id: 'notifications' as const, label: `Notifications (${notifications.filter((n) => !n.is_read).length})`, icon: Bell },
          { id: 'settings' as const, label: 'Account Settings', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 transition-colors cursor-pointer ${
                tab === item.id ? 'bg-[#141414] text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center text-sm text-zinc-500">
              You have not placed any orders yet.
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-zinc-200 text-xs">
                  <div>
                    <span className="font-mono font-bold text-sm text-[#141414]">{ord.order_number}</span>
                    <span className="text-zinc-400 mx-2">·</span>
                    <span className="text-zinc-500">{formatDateTime(ord.created_at)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-semibold text-zinc-700">
                      Payment: <span className={ord.payment_status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}>{ord.payment_status}</span>
                    </span>
                    <span className="font-semibold text-[#141414]">Order: {ord.order_status}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {ord.items.map((it) => (
                    <div key={it.id} className="flex justify-between text-xs">
                      <span className="text-zinc-700">
                        {it.product_name} × {it.quantity}
                      </span>
                      <span className="font-semibold tabular-nums">{formatInr(it.line_total_paise)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-zinc-200 text-xs">
                  <div className="text-zinc-500">
                    {ord.tracking_code ? (
                      <span>
                        Tracking ({ord.tracking_carrier || 'Courier'}): <strong className="font-mono text-[#141414]">{ord.tracking_code}</strong>
                      </span>
                    ) : (
                      <span>
                        Ship to: {ord.address?.city}, {ord.address?.state} - {ord.address?.pin_code}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#141414] tabular-nums">
                    Total: {formatInr(ord.total_paise)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-3">
            {addresses.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-xl p-6 text-sm text-zinc-500">
                No saved addresses yet.
              </div>
            ) : (
              addresses.map((addr) => (
                <div key={addr.id} className="bg-white border border-zinc-200 rounded-xl p-5 flex items-start justify-between gap-4">
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-sm text-[#141414]">
                      {addr.full_name} {addr.is_default && <span className="text-[#FF5A1F] ml-2">· Default</span>}
                    </div>
                    <div className="text-zinc-600">{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</div>
                    {addr.landmark && <div className="text-zinc-500">Landmark: {addr.landmark}</div>}
                    <div className="text-zinc-600">
                      {addr.city}, {addr.state} - <span className="font-mono">{addr.pin_code}</span>
                    </div>
                    <div className="font-mono text-zinc-500">{addr.mobile}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label="Delete address"
                    className="p-2 text-zinc-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddAddress} className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#141414] flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Add New Delivery Address
            </h3>
            {addrError && <div className="text-xs text-red-600">{addrError}</div>}
            <input
              type="text"
              required
              placeholder="Recipient Name"
              value={newAddr.full_name}
              onChange={(e) => setNewAddr({ ...newAddr, full_name: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
            />
            <input
              type="tel"
              required
              maxLength={10}
              placeholder="10-digit Mobile"
              value={newAddr.mobile}
              onChange={(e) => setNewAddr({ ...newAddr, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Address Line 1"
              value={newAddr.line1}
              onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Landmark (Optional)"
              value={newAddr.landmark}
              onChange={(e) => setNewAddr({ ...newAddr, landmark: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="City"
                value={newAddr.city}
                onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="State"
                value={newAddr.state}
                onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <input
                type="text"
                required
                maxLength={6}
                placeholder="PIN Code"
                value={newAddr.pin_code}
                onChange={(e) => setNewAddr({ ...newAddr, pin_code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              Save Address
            </button>
          </form>
        </div>
      )}

      {tab === 'wishlist' && (
        <div>
          {wishlist.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center text-sm text-zinc-500">
              Your wishlist is empty.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlist.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isWishlisted={wishlistIds.has(p.id)}
                  onSelect={onSelectProduct}
                  onAddToCart={onAddToCart}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#141414]">Order &amp; Payment Notifications</h3>
            <button
              type="button"
              onClick={handleMarkNotificationsRead}
              className="text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
            >
              Mark all read
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-zinc-500">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {notifications.map((n) => (
                <div key={n.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${n.is_read ? 'text-zinc-700' : 'text-[#141414]'}`}>
                      {n.title}
                    </span>
                    <span className="text-zinc-400">{formatDateTime(n.created_at)}</span>
                  </div>
                  <p className="text-xs text-zinc-600">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveProfile} className="max-w-md bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-[#141414]">Personal Information</h3>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700">Email Address (for GST invoices)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700">Verified Mobile</label>
            <input
              type="text"
              disabled
              value={customer.mobile}
              className="w-full px-3.5 py-2 text-sm font-mono bg-zinc-100 text-zinc-600 border border-zinc-200 rounded-lg"
            />
          </div>
          {profileMsg && <p className="text-xs text-emerald-700">{profileMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold bg-[#141414] text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
          >
            Save Changes
          </button>
        </form>
      )}
    </div>
  );
};
