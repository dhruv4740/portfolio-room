// The Blackout Android app, re-created in the browser. The setup screen, cover,
// peek, call notice and widget follow the app's own source. The video app and
// the Quick Settings shade around them are a simulation of a phone.
import { useEffect, useRef, useState } from 'react';
import { BATTERY, TRACK, fmtPos, lastRows, seedState, usageRows } from './blackoutData.js';
import './blackout.css';

const ARM_GUARD_MS = 500; // the real app ignores the tap that armed it
const PEEK_MS = 12000;
const CALL_MS = 4000;
const DOUBLE_TAP_MS = 250;

// Kept for the whole visit, so leaving the app and coming back changes nothing.
let store = null;

const ICONS = {
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  wifi: 'M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01',
  bt: 'M7 7l10 10-5 4V3l5 4L7 17',
  torch: 'M8 3h8l-1 6v11H9V9zM12 12v2',
  plane: 'M10 4l4 0 0 6 7 4v2l-7-2v4l2 2H8l2-2v-4l-7 2v-2l7-4z',
  pause: 'M9 5v14M15 5v14',
  play: 'M7 4l13 8-13 8z',
  finger: 'M5 11a7 7 0 0 1 14 0M8 20c-2-3-2-6-2-9a6 6 0 0 1 12 0v2M12 11c0 5 1 7 3 9M9 12a3 3 0 0 1 6 0c0 3 .5 5 2 6',
};
const Icon = ({ name }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

function Rows({ title, rows }) {
  return (
    <>
      <h3>{title}</h3>
      <div className="bo-card" data-testid={`blackout-${title.toLowerCase().replace(' ', '-')}`}>
        {rows.map(([k, v]) => <div className="bo-kv" key={k}><span>{k}</span><b>{v}</b></div>)}
      </div>
    </>
  );
}

export default function BlackoutApp({ registerBack }) {
  const [data, setData] = useState(() => store || seedState());
  const set = (patch) => setData((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  store = data;

  const [black, setBlack] = useState(false);
  const [shade, setShade] = useState(false);
  const [prompt, setPrompt] = useState(false);
  const [peek, setPeek] = useState(null); // where the clock was drawn
  const [hint, setHint] = useState(false);
  const [callDue, setCallDue] = useState(false);
  const [call, setCall] = useState(false);
  const [note, setNote] = useState('');
  const started = useRef(null); // { at, pos } while the cover is up
  const tapTimer = useRef(0);
  const posRef = useRef(data.pos);
  posRef.current = data.pos;

  // The player keeps advancing while the screen is black. That is the point.
  useEffect(() => {
    if (!data.playing) return undefined;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const step = (now - last) / 1000;
      last = now;
      set((d) => ({ pos: (d.pos + step) % TRACK }));
    }, 250);
    return () => clearInterval(id);
  }, [data.playing]);

  const finish = () => {
    const from = started.current;
    if (!from) return null;
    started.current = null;
    const session = { start: from.at, end: Date.now() };
    set((d) => ({ sessions: [...d.sessions, session], last: session }));
    store = { ...store, sessions: [...store.sessions, session], last: session };
    return from;
  };
  // Phone Home unmounts the app: close the running session first.
  useEffect(() => () => { clearTimeout(tapTimer.current); finish(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function arm() {
    started.current = { at: Date.now(), pos: posRef.current };
    setShade(false);
    setPrompt(false);
    setPeek(null);
    setCall(false);
    setNote('');
    setBlack(true);
  }

  function unlock() {
    const from = finish();
    clearTimeout(tapTimer.current);
    setBlack(false);
    setPrompt(false);
    setPeek(null);
    if (!from) return;
    const off = fmtPos((Date.now() - from.at) / 1000);
    setNote(data.playing ? `Screen was off for ${off}. Playback ran on from ${fmtPos(from.pos)}.` : `Screen was off for ${off}.`);
  }

  // A small hint, shown after a moment and then faded.
  useEffect(() => {
    if (!black) return undefined;
    setHint(false);
    const show = setTimeout(() => setHint(true), 1200);
    const hide = setTimeout(() => setHint(false), 5200);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, [black]);

  useEffect(() => {
    if (!peek) return undefined;
    const id = setTimeout(() => setPeek(null), PEEK_MS);
    return () => clearTimeout(id);
  }, [peek]);

  useEffect(() => {
    if (!callDue) return undefined;
    const id = setTimeout(() => { setCallDue(false); setCall(true); }, CALL_MS);
    return () => clearTimeout(id);
  }, [callDue]);

  function openPrompt(withPeek) {
    if (withPeek) setPeek({ left: 30 + Math.round(Math.random() * 60), top: 60 + Math.round(Math.random() * 90) });
    setPrompt(true);
  }

  // One tap: clock and prompt. Two taps: prompt only, the screen stays black.
  function tapCover(event) {
    if (Date.now() - (started.current?.at || 0) < ARM_GUARD_MS) return;
    clearTimeout(tapTimer.current);
    if (event.detail === 0) openPrompt(true);
    else if (event.detail > 1) openPrompt(false);
    else tapTimer.current = setTimeout(() => openPrompt(true), DOUBLE_TAP_MS);
  }

  // Back goes: prompt, cover, shade, video, setup.
  const backRef = useRef(null);
  backRef.current = () => {
    if (prompt) setPrompt(false);
    else if (black) unlock();
    else if (shade) setShade(false);
    else if (data.screen === 'player') set({ screen: 'setup' });
    else return false;
    return true;
  };
  useEffect(() => registerBack?.(() => backRef.current()), [registerBack]);

  const now = new Date();
  const checks = [
    ['Accessibility service', 'Connected'],
    ['Screen lock', 'Set'],
    ['Battery optimization', data.batteryExempt ? 'Exempt' : "Exempt Blackout so it isn't stopped overnight"],
    ['Notifications', 'Allowed'],
    ['Ringer', 'Normal'],
    ['Do Not Disturb', 'Off'],
  ];
  const toggle = (key, title, detail) => (
    <div className="bo-card">
      <button type="button" className="bo-line" role="switch" aria-checked={data[key]} onClick={() => set({ [key]: !data[key] })}>
        <span>{title}<small>{detail}</small></span><i className="bo-switch" />
      </button>
    </div>
  );

  return (
    <div className="blackout-app-root" data-testid="blackout-app" data-black={black ? 'true' : 'false'} data-screen={data.screen}>
      {data.screen === 'setup' ? (
        <div className="bo-scroll" inert={black}>
          <span className="bo-tag">Sample data · browser demo</span>
          <h2>Blackout</h2>
          <small>{black ? 'On. Tap the black screen to unlock.' : 'Ready when you are.'}</small>
          {note && <p className="bo-note" role="status">{note}</p>}
          <button type="button" className="bo-start" onClick={arm}>Start black screen</button>
          <button type="button" className="bo-ghost" onClick={() => { setNote(''); set({ screen: 'player' }); }}>Try it over a video (simulation)</button>

          <h3>SETUP</h3>
          <div className="bo-card">
            {checks.map(([title, detail]) => {
              const warn = title === 'Battery optimization' && !data.batteryExempt;
              const Tag = warn ? 'button' : 'div';
              return (
                <Tag key={title} type={warn ? 'button' : undefined} className="bo-line" onClick={warn ? () => set({ batteryExempt: true }) : undefined}>
                  <i className={`bo-dot${warn ? ' is-warn' : ''}`} />
                  <span>{title}<small>{detail}</small></span>
                  {warn && <em className="bo-fix">Fix</em>}
                </Tag>
              );
            })}
          </div>

          <Rows title="LAST SESSION" rows={lastRows(data.last)} />
          <Rows title="USAGE" rows={usageRows(data.sessions)} />

          <h3>OPTIONS</h3>
          {toggle('alarmFloor', 'Keep alarms loud', 'Raise alarm volume to 80% while on')}
          {toggle('unplugAlert', 'Charger unplugged alert', 'Sound and a notice if the cable comes out while on')}
          <small>Alarm volume 13/16 · Ring volume 10/16</small>

          <h3>HOME SCREEN WIDGET</h3>
          <button type="button" className="bo-widget" onClick={arm}>
            <Icon name="moon" /><span>Blackout<small>Tap to start</small></span>
          </button>
          <button type="button" className="bo-ghost" onClick={() => { setNote(''); setCall(false); setData(seedState()); }}>Reset demo</button>
        </div>
      ) : (
        <div className="bo-scroll" inert={black || shade}>
          <span className="bo-tag">Simulation · a video app on the phone</span>
          <button type="button" className="bo-start" onClick={() => setShade(true)}>Pull down Quick Settings</button>
          <div className="bo-video" aria-hidden="true">
            <svg viewBox="0 0 160 90"><path d="M20 66h120M20 66V20h120v46M36 34h50M36 44h72M36 54h38" /></svg>
          </div>
          <p><b>Operating Systems, lecture 12</b><small>Scheduling and context switches</small></p>
          <div className="bo-bar" role="progressbar" aria-label="Playback position" aria-valuemin={0} aria-valuemax={TRACK} aria-valuenow={Math.floor(data.pos)} data-testid="blackout-progress">
            <i style={{ width: `${(data.pos / TRACK) * 100}%` }} />
          </div>
          <div className="bo-times" aria-hidden="true"><span>{fmtPos(data.pos)}</span><span>{fmtPos(TRACK)}</span></div>
          <div className="bo-row">
            <button type="button" className="bo-round" aria-label={data.playing ? 'Pause' : 'Play'} onClick={() => set({ playing: !data.playing })}><Icon name={data.playing ? 'pause' : 'play'} /></button>
          </div>
          {note && <p className="bo-note" role="status">{note}</p>}
          {call && !black && (
            <div className="bo-note" role="status">
              <b>Incoming call</b><small>Sample caller</small>
              <div className="bo-row"><button type="button" className="bo-ghost" onClick={() => setCall(false)}>Dismiss call</button></div>
            </div>
          )}
          <button type="button" className="bo-ghost" disabled={callDue} onClick={() => setCallDue(true)}>
            {callDue ? 'Call arrives in 4 seconds. Black out now.' : 'Ring me in 4 seconds'}
          </button>
          <button type="button" className="bo-ghost" onClick={() => set({ screen: 'setup' })}>Back to the Blackout app</button>
        </div>
      )}

      {shade && !black && (
        <div className="bo-shade" data-testid="blackout-shade">
          <div className="bo-panel">
            <div className="bo-qs is-static"><Icon name="wifi" /><span>Wi-Fi</span></div>
            <div className="bo-qs is-static"><Icon name="bt" /><span>Bluetooth</span></div>
            <button type="button" className="bo-qs is-target" aria-label="Blackout quick settings tile" onClick={arm}><Icon name="moon" /><span>Blackout<small>Off. Tap me</small></span></button>
            <div className="bo-qs is-static"><Icon name="torch" /><span>Torch</span></div>
            <button type="button" className="bo-close" onClick={() => setShade(false)}>Close Quick Settings</button>
          </div>
          <button type="button" className="bo-dismiss" tabIndex={-1} aria-hidden="true" onClick={() => setShade(false)} />
        </div>
      )}

      {black && (
        <div className="bo-cover" data-blackout-cover="true" data-testid="blackout-screen">
          <button type="button" className="bo-tap" aria-label="Screen is black. Tap to unlock." onClick={tapCover} autoFocus />
          {peek && (
            <div className="bo-peek" style={peek} data-testid="blackout-peek">
              <p>{now.toTimeString().slice(0, 5)}</p>
              <p>{now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
              <p>{BATTERY}% · charging</p>
              <button type="button" onClick={() => setPrompt(true)}>Unlock</button>
            </div>
          )}
          {call && <p className="bo-ringing" role="status">Incoming call<span>Tap to unlock and answer</span></p>}
          <p className={`bo-hint${hint && !prompt ? ' is-on' : ''}`} data-testid="blackout-hint">
            {data.playing ? 'Simulation. Still playing. Tap to unlock.' : 'Simulation. Tap to unlock.'}
          </p>
          {prompt && (
            <div className="bo-auth" data-testid="blackout-auth">
              <b>Unlock</b>
              <button type="button" className="bo-finger" aria-label="Use fingerprint" onClick={unlock}><Icon name="finger" /></button>
              <small>Touch the fingerprint (simulated)</small>
              <button type="button" className="bo-cancel" onClick={() => setPrompt(false)}>Cancel</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
