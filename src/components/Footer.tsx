import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { safeHref } from '../lib/format.ts';

interface FooterProps {
  settings: Record<string, string>;
  onNavigate: (view: 'home' | 'catalog' | 'categories' | 'deals' | 'new_arrivals' | 'profile' | 'admin') => void;
}

export const Footer: React.FC<FooterProps> = ({ settings, onNavigate }) => {
  const [email, setEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setStatusMsg(res.message);
      setEmail('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Subscription failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <footer className="bg-[#141414] text-zinc-300 border-t border-zinc-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        {/* Newsletter Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pb-12 border-b border-zinc-800">
          <div className="lg:col-span-6 space-y-2">
            <h3 className="font-display text-xl font-bold text-white">
              {settings.newsletter_title || 'Hardware dispatch & restock alerts'}
            </h3>
            <p className="text-sm text-zinc-400">
              {settings.newsletter_subtitle || 'Receive verified launch dates and restock notifications.'}
            </p>
          </div>
          <form onSubmit={handleSubscribe} className="lg:col-span-6 flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              required
              placeholder="you@domain.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 px-4 py-3 text-sm bg-zinc-900 border border-zinc-700 focus:border-[#FF5A1F] text-white rounded-lg outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 text-sm font-semibold bg-[#FF5A1F] hover:bg-[#E5480F] text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? 'Saving...' : 'Subscribe'}
            </button>
          </form>
          {statusMsg && <p className="lg:col-span-12 text-xs text-emerald-400">{statusMsg}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="font-display text-lg font-extrabold text-white">{settings.site_name || 'GadgetKart'}</div>
            <p className="text-zinc-400 leading-relaxed">{settings.footer_about}</p>
          </div>

          <div className="space-y-3">
            <div className="font-semibold text-white">Storefront</div>
            <ul className="space-y-2 text-zinc-400">
              <li>
                <button type="button" onClick={() => onNavigate('catalog')} className="hover:text-white cursor-pointer">
                  All Products
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('categories')} className="hover:text-white cursor-pointer">
                  20 Hardware Categories
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('deals')} className="hover:text-white cursor-pointer">
                  Active Deals
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('new_arrivals')} className="hover:text-white cursor-pointer">
                  New Arrivals
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-semibold text-white">Customer Support (India)</div>
            <div className="space-y-1.5 text-zinc-400">
              <div>{settings.contact_email}</div>
              <div className="font-mono">{settings.contact_phone}</div>
              <div>{settings.contact_address}</div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="font-semibold text-white">Connect &amp; Operations</div>
            <div className="flex flex-wrap gap-4 text-zinc-400">
              <a href={safeHref(settings.social_instagram)} target="_blank" rel="noreferrer" className="hover:text-white">
                Instagram
              </a>
              <a href={safeHref(settings.social_youtube)} target="_blank" rel="noreferrer" className="hover:text-white">
                YouTube
              </a>
              <a href={safeHref(settings.social_x)} target="_blank" rel="noreferrer" className="hover:text-white">
                X
              </a>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-[#FF5A1F] font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Console
              </button>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span>© {new Date().getFullYear()} {settings.site_name || 'GadgetKart'} India. All rights reserved.</span>
          <span>UPI · Razorpay / Cashfree Architecture · GST Invoiced Hardware</span>
        </div>
      </div>
    </footer>
  );
};
