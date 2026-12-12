export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  sort_order: number;
  is_visible: boolean;
  product_count: number;
}

export interface ProductImage {
  id: number;
  image_url: string;
  sort_order: number;
  is_primary: boolean;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  slug: string;
  brand: string;
  model: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  description: string;
  original_price_paise: number;
  selling_price_paise: number;
  stock_quantity: number;
  specifications: Record<string, string>;
  warranty_info: string;
  is_featured: boolean;
  is_trending: boolean;
  is_best_seller: boolean;
  is_new_arrival: boolean;
  is_recommended: boolean;
  is_demo_pricing: boolean;
  availability_status: string;
  is_active: boolean;
  sales_count: number;
  images: ProductImage[];
  primary_image: string | null;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: number;
  customer_name: string;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: boolean;
  created_at: string;
}

export interface Promotion {
  id: number;
  title: string;
  subtitle: string;
  badge_text: string;
  cta_label: string;
  cta_link: string;
  image_url: string;
  discount_code: string;
  discount_percent: number;
  min_order_paise: number;
  placement: string;
  is_active?: boolean;
  sort_order: number;
}

export interface CustomerUser {
  id: number;
  mobile: string;
  name: string;
  email: string;
}

export interface Address {
  id: number;
  full_name: string;
  mobile: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pin_code: string;
  is_default: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
  in_stock: boolean;
  line_total_paise: number;
}

export interface CartSummary {
  items: CartItem[];
  subtotal_paise: number;
  mrp_savings_paise: number;
  discount_paise: number;
  shipping_paise: number;
  free_shipping_threshold_paise: number;
  total_paise: number;
  applied_promo: { code: string; discount_percent: number; title: string } | null;
  has_stock_issue: boolean;
  has_demo_pricing?: boolean;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
}

export interface Order {
  id: number;
  order_number: string;
  customer_name: string;
  mobile: string;
  address: Address;
  order_notes: string;
  promo_code: string;
  subtotal_paise: number;
  discount_paise: number;
  shipping_paise: number;
  total_paise: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  tracking_code: string;
  tracking_carrier: string;
  payment_provider?: string;
  upi_utr_reference?: string;
  provider_payment_id?: string;
  payment_verified_at?: string;
  created_at: string;
  items: OrderItem[];
}

export interface AppNotification {
  id: number;
  recipient_type: string;
  title: string;
  message: string;
  category: string;
  order_id: number | null;
  is_read: boolean;
  created_at: string;
}

export interface StorefrontPayload {
  settings: Record<string, string>;
  categories: Category[];
  promotions: Promotion[];
  catalogBrands: string[];
  paymentConfig: {
    provider: 'razorpay' | 'cashfree' | 'manual';
    razorpayKeyId: string | null;
    cashfreeEnv: string | null;
    manualUpiId: string;
    manualMerchantName: string;
    supportedMethods: string[];
  };
  authConfig: {
    firebaseConfigured: boolean;
    devOtpMode: boolean;
  };
}
