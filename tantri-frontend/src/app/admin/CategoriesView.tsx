'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DEMO_CATEGORIES } from '@/lib/demo-data';
import type { Category } from '@/lib/types';
import { useAdmin } from './AdminShell';

interface CategoryFormState {
  id?: string;
  slug?: string;
  name: string;
  name_bn: string;
  description: string;
  image: string;
}

export function CategoriesView() {
  const { toast } = useAdmin();
  const [cats, setCats] = useState<Category[]>(DEMO_CATEGORIES);
  const [modal, setModal] = useState<CategoryFormState | null>(null);
  const [modalErr, setModalErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    const r = await fetch('/api/admin/categories').catch(() => null);
    if (r?.ok) {
      const d = await r.json();
      if (Array.isArray(d)) setCats(d);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const openModal = (c?: Category) => {
    setModalErr('');
    setModal({
      id: c?.id,
      slug: c?.slug,
      name: c?.name || '',
      name_bn: c?.name_bn || '',
      description: c?.description || '',
      image: c?.image || '',
    });
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setModalErr('');
    setSaving(true);
    try {
      const r = await fetch('/api/admin/categories' + (modal.id ? `/${modal.id}` : ''), {
        method: modal.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: modal.name.trim(),
          name_bn: modal.name_bn.trim(),
          description: modal.description.trim(),
          image: modal.image.trim(),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Failed to save category');
      setModal(null);
      toast(modal.id ? 'Category updated' : 'Category added');
      await loadCategories();
    } catch (err) {
      setModalErr(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (c: Category) => {
    if (c.count > 0) {
      toast(`"${c.name}" has ${c.count} product(s): move or delete them first`);
      return;
    }
    if (!confirm(`Delete category "${c.name}"?`)) return;
    try {
      const r = await fetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Failed to delete category');
      toast('Category deleted');
      await loadCategories();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <>
      <div className="adm-top">
        <h1>Categories</h1>
        <button className="adm-btn" onClick={() => openModal()}>
          + Add category
        </button>
      </div>
      <div className="adm-card">
        <table>
          <thead>
            <tr>
              <th />
              <th>Name</th>
              <th>Slug</th>
              <th>Description</th>
              <th>Products</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cats.map((c) => (
              <tr className="hv" key={c.id}>
                <td>
                  <img className="adm-th" src={c.image || '/img/logo-mark.svg'} alt={c.name} />
                </td>
                <td>
                  <b>{c.name}</b>
                  {c.name_bn && (
                    <>
                      <br />
                      <small className="adm-mut">{c.name_bn}</small>
                    </>
                  )}
                </td>
                <td>
                  <small className="adm-mut">{c.slug}</small>
                </td>
                <td>{c.description}</td>
                <td>
                  <span className="adm-pill">{c.count}</span>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="adm-btn sm o" onClick={() => openModal(c)}>
                    Edit
                  </button>{' '}
                  <button className="adm-btn sm r" onClick={() => deleteCategory(c)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <>
          <div className="adm-mback" onClick={() => setModal(null)} />
          <form className="adm-mdl" onSubmit={saveCategory} style={{ maxWidth: 560 }}>
            <h2>{modal.id ? 'Edit category' : 'Add category'}</h2>
            <div className="adm-f2">
              <div className="fld">
                <label>Name (English)</label>
                <input
                  required
                  value={modal.name}
                  onChange={(e) => setModal({ ...modal, name: e.target.value })}
                />
              </div>
              <div className="fld">
                <label>নাম (বাংলা)</label>
                <input
                  value={modal.name_bn}
                  onChange={(e) => setModal({ ...modal, name_bn: e.target.value })}
                />
              </div>
            </div>
            {modal.slug && (
              <div className="fld">
                <label>Slug (URL)</label>
                <input value={modal.slug} disabled />
              </div>
            )}
            <div className="fld">
              <label>Image URL</label>
              <input
                placeholder="/img/products/... or https://..."
                value={modal.image}
                onChange={(e) => setModal({ ...modal, image: e.target.value })}
              />
              {modal.image && (
                <div className="adm-imgs" style={{ marginTop: 8, marginBottom: 0 }}>
                  <img src={modal.image} alt="" className="adm-qr-prev" />
                </div>
              )}
            </div>
            <div className="fld">
              <label>Description</label>
              <textarea
                rows={3}
                value={modal.description}
                onChange={(e) => setModal({ ...modal, description: e.target.value })}
              />
            </div>
            {modalErr && <div className="err">{modalErr}</div>}
            <div className="adm-acts">
              <button type="button" className="adm-btn o" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" className="adm-btn" disabled={saving}>
                {saving ? 'Saving…' : 'Save category'}
              </button>
            </div>
          </form>
        </>
      )}
    </>
  );
}
