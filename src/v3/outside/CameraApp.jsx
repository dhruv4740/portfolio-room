// The phone's Camera app in the city. A live view of the game, a shutter that photographs the 3D view
// (the HUD is DOM, so it is never in the picture), a selfie toggle and a small gallery for this visit.
import { useEffect, useRef, useState } from 'react';

const T = { bg: '#05070b', ink: '#F8FAFC', mute: '#9AA7BD', line: '#243049' };
const round = { width: 44, height: 44, borderRadius: '50%', border: `1px solid ${T.line}`, background: 'rgba(15,20,32,.85)', color: T.ink, cursor: 'pointer', display: 'grid', placeItems: 'center', padding: 0 };

export default function CameraApp({ api, shots, setShots, onClose }) {
  const view = useRef(null), snap = useRef(null);
  const [selfie, setSelfie] = useState(false);
  const [open, setOpen] = useState(null); // index of the photo being viewed, or null
  const [gallery, setGallery] = useState(false);

  // Size the live view to its box, then let the scene draw into it every other frame.
  useEffect(() => {
    const c = view.current, a = api.current; if (!c || !a) return undefined;
    const fit = () => { c.width = Math.max(2, Math.round(c.clientWidth * 0.75)); c.height = Math.max(2, Math.round(c.clientHeight * 0.75)); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(c); a.setViewfinder(c);
    return () => { ro.disconnect(); a.setViewfinder(null); a.setSelfie(false); };
  }, [api]);
  useEffect(() => { api.current?.setSelfie(selfie); }, [selfie, api]);

  const shoot = () => {
    const a = api.current, c = snap.current; if (!a || !c) return;
    a.photo(c, (view.current.clientWidth || 3) / (view.current.clientHeight || 4));
    c.toBlob((b) => { if (b) setShots((l) => [...l, { id: Date.now() + Math.random(), url: URL.createObjectURL(b), selfie }]); }, 'image/png');
  };
  const save = (s, n) => { const el = document.createElement('a'); el.href = s.url; el.download = `city-photo-${n + 1}.png`; document.body.appendChild(el); el.click(); el.remove(); };

  const shown = open != null ? shots[open] : null;
  return (
    <div data-testid="camera-app" style={{ position: 'absolute', inset: 0, background: T.bg, color: T.ink, display: 'flex', flexDirection: 'column', font: '15px system-ui, sans-serif' }}>
      <canvas ref={snap} style={{ display: 'none' }} aria-hidden="true" />
      <div style={{ display: !gallery && !shown ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
            <canvas ref={view} data-testid="camera-view" aria-label="Camera view" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
            <button type="button" aria-label="Back" data-testid="camera-back" onClick={onClose} style={{ ...round, position: 'absolute', top: 12, left: 12 }}>&lsaquo;</button>
            <button type="button" aria-pressed={selfie} data-testid="camera-selfie" onClick={() => setSelfie((v) => !v)} style={{ ...round, position: 'absolute', top: 12, right: 12, width: 'auto', borderRadius: 22, padding: '0 14px', background: selfie ? T.ink : round.background, color: selfie ? '#0A0E17' : T.ink, fontSize: 14 }}>Selfie</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 22px 18px', flex: 'none' }}>
            <button type="button" aria-label={`Photos, ${shots.length}`} data-testid="camera-gallery-btn" onClick={() => setGallery(true)} style={{ ...round, borderRadius: 10, overflow: 'hidden' }}>
              {shots.length ? <img alt="" src={shots[shots.length - 1].url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 12, color: T.mute }}>0</span>}
            </button>
            <button type="button" aria-label="Take photo" data-testid="camera-shutter" onClick={shoot} style={{ width: 64, height: 64, borderRadius: '50%', border: '4px solid #fff', background: 'rgba(255,255,255,.2)', cursor: 'pointer', padding: 0 }} />
            <span style={{ width: 44 }} />
          </div>
      </div>
      {gallery && !shown && (
        <div data-testid="camera-gallery" style={{ flex: 1, overflow: 'auto', padding: '16px 14px' }}>
          <button type="button" data-testid="camera-gallery-close" onClick={() => setGallery(false)} style={{ ...round, width: 'auto', borderRadius: 22, padding: '0 16px', marginBottom: 14 }}>Camera</button>
          {shots.length === 0 && <p style={{ color: T.mute }}>No photos yet.</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {shots.map((s, n) => (
              <button type="button" key={s.id} aria-label={`Photo ${n + 1}`} data-testid="camera-thumb" onClick={() => setOpen(n)} style={{ padding: 0, border: 0, background: '#000', aspectRatio: '3 / 4', cursor: 'pointer' }}>
                <img alt="" src={s.url} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </button>
            ))}
          </div>
        </div>
      )}
      {shown && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <img alt={`Photo ${open + 1}`} data-testid="camera-photo" src={shown.url} style={{ flex: 1, minHeight: 0, width: '100%', objectFit: 'contain', background: '#000' }} />
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', padding: '12px 14px 18px', flex: 'none' }}>
            <button type="button" data-testid="camera-photo-close" onClick={() => setOpen(null)} style={{ ...round, width: 'auto', borderRadius: 22, padding: '0 18px' }}>Back</button>
            <button type="button" data-testid="camera-save" onClick={() => save(shown, open)} style={{ ...round, width: 'auto', borderRadius: 22, padding: '0 18px', background: T.ink, color: '#0A0E17' }}>Save</button>
          </div>
        </div>
      )}
    </div>
  );
}
