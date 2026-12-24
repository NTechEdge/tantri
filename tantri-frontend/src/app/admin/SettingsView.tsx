'use client';

import { useEffect, useState } from 'react';
import { IconCamera, IconClose } from '@/components/Icons';
import { DEMO_CONFIG, DEMO_EMAIL_CONFIG, DEMO_OTP_CONFIG } from '@/lib/demo-data';
import type { EmailConfig, OtpConfig, PaymentMethodConfig } from '@/lib/types';
import { useAdmin } from './AdminShell';

const ALLOWED_QR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_QR_BYTES = 5 * 1024 * 1024;
const MAX_QR_DATA_LENGTH = 1_400_000;

async function readQrImage(file: File): Promise<string> {
  if (!ALLOWED_QR_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, or WebP images are allowed');
  }
  if (file.size > MAX_QR_BYTES) {
    throw new Error(`"${file.name}" exceeds the 5MB limit`);
  }
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read QR image'));
    reader.readAsDataURL(file);
  });
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        if (raw.length > MAX_QR_DATA_LENGTH) reject(new Error('QR image is too large'));
        else resolve(raw);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const out = canvas.toDataURL('image/png');
      if (out.length > MAX_QR_DATA_LENGTH) reject(new Error('QR image is too large'));
      else resolve(out);
    };
    img.onerror = () => {
      if (raw.length > MAX_QR_DATA_LENGTH) reject(new Error('Failed to process QR image'));
      else resolve(raw);
    };
    img.src = raw;
  });
}

