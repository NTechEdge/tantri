'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/store/StoreProvider';

export default function AccountPage() {
  const { t, user, setUser, openLogin, logout, toast } = useStore();
  const router = useRouter();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
  }, [user]);

  if (!user) {
    return (
      <div className="wrap page">
        <div className="empty">
          <h3>{t('login_see')}</h3>
          <button className="btn" onClick={() => openLogin()}>
            {t('login_email')}
          </button>
        </div>
      </div>
    );
  }

  const saveProfile = async () => {
    const cleanName = name.trim();
    const cleanPhone = phone.trim().replace(/[\s-]/g, '');
    if (cleanName.length < 2) {
      toast(t('err_name'));
      return;
    }
    if (cleanPhone && !/^(\+?88)?01[3-9]\d{8}$/.test(cleanPhone)) {
      toast(t('err_phone'));
      return;
    }
    await fetch('/api/me', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, phone: cleanPhone }),
    }).catch(() => {});
    setUser({ ...user, name: cleanName, phone: cleanPhone });
    toast(t('saved'));
  };

  return (
    <div className="wrap page" style={{ maxWidth: 860 }}>
      <div className="shop-h">
        <div>
          <h1>{t('my_acc')}</h1>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {user.role === 'admin' && (
            <Link className="btn sm gold" href="/admin">
              {t('admin_panel')}
            </Link>
          )}
          <button
            className="btn sm ghost"
            onClick={async () => {
              await logout();
              router.push('/');
            }}
          >
            {t('logout')}
          </button>
        </div>
      </div>

      <div className="box">
        <h3>{t('profile')}</h3>
        <div className="g2">
          <div className="fld">
            <label>{t('name')}</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="fld">
            <label>{t('mobile')}</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <div className="fld">
          <label>{t('email')}</label>
          <input value={user.email} disabled />
        </div>
        <button className="btn sm" onClick={saveProfile}>
          {t('save_prof')}
        </button>
      </div>
    </div>
  );
}
