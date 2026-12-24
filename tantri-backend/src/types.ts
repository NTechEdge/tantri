export interface UserDTO {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  role: 'customer' | 'admin';
}

export interface PaymentMethodConfig {
  id: 'cod' | 'bkash' | 'rocket' | 'nagad' | 'bangla_qr';
  enabled: boolean | number;
  label_en: string;
  label_bn: string;
  number: string;
  qr: string;
  account_type: string;
}

export interface OtpConfig {
  valid_seconds: number;
  max_attempts: number;
  resend_wait_seconds: number;
  codes_per_email_per_day: number;
  codes_per_ip_per_day: number;
  signups_per_ip_per_day: number;
}

export interface EmailConfig {
  enabled: boolean | number;
  host: string;
  port: number;
  secure: boolean | number;
  user: string;
  pass: string;
  from_name: string;
  from_email: string;
}

export interface ProductDTO {
  id: string;
  slug: string;
  name: string;
  name_bn: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  description: string;
  description_bn: string;
  price: number;
  sale_price: number | null;
  stock: number;
  sku: string;
  images: string[];
  sizes: string[];
  colors: string[];
  material: string;
  origin: string;
  featured: boolean;
  active: boolean;
  sold: number;
}
