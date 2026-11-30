import React, { useEffect, useRef, useState } from 'react';
import Peer from 'peerjs';
import { Camera, Image as ImageIcon, CheckCircle2, Wifi, Globe, Loader2, AlertCircle } from 'lucide-react';

/**
 * Compress/resize large phone photos while keeping Pago Móvil / transfer screenshots sharp for OCR.
 */
function compressImageFile(file, maxDim = 1280) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve({
          name: file.name || `receipt-${Date.now()}.jpg`,
          dataUrl,
          width,
          height,
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function MobileSenderView({ mode, peerId }) {
  const [status, setStatus] = useState(mode === 'local' ? 'ready' : 'connecting'); // 'connecting' | 'ready' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [sentItems, setSentItems] = useState([]);

  const connRef = useRef(null);
  const peerRef = useRef(null);
  const galleryRef = useRef(null);
  const cameraRef = useRef(null);

  useEffect(() => {
    if (mode !== 'webrtc' || !peerId) return;

    let cancelled = false;
    const peer = new Peer();
    peerRef.current = peer;

    peer.on('open', () => {
      if (cancelled) return;
      const conn = peer.connect(peerId, { reliable: true });
      connRef.current = conn;

      conn.on('open', () => {
        if (!cancelled) setStatus('ready');
      });
      conn.on('close', () => {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('Desktop session closed. Scan the new QR code on your computer.');
        }
      });
      conn.on('error', (err) => {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(err?.message || 'Connection error. Make sure the desktop scanner tab is open.');
        }
      });
    });

    peer.on('error', (err) => {
      if (!cancelled) {
        setStatus('error');
        setErrorMsg(err?.message || 'Could not reach desktop. Check internet or try Local Wi-Fi mode.');
      }
    });

    return () => {
      cancelled = true;
      try {
        connRef.current?.close();
        peer.destroy();
      } catch {
        // ignore
      }
    };
  }, [mode, peerId]);

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    setSending(true);
    setErrorMsg('');

    for (const file of files) {
      try {
        const compressed = await compressImageFile(file);
        if (mode === 'local') {
          const res = await fetch('./api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: compressed.name,
              dataUrl: compressed.dataUrl,
            }),
          });
          if (!res.ok) throw new Error('Local Wi-Fi upload failed');
        } else {
          if (!connRef.current || !connRef.current.open) {
            throw new Error('Not connected to desktop yet.');
          }
          // Send in 64 KB chunks so iOS Safari / Android Chrome never drop large WebRTC payloads
          const transferId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const CHUNK_SIZE = 60000;
          const totalChunks = Math.ceil(compressed.dataUrl.length / CHUNK_SIZE);
          connRef.current.send({
            type: 'receipt-start',
            transferId,
            name: compressed.name,
            totalChunks,
          });
          for (let i = 0; i < totalChunks; i++) {
            connRef.current.send({
              type: 'receipt-chunk',
              transferId,
              index: i,
              data: compressed.dataUrl.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
            });
          }
          connRef.current.send({
            type: 'receipt-end',
            transferId,
          });
        }

        setSentItems((prev) => [
          { id: `${Date.now()}-${Math.random()}`, name: compressed.name, preview: compressed.dataUrl },
          ...prev,
        ]);
      } catch (err) {
        setErrorMsg(err?.message || 'Failed to send image.');
      }
    }
    setSending(false);
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg)',
        color: 'var(--text)',
        padding: '20px 16px 40px',
        maxWidth: 480,
        margin: '0 auto',
      }}
    >
      <div className="card" style={{ textAlign: 'center', marginBottom: 16 }}>
        <div
          className="brand-icon"
          style={{ width: 48, height: 48, margin: '0 auto 10px', borderRadius: 14 }}
        >
          {mode === 'local' ? <Wifi size={24} /> : <Globe size={24} />}
        </div>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>Expense Atlas · Mobile Sender</h2>
        <p style={{ margin: '0 0 14px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Send Pago Móvil screenshots, bank transfers, or receipt photos directly to your desktop OCR scanner.
        </p>

        {status === 'connecting' && (
          <div className="badge badge-warning" style={{ padding: '7px 12px', fontSize: '0.82rem' }}>
            <Loader2 size={14} /> Connecting to desktop...
          </div>
        )}
        {status === 'ready' && (
          <div className="badge badge-success" style={{ padding: '7px 12px', fontSize: '0.82rem' }}>
            <CheckCircle2 size={14} />{' '}
            {mode === 'local' ? 'Connected via Local Wi-Fi' : 'Connected P2P to Desktop'}
          </div>
        )}
        {status === 'error' && (
          <div className="badge badge-danger" style={{ padding: '7px 12px', fontSize: '0.82rem' }}>
            <AlertCircle size={14} /> {errorMsg || 'Disconnected'}
          </div>
        )}
      </div>

      {/* Two big dedicated buttons: Screenshots (Gallery) + Camera */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={status !== 'ready' || sending}
          onClick={() => galleryRef.current?.click()}
          style={{ padding: '16px 18px', fontSize: '0.98rem', borderRadius: 14 }}
        >
          <ImageIcon size={20} />
          {sending ? 'Sending...' : 'Pick Screenshot (Pago Móvil / Transfer)'}
        </button>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={status !== 'ready' || sending}
          onClick={() => cameraRef.current?.click()}
          style={{ padding: '15px 18px', fontSize: '0.96rem', borderRadius: 14 }}
        >
          <Camera size={20} />
          Take Photo of Receipt
        </button>
      </div>

      {errorMsg && status === 'ready' && (
        <div className="badge badge-danger" style={{ width: '100%', padding: 10, marginBottom: 14 }}>
          {errorMsg}
        </div>
      )}

      {sentItems.length > 0 && (
        <div className="card">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <h3 className="card-title">Sent to Desktop ({sentItems.length})</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {sentItems.map((item) => (
              <div
                key={item.id}
                style={{
                  position: 'relative',
                  borderRadius: 8,
                  overflow: 'hidden',
                  border: '1px solid var(--border)',
                }}
              >
                <img
                  src={item.preview}
                  alt={item.name}
                  style={{ width: '100%', height: 90, objectFit: 'cover', display: 'block' }}
                />
                <span
                  style={{
                    position: 'absolute',
                    bottom: 4,
                    right: 4,
                    background: 'var(--success)',
                    color: '#fff',
                    borderRadius: 999,
                    padding: '2px 6px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                  }}
                >
                  ✓ Sent
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
