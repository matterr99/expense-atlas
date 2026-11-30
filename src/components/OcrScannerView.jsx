import React, { useEffect, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import Peer from 'peerjs';
import QRCode from 'qrcode';
import {
  Camera,
  Upload,
  Plus,
  ArrowRight,
  Loader2,
  QrCode,
  Wifi,
  Globe,
  Smartphone,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
} from 'lucide-react';
import { getLocalTodayISO } from '../utils/currency';

/**
 * Smart parser tailored for Venezuelan Pago Móvil / bank transfer screenshots,
 * Spanish/European transfers (Bizum, Revolut, BBVA, Santander), and paper receipts.
 */
function extractReceiptCandidates(rawText) {
  const text = rawText || '';

  // Detect currency
  let currency = 'VES';
  if (/R\$|\bBRL\b|\bPIX\b|\bNUBANK\b|\bITA[UÚ]\b|\bBRADESCO\b/i.test(text)) currency = 'BRL';
  else if (/€|\bEUR\b|\bBIZUM\b/i.test(text)) currency = 'EUR';
  else if (/\bUSDT\b|\bBINANCE\b/i.test(text)) currency = 'USDT';
  else if (/\bUSD\b|\$/i.test(text) && !/\bBs\.?\b|\bVES\b|\bPAGO\s*M[OÓ]VIL\b/i.test(text)) currency = 'USD';

  // Detect date (DD/MM/YYYY or YYYY-MM-DD)
  let date = getLocalTodayISO();
  const isoMatch = text.match(/(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])/);
  const dmyMatch = text.match(/(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})/);
  if (isoMatch) {
    date = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  } else if (dmyMatch) {
    date = `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  // Detect bank / transfer type & reference number for clean description
  const bankPatterns = [
    { re: /pago\s*m[oó]vil/i, label: 'Pago Móvil' },
    { re: /\bpix\b/i, label: 'Pix' },
    { re: /nubank/i, label: 'Nubank' },
    { re: /ita[uú]/i, label: 'Itaú' },
    { re: /bradesco/i, label: 'Bradesco' },
    { re: /bizum/i, label: 'Bizum' },
    { re: /revolut/i, label: 'Revolut' },
    { re: /banesco/i, label: 'Banesco' },
    { re: /mercantil/i, label: 'Mercantil' },
    { re: /banco\s+de\s+venezuela|\bbdv\b/i, label: 'BDV' },
    { re: /provincial|\bbbva\b/i, label: 'BBVA / Provincial' },
    { re: /\bbnc\b/i, label: 'BNC' },
    { re: /bancaribe/i, label: 'Bancaribe' },
    { re: /santander/i, label: 'Santander' },
    { re: /caixabank|la\s*caixa/i, label: 'CaixaBank' },
    { re: /zelle/i, label: 'Zelle' },
    { re: /binance/i, label: 'Binance' },
    { re: /transferencia/i, label: 'Transferencia' },
  ];
  const matchedLabels = [];
  for (const bp of bankPatterns) {
    if (bp.re.test(text) && !matchedLabels.includes(bp.label)) {
      matchedLabels.push(bp.label);
    }
  }
  const refMatch = text.match(/(?:ref(?:erencia)?|operaci[oó]n|comprobante)[:#\s-]*([0-9]{4,14})/i);
  let suggestedDesc = '';
  if (matchedLabels.length > 0) {
    suggestedDesc = matchedLabels.slice(0, 2).join(' · ');
    if (refMatch) suggestedDesc += ` (Ref ${refMatch[1].slice(-6)})`;
  } else {
    const firstLine = text
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.length > 4 && !/^\d+$/.test(l));
    if (firstLine) suggestedDesc = firstLine.slice(0, 60);
  }

  // Extract numeric amounts (handles 25200,07, 1.234,56, 1,234.56, 1500.00, 45.50)
  const matches = text.match(/\b(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{2})\b/g) || [];
  const nums = [];
  const seen = new Set();
  for (const m of matches) {
    let normalized = m;
    const lastComma = m.lastIndexOf(',');
    const lastDot = m.lastIndexOf('.');
    if (lastComma > lastDot) {
      normalized = m.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = m.replace(/,/g, '');
    }
    const val = parseFloat(normalized);
    if (Number.isFinite(val) && val > 0 && !seen.has(val)) {
      seen.add(val);
      nums.push(val);
    }
  }
  nums.sort((a, b) => b - a);

  return { currency, date, amounts: nums.slice(0, 10), suggestedDesc };
}

export default function OcrScannerView({ t, onSendToExpense }) {
  const [imageUrl, setImageUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rawText, setRawText] = useState('');
  const [detected, setDetected] = useState({ currency: 'VES', date: getLocalTodayISO(), amounts: [] });
  const [amountExpr, setAmountExpr] = useState('');
  const [description, setDescription] = useState('');

  // Phone QR Transfer state (WebRTC P2P + Local Wi-Fi)
  const [qrMode, setQrMode] = useState('webrtc'); // 'webrtc' | 'local'
  const [localServerInfo, setLocalServerInfo] = useState(null);
  const [peerId, setPeerId] = useState('');
  const [peerConnected, setPeerConnected] = useState(false);
  const [peerError, setPeerError] = useState('');
  const [peerNonce, setPeerNonce] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [phoneQueue, setPhoneQueue] = useState([]);

  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const objectUrlRef = useRef('');
  const seenLocalIdsRef = useRef(new Set());
  const chunkBuffersRef = useRef({});
  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  // Detect if local Wi-Fi server (serve-linux.py / serve-windows.ps1) is running
  useEffect(() => {
    fetch('./api/server-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info?.mobileUrl) {
          setLocalServerInfo(info);
          setQrMode('local');
        }
      })
      .catch(() => {});
  }, []);

  // Initialize WebRTC PeerJS receiver when in 'webrtc' mode
  useEffect(() => {
    if (qrMode !== 'webrtc') return;
    let cancelled = false;
    setPeerError('');
    setPeerId('');
    const peer = new Peer();

    peer.on('open', (id) => {
      if (!cancelled) {
        setPeerId(id);
        setPeerError('');
      }
    });

    peer.on('error', (err) => {
      if (!cancelled) {
        setPeerError(err?.message || 'P2P signaling unavailable (offline?). Try Local Wi-Fi mode.');
      }
    });

    peer.on('connection', (conn) => {
      if (cancelled) return;
      setPeerConnected(true);
      conn.on('data', (payload) => {
        if (!payload) return;
        // Chunked transfer protocol (reliable on iOS Safari & Android Chrome)
        if (payload.type === 'receipt-start' && payload.transferId) {
          chunkBuffersRef.current[payload.transferId] = {
            name: payload.name || 'Phone Screenshot',
            chunks: new Array(payload.totalChunks || 1),
          };
          return;
        }
        if (payload.type === 'receipt-chunk' && payload.transferId) {
          const buf = chunkBuffersRef.current[payload.transferId];
          if (buf) buf.chunks[payload.index] = payload.data;
          return;
        }
        if (payload.type === 'receipt-end' && payload.transferId) {
          const buf = chunkBuffersRef.current[payload.transferId];
          delete chunkBuffersRef.current[payload.transferId];
          if (buf) {
            const fullDataUrl = buf.chunks.join('');
            if (fullDataUrl) {
              setPhoneQueue((prev) => [
                {
                  id: `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  name: buf.name,
                  dataUrl: fullDataUrl,
                },
                ...prev,
              ]);
            }
          }
          return;
        }
        // Single-shot fallback
        if (payload.type === 'receipt-image' && payload.dataUrl) {
          const item = {
            id: `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: payload.name || 'Phone Screenshot',
            dataUrl: payload.dataUrl,
          };
          setPhoneQueue((prev) => [item, ...prev]);
        }
      });
      conn.on('close', () => {
        if (!cancelled) setPeerConnected(false);
      });
    });

    return () => {
      cancelled = true;
      setPeerConnected(false);
      try {
        peer.destroy();
      } catch {
        // ignore
      }
    };
  }, [qrMode, peerNonce]);

  // Poll Local Wi-Fi server inbox when in 'local' mode
  useEffect(() => {
    if (qrMode !== 'local' || !localServerInfo) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch('./api/inbox');
        if (!res.ok) return;
        const data = await res.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        const fresh = [];
        for (const it of items) {
          if (!seenLocalIdsRef.current.has(it.id)) {
            seenLocalIdsRef.current.add(it.id);
            fresh.push(it);
          }
        }
        if (fresh.length > 0) {
          setPhoneQueue((prev) => [...fresh.reverse(), ...prev]);
        }
      } catch {
        // ignore polling error
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [qrMode, localServerInfo]);

  // Auto-scan the newest arriving image if not currently scanning
  useEffect(() => {
    if (phoneQueue.length > 0 && !scanning && !imageUrl) {
      processImageSource(phoneQueue[0].dataUrl, false);
    }
  }, [phoneQueue]);

  // Generate QR code whenever mode / peerId / localServerInfo changes
  useEffect(() => {
    let url = '';
    if (qrMode === 'local' && localServerInfo?.mobileUrl) {
      url = localServerInfo.mobileUrl;
    } else if (qrMode === 'webrtc' && peerId) {
      url = `${window.location.origin}${window.location.pathname}?mobilePeer=${encodeURIComponent(peerId)}`;
    }
    setShareUrl(url);
    if (!url) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(url, { width: 190, margin: 1 })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => setQrDataUrl(''));
  }, [qrMode, peerId, localServerInfo]);

  async function processImageSource(source, isBlobFile = true) {
    if (!source) return;
    let displaySrc = source;
    if (isBlobFile) {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      displaySrc = URL.createObjectURL(source);
      objectUrlRef.current = displaySrc;
    }
    setImageUrl(displaySrc);
    setScanning(true);
    setProgress(5);
    setRawText('');
    try {
      const result = await Tesseract.recognize(source, 'spa+eng', {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setProgress(Math.round(m.progress * 100));
          }
        },
      });
      const text = result.data?.text || '';
      setRawText(text);
      const parsed = extractReceiptCandidates(text);
      setDetected(parsed);
      if (parsed.amounts.length > 0) {
        setAmountExpr(String(parsed.amounts[0]));
      }
      if (parsed.suggestedDesc) {
        setDescription(parsed.suggestedDesc);
      }
    } catch (err) {
      setRawText(`OCR Error: ${err?.message || 'Unable to scan image.'}`);
    } finally {
      setScanning(false);
    }
  }

  // Support Ctrl+V paste directly on the page
  useEffect(() => {
    function handlePaste(e) {
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) processImageSource(file, true);
          break;
        }
      }
    }
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  function appendAmount(num) {
    setAmountExpr((prev) => {
      const clean = prev.trim();
      if (!clean) return String(num);
      return clean.startsWith('=') ? `${clean}+${num}` : `=${clean}+${num}`;
    });
  }

  function handleCopyLink() {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div>
      {/* Phone QR Transfer Banner */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header" style={{ marginBottom: 12 }}>
          <h3 className="card-title">
            <QrCode size={18} color="var(--primary)" /> Send Pago Móvil Screenshots or Receipt Photos from Phone
          </h3>
          <div className="pill-group">
            <button
              type="button"
              className={`pill-btn ${qrMode === 'webrtc' ? 'active' : ''}`}
              onClick={() => setQrMode('webrtc')}
            >
              <Globe size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              P2P QR (Online)
            </button>
            <button
              type="button"
              className={`pill-btn ${qrMode === 'local' ? 'active' : ''}`}
              onClick={() => setQrMode('local')}
            >
              <Wifi size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Wi-Fi {localServerInfo ? '● Ready' : '(Offline)'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* QR Image */}
          <div
            style={{
              width: 170,
              height: 170,
              borderRadius: 12,
              border: '1px solid var(--border)',
              background: '#fff',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
              padding: 6,
            }}
          >
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Phone transfer QR code" style={{ width: '100%', height: '100%' }} />
            ) : (
              <div style={{ fontSize: '0.75rem', color: '#64748b', textAlign: 'center', padding: 10 }}>
                {qrMode === 'local' && !localServerInfo
                  ? 'Run serve-linux.py or serve-windows.ps1 to enable Local Wi-Fi mode'
                  : peerError
                  ? peerError
                  : 'Generating QR...'}
              </div>
            )}
          </div>

          {/* Instructions & Status */}
          <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Smartphone size={16} color="var(--accent)" />
              <strong style={{ fontSize: '0.92rem' }}>
                Scan with your phone camera to send Pago Móvil / Bizum / bank screenshots or camera photos
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {qrMode === 'webrtc'
                ? 'Peer-to-Peer WebRTC mode works directly on GitHub Pages with no backend server. Your phone sends screenshots straight to this browser tab.'
                : localServerInfo
                ? `Local Wi-Fi server detected at ${localServerInfo.mobileUrl}. Works 100% offline on your home Wi-Fi.`
                : 'To use 100% offline Local Wi-Fi mode, start the app with serve-linux.py (Linux) or serve-windows.ps1 (Windows).'}
            </p>
            {qrMode === 'webrtc' && isLocalhost && (
              <div className="badge badge-warning" style={{ padding: '6px 10px', whiteSpace: 'normal' }}>
                Note: You are viewing on localhost — your phone cannot open localhost directly. Use GitHub Pages, open via your PC&apos;s LAN IP (npm run dev -- --host), or run serve-linux.py for Local Wi-Fi mode.
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {qrMode === 'webrtc' && !peerError && (
                <span className={`badge ${peerConnected ? 'badge-success' : 'badge-primary'}`}>
                  {peerConnected ? <CheckCircle2 size={12} /> : <Loader2 size={12} />}
                  {peerConnected ? 'Phone Connected — Ready to Receive' : 'Waiting for phone to scan QR...'}
                </span>
              )}
              {qrMode === 'webrtc' && peerError && (
                <button type="button" className="btn btn-sm" onClick={() => setPeerNonce((n) => n + 1)}>
                  Retry P2P QR
                </button>
              )}
              {shareUrl && (
                <button type="button" className="btn btn-sm" onClick={handleCopyLink}>
                  <Copy size={13} /> {copied ? 'Copied!' : 'Copy Phone Link'}
                </button>
              )}
            </div>
          </div>

          {/* Incoming Phone Queue */}
          {phoneQueue.length > 0 && (
            <div style={{ flex: '1 1 240px', borderLeft: '1px solid var(--border)', paddingLeft: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Received from Phone ({phoneQueue.length}) — click to scan
                </span>
                <button type="button" className="btn btn-sm" onClick={() => setPhoneQueue([])}>
                  Clear
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {phoneQueue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => processImageSource(item.dataUrl, false)}
                    style={{
                      padding: 0,
                      border: imageUrl === item.dataUrl ? '2px solid var(--primary)' : '1px solid var(--border)',
                      borderRadius: 8,
                      overflow: 'hidden',
                      cursor: 'pointer',
                      background: 'transparent',
                    }}
                    title={item.name}
                  >
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      style={{ width: 62, height: 62, objectFit: 'cover', display: 'block' }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Scanner Grid */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Camera size={18} color="var(--primary)" /> {t('ocrTitle')}</h3>
          </div>
          <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>{t('ocrSubtitle')}</p>

          <div
            className="dropzone"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) processImageSource(f, true);
            }}
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                processImageSource(e.target.files?.[0], true);
                e.target.value = '';
              }}
            />
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={(e) => {
                processImageSource(e.target.files?.[0], true);
                e.target.value = '';
              }}
            />
            <Upload size={28} color="var(--primary)" style={{ marginBottom: 8 }} />
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{t('ocrDrop')}</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  fileRef.current?.click();
                }}
              >
                <ImageIcon size={14} /> Upload Screenshot / Image
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  cameraRef.current?.click();
                }}
              >
                <Camera size={14} /> Use Camera
              </button>
            </div>
          </div>

          {imageUrl && (
            <div style={{ marginTop: 14, textAlign: 'center' }}>
              <img
                src={imageUrl}
                alt="Receipt preview"
                style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 10, border: '1px solid var(--border)' }}
              />
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">{t('ocrDetectedAmounts')}</h3>
            {scanning && (
              <span className="badge badge-primary">
                <Loader2 size={13} /> {t('ocrScanning')} {progress}%
              </span>
            )}
          </div>

          {detected.amounts.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {detected.amounts.map((num) => (
                <div key={num} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <button type="button" className="btn btn-sm" onClick={() => setAmountExpr(String(num))}>
                    {num.toLocaleString()}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon"
                    title="Add to formula (=a+b)"
                    onClick={() => appendAmount(num)}
                  >
                    <Plus size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="form-grid" style={{ marginBottom: 14 }}>
            <div className="field">
              <label>{t('amount')}</label>
              <input
                className="input"
                value={amountExpr}
                onChange={(e) => setAmountExpr(e.target.value)}
                placeholder="e.g. 45.50 or =1200+500"
              />
            </div>
            <div className="field">
              <label>{t('currency')}</label>
              <select
                className="select"
                value={detected.currency}
                onChange={(e) => setDetected({ ...detected, currency: e.target.value })}
              >
                <option value="VES">🇻🇪 VES (Bs)</option>
                <option value="USD">🇺🇸 USD ($)</option>
                <option value="EUR">🇪🇺 EUR (€)</option>
                <option value="BRL">🇧🇷 BRL (R$)</option>
                <option value="USDT">💵 USDT</option>
              </select>
            </div>
            <div className="field full">
              <label>{t('description')}</label>
              <input
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Merchant, Pago Móvil, or transfer note"
              />
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!amountExpr.trim()}
            onClick={() =>
              onSendToExpense({
                date: detected.date,
                currency: detected.currency,
                amountExpr,
                description,
                rateType: detected.currency === 'VES' ? 'bcvUsd' : 'live',
              })
            }
          >
            {t('ocrUseInExpense')} <ArrowRight size={15} />
          </button>

          {rawText && (
            <div style={{ marginTop: 16 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                {t('ocrRawText')}
              </label>
              <pre
                style={{
                  marginTop: 6,
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  fontSize: '0.76rem',
                  maxHeight: 160,
                  overflow: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {rawText}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
