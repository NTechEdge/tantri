'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminCustomer, Order } from '@/lib/types';
import { tk, useAdmin } from './AdminShell';

const fmtDate = (s?: string | null) =>
  s
    ? new Date(s).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : ':';

export function CustomersView() {
  const { toast } = useAdmin();
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const loadCustomers = useCallback(async () => {
    const r = await fetch('/api/admin/customers').catch(() => null);
    if (r?.ok) {
      const d = await r.json();
      if (Array.isArray(d)) setCustomers(d);
    }
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return customers;
    return customers.filter((c) => [c.name, c.email, c.phone].join(' ').toLowerCase().includes(s));
  }, [customers, q]);

  const toggleBlock = async (c: AdminCustomer) => {
    const next = !c.blocked;
    if (!confirm(`${next ? 'Block' : 'Unblock'} customer ${c.email}?`)) return;
    try {
      const r = await fetch(`/api/admin/customers/${c.id}/block`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocked: next }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Failed to update customer');
      toast(next ? 'Customer blocked' : 'Customer unblocked');
      await loadCustomers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const openOrders = async (c: AdminCustomer) => {
    setSelected(c);
    setOrders([]);
    setOrdersLoading(true);
    try {
      const r = await fetch(`/api/admin/customers/${c.id}/orders`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Failed to load orders');
      if (Array.isArray(d)) setOrders(d);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setOrdersLoading(false);
    }
  };

  return (
    <>
      <div className="adm-top">
        <h1>Customers</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            className="adm-input"
            placeholder="Search name, email, phone…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <div className="adm-card">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th>Orders</th>
              <th>Spent</th>
              <th>Last order</th>
              <th>Joined</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr className="hv" key={c.email}>
                <td>
                  <b>{c.name || ':'}</b>
                  <br />
                  <small className="adm-mut">{c.email}</small>
                </td>
                <td>{c.phone || ':'}</td>
                <td>{c.orders}</td>
                <td>
                  <b>{tk(c.spent)}</b>
                </td>
                <td className="adm-mut">{fmtDate(c.last_order_at)}</td>
                <td className="adm-mut">{fmtDate(c.created_at)}</td>
                <td>
                  <span className={`adm-pill ${c.blocked ? 'off' : 'on'}`}>
                    {c.blocked ? 'Blocked' : 'Active'}
                  </span>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="adm-btn sm o" onClick={() => openOrders(c)}>
                    Orders
                  </button>{' '}
                  <button className={`adm-btn sm ${c.blocked ? 'o' : 'r'}`} onClick={() => toggleBlock(c)}>
                    {c.blocked ? 'Unblock' : 'Block'}
                  </button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={8} className="adm-mut" style={{ textAlign: 'center', padding: 30 }}>
                  No customers found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <>
          <div className="adm-mback" onClick={() => setSelected(null)} />
          <div className="adm-mdl" style={{ maxWidth: 760 }}>
            <div className="adm-top" style={{ marginBottom: 12 }}>
              <div>
                <h2>{selected.name || 'Customer'}</h2>
                <small className="adm-mut">
                  {selected.email}
                  {selected.phone ? ` · ${selected.phone}` : ''}
                </small>
              </div>
              <button className="adm-btn o sm" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <div className="adm-kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 16 }}>
              <div className="adm-kpi">
                <span>Orders</span>
                <b>{selected.orders}</b>
              </div>
              <div className="adm-kpi">
                <span>Total spent</span>
                <b>{tk(selected.spent)}</b>
              </div>
              <div className="adm-kpi">
                <span>Status</span>
                <b style={{ fontSize: 22 }}>{selected.blocked ? 'Blocked' : 'Active'}</b>
              </div>
            </div>
            <h3 style={{ marginBottom: 8 }}>Order history</h3>
            {ordersLoading ? (
              <div className="adm-emp">Loading orders…</div>
            ) : orders.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <b>#{o.order_no}</b>
                      </td>
                      <td>
                        {o.items.map((i, idx) => (
                          <div key={idx}>
                            {i.name} × {i.qty}
                          </div>
                        ))}
                      </td>
                      <td>{tk(o.total)}</td>
                      <td>
                        <span
                          className={`adm-pill ${o.payment_status === 'paid' ? 'on' : o.payment_status === 'failed' ? 'off' : ''}`}
                        >
                          {o.payment_status || 'unpaid'}
                        </span>
                      </td>
                      <td>
                        <span className={`adm-pill ${o.status}`}>{o.status}</span>
                      </td>
                      <td className="adm-mut">{fmtDate(o.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="adm-emp">No orders yet</div>
            )}
          </div>
        </>
      )}
    </>
  );
}
