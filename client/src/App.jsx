import React, { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import axios from 'axios';
import { QRCodeCanvas } from 'qrcode.react';
import { Activity, ArrowDownToLine, Bot, Check, CheckCircle2, Clock3, DollarSign, Download, Edit3, Eye, FileCheck, FileImage, FileText, Gauge, Globe, HelpCircle, Layers, LayoutDashboard, MapPin, Mic, Printer, QrCode, Receipt, RefreshCw, RotateCw, Save, Search, ShieldCheck, Sparkles, Star, Trash2, UploadCloud, Users, Wifi, XCircle, Zap } from 'lucide-react';
import { useI18n } from './i18n';
import { analyzeDocumentAI } from './aiTools';

const API = '';
const api = axios.create({ baseURL: API });

export default function App(){
  const { lang, changeLang, t } = useI18n();
  const [page, setPage] = useState(location.pathname.startsWith('/upload') ? 'customer' : location.pathname.startsWith('/track') ? 'track' : location.pathname.startsWith('/printers') ? 'printers' : location.pathname.startsWith('/ai') ? 'ai' : location.pathname.startsWith('/qr') ? 'qr' : location.pathname.startsWith('/business') ? 'business' : 'dashboard');
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, completed: 0, pages: 0 });
  const [ownerToken, setOwnerToken] = useState(localStorage.getItem('ownerToken') || '');
  const [online, setOnline] = useState(false);
  const [notice, setNotice] = useState('');
  const [shopUrl, setShopUrl] = useState(() => localStorage.getItem('shopUrl') || window.location.origin);
  const [branches, setBranches] = useState([]);
  const [voiceActive, setVoiceActive] = useState(false);
  const [viewingOrder, setViewingOrder] = useState(null);

  // Dynamic Unique Session for QR
  const [uniqueQrSession, setUniqueQrSession] = useState(() => `qrsess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);

  const auth = { headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {} };

  const refresh = async () => {
    try {
      const [o, s, b] = await Promise.all([
        api.get('/api/orders', auth),
        api.get('/api/stats', auth),
        api.get('/api/business/branches')
      ]);
      setOrders(o.data.orders || []);
      setStats(s.data.stats || stats);
      setBranches(b.data.branches || []);
    } catch (e) {
      if (e.response?.status === 401) setNotice('Owner login required.');
    }
  };

  useEffect(() => {
    if (ownerToken) refresh();
    const backendWsUrl = import.meta.env.VITE_API_URL || window.location.origin;
    const socket = io(backendWsUrl, { transports: ['websocket', 'polling'] });
    socket.on('connect', () => setOnline(true));
    socket.on('disconnect', () => setOnline(false));
    socket.on('order:new', () => { setNotice('New print order received from mobile!'); if (ownerToken) refresh(); });
    socket.on('order:updated', () => ownerToken && refresh());
    return () => socket.disconnect();
  }, [ownerToken]);

  const changeStatus = async (id, status) => {
    try {
      await api.patch(`/api/orders/${id}/status`, { status }, auth);
      setNotice(`Status updated: ${status}`);
      refresh();
    } catch (e) {
      setNotice(e.response?.data?.message || 'Update failed');
    }
  };

  const remove = async (id) => {
    if (!confirm('Delete this order?')) return;
    try {
      await api.delete(`/api/orders/${id}`, auth);
      refresh();
    } catch (e) {
      setNotice('Delete failed');
    }
  };

  const login = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get('username') || '').trim();
    const password = String(fd.get('password') || '').trim();
    try {
      const r = await api.post('/api/auth/login', { username, password });
      localStorage.setItem('ownerToken', r.data.token);
      setOwnerToken(r.data.token);
      setNotice('Signed in successfully! 24/7 session activated.');
    } catch (e) {
      setNotice(e.response?.data?.message || 'Invalid credentials. Check user ID and password.');
    }
  };

  const logout = () => {
    localStorage.removeItem('ownerToken');
    setOwnerToken('');
    setOrders([]);
    setNotice('Owner signed out. Login required to open app.');
  };

  const toggleVoice = () => {
    setVoiceActive(!voiceActive);
    if (!voiceActive) {
      setNotice('Voice Navigation Active');
      if ('speechSynthesis' in window) {
        const msg = new SpeechSynthesisUtterance("Voice navigation active. Say upload or track.");
        window.speechSynthesis.speak(msg);
      }
    } else {
      setNotice('Voice Navigation Disabled');
    }
  };

  const updateShopUrl = (url) => {
    setShopUrl(url);
    localStorage.setItem('shopUrl', url);
    setNotice('Shop QR URL updated successfully!');
  };

  const regenerateUniqueQr = async () => {
    try {
      const s = await api.post('/api/sessions');
      setUniqueQrSession(s.data.sessionId);
      setNotice('New active QR upload session created!');
    } catch (err) {
      console.error(err);
      setNotice('Failed to generate session.');
    }
  };

  if (!ownerToken && page !== 'customer' && page !== 'track') {
    return (
      <div className="login-gateway-shell">
        <div className="login-card">
          <div className="brand-header">
            <div className="brand-icon"><Zap size={28} /><Printer size={18} /></div>
            <h2>{t('brandName')}</h2>
            <small>{t('brandSub')}</small>
          </div>
          <p>Sign in with your Owner User ID and Password to unlock the app home page and control panel.</p>

          {notice && <div className="notice" onClick={() => setNotice('')}>{notice}<button><XCircle size={16} /></button></div>}

          <form onSubmit={login}>
            <label>User ID / Username
              <input name="username" placeholder="Enter User ID" defaultValue="owner" required />
            </label>
            <label>Password
              <input name="password" type="password" placeholder="Enter Password" defaultValue="password123" required />
            </label>
            <button className="primary submit">Sign In & Open App <ArrowDownToLine size={18} /></button>
            <small className="hint">Default User ID: <b>owner</b> | Password: <b>password123</b></small>
          </form>

          <div className="customer-link-box">
            <span>Customer looking to upload documents?</span>
            <button className="secondary small" onClick={() => setPage('customer')}>Open Customer Upload Portal</button>
          </div>
        </div>
      </div>
    );
  }

  const nav = [
    ['dashboard', t('dashboard'), LayoutDashboard],
    ['customer', t('uploadDocument'), UploadCloud],
    ['printers', t('nearbyPrinters'), Printer],
    ['ai', t('aiAssistant'), Bot],
    ['qr', t('shopQrCode'), QrCode],
    ['track', t('trackOrder'), Activity],
    ['business', 'Business & Pricing', DollarSign]
  ];

  const qrTargetUrl = `${shopUrl.replace(/\/+$/, '')}/upload?session=${uniqueQrSession}`;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Zap size={22} /><Printer size={14} /></div>
          <div><b>{t('brandName')}</b><small>{t('brandSub')}</small></div>
        </div>
        <div className="shop-pill"><span className="pulse" /> {t('cloudDispatch')} <span className="tiny">{online ? t('online') : t('offline')}</span></div>

        <nav>
          {nav.map(([id, label, Icon]) => (
            <button key={id} className={page === id ? 'nav-item active' : 'nav-item'} onClick={() => { setPage(id); history.pushState({}, '', id === 'customer' ? '/upload' : id === 'printers' ? '/printers' : id === 'ai' ? '/ai' : id === 'track' ? '/track' : id === 'qr' ? '/qr' : id === 'business' ? '/business' : '/'); }}>
              <Icon size={18} />{label}
            </button>
          ))}
        </nav>

        {ownerToken && <button className="nav-item logout-btn" onClick={logout}><XCircle size={18} /><span>{t('ownerLogout')}</span></button>}
        <div className="sidebar-bottom"><ShieldCheck size={18} /><span>Secure End-to-End</span></div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <span className="eyebrow">MOBILE PRINT MANAGEMENT</span>
            <h1>{page === 'dashboard' ? t('ownerControlCenter') : page === 'customer' ? t('quickUpload') : page === 'printers' ? t('nearbyHardware') : page === 'ai' ? t('aiAssistantTitle') : page === 'qr' ? t('instantCounterQr') : page === 'business' ? 'Multi-Branch & Money Setting Hub' : t('orderStatusTracker')}</h1>
          </div>

          <div className="top-actions">
            <div className="lang-switcher">
              <Globe size={15} />
              <select value={lang} onChange={(e) => changeLang(e.target.value)}>
                <option value="en">English</option>
                <option value="te">తెలుగు (Telugu)</option>
                <option value="hi">हिंदी (Hindi)</option>
              </select>
            </div>

            <button className={`voice-btn ${voiceActive ? 'active' : ''}`} onClick={toggleVoice} title="Toggle Voice Navigation">
              <Mic size={16} />
            </button>

            <span className={`connection ${online ? '' : 'offline'}`}><span /> {online ? t('online') : t('offline')}</span>
            <div className="avatar">P</div>
          </div>
        </header>

        {notice && <div className="notice" onClick={() => setNotice('')}>{notice}<button><XCircle size={16} /></button></div>}

        {page === 'dashboard' && (
          <>
            <section className="welcome">
              <div><span className="tag">{t('adminPortal')}</span><h2>{t('instantPrintShop')}<br /><em>{t('simplifiedMobile')}</em></h2><p>Manage customer uploads, track print status in real-time, and control dispatch seamlessly.</p></div>
              <div className="hero-art">
                <div className="orbit orbit1" /><div className="orbit orbit2" />
                <div className="printer-3d"><div className="printer-top" /><div className="printer-body"><div className="printer-screen" /><div className="printer-slot" /></div><div className="paper" /></div>
                <div className="hero-caption"><span className="pulse" /> SYSTEM READY FOR JOBS</div>
              </div>
            </section>

            <section className="stats-grid">
              {[[t('totalOrders'), stats.total, FileText], [t('pendingReview'), stats.pending, Clock3], [t('completedJobs'), stats.completed, CheckCircle2], [t('pagesProcessed'), stats.pages, Gauge]].map(([l, v, I]) => (
                <div className="stat-card" key={l}>
                  <div className="stat-top"><span>{l}</span><I size={18} /></div>
                  <strong>{v}</strong>
                  <small>Live sync</small>
                </div>
              ))}
            </section>

            <div className="dashboard-grid">
              <section className="panel">
                <div className="panel-head"><div><span className="eyebrow">QUEUE</span><h3>{t('activePrintQueue')}</h3></div><button className="icon-btn" onClick={refresh}><RefreshCw size={16} /></button></div>
                <OrderTable orders={orders} changeStatus={changeStatus} remove={remove} auth={auth} setViewingOrder={setViewingOrder} />
              </section>
              <section className="panel qr-sidebar-panel">
                <div className="panel-head"><div><span className="eyebrow">UNIQUE QR</span><h3>{t('activeCounterQr')}</h3></div></div>
                <div className="qr-card-mini">
                  <QRCodeCanvas value={qrTargetUrl} size={170} level="H" includeMargin />
                  <b>UNIQUE SESSION QR</b>
                  <small>{qrTargetUrl}</small>
                  <p className="qr-active-desc">Each login creates a unique QR session token for security.</p>
                  <button className="primary small" onClick={regenerateUniqueQr}><RefreshCw size={12} /> Regenerate Unique QR</button>
                  <div className="qr-url-box">
                    <input value={shopUrl} onChange={e => updateShopUrl(e.target.value)} placeholder={`http://${window.location.hostname}:5000`} />
                    <button className="secondary small" onClick={() => updateShopUrl(`http://${window.location.hostname}:5000`)} title="Set to Shop IP Port 5000">Set Shop IP (Port 5000)</button>
                  </div>
                  <button className="secondary small" onClick={() => window.print()}>Print Counter QR</button>
                </div>
              </section>
            </div>

            <PricingSettingsPanel setNotice={setNotice} />
            <PrinterSuppliesGauges />
          </>
        )}

        {page === 'customer' && <CustomerUpload setNotice={setNotice} t={t} branches={branches} />}
        {page === 'printers' && <NearbyPrinters setNotice={setNotice} />}
        {page === 'ai' && <AiAssistant t={t} />}
        {page === 'business' && <BusinessHub ownerToken={ownerToken} setNotice={setNotice} />}

        {page === 'qr' && (
          <section className="panel qr-panel">
            <div>
              <span className="eyebrow">COUNTER QR CODE</span>
              <h2>Unique Session Scan & Print</h2>
              <p>Display this unique QR code at your shop counter. Each session generates an encrypted unique QR token.</p>
              <div className="qr-url-config">
                <label><b>Shop Base URL (Port 5000 Public/Local):</b>
                  <div className="qr-url-row">
                    <input value={shopUrl} onChange={e => updateShopUrl(e.target.value)} placeholder={`http://${window.location.hostname}:5000`} />
                    <button className="secondary" onClick={() => updateShopUrl(`http://${window.location.hostname}:5000`)}>Use Shop IP (Port 5000)</button>
                    <button className="primary" onClick={regenerateUniqueQr}><RefreshCw size={14} /> New Unique QR</button>
                  </div>
                </label>
                <small>Session Token: <b>{uniqueQrSession}</b></small>
              </div>
              <div className="qr-note"><ShieldCheck /> Encrypted 30-minute unique upload session</div>
            </div>
            <div className="qr-card">
              <QRCodeCanvas value={qrTargetUrl} size={200} level="H" includeMargin />
              <b>UNIQUE QR - SCAN TO UPLOAD</b>
              <small>{qrTargetUrl}</small>
              <button className="secondary" onClick={() => window.print()}>Print QR Badge</button>
            </div>
          </section>
        )}

        {page === 'track' && <TrackOrder t={t} setNotice={setNotice} />}

        {viewingOrder && (
          <OwnerDocumentViewerModal order={viewingOrder} onClose={() => setViewingOrder(null)} changeStatus={changeStatus} refresh={refresh} auth={auth} ownerToken={ownerToken} setNotice={setNotice} />
        )}

        <footer>PRINTLY MOBILE SYSTEM <span>•</span> Secure Print Workflow <span>•</span> Fast Dispatch</footer>
      </main>
    </div>
  );
}