export function SettingsView() {
  const { toast } = useAdmin();
  const [shippingDhaka, setShippingDhaka] = useState(String(DEMO_CONFIG.shipping_dhaka));
  const [shippingOutside, setShippingOutside] = useState(String(DEMO_CONFIG.shipping_outside));
  const [freeOver, setFreeOver] = useState(String(DEMO_CONFIG.free_shipping_over));
  const [phone, setPhone] = useState(DEMO_CONFIG.support_phone);
  const [payments, setPayments] = useState<PaymentMethodConfig[]>(DEMO_CONFIG.payments);
  const [uploadingQr, setUploadingQr] = useState<string | null>(null);
  const [mailCfg, setMailCfg] = useState<EmailConfig>(DEMO_EMAIL_CONFIG);
  const [otp, setOtp] = useState<OtpConfig>(DEMO_OTP_CONFIG);
  const [testEmail, setTestEmail] = useState('');
  const [sendingEmailTest, setSendingEmailTest] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (d.shipping_dhaka) setShippingDhaka(String(d.shipping_dhaka));
        if (d.shipping_outside) setShippingOutside(String(d.shipping_outside));
        if (d.free_over) setFreeOver(String(d.free_over));
        if (d.phone) setPhone(String(d.phone));
        if (Array.isArray(d.payments)) setPayments(d.payments);
        if (d.email && typeof d.email === 'object') setMailCfg((prev) => ({ ...prev, ...d.email }));
        if (d.otp && typeof d.otp === 'object') setOtp((prev) => ({ ...prev, ...d.otp }));
      })
      .catch(() => {});
  }, []);

  const updateOtp = (patch: Partial<OtpConfig>) => {
    setOtp((prev) => ({ ...prev, ...patch }));
  };

  const updateMail = (patch: Partial<EmailConfig>) => {
    setMailCfg((prev) => ({ ...prev, ...patch }));
  };

  const updatePayment = (idx: number, patch: Partial<PaymentMethodConfig>) => {
    setPayments((prev) => prev.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
  };

  const handleQrUpload = async (idx: number, file: File) => {
    const id = payments[idx]?.id;
    if (!id) return;
    setUploadingQr(id);
    try {
      const dataUrl = await readQrImage(file);
      setPayments((prev) => prev.map((x, i) => (i === idx ? { ...x, qr: dataUrl } : x)));
      toast('QR image uploaded');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to process QR image');
    } finally {
      setUploadingQr(null);
    }
  };

  const saveSettings = async (silent = false) => {
    try {
      const r = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipping_dhaka: shippingDhaka,
          shipping_outside: shippingOutside,
          free_over: freeOver,
          phone,
          payments,
          email: mailCfg,
          otp,
        }),
      });
      if (!r.ok) throw new Error('Failed to save settings');
      if (!silent) toast('Settings saved');
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed');
      return false;
    }
  };

  const sendTestEmail = async () => {
    const cleanEmail = testEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      toast('Enter a valid email address');
      return;
    }
    setSendingEmailTest(true);
    try {
      const saved = await saveSettings(true);
      if (!saved) return;
      const r = await fetch('/api/admin/email/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: cleanEmail }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Failed to send email');
      toast('Test email sent');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to send email');
    } finally {
      setSendingEmailTest(false);
    }
  };

  return (
    <>
      <div className="adm-top">
        <h1>Settings</h1>
      </div>
      <div className="adm-card" style={{ marginBottom: 16 }}>
            <h3>Delivery &amp; Contact</h3>
            <div className="adm-f3">
              <div className="fld">
                <label>Delivery – Dhaka (৳)</label>
                <input value={shippingDhaka} onChange={(e) => setShippingDhaka(e.target.value)} />
              </div>
              <div className="fld">
                <label>Delivery – outside (৳)</label>
                <input
                  value={shippingOutside}
                  onChange={(e) => setShippingOutside(e.target.value)}
                />
              </div>
              <div className="fld">
                <label>Free delivery over (৳)</label>
                <input value={freeOver} onChange={(e) => setFreeOver(e.target.value)} />
              </div>
            </div>
            <div className="fld" style={{ marginBottom: 0 }}>
              <label>Support phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>

      <div className="adm-card" style={{ marginBottom: 16 }}>
            <h3>Payment methods</h3>
        {payments.map((pm, idx) => (
          <div key={pm.id} className="adm-card" style={{ background: '#fbf8f1', marginBottom: 12, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <b>
                {pm.label_en} <span className="adm-mut">/ {pm.label_bn}</span>
              </b>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(pm.enabled)}
                  onChange={(e) => updatePayment(idx, { enabled: e.target.checked ? 1 : 0 })}
                />
                Enabled
              </label>
            </div>
            {pm.id !== 'cod' && (
              <>
                {pm.id === 'bangla_qr' ? (
                  <div className="fld">
                    <label>Merchant ID (optional)</label>
                    <input
                      value={pm.number || ''}
                      onChange={(e) => updatePayment(idx, { number: e.target.value })}
                    />
                  </div>
                ) : (
                  <div className="adm-f2">
                    <div className="fld">
                      <label>Merchant number</label>
                      <input
                        value={pm.number || ''}
                        onChange={(e) => updatePayment(idx, { number: e.target.value })}
                      />
                    </div>
                    <div className="fld">
                      <label>Account type</label>
                      <select
                        value={pm.account_type || ''}
                        onChange={(e) => updatePayment(idx, { account_type: e.target.value })}
                      >
                        <option value="">Select account type</option>
                        <option value="personal">Personal</option>
                        <option value="agent">Agent</option>
                        <option value="merchant">Merchant</option>
                      </select>
                    </div>
                  </div>
                )}
                <div className="fld" style={{ marginBottom: 0 }}>
                  <label>QR code image (optional)</label>
                  {pm.qr && (
                    <div className="adm-imgs" style={{ marginBottom: 8 }}>
                      <div className="adm-img-item">
                        <img className="adm-qr-prev" src={pm.qr} alt={`${pm.label_en} QR`} />
                        <button
                          type="button"
                          className="adm-img-rm"
                          aria-label="Remove QR image"
                          onClick={() => updatePayment(idx, { qr: '' })}
                        >
                          <IconClose size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                  <label className="adm-drop" style={{ display: 'flex', marginBottom: 0 }}>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      disabled={uploadingQr === pm.id}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleQrUpload(idx, file);
                      }}
                    />
                    <IconCamera size={17} />
                    <span>
                      {uploadingQr === pm.id
                        ? 'Processing QR…'
                        : pm.qr
                          ? 'Replace QR code (JPG / PNG / WebP)'
                          : 'Upload QR code (JPG / PNG / WebP)'}
                    </span>
                  </label>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="adm-card" style={{ marginBottom: 16 }}>
        <h3>Email verification (OTP) &amp; abuse protection</h3>
        <div className="adm-chk">
          <label>
            <input type="checkbox" checked disabled onChange={() => {}} /> New accounts must
            verify their email before checkout
          </label>
        </div>
        <div className="adm-f3">
          <div className="fld">
            <label>Code valid for (seconds)</label>
            <input
              type="number"
              min={30}
              max={3600}
              value={otp.valid_seconds}
              onChange={(e) => updateOtp({ valid_seconds: Number(e.target.value || 0) })}
            />
          </div>
          <div className="fld">
            <label>Wrong tries allowed</label>
            <input
              type="number"
              min={1}
              max={20}
              value={otp.max_attempts}
              onChange={(e) => updateOtp({ max_attempts: Number(e.target.value || 0) })}
            />
          </div>
          <div className="fld">
            <label>Resend wait (seconds)</label>
            <input
              type="number"
              min={0}
              max={3600}
              value={otp.resend_wait_seconds}
              onChange={(e) =>
                updateOtp({ resend_wait_seconds: Number(e.target.value || 0) })
              }
            />
          </div>
        </div>
        <div className="adm-f3">
          <div className="fld">
            <label>Codes per email per day</label>
            <input
              type="number"
              min={0}
              max={10000}
              value={otp.codes_per_email_per_day}
              onChange={(e) =>
                updateOtp({ codes_per_email_per_day: Number(e.target.value || 0) })
              }
            />
          </div>
          <div className="fld">
            <label>Codes per IP per day</label>
            <input
              type="number"
              min={0}
              max={100000}
              value={otp.codes_per_ip_per_day}
              onChange={(e) =>
                updateOtp({ codes_per_ip_per_day: Number(e.target.value || 0) })
              }
            />
          </div>
          <div className="fld">
            <label>Sign-ups per IP per day</label>
            <input
              type="number"
              min={0}
              max={100000}
              value={otp.signups_per_ip_per_day}
              onChange={(e) =>
                updateOtp({ signups_per_ip_per_day: Number(e.target.value || 0) })
              }
            />
          </div>
        </div>
        <p className="adm-mut" style={{ fontSize: 12.5, marginBottom: 12 }}>
          0 = unlimited for the daily caps. Rate limits use a rolling 24-hour window. Email
          verification is always required for customer login.
        </p>
      </div>

      <div className="adm-card" style={{ marginBottom: 16 }}>
        <h3>Email delivery (Zoho SMTP)</h3>
        <div className="adm-chk">
          <label>
            <input
              type="checkbox"
              checked={Boolean(mailCfg.enabled)}
              onChange={(e) => updateMail({ enabled: e.target.checked ? 1 : 0 })}
            />{' '}
            Enable Zoho SMTP for email verification / OTP
          </label>
        </div>
        <div className="adm-f3">
          <div className="fld">
            <label>SMTP host / IP address</label>
            <input
              placeholder="smtp.zoho.com"
              value={mailCfg.host || ''}
              onChange={(e) => updateMail({ host: e.target.value })}
            />
          </div>
          <div className="fld">
            <label>Port</label>
            <input
              type="number"
              min={1}
              max={65535}
              value={mailCfg.port || 587}
              onChange={(e) => updateMail({ port: Number(e.target.value || 587) })}
            />
          </div>
          <div className="fld">
            <label>Connection type</label>
            <select
              value={Boolean(mailCfg.secure) ? 'ssl' : 'tls'}
              onChange={(e) => {
                const ssl = e.target.value === 'ssl';
                updateMail({ secure: ssl ? 1 : 0, port: ssl ? 465 : 587 });
              }}
            >
              <option value="tls">STARTTLS (587)</option>
              <option value="ssl">SSL / TLS (465)</option>
            </select>
          </div>
        </div>
        <div className="adm-f3">
          <div className="fld">
            <label>Zoho email / username</label>
            <input
              type="email"
              placeholder="you@yourdomain.com"
              value={mailCfg.user || ''}
              onChange={(e) => updateMail({ user: e.target.value })}
            />
          </div>
          <div className="fld">
            <label>App password</label>
            <input
              type="password"
              placeholder="Zoho app password"
              value={mailCfg.pass || ''}
              onChange={(e) => updateMail({ pass: e.target.value })}
            />
          </div>
          <div className="fld">
            <label>From name</label>
            <input
              placeholder="Tantri"
              value={mailCfg.from_name || ''}
              onChange={(e) => updateMail({ from_name: e.target.value })}
            />
          </div>
        </div>
        <div className="fld">
          <label>From email (optional: defaults to username)</label>
          <input
            type="email"
            placeholder="orders@yourdomain.com"
            value={mailCfg.from_email || ''}
            onChange={(e) => updateMail({ from_email: e.target.value })}
          />
        </div>
        <div className="adm-f2" style={{ alignItems: 'end' }}>
          <div className="fld" style={{ marginBottom: 0 }}>
            <label>Test email address</label>
            <input
              type="email"
              placeholder="you@example.com"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="adm-btn o"
            disabled={sendingEmailTest}
            onClick={() => void sendTestEmail()}
          >
            {sendingEmailTest ? 'Sending…' : 'Save & send test email'}
          </button>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <button className="adm-btn" onClick={() => void saveSettings()}>
          Save settings
        </button>
      </div>
    </>
  );
}