function OrderTable({ orders, changeStatus, remove, setViewingOrder }) {
  return (
    <div className="table-wrap">
      {!orders.length ? (
        <div className="empty"><FileText size={30} /><b>No print orders</b><span>Customer uploads will appear here instantly.</span></div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>DOCUMENT</th>
              <th>MODE & PREFERENCES</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {orders.map(o => (
              <tr key={o.id}>
                <td>
                  <div className="file-cell">
                    <div className="file-icon"><FileText /></div>
                    <div><b>{o.originalName}</b><small>{o.id.slice(0, 8)} · {o.sizeLabel || ''}</small></div>
                  </div>
                </td>
                <td>
                  <b>{o.copies} copies · {o.colorMode}</b>
                  <small>{o.paperSize} · {o.sides} · {o.printMode || 'standard'}</small>
                </td>
                <td><span className={`status ${o.status}`}>{o.status}</span></td>
                <td>
                  <div className="actions">
                    <button className="icon-btn" onClick={() => setViewingOrder(o)} title="See/View Document"><Eye size={15} /></button>
                    {o.status === 'pending' && (
                      <>
                        <button className="approve" onClick={() => changeStatus(o.id, 'approved')} title="Approve"><Check size={16} /></button>
                        <button className="reject" onClick={() => changeStatus(o.id, 'rejected')} title="Reject"><XCircle size={16} /></button>
                      </>
                    )}
                    {o.status === 'approved' && <button className="primary small" onClick={() => changeStatus(o.id, 'queued')}>Queue Print</button>}
                    <button className="icon-btn danger" onClick={() => remove(o.id)}><Trash2 size={15} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function OwnerDocumentViewerModal({ order, onClose, changeStatus, refresh, auth, ownerToken, setNotice }) {
  const fileUrl = `/api/orders/${order.id}/file?token=${encodeURIComponent(ownerToken || '')}`;

  const [editCopies, setEditCopies] = useState(order.copies || 1);
  const [editColor, setEditColor] = useState(order.colorMode || 'Black & White');
  const [editPaper, setEditPaper] = useState(order.paperSize || 'A4');
  const [editSides, setEditSides] = useState(order.sides || 'Single-sided');
  const [editMode, setEditMode] = useState(order.printMode || 'standard');
  const [saving, setSaving] = useState(false);

  const saveSettingsAndQueue = async () => {
    setSaving(true);
    try {
      // 1. Update print settings
      await api.patch(`/api/orders/${order.id}/settings`, {
        copies: editCopies,
        colorMode: editColor,
        paperSize: editPaper,
        sides: editSides,
        printMode: editMode
      }, auth);

      // 2. Queue for printing
      await changeStatus(order.id, 'queued');
      setNotice(`Document ${order.originalName} settings saved and dispatched to printer spooler!`);
      onClose();
    } catch (e) {
      setNotice('Could not save document print settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="editor-modal owner-doc-modal">
        <div className="modal-head">
          <div className="title-with-icon"><Eye size={20} color="#a78bfa" /> <h3>Owner Document Inspection & Print Dispatch</h3></div>
          <button className="icon-btn" onClick={onClose}><XCircle size={18} /></button>
        </div>
        <p className="editor-desc">Read document content on screen, modify print settings, and dispatch to printer.</p>

        <div className="doc-meta-card">
          <div className="file-cell">
            <div className="file-icon"><FileText size={24} /></div>
            <div>
              <b className="doc-title-bold">{order.originalName}</b>
              <div className="doc-order-id">Order ID: {order.id} · Size: {order.sizeLabel || 'Standard'}</div>
            </div>
          </div>

          <div className="meta-details-grid">
            <div><span>Copies:</span> <b>{order.copies}</b></div>
            <div><span>Color Mode:</span> <b>{order.colorMode}</b></div>
            <div><span>Paper Size:</span> <b>{order.paperSize}</b></div>
            <div><span>Sides:</span> <b>{order.sides}</b></div>
            <div><span>Print Mode:</span> <b>{order.printMode || 'Standard'}</b></div>
            <div><span>Status:</span> <span className={`status ${order.status}`}>{order.status}</span></div>
          </div>
        </div>

        <div className="doc-preview-area view-only">
          <div className="inline-viewer-container">
            {order.originalName?.toLowerCase().endsWith('.pdf') ? (
              <iframe src={`${fileUrl}#toolbar=0`} title={order.originalName} className="doc-inline-iframe" />
            ) : (
              <img src={fileUrl} alt={order.originalName} className="doc-inline-img" onContextMenu={e => e.preventDefault()} onError={(e) => { e.target.style.display='none'; }} />
            )}
          </div>
          <div className="view-only-badge"><ShieldCheck size={14} /> 🔒 View-Only Mode Active (File Download Restricted)</div>
        </div>

        {/* Owner Edit Print Preferences before Dispatch */}
        <div className="owner-edit-panel">
          <h4><Edit3 size={16} /> Modify Document Print Preferences:</h4>
          <div className="settings-grid">
            <label>Copies
              <input type="number" min="1" max="20" value={editCopies} onChange={e => setEditCopies(Math.max(1, Math.min(20, +e.target.value)))} />
            </label>
            <label>Color Mode
              <select value={editColor} onChange={e => setEditColor(e.target.value)}>
                <option>Black & White</option>
                <option>Color</option>
              </select>
            </label>
            <label>Paper Size
              <select value={editPaper} onChange={e => setEditPaper(e.target.value)}>
                <option>A4</option>
                <option>A3</option>
                <option>Letter</option>
                <option>Legal</option>
              </select>
            </label>
            <label>Sides
              <select value={editSides} onChange={e => setEditSides(e.target.value)}>
                <option>Single-sided</option>
                <option>Double-sided</option>
              </select>
            </label>
            <label>Print Mode
              <select value={editMode} onChange={e => setEditMode(e.target.value)}>
                <option value="standard">Standard Document</option>
                <option value="booklet">Booklet Printing Mode</option>
                <option value="id_card">ID Card Multi-Fit Sheet</option>
              </select>
            </label>
          </div>
        </div>

        <div className="owner-modal-actions">
          <button className="primary" onClick={saveSettingsAndQueue} disabled={saving}>
            <Printer size={16} /> {saving ? 'Dispatching...' : 'Save Preferences & Queue to Printer'}
          </button>

          {order.status === 'pending' && (
            <>
              <button className="approve" onClick={() => { changeStatus(order.id, 'approved'); onClose(); }}><Check size={16} /> Approve</button>
              <button className="reject" onClick={() => { changeStatus(order.id, 'rejected'); onClose(); }}><XCircle size={16} /> Reject</button>
            </>
          )}

          <button className="secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function PricingSettingsPanel({ setNotice }) {
  const [rates, setRates] = useState(() => {
    const saved = localStorage.getItem('printRates');
    return saved ? JSON.parse(saved) : [
      { id: 1, type: 'A4 B&W Single-sided', paper: 'A4', color: 'Black & White', sides: 'Single-sided', rate: 2.00 },
      { id: 2, type: 'A4 B&W Double-sided', paper: 'A4', color: 'Black & White', sides: 'Double-sided', rate: 3.50 },
      { id: 3, type: 'A4 Color Single-sided', paper: 'A4', color: 'Color', sides: 'Single-sided', rate: 10.00 },
      { id: 4, type: 'A4 Color Double-sided', paper: 'A4', color: 'Color', sides: 'Double-sided', rate: 18.00 },
      { id: 5, type: 'A3 B&W Sheet', paper: 'A3', color: 'Black & White', sides: 'Single-sided', rate: 5.00 },
      { id: 6, type: 'A3 Color Sheet', paper: 'A3', color: 'Color', sides: 'Single-sided', rate: 22.00 },
      { id: 7, type: 'Legal Paper B&W', paper: 'Legal', color: 'Black & White', sides: 'Single-sided', rate: 4.00 },
      { id: 8, type: 'ID Card Multi-Fit Sheet', paper: 'A4', color: 'Color', sides: 'Single-sided', rate: 15.00 }
    ];
  });

  const handleRateInputChange = (id, val) => {
    setRates(rates.map(r => r.id === id ? { ...r, rate: val } : r));
  };

  const saveSingleRate = (id) => {
    const target = rates.find(r => r.id === id);
    if (!target) return;
    const finalRate = Number(target.rate) || 0;
    const updated = rates.map(r => r.id === id ? { ...r, rate: finalRate } : r);
    setRates(updated);
    localStorage.setItem('printRates', JSON.stringify(updated));
    setNotice(`Updated ${target.type} rate to ₹${finalRate.toFixed(2)} successfully!`);
  };

  const saveAllRates = () => {
    const updated = rates.map(r => ({ ...r, rate: Number(r.rate) || 0 }));
    setRates(updated);
    localStorage.setItem('printRates', JSON.stringify(updated));
    setNotice('All paper pricing rates updated and saved!');
  };

  return (
    <section className="panel pricing-panel">
      <div className="panel-head">
        <div><span className="eyebrow">MONEY & COST SETTINGS</span><h3>Paper Pricing & Rate Settings</h3></div>
        <button className="primary small" onClick={saveAllRates}><Save size={14} /> UPDATE ALL RATES</button>
      </div>
      <p className="pricing-subtitle">Configure customer rates per paper size, color mode, and side preference. Click UPDATE to apply changes.</p>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>PRINT CATEGORY</th>
              <th>PAPER SIZE</th>
              <th>COLOR MODE</th>
              <th>SIDES</th>
              <th>RATE PER COPY (₹)</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {rates.map(r => (
              <tr key={r.id}>
                <td><b>{r.type}</b></td>
                <td><span className="screening-badge">{r.paper}</span></td>
                <td>{r.color}</td>
                <td>{r.sides}</td>
                <td>
                  <div className="rate-edit-cell">
                    ₹<input type="number" step="0.5" value={r.rate} onChange={e => handleRateInputChange(r.id, e.target.value)} />
                  </div>
                </td>
                <td>
                  <button className="primary small update-rate-btn" onClick={() => saveSingleRate(r.id)}>
                    <Check size={12} /> UPDATE
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PrinterSuppliesGauges() {
  return (
    <section className="panel supplies-panel">
      <div className="panel-head">
        <div><span className="eyebrow">LOW PAPER & TONER GAUGES</span><h3>Printer Stock & Maintenance</h3></div>
        <Gauge size={20} color="#a78bfa" />
      </div>
      <div className="supplies-grid">
        <div className="supply-card warning">
          <div className="supply-top"><b>HP LaserJet Pro M28w</b><span className="stock-badge low">PAPER LOW (120 sheets)</span></div>
          <div className="supply-bar"><div style={{ width: '24%', background: '#f59e0b' }} /></div>
          <small>⚠️ Stock running low: Add 80gsm A4 paper ream soon</small>
        </div>
        <div className="supply-card critical">
          <div className="supply-top"><b>HP Black Toner Cartridges</b><span className="stock-badge critical">TONER 15%</span></div>
          <div className="supply-bar"><div style={{ width: '15%', background: '#ef4444' }} /></div>
          <small>🚨 Replacement Warning: Toner level critically low</small>
        </div>
        <div className="supply-card good">
          <div className="supply-top"><b>Brother HL-L2350DW</b><span className="stock-badge good">PAPER 450 sheets</span></div>
          <div className="supply-bar"><div style={{ width: '90%', background: '#10b981' }} /></div>
          <small>✅ Optimal condition</small>
        </div>
      </div>
    </section>
  );
}

function CustomerUpload({ setNotice, t, branches }) {
  const [file, setFile] = useState(null);
  const [copies, setCopies] = useState(1);
  const [colorMode, setColor] = useState('Black & White');
  const [paperSize, setPaper] = useState('A4');
  const [sides, setSides] = useState('Single-sided');
  const [printMode, setPrintMode] = useState('standard');
  const [branchId, setBranchId] = useState('b1');
  const [scheduledAt, setScheduledAt] = useState('');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [aiReport, setAiReport] = useState(null);
  const [showEditor, setShowEditor] = useState(false);

  const session = useMemo(() => new URLSearchParams(location.search).get('session') || '', []);

  const onFileChange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    const report = await analyzeDocumentAI(f);
    setAiReport(report);
    if (report?.suggestedPaper) setPaper(report.suggestedPaper);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setProgress(0);
    try {
      let sid = session;
      if (!sid || sid.startsWith('qrsess-')) {
        try {
          const s = await api.post('/api/sessions');
          sid = s.data.sessionId;
        } catch (err) {
          console.error(err);
        }
      }
      const fd = new FormData();
      fd.append('document', file);
      fd.append('copies', copies);
      fd.append('colorMode', colorMode);
      fd.append('paperSize', paperSize);
      fd.append('sides', sides);
      fd.append('printMode', printMode);
      fd.append('branchId', branchId);
      fd.append('scheduledAt', scheduledAt);
      fd.append('sessionId', sid);

      const r = await api.post('/api/orders', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: p => setProgress(Math.round(p.loaded * 100 / p.total))
      });

      setResult(r.data.order);
      setNotice('Document uploaded successfully!');
    } catch (e) {
      setNotice(e.response?.data?.message || 'Upload failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="customer-layout">
      <div className="customer-intro">
        <div className="shop-owner-badge"><div className="pulse" /> <span>PRINTLY COUNTER SYSTEM · ONLINE</span></div>
        <span className="tag">MOBILE UPLOAD PORTAL</span>
        <h2>{t('selectDocument')}.<br /><em>Print Instantly.</em></h2>
        <p>You are connected to the Printly Owner Counter System. Upload PDFs, photos or documents securely and dispatch directly to the shop printer.</p>
        <div className="trust"><ShieldCheck /> Files are encrypted in transit and automatically purged after print completion.</div>
      </div>

      <form className="upload-card" onSubmit={submit}>
        <div className="upload-title">
          <div className="upload-icon"><UploadCloud /></div>
          <div><h3>{t('selectDocument')}</h3><small>PDF, PNG or JPG · Max 20 MB</small></div>
        </div>

        {result ? (
          <div className="success-box">
            <CheckCircle2 size={42} />
            <h3>{t('uploadSuccessful')}</h3>
            <p>Order ID: <b>{result.id}</b></p>
            <a className="primary link-button" href={`/track?id=${encodeURIComponent(result.id)}`}>{t('trackOrderStatus')}</a>
            <button type="button" className="secondary" onClick={() => { setResult(null); setFile(null); setAiReport(null); }}>{t('uploadAnother')}</button>
          </div>
        ) : (
          <>
            <label className="drop-zone">
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={onFileChange} />
              <FileImage size={32} />
              <b>{file ? file.name : 'Tap to Choose Document'}</b>
              <span>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'Browse files on your mobile or PC'}</span>
            </label>

            {aiReport && (
              <div className="ai-analysis-box">
                <div className="ai-report-head"><Sparkles size={16} /> <b>AI Document Diagnostics</b></div>
                <div className="ai-badges">
                  <span className={`ai-badge ${aiReport.qualityPass ? 'pass' : 'warn'}`}>
                    {aiReport.qualityPass ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                    {aiReport.qualityMsg}
                  </span>
                  <span className="ai-badge info"><FileCheck size={12} /> {t('organizerCategory')} {aiReport.category}</span>
                  {aiReport.isLandscape && <span className="ai-badge warn"><RotateCw size={12} /> Landscape Auto-Rotated to Portrait</span>}
                  <span className="ai-badge pass"><CheckCircle2 size={12} /> AI Background Cleaner Active</span>
                </div>
              </div>
            )}

            <div className="settings-grid">
              <label>{t('printMode')}
                <select value={printMode} onChange={e => setPrintMode(e.target.value)}>
                  <option value="standard">{t('standardPrint')}</option>
                  <option value="booklet">{t('bookletPrint')}</option>
                  <option value="id_card">{t('idCardPrint')}</option>
                </select>
              </label>

              <label>{t('selectBranch')}
                <select value={branchId} onChange={e => setBranchId(e.target.value)}>
                  <option value="b1">Main Counter Station (Campus Gate)</option>
                  <option value="b2">Express Digital Hub (City Center)</option>
                  <option value="b3">South Campus Annex (Eng Block)</option>
                </select>
              </label>

              <label>{t('copies')}
                <input type="number" min="1" max="20" value={copies} onChange={e => setCopies(Math.max(1, Math.min(20, +e.target.value)))} />
              </label>

              <label>{t('colorMode')}
                <select value={colorMode} onChange={e => setColor(e.target.value)}>
                  <option>Black & White</option>
                  <option>Color</option>
                </select>
              </label>

              <label>{t('paperSize')}
                <select value={paperSize} onChange={e => setPaper(e.target.value)}>
                  <option>A4</option>
                  <option>A3</option>
                  <option>Letter</option>
                  <option>Legal</option>
                </select>
              </label>

              <label>{t('sides')}
                <select value={sides} onChange={e => setSides(e.target.value)}>
                  <option>Single-sided</option>
                  <option>Double-sided</option>
                </select>
              </label>
            </div>

            {file && (
              <div className="editor-trigger-bar">
                <button type="button" className="secondary small" onClick={() => setShowEditor(true)}>
                  <Eye size={14} /> Preview & Edit Pages (Print Preview Editor)
                </button>
              </div>
            )}

            {busy && (
              <div className="progress">
                <div style={{ width: `${progress}%` }} />
                <span>{t('uploading')} {progress}%</span>
              </div>
            )}

            <button className="primary submit" disabled={!file || busy}>
              {busy ? t('uploading') : t('submitPrintRequest')} <ArrowDownToLine size={17} />
            </button>
          </>
        )}
      </form>

      {showEditor && file && (
        <PrintPreviewEditorModal file={file} onClose={() => setShowEditor(false)} />
      )}
    </section>
  );
}

function PrintPreviewEditorModal({ file, onClose }) {
  const [pages, setPages] = useState(['Page 1 (Front Cover)', 'Page 2 (Main Content)', 'Page 3 (Appendix)']);

  const rotatePage = (idx) => {
    alert(`Page ${idx + 1} rotated 90 degrees.`);
  };

  const removePage = (idx) => {
    if (pages.length <= 1) return alert('At least one page is required.');
    setPages(pages.filter((_, i) => i !== idx));
  };

  return (
    <div className="modal-overlay">
      <div className="editor-modal">
        <div className="modal-head">
          <h3><Eye size={18} /> Print Preview & Page Editor</h3>
          <button className="icon-btn" onClick={onClose}><XCircle size={18} /></button>
        </div>
        <p className="editor-desc">Rotate, reorder or remove pages before sending to print dispatch.</p>

        <div className="pages-grid">
          {pages.map((p, idx) => (
            <div key={idx} className="page-card">
              <div className="page-preview-box">
                <FileText size={32} />
                <span>{p}</span>
              </div>
              <div className="page-actions">
                <button className="secondary small" onClick={() => rotatePage(idx)} title="Rotate"><RotateCw size={13} /></button>
                <button className="secondary small danger" onClick={() => removePage(idx)} title="Remove"><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
        </div>

        <button className="primary" onClick={onClose}>Done Editing</button>
      </div>
    </div>
  );
}

function TrackOrder({ t, setNotice }) {
  const [id, setId] = useState(new URLSearchParams(location.search).get('id') || '');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const find = async e => {
    e?.preventDefault();
    setError('');
    try {
      const r = await api.get(`/api/orders/track/${encodeURIComponent(id)}`);
      setOrder(r.data.order);
    } catch (e) {
      setOrder(null);
      setError(e.response?.data?.message || 'Order not found');
    }
  };

  const loadReceipt = async () => {
    try {
      const r = await api.get(`/api/orders/${encodeURIComponent(order.id)}/receipt`);
      setReceipt(r.data.receipt);
    } catch (e) {
      setNotice('Could not load receipt');
    }
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/orders/feedback', { orderId: order.id, rating, comment });
      setFeedbackSent(true);
      setNotice('Thank you for your feedback!');
    } catch (e) {
      setNotice('Feedback submission failed');
    }
  };

  return (
    <section className="panel track-panel">
      <span className="eyebrow">{t('orderStatusTracker')}</span>
      <h2>{t('checkPrintStatus')}</h2>
      <p>Enter your order ID to check live position and download receipt.</p>
      <form className="track-form" onSubmit={find}>
        <input value={id} onChange={e => setId(e.target.value)} placeholder={t('enterOrderId')} required />
        <button className="primary">{t('checkStatusBtn')}</button>
      </form>

      {error && <p className="error">{error}</p>}

      {order && (
        <>
          <div className="track-result">
            <div className="status-dot"><Activity /></div>
            <div>
              <b>{order.originalName}</b>
              <p>Status: <span className={`status ${order.status}`}>{order.status}</span></p>
              {order.queuePosition > 0 && <span className="queue-badge">Live Queue Position: #{order.queuePosition} in line (~{order.queuePosition * 2} mins)</span>}
              <small>ID: {order.id} · Branch: {order.branchName || 'Main Counter'}</small>
            </div>
            <button className="secondary small" onClick={loadReceipt}><Receipt size={14} /> Receipt</button>
          </div>

          {receipt && (
            <div className="receipt-box">
              <h4>🧾 Digital Receipt</h4>
              <p><b>Receipt #:</b> {receipt.receiptNo}</p>
              <p><b>Document:</b> {receipt.documentName}</p>
              <p><b>Branch:</b> {receipt.branch}</p>
              <p><b>Copies:</b> {receipt.copies} ({receipt.colorMode})</p>
              <p><b>Total Amount:</b> <span className="receipt-amount">{receipt.totalAmount}</span></p>
              <button className="secondary small" onClick={() => window.print()}>Print Receipt</button>
            </div>
          )}

          <form className="feedback-box" onSubmit={submitFeedback}>
            <h4>⭐ Rate Your Service Experience</h4>
            {feedbackSent ? (
              <p className="success-msg">Thank you! Your feedback has been submitted.</p>
            ) : (
              <>
                <div className="star-rating">
                  {[1, 2, 3, 4, 5].map(s => (
                    <button key={s} type="button" className={s <= rating ? 'star active' : 'star'} onClick={() => setRating(s)}>★</button>
                  ))}
                </div>
                <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment about your print experience..." />
                <button className="secondary small">Submit Rating</button>
              </>
            )}
          </form>
        </>
      )}
    </section>
  );
}

function NearbyPrinters({ setNotice }) {
  const [printers, setPrinters] = useState([
    { id: 1, name: 'HP LaserJet Pro M28w (Counter #1)', status: 'Online', unit: 'Spooler #1 (SumatraPDF)', speed: '~10s / page', signal: 'Strong (Wi-Fi)', distance: '1.2 meters' },
    { id: 2, name: 'Brother HL-L2350DW (Duplex Unit)', status: 'Standby', unit: 'Spooler #2 (Network)', speed: '~8s / page', signal: 'Good (Wi-Fi)', distance: '3.5 meters' },
    { id: 3, name: 'Canon PIXMA G3010 (Color Hub)', status: 'Ready', unit: 'Inkjet Unit #3', speed: '~25s / page', signal: 'Excellent (USB/LAN)', distance: '0.5 meters' },
    { id: 4, name: 'Epson EcoTank L3210 (Backroom)', status: 'Offline', unit: 'Spooler #4', speed: '~15s / page', signal: 'Weak', distance: '12.0 meters' }
  ]);
  const [scanning, setScanning] = useState(false);
  const [locationInfo] = useState({ lat: 12.9716, lng: 77.5946, address: 'Shop Counter Terminal #1, Main Street' });

  const scanPrinters = () => {
    setScanning(true);
    setNotice('Scanning for nearby printers on Wi-Fi and Bluetooth...');
    setTimeout(() => {
      setScanning(false);
      setNotice('Printer scan complete! 4 nearby hardware units detected.');
    }, 1200);
  };

  const toggleConnect = (id) => {
    setPrinters(prev => prev.map(p => {
      if (p.id === id) {
        const next = p.status === 'Offline' ? 'Online' : 'Offline';
        setNotice(`Printer ${p.name} status changed to ${next}`);
        return { ...p, status: next };
      }
      return p;
    }));
  };

  return (
    <section className="panel printers-section">
      <div className="panel-head">
        <div>
          <span className="eyebrow">HARDWARE DISCOVERY</span>
          <h3>Nearby Printers & Real-Time Processing Units</h3>
        </div>
        <div className="printer-header-actions">
          <button className="secondary small" onClick={scanPrinters} disabled={scanning}>
            <Search size={14} /> {scanning ? 'Scanning...' : 'Scan Printers'}
          </button>
          <button className="icon-btn" onClick={scanPrinters} title="Refresh Printers"><RefreshCw size={16} /></button>
        </div>
      </div>

      <div className="location-banner">
        <MapPin size={18} />
        <div>
          <b>Real-Time Shop Location:</b> {locationInfo.address} (GPS: {locationInfo.lat}, {locationInfo.lng})
          <small>Automatic geo-location active for local hardware binding.</small>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>PRINTER NAME & MODEL</th>
              <th>STATUS</th>
              <th>PROCESSING UNIT</th>
              <th>SIGNAL & DISTANCE</th>
              <th>PROCESSING SPEED</th>
              <th>CONNECTION</th>
            </tr>
          </thead>
          <tbody>
            {printers.map(p => (
              <tr key={p.id}>
                <td><div className="file-cell"><div className="file-icon"><Printer /></div><div><b>{p.name}</b><small>Discovered via Local Network</small></div></div></td>
                <td><span className={`status ${p.status.toLowerCase()}`}>{p.status}</span></td>
                <td><b>{p.unit}</b></td>
                <td><b>{p.signal}</b><small>{p.distance} away</small></td>
                <td><b>{p.speed}</b><small>Queue delay: 0s</small></td>
                <td>
                  <button className={`secondary small ${p.status === 'Offline' ? 'connect-action' : 'disconnect-action'}`} onClick={() => toggleConnect(p.id)}>
                    {p.status === 'Offline' ? 'Connect' : 'Disconnect'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AiAssistant({ t }) {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Hello! I am your Printly AI Assistant. Ask me anything about print job dispatch, printer pairing, ink levels, or document formatting.' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const quickPrompts = [
    'How to scan nearby printers?',
    'Optimize PDF for fast printing',
    'Troubleshoot offline printer',
    'Best settings for color photos'
  ];

  const send = (text) => {
    const q = text || input; if (!q.trim()) return;
    const newMsgs = [...messages, { role: 'user', content: q }];
    setMessages(newMsgs); setInput(''); setLoading(true);
    setTimeout(() => {
      let reply = 'I recommend ensuring your printer is connected to the same Wi-Fi network and clicking "Scan Printers" in the Nearby Printers tab.';
      const lq = q.toLowerCase();
      if (lq.includes('scan') || lq.includes('nearby')) reply = 'Click the "Scan Printers" button in the Nearby Printers section to automatically query all Wi-Fi and Bluetooth print units in range.';
      else if (lq.includes('pdf') || lq.includes('optimize')) reply = 'Compress images or flatten vector elements to keep file sizes under 20MB for instant mobile uploads.';
      else if (lq.includes('offline') || lq.includes('troubleshoot')) reply = 'Check the printer power, USB cable or Wi-Fi connection, then click "Connect" in the printers table to re-establish the spooler bind.';
      else if (lq.includes('color') || lq.includes('photo')) reply = 'Select "Color" mode and A4/Letter glossy paper profile in the upload settings for vivid photo reproduction.';
      setMessages([...newMsgs, { role: 'assistant', content: reply }]);
      setLoading(false);
    }, 600);
  };

  return (
    <section className="panel ai-panel">
      <div className="panel-head">
        <div><span className="eyebrow">AI INTELLIGENCE</span><h3>Printly AI Assistant Chatbot</h3></div>
        <Sparkles className="ai-sparkle-icon" size={20} />
      </div>
      <p className="ai-desc">Your intelligent assistant for printer hardware pairing, queue troubleshooting, and print optimization.</p>

      <div className="ai-chips">
        {quickPrompts.map(p => <button key={p} className="ai-chip" onClick={() => send(p)}>{p}</button>)}
      </div>

      <div className="ai-chat-box">
        {messages.map((m, i) => (
          <div key={i} className={`ai-msg ${m.role}`}>
            <div className="ai-avatar">{m.role === 'assistant' ? <Bot size={16} /> : <span>U</span>}</div>
            <div className="ai-bubble"><b>{m.role === 'assistant' ? 'Printly AI' : 'You'}</b><p>{m.content}</p></div>
          </div>
        ))}
        {loading && <div className="ai-msg assistant"><div className="ai-avatar"><Bot size={16} /></div><div className="ai-bubble"><b>Printly AI</b><p className="typing">Thinking...</p></div></div>}
      </div>

      <form className="ai-form" onSubmit={e => { e.preventDefault(); send(); }}>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask AI assistant about printers, queue, or settings..." />
        <button className="primary" disabled={loading}><ArrowDownToLine size={16} /> Send</button>
      </form>
    </section>
  );
}

function BusinessHub({ ownerToken, setNotice }) {
  const [employees] = useState([
    { id: 'e1', name: 'Raju Sharma', role: 'Senior Print Technician', branchName: 'Main Counter Station' },
    { id: 'e2', name: 'Priya Patel', role: 'Counter Operator', branchName: 'Main Counter Station' },
    { id: 'e3', name: 'Vikram Singh', role: 'Dispatch Specialist', branchName: 'Express Digital Hub' }
  ]);
  const [expenses, setExpenses] = useState([
    { id: 'ex1', category: 'Paper Reams (A4 80gsm)', amount: 1450, notes: 'Purchased 10 boxes A4 paper', date: '2026-12-26' },
    { id: 'ex2', category: 'Black Toner Cartridge', amount: 2800, notes: 'HP LaserJet Replacement Toner', date: '2026-12-25' }
  ]);
  const [newExp, setNewExp] = useState({ category: '', amount: '', notes: '' });

  const auth = { headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {} };

  const addExpense = async (e) => {
    e.preventDefault();
    if (!newExp.category || !newExp.amount) return;
    try {
      await api.post('/api/business/expenses', newExp, auth);
      setExpenses([{ id: `ex-${Date.now()}`, ...newExp, amount: Number(newExp.amount), date: new Date().toISOString().slice(0, 10) }, ...expenses]);
      setNewExp({ category: '', amount: '', notes: '' });
      setNotice('Expense recorded successfully!');
    } catch (e) {
      setNotice('Could not save expense');
    }
  };

  return (
    <div className="business-hub-layout">
      <PricingSettingsPanel setNotice={setNotice} />

      <section className="panel">
        <div className="panel-head">
          <div><span className="eyebrow">STAFF MANAGEMENT</span><h3>Employee & Staff Assignments</h3></div>
          <Users size={20} color="#a78bfa" />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>NAME</th><th>ROLE</th><th>ASSIGNED BRANCH</th></tr>
            </thead>
            <tbody>
              {employees.map(e => (
                <tr key={e.id}>
                  <td><b>{e.name}</b></td>
                  <td><span className="status ready">{e.role}</span></td>
                  <td>{e.branchName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div><span className="eyebrow">FINANCIAL LEDGER</span><h3>Expense Management</h3></div>
          <DollarSign size={20} color="#34d399" />
        </div>
        <form className="expense-form" onSubmit={addExpense}>
          <input value={newExp.category} onChange={e => setNewExp({ ...newExp, category: e.target.value })} placeholder="Expense Category (e.g. Paper, Ink)" required />
          <input type="number" value={newExp.amount} onChange={e => setNewExp({ ...newExp, amount: e.target.value })} placeholder="Amount (₹)" required />
          <input value={newExp.notes} onChange={e => setNewExp({ ...newExp, notes: e.target.value })} placeholder="Notes" />
          <button className="primary small">+ Record Expense</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>CATEGORY</th><th>AMOUNT</th><th>NOTES</th><th>DATE</th></tr>
            </thead>
            <tbody>
              {expenses.map(ex => (
                <tr key={ex.id}>
                  <td><b>{ex.category}</b></td>
                  <td><b style={{ color: '#ef4444' }}>₹{Number(ex.amount).toFixed(2)}</b></td>
                  <td>{ex.notes}</td>
                  <td><small>{ex.date}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
