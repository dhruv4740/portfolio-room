// ============================================================================
// Scan — the desktop surface.
//
// A modeled workspace floating in void, annotated with instrument chrome.
// Composes WorkspaceStage (3D) with the presentational UI kit.
// ============================================================================

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import WorkspaceStage from './WorkspaceStage.jsx';
import Telemetry from '../ui/Telemetry.jsx';
import FpsHud from '../ui/FpsHud.jsx';
import GraphicsSettings from '../ui/GraphicsSettings.jsx';
import AnchorPanel from '../ui/AnchorPanel.jsx';
import DhruvOSScreen from './DhruvOSScreen.jsx';
import useRoomHistory from './useRoomHistory.js';
import { istParts } from '../lib/mumbai.js';
import { disposeRoomAudio, isRoomMuted, playRoomFoley, setRoomMuted, unlockRoomAudio } from './roomAudio.js';
import { focusWhenShown } from '../lib/focusWhenShown.js';
import { subscribeProgress } from '../lib/loadProgress.js';
import { dismissFrontDoor } from '../lib/frontDoor.js';
import { anchors, projects, identity, contact, education, experience, achievements } from '../content/index.js';
import {
  prefersReducedMotion,
  hasSeenIntro,
  markIntroSeen,
} from '../lib/capability.js';


const TOUCH_LINK_CARD = true;

// The street outside the window. A lazy chunk: nothing of it loads until the visitor steps out.
const Outside = lazy(() => import('../outside/Outside.jsx'));

// Must track WorkspaceStage's fly() travel durations (entering/leaving) so
// the phase flips to inside/room exactly when the camera arrives.
const ENTRY_MS = 1200;
const RETURN_MS = 1000;
const PREPARE_TIMEOUT_MS = 9000;
const ARRIVAL_SEEN_KEY = 'v3:arrival-seen';

// The cold open plays once per visitor (localStorage). The session key is
// still honoured because the harnesses set it to skip the shot.
function hasSeenArrival() {
  try { return sessionStorage.getItem(ARRIVAL_SEEN_KEY) === '1' || localStorage.getItem(ARRIVAL_SEEN_KEY) === '1'; } catch { return false; }
}

// Session only: a reload mid-visit does not replay the shot, but a visitor who
// clicks past it early still gets it next time.
function markArrivalStarted() {
  try { sessionStorage.setItem(ARRIVAL_SEEN_KEY, '1'); } catch { /* private mode */ }
}

function markArrivalSeen() {
  try { sessionStorage.setItem(ARRIVAL_SEEN_KEY, '1'); localStorage.setItem(ARRIVAL_SEEN_KEY, '1'); } catch { /* private mode */ }
}

// The guided tour. `scene` is where the step puts the visitor; `hold` is how
// long it stays once it is there.
const TOUR = [
  { caption: 'This is my desk in Mumbai, and everything on it works.', hold: 5000, scene: 'room' },
  { caption: 'Fact or Cap checks claims, and I built it at MumbaiHacks.', hold: 9500, scene: 'os', app: 'crisiswatch' },
  { caption: 'F-Shield scores transactions with XGBoost and won Innovathon 2025.', hold: 9000, scene: 'os', app: 'fraud' },
  { caption: 'Back to the desk.', hold: 3000, scene: 'room' },
  { caption: 'FocusLock puts friction before distracting apps and has over 250 automated tests.', hold: 10000, scene: 'phone', app: 'focuslock' },
  { caption: 'Expense Tracker logs spending from SMS into local SQLite, with no cloud.', hold: 8500, scene: 'phone', app: 'expense' },
  { caption: 'That was the one-minute version.', hold: 3000, scene: 'room' },
];
const TOUR_WELCOME_S = 8;
const tourInRoom = () => document.querySelector('.scan-root')?.dataset.entranceState === 'room';
const tourPhoneUp = () => { const s = document.querySelector('.workspace-stage')?.dataset.phoneState; return !!s && s !== 'desk'; };

function LiveTelemetry({ sink, anchorId }) {
  const [stats, setStats] = useState({});
  useEffect(() => { sink.current = setStats; return () => { sink.current = null; }; }, [sink]);
  return <Telemetry frameMs={stats.frameMs} gpuMs={stats.gpuMs} anchorId={anchorId} />;
}

export default function Scan() {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const showDebug = useMemo(() => {
    try {
      const hashQuery = window.location.hash.split('?')[1] || '';
      return new URLSearchParams(window.location.search).get('debug') === '1'
        || new URLSearchParams(hashQuery).get('debug') === '1'
        || localStorage.getItem('v3:test') === '1';
    } catch { return false; }
  }, []);
  const [introDone, setIntroDone] = useState(() => hasSeenIntro());
  const [arrivalToken, setArrivalToken] = useState(0);
  const nextArrivalToken = useRef(1);
  const arrivalTokenRef = useRef(0);
  // Frame stats arrive every 300 ms while the loop runs. Only the debug HUD
  // reads them, so they go straight to it instead of re-rendering this tree.
  const statsSink = useRef(null);
  const handleStats = useCallback((stats) => statsSink.current?.(stats), []);
  const [liveMonitor,setLiveMonitor]=useState(false);
  const [seated, setSeated] = useState(false);
  const [outside, setOutside] = useState(false);
  const outsideBusy = useRef(false);
  const outsideOpener = useRef(null);
  // The city covers the room: its controls take no focus, and leaving returns to the button used.
  useEffect(() => {
    if (!outside) return undefined;
    const behind = [...document.querySelectorAll('.workspace-stage, .seat-exit, .scan-head')].filter((el) => !el.inert);
    behind.forEach((el) => { el.inert = true; });
    return () => {
      behind.forEach((el) => { el.inert = false; });
      setTimeout(() => focusWhenShown(outsideOpener.current), 100);
    };
  }, [outside]);
  const [overviewOpen, setOverviewOpen] = useState(true);
  const [coffeeEmpty, setCoffeeEmpty] = useState(false);
  const [roomMuted, setRoomMutedState] = useState(() => isRoomMuted());
  useEffect(() => {
    const onCoffee = (event) => setCoffeeEmpty(event.detail.level <= 0.001);
    window.addEventListener('workspace:coffee', onCoffee);
    return () => window.removeEventListener('workspace:coffee', onCoffee);
  }, []);
  // Collapsed by default; tests (v3:test) start expanded so they can click the buttons.
  const [controlsOpen, setControlsOpen] = useState(() => {
    try { return sessionStorage.getItem('v3:controls') === 'open' || localStorage.getItem('v3:test') === '1'; } catch { return false; }
  });
  const toggleControls = () => setControlsOpen(open => {
    try { sessionStorage.setItem('v3:controls', open ? 'closed' : 'open'); } catch {}
    return !open;
  });
  // One short hint once seated, once per visit. It goes on the first click or key.
  const [hintOn, setHintOn] = useState(() => {
    try { return sessionStorage.getItem('v3:seat-hint') !== '1'; } catch { return true; }
  });
  const [activeId, setActiveId] = useState(null);
  const [screenPhase, setScreenPhase] = useState('room');
  const [osReady, setOsReady] = useState(false);
  const [screenError, setScreenError] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { if (error) dismissFrontDoor(); }, [error]);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [gfxOpen, setGfxOpen] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  useEffect(() => {
    const onCmdk = (e) => setCmdkOpen(!!e.detail);
    window.addEventListener('v3:cmdk', onCmdk);
    return () => window.removeEventListener('v3:cmdk', onCmdk);
  }, []);
  // "Mumbai · 01:40 · 27°C · light rain", refreshed every minute.
  const [weather, setWeather] = useState(null);
  const [clock, setClock] = useState(() => istParts().label);
  useEffect(() => {
    const onWeather = (event) => { setWeather(event.detail); };
    window.addEventListener('workspace:weather', onWeather);
    const timer = setInterval(() => setClock(istParts().label), 30000);
    return () => { window.removeEventListener('workspace:weather', onWeather); clearInterval(timer); };
  }, []);
  // Only the room's own GLB/texture loads; the boot screen covered the rest.
  const [load, setLoad] = useState({ progress: 0, pending: 0 });
  useEffect(() => subscribeProgress(s => {
    const f = s.tasks.room;
    // Task totals can grow mid-download, so the fraction can dip; never show it going back.
    setLoad(prev => ({ progress: Math.max(prev.progress, f ?? 0), pending: f !== undefined && f < 1 ? 1 : 0 }));
  }), []);
  const navigate = useNavigate();

  const lastTrigger = useRef(null);
  const returnOrigin = useRef('room');
  const launchLocked = useRef(false);
  const overviewFocusAction = useRef('desktop-projects');
  const restoreOverviewFocus = useRef(false);
  // Focus is restored in a layout effect rather than a rAF: the harness (and a
  // keyboard user) reads activeElement as soon as the room state flips, and a
  // deferred focus loses that race.
  const pendingFocus = useRef(false);
  const dhruvRef = useRef(null);

  // arrivalTokenRef is the authoritative live token, written synchronously at
  // every mutation site. It used to be assigned during render from
  // `arrivalToken`, which left a window between a user action and React's
  // re-render in which the ref still held the old token: a natural completion
  // landing in that window passed the guard below and re-settled the camera on
  // top of whatever the user had just chosen, and a second Escape pressed
  // inside it was swallowed by the still-active arrival branch.
  const setArrival = useCallback((token) => {
    arrivalTokenRef.current = token;
    setArrivalToken(token);
  }, []);

  const cancelArrival = useCallback(() => {
    if (arrivalTokenRef.current !== 0) setArrival(0);
  }, [setArrival]);

  const replayArrival = useCallback(() => {
    if (screenPhase !== 'room' || !seated || activeId) return;
    setActiveId(null);
    setControlsOpen(false);
    setSeated(false);
    setOverviewOpen(true);
    returnOrigin.current = 'room';
    launchLocked.current = false;
    setArrival(nextArrivalToken.current++);
  }, [activeId, screenPhase, seated, setArrival]);

  const handleArrivalComplete = useCallback((token) => {
    if (token !== arrivalTokenRef.current) return;
    markArrivalSeen();
    setActiveId(null);
    setControlsOpen(false);
    setSeated(false);
    setOverviewOpen(true);
    returnOrigin.current = 'room';
    launchLocked.current = false;
    setArrival(0);
  }, [setArrival]);

  const handleScreenRect = useCallback((rect) => {
    dhruvRef.current?.setScreenRect(rect);
  }, []);
  const handleTravel = useCallback((t, travelPhase) => {
    dhruvRef.current?.setTravel(t, travelPhase);
  }, []);

  const activeAnchor = anchors.find((a) => a.id === activeId) || null;
  const activeProject = activeAnchor
    ? projects.find((p) => p.id === activeAnchor.ref) || null
    : null;
  const panelOpens = !!activeAnchor;

  // The monitor anchor is the one that opens the embedded OS.
  const monitorIsActive = activeAnchor?.ref === 'lab';

  // Room-dependent launchpad actions clicked before the room is revealed wait for it
  // (a dead click would look broken) and show a short "preparing" line meanwhile.
  const [roomRevealed, setRoomRevealed] = useState(false);
  const [queuedAction, setQueuedAction] = useState(null);
  const queued = useRef(null);
  useEffect(() => {
    const open = () => {
      setRoomRevealed(true);
      const q = queued.current; queued.current = null; setQueuedAction(null);
      if (q) q.handler({ currentTarget: q.button, preventDefault() {} });
    };
    if (document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1') open();
    window.addEventListener('workspace:revealed', open);
    return () => window.removeEventListener('workspace:revealed', open);
  }, []);
  const gate = (handler) => (event) => {
    if (roomRevealed) return handler(event);
    queued.current = { handler, button: event.currentTarget };
    setQueuedAction(event.currentTarget?.dataset?.launchpadAction || 'pending');
  };

  const handleWorkspaceReady = useCallback(() => {
    // Keep the old persistent intro flag for existing harnesses and returning
    // visitors, while the cold open itself is once per visitor.
    if (!hasSeenIntro()) markIntroSeen();
    setIntroDone(true);
    if (!reduced && !hasSeenArrival()) {
      markArrivalStarted();
      setArrival(nextArrivalToken.current++);
    }
  }, [reduced, setArrival]);

  // Sit first, then pick the phone up. Starting the pick-up during the seat's
  // camera flight made its lean snap the camera straight into the chair.
  const phoneAfterSit = useRef(0);
  const pickUpAfterSit = useCallback((id = 'phone') => {
    clearTimeout(phoneAfterSit.current);
    phoneAfterSit.current = setTimeout(() => setActiveId(id), reduced ? 0 : 1250);
  }, [reduced]);
  useEffect(() => () => clearTimeout(phoneAfterSit.current), []);

  // Lift the blinds if they are down, then hand over to the street. Leaving returns here, still seated.
  const stepOutside = useCallback(async () => {
    if (screenPhase !== 'room' || !seated || outsideBusy.current) return;
    outsideBusy.current = true;
    outsideOpener.current = document.activeElement;
    const host = document.querySelector('.workspace-stage');
    if (host?.dataset.blindsOpen !== '1') {
      document.querySelector('.workspace-marker[data-object="blinds"]')?.click();
      await new Promise((r) => setTimeout(r, 900));
    }
    setOutside(true); outsideBusy.current = false;
  }, [screenPhase, seated]);
  const leaveOutside = useCallback(() => { setOutside(false); }, []);

  const handleSelect = useCallback((id, meta) => {
    if (screenPhase !== 'room') return;
    if (id === 'outside') { stepOutside(); return; }
    if (meta?.completed) {
      setActiveId(current => current === id ? null : current);
      return;
    }
    if ((id === 'phone' || id === 'resume') && !seated) {
      cancelArrival();
      returnOrigin.current = 'overview';
      overviewFocusAction.current = 'explore-room';
      setOverviewOpen(false); setSeated(true);
      pickUpAfterSit(id);
      return;
    }
    // Putting the phone down calls this too, from inside the phone: that is not an opener.
    if (!document.activeElement?.closest('.phone-presentation')) lastTrigger.current = document.activeElement;
    setActiveId((cur) => (cur === id ? null : id));
  }, [cancelArrival, screenPhase, activeId, seated, pickUpAfterSit, stepOutside]);

  const beginLaunch = useCallback((origin, trigger) => {
    if (launchLocked.current || screenPhase !== 'room') return false;
    cancelArrival();
    launchLocked.current = true;
    returnOrigin.current = origin;
    lastTrigger.current = trigger || document.activeElement;
    overviewFocusAction.current = trigger?.dataset?.launchpadAction || 'explore-room';
    setOverviewOpen(false);
    return true;
  }, [cancelArrival, screenPhase]);

  const returnToOverview = useCallback(() => {
    clearTimeout(phoneAfterSit.current);
    returnOrigin.current = 'room';
    launchLocked.current = false;
    restoreOverviewFocus.current = true;
    setActiveId(null);
    setControlsOpen(false);
    setSeated(false);
    setOverviewOpen(true);
  }, []);

  const handleExploreRoom = useCallback((event) => {
    if (!beginLaunch('overview', event.currentTarget)) return;
    setActiveId(null);
    setSeated(true);
    returnOrigin.current = 'room';
    launchLocked.current = false;
  }, [beginLaunch]);

  const handleOpenPhone = useCallback((event) => {
    if (!beginLaunch('overview', event.currentTarget)) return;
    setSeated(true);
    pickUpAfterSit('phone');
  }, [beginLaunch, pickUpAfterSit]);

  const handleOpenContact = useCallback((event) => {
    if (!beginLaunch('overview', event.currentTarget)) return;
    // Contact is content, not a prerequisite room interaction. Selecting the
    // informational anchor opens its panel directly; the window mechanism is
    // still available separately from the Objects menu.
    setActiveId('window');
    launchLocked.current = false;
  }, [beginLaunch]);

  const closeAbout = useCallback(() => {
    setAboutOpen(false);
    setTimeout(() => document.querySelector('[data-launchpad-action="about"]')?.focus(), 0);
  }, []);

  // The launchpad's WORK link is the single recruiter entry while it is open.
  useEffect(() => {
    const on = introDone && overviewOpen && screenPhase === 'room';
    document.body.toggleAttribute('data-launchpad-open', on);
    return () => document.body.removeAttribute('data-launchpad-open');
  }, [introDone, overviewOpen, screenPhase]);

  // ?tour in the URL (the home page's link into the room) does not start the
  // tour at once. The usual start screen gets a countdown line; any pointer
  // movement, click, wheel or key stops it and leaves the two choices up.
  const tourLinked = useRef(false);
  const [tourWelcome, setTourWelcome] = useState(null); // seconds left, null when hidden
  const welcomeOn = tourWelcome !== null;
  const startWelcomeTour = useCallback(() => {
    setTourWelcome(null);
    document.querySelector('[data-launchpad-action="tour"]')?.click();
  }, []);
  useEffect(() => {
    if (tourLinked.current || !introDone || !overviewOpen || screenPhase !== 'room' || aboutOpen || error || arrivalToken || !roomRevealed) return;
    tourLinked.current = true;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('tour')) return;
    url.searchParams.delete('tour');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    setTourWelcome(TOUR_WELCOME_S);
  }, [introDone, overviewOpen, screenPhase, aboutOpen, error, arrivalToken, roomRevealed]);
  useEffect(() => {
    if (!welcomeOn) return undefined;
    if (tourWelcome <= 0) { startWelcomeTour(); return undefined; }
    const timer = setTimeout(() => setTourWelcome(s => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [tourWelcome, welcomeOn, startWelcomeTour]);
  useEffect(() => {
    if (!welcomeOn) return undefined;
    const stop = () => setTourWelcome(null);
    // UI appearing under a still cursor fires a pointermove with no movement.
    const onMove = (e) => { if (e.movementX || e.movementY) stop(); };
    const events = [['pointermove', onMove], ['pointerdown', stop], ['wheel', stop], ['keydown', stop]];
    events.forEach(([name, fn]) => window.addEventListener(name, fn, true));
    return () => events.forEach(([name, fn]) => window.removeEventListener(name, fn, true));
  }, [welcomeOn]);

  // Keys 1–5 mirror the launchpad buttons while it is on screen.
  useEffect(() => {
    if (!introDone || !overviewOpen || screenPhase !== 'room' || aboutOpen) return undefined;
    const order = ['desktop-projects', 'explore-room', 'mobile-projects', 'tour'];
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target?.closest?.('input, textarea, [contenteditable="true"]')) return;
      const i = '1234'.indexOf(e.key);
      if (i < 0) return;
      const button = document.querySelector(`[data-launchpad-action="${order[i]}"]`);
      if (!button) return;
      e.preventDefault();
      button.focus();
      button.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aboutOpen, introDone, overviewOpen, screenPhase]);

  useEffect(() => {
    if (!aboutOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeAbout();
    };
    window.addEventListener('keydown', onKey, true);
    setTimeout(() => document.querySelector('.about-close')?.focus(), 0);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [aboutOpen, closeAbout]);

  const [linkCard, setLinkCard] = useState(null);
  useEffect(() => {
    if (!linkCard) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.gfx-panel')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setLinkCard(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [linkCard]);
  const runDeepLinkRef = useRef(() => {});
  runDeepLinkRef.current = (kind, arg) => {
    const fake = (action) => ({ currentTarget: document.querySelector(`[data-launchpad-action="${action}"]`) });
    if (kind === 'os') {
      if (arg) dhruvRef.current?.openApp(arg);
      if (overviewOpen) handleLaunchDesktop(fake('desktop-projects')); else handleEnterScreen();
      return;
    }
    if (kind === 'phone') {
      if (overviewOpen) handleOpenPhone(fake('mobile-projects')); else handleSelect('phone');
      if (!arg) return;
      const timer = setInterval(() => {
        if (document.querySelector('.workspace-stage')?.dataset.phoneState !== 'zoomed' || !document.querySelector('.phone-screen')) return;
        clearInterval(timer);
        window.dispatchEvent(new CustomEvent('phone:open-app', { detail: { app: arg } }));
      }, 150);
      // Not tied to the effect cleanup: resetting the URL re-runs this effect.
      setTimeout(() => clearInterval(timer), 15000);
    }
  };
  // Deep links: /os/<app>, /phone[/<app>], /about, /contact, /room/<object>.
  // Each is consumed once the room is ready, then the URL returns to /.
  const location = useLocation();
  const consumedLink = useRef(null);
  useEffect(() => {
    const [kind, arg] = location.pathname.split('/').filter(Boolean);
    if (!kind || !introDone || screenPhase !== 'room') return undefined;
    // Development StrictMode runs this effect twice on mount; a second
    // handleSelect toggled the object straight back off.
    if (consumedLink.current === location.key) return undefined;
    consumedLink.current = location.key;
    // Only clear the URL if it is still this link. After a long main-thread
    // stall this effect can run after a newer navigation (the tour's next
    // step), and replacing that one dropped it: the tour skipped the OS.
    if (window.location.hash.replace(/^#/, '').split('?')[0] === location.pathname) navigate('/', { replace: true });
    const fake = (action) => ({ currentTarget: document.querySelector(`[data-launchpad-action="${action}"]`) });
    if (kind === 'about') { setAboutOpen(true); return undefined; }
    if (kind === 'contact') { handleOpenContact(fake('contact')); return undefined; }
    if ((kind === 'os' || kind === 'phone') && arg && TOUCH_LINK_CARD && window.matchMedia('(pointer:coarse)').matches && !document.body.hasAttribute('data-tour-open')) {
      // Touch: a shared project link does not launch an app under the visitor's thumb.
      // Show what it opens and let them tap. Set TOUCH_LINK_CARD=false to restore auto-open.
      const project = projects.find((p) => p.id === (arg === 'basketproof' ? 'basket' : arg));
      if (project) { setLinkCard({ kind, arg, project }); return undefined; }
    }
    if (kind === 'os' || kind === 'phone') { runDeepLinkRef.current(kind, arg); return undefined; }
    if (kind === 'room') {
      if (overviewOpen) handleExploreRoom(fake('explore-room'));
      // Select once the seat has reached the stage and a frame has drawn, then
      // 400 ms more: a select that lands first is undone by the seat's own
      // camera move. A fixed timer started before the first-load stall fired
      // right after it, so /room/lamp opened cold never toggled the lamp.
      // Retired objects (/room/drawer, /room/pen, /room/notebook) just seat the visitor.
      if (arg && arg !== 'explore' && !['drawer', 'pen', 'notebook', 'windowOpen'].includes(arg)) {
        const select = () => tourApi.current.handleSelect(arg);
        const whenSeated = () => document.querySelector('.scan-root')?.dataset.seated === 'true'
          ? requestAnimationFrame(() => setTimeout(select, 400)) : requestAnimationFrame(whenSeated);
        whenSeated();
      }
    }
    return undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, introDone]);

  const handlePhoneExit = useCallback(() => {
    // The phone is only ever held seated: putting it down leaves the visitor seated, never back at the intro.
    launchLocked.current = false;
    returnOrigin.current = 'room';
    // Focus goes back to what picked the phone up, once the desk view is back.
    setTimeout(() => {
      const from = lastTrigger.current?.isConnected ? lastTrigger.current : document.querySelector('[data-object="phone"]');
      // The put-away phone can still hold focus for a moment.
      if (document.activeElement?.closest('.phone-presentation')) document.activeElement.blur();
      focusWhenShown(from);
    }, 400);
  }, []);

  // Unlock room foley from a real gesture. Arrival itself never creates or
  // starts audio, and every event is short enough to clean up without a loop.
  useEffect(() => {
    const onPointerDown = () => unlockRoomAudio();
    const onKeyDown = () => unlockRoomAudio();
    const onFoley = (event) => playRoomFoley(event.detail);
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown, { passive: true });
    window.addEventListener('workspace:foley', onFoley);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('workspace:foley', onFoley);
      disposeRoomAudio();
    };
  }, []);

  const toggleRoomMute = useCallback(() => {
    const next = setRoomMuted(!roomMuted);
    setRoomMutedState(next);
    if (!next) unlockRoomAudio();
  }, [roomMuted]);

  // Wearing the headphones loops the song; taking them off stops it. The event
  // fires from a click, so playback has a user gesture.
  useEffect(() => {
    let player = null;
    import('./musicPlayer.js').then((mod) => {
      player = mod.musicPlayer || mod.default;
    });
    const onHeadphones = (event) => {
      const p = player || window.__v3Music;
      if (!p) return;
      if (event.detail?.on) {
        p.play()?.catch(() => {});
      } else {
        p.pause();
      }
    };
    window.addEventListener('workspace:headphones', onHeadphones);
    return () => {
      window.removeEventListener('workspace:headphones', onHeadphones);
    };
  }, []);

  const handleClose = useCallback(() => {
    if (screenPhase !== 'room') return;
    const returnsToOverview = returnOrigin.current === 'overview' && !seated;
    setActiveId(null);
    setScreenError(null);
    if (returnsToOverview) {
      returnToOverview();
      return;
    }
    // Return focus to whatever opened the panel.
    if (lastTrigger.current?.focus) lastTrigger.current.focus();
  }, [returnToOverview, screenPhase, seated]);

  const handleEnterScreen = useCallback((origin = 'room', trigger = null) => {
    if (screenPhase !== 'room') return;
    cancelArrival();
    // Marker selection already recorded the marker before the cue moved focus
    // into the panel. Preserve it for the cue path; direct canvas hits focus
    // the same marker in WorkspaceStage before calling this handler.
    if (trigger) lastTrigger.current = trigger;
    if (origin !== 'overview' && (activeId !== 'monitor' || !lastTrigger.current?.isConnected)) {
      lastTrigger.current = document.querySelector('[data-object="monitor"]');
    }
    returnOrigin.current = !seated ? 'overview' : origin;
    setOverviewOpen(false);
    setSeated(true);
    setScreenError(null);
    // The stage can invoke this directly from the modeled monitor. Set the
    // anchor in the same transaction so the camera and OS handoff never rely
    // on a previous marker-selection render.
    setActiveId('monitor');
    setScreenPhase(osReady ? (reduced ? 'inside' : 'entering') : 'preparing');
  }, [activeId, cancelArrival, osReady, reduced, screenPhase, seated]);

  const handleLaunchDesktop = useCallback((event) => {
    if (!beginLaunch('overview', event.currentTarget)) return;
    handleEnterScreen('overview', event.currentTarget);
  }, [beginLaunch, handleEnterScreen]);

  // The monitor UI fills the view, so the floating Ask pill steps aside while it is open (the OS has its own Ask).
  useEffect(() => {
    const on = screenPhase === 'entering' || screenPhase === 'inside' || screenPhase === 'leaving';
    document.documentElement.toggleAttribute('data-overlay', on);
    return () => document.documentElement.removeAttribute('data-overlay');
  }, [screenPhase]);

  const handleLeaveScreen = useCallback(() => {
    if (screenPhase === 'room' || screenPhase === 'leaving') return;
    setScreenPhase('leaving');
    // Clearing the anchor starts the existing rig's flight home. The screen
    // contracts over that same interval, so the handoff has one direction.
    setActiveId(null);
  }, [screenPhase]);

  // The OS projects app can send a visitor to an Android demo: leave the
  // computer, then follow the /phone/<app> deep link once back in the room
  // (deep links are only consumed there).
  const pendingPhone = useRef(null);
  useEffect(() => {
    const onOpenPhone = (event) => {
      const app = event.detail?.app;
      if (!['focuslock', 'expense', 'basketproof', 'blackout'].includes(app)) return;
      pendingPhone.current = app;
      handleLeaveScreen();
    };
    window.addEventListener('os:open-phone', onOpenPhone);
    return () => window.removeEventListener('os:open-phone', onOpenPhone);
  }, [handleLeaveScreen]);
  useEffect(() => {
    if (screenPhase !== 'room' || !pendingPhone.current) return;
    const app = pendingPhone.current;
    pendingPhone.current = null;
    navigate(`/phone/${app}`, { replace: true });
  }, [screenPhase, navigate]);

  // Guided tour: steps over the same deep-link routes a visitor could use,
  // with captions and Previous / Pause / Next / Exit. Each step first brings
  // the scene to its place (leaving the OS or putting the phone down as
  // needed), and its hold only starts once that has happened, so a load stall
  // can't eat a step. Real input pauses the tour rather than ending it, and a
  // hidden page pauses it too; modifier keys (Alt-Tab) are ignored.
  const [tour, setTour] = useState(null); // null | { step, paused, done }
  const tourApi = useRef({});
  // Lets phone CSS hide the Ask pill while the tour runs.
  useEffect(() => {
    document.body.toggleAttribute('data-tour-open', !!tour);
    return () => document.body.removeAttribute('data-tour-open');
  }, [tour]);

  tourApi.current = { navigate, handleLeaveScreen, handleSelect, screenPhase, activeId, seated };
  // id bumps on every step change or stop, so a stale step's waits give up.
  const tourRun = useRef({ id: 0, step: 0, timer: 0, holdStart: 0, remaining: 0, paused: false, autoPaused: false });
  const goTourRef = useRef(null);
  const stopTour = useCallback(() => {
    const r = tourRun.current;
    clearTimeout(r.timer); r.id++; r.paused = false; r.autoPaused = false;
    setTour(null);
  }, []);
  // Closing the tour always leaves the visitor seated, wherever it was started.
  const closeTour = useCallback(() => {
    stopTour();
    returnOrigin.current = 'room';
    launchLocked.current = false;
    if (tourApi.current.activeId === 'phone') tourApi.current.handleSelect('phone');
    if (tourApi.current.screenPhase === 'inside') tourApi.current.handleLeaveScreen();
    setOverviewOpen(false);
    setSeated(true);
  }, [stopTour]);
  const holdTour = useCallback((ms) => {
    const r = tourRun.current;
    clearTimeout(r.timer); r.timer = 0;
    r.remaining = ms; r.holdStart = performance.now();
    if (r.paused) return;
    const id = r.id;
    // The progress bar replays the hold from where it stands (resume keeps the elapsed part).
    const total = Math.max(ms, TOUR[r.step]?.hold || ms);
    setTour((t) => (t && !t.done ? { ...t, holdMs: total, holdDelay: ms - total, holdKey: (t.holdKey || 0) + 1 } : t));
    r.timer = setTimeout(() => { if (tourRun.current.id === id) goTourRef.current(tourRun.current.step + 1); }, ms);
  }, []);
  goTourRef.current = async (step) => {
    const r = tourRun.current;
    clearTimeout(r.timer); r.timer = 0;
    const id = ++r.id;
    if (step >= TOUR.length) { setTour({ step: TOUR.length, done: true }); return; }
    r.step = Math.max(0, step);
    const s = TOUR[r.step], api = () => tourApi.current;
    const alive = () => tourRun.current.id === id;
    const until = (test, timeout = 30000) => new Promise((resolve) => {
      const t0 = performance.now();
      const poll = () => {
        if (!alive()) return resolve(false);
        if (test() || performance.now() - t0 > timeout) return resolve(true);
        setTimeout(poll, 100);
      };
      poll();
    });
    setTour({ step: r.step, paused: r.paused, done: false });
    try {
      // Undo whatever the previous step (or the visitor) left open.
      if (s.scene !== 'os' && api().screenPhase !== 'room') { api().handleLeaveScreen(); if (!await until(tourInRoom)) return; }
      if (s.scene !== 'phone' && api().activeId === 'phone') { api().handleSelect('phone'); if (!await until(() => !tourPhoneUp())) return; }
      if (s.scene === 'room') {
        if (!api().seated) { api().navigate('/room/explore', { replace: true }); if (!await until(() => document.querySelector('.scan-root')?.dataset.seated === 'true')) return; }
      } else if (s.scene === 'os') {
        if (api().screenPhase === 'inside' && dhruvRef.current) dhruvRef.current.openApp(s.app);
        else api().navigate(`/os/${s.app}`, { replace: true });
        if (!await until(() => document.querySelector('.scan-root')?.dataset.entranceState === 'inside')) return;
      } else if (s.scene === 'phone') {
        if (api().activeId === 'phone' && document.querySelector('.phone-screen')) window.dispatchEvent(new CustomEvent('phone:open-app', { detail: { app: s.app } }));
        else api().navigate(`/phone/${s.app}`, { replace: true });
        if (!await until(() => document.querySelector('.phone-screen')?.dataset.app === s.app)) return;
      }
    } catch { /* a step failing must not strand the tour */ }
    if (alive()) holdTour(s.hold);
  };
  const startTour = useCallback(() => {
    const r = tourRun.current;
    r.paused = false; r.autoPaused = false;
    goTourRef.current(0);
  }, []);
  const pauseTour = useCallback((auto = false) => {
    const r = tourRun.current;
    if (r.paused) return;
    r.paused = true; r.autoPaused = auto === true;
    if (r.timer) { clearTimeout(r.timer); r.timer = 0; r.remaining = Math.max(0, r.remaining - (performance.now() - r.holdStart)); }
    setTour((t) => (t && !t.done ? { ...t, paused: true } : t));
  }, []);
  const resumeTour = useCallback(() => {
    const r = tourRun.current;
    if (!r.paused) return;
    r.paused = false; r.autoPaused = false;
    // Put the scene back where this step had it (the visitor may have moved
    // on while paused), then finish what was left of its hold.
    const { step, remaining } = r;
    goTourRef.current(step).then(() => {
      const now = tourRun.current;
      if (now.step === step && !now.paused && now.timer) holdTour(Math.max(1500, remaining));
    });
  }, [holdTour]);
  useEffect(() => () => clearTimeout(tourRun.current.timer), []);
  useEffect(() => {
    if (!tour || tour.done) return undefined;
    const interrupt = (e) => {
      if (!e.isTrusted || e.target?.closest?.('.tour-ui')) return;
      pauseTour();
    };
    // Relayed from inside the OS, so not trusted here; the OS only sends it for real input.
    const onOSInput = () => pauseTour();
    const onKey = (e) => {
      if (!e.isTrusted || e.target?.closest?.('.tour-ui')) return;
      if (e.altKey || e.ctrlKey || e.metaKey || ['Alt', 'AltGraph', 'Control', 'Shift', 'Meta', 'Tab', 'CapsLock'].includes(e.key)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); goTourRef.current(tourRun.current.step + 1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTourRef.current(tourRun.current.step - 1); return; }
      if (e.key === ' ') { e.preventDefault(); if (tourRun.current.paused) resumeTour(); else pauseTour(); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeTour(); return; }
      pauseTour();
    };
    // A click into the OS only reaches this window as focus moving into the
    // iframe. Switching to another window also blurs, but then the document
    // has no focus at all; that isn't the visitor taking over.
    const onBlur = () => setTimeout(() => { if (document.hasFocus() && document.activeElement?.tagName === 'IFRAME') pauseTour(); }, 0);
    const onVisibility = () => {
      if (document.hidden) pauseTour(true);
      else if (tourRun.current.autoPaused) resumeTour();
    };
    const onEsc = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.gfx-panel')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeTour();
    };
    const t = setTimeout(() => {
      window.addEventListener('pointerdown', interrupt, true);
      window.addEventListener('wheel', interrupt, true);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('os:user-input', onOSInput);
      window.addEventListener('blur', onBlur);
    }, 300);
    window.addEventListener('keydown', onEsc, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onEsc, true);
      window.removeEventListener('pointerdown', interrupt, true);
      window.removeEventListener('wheel', interrupt, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('os:user-input', onOSInput);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [tour, closeTour, pauseTour, resumeTour]);

  // The end card is the top level while it is up: Escape closes it and stays seated.
  useEffect(() => {
    if (!tour?.done) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.gfx-panel')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeTour();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tour?.done, closeTour]);

  // Escape backs out one level: the embedded OS, then the selected anchor.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // Leaving the monitor or standing up also stops the song; it is otherwise hard to find the off switch.
      if (screenPhase === 'inside' || screenPhase === 'entering' || (seated && !overviewOpen && !activeId)) window.__v3Music?.pause();
      if (arrivalTokenRef.current !== 0) {
        e.preventDefault();
        cancelArrival();
      } else if (screenPhase === 'inside' || screenPhase === 'entering') {
        e.preventDefault();
        handleLeaveScreen();
      } else if (screenPhase === 'preparing') {
        e.preventDefault();
        setScreenPhase('room');
        setActiveId(null);
        launchLocked.current = false;
        if (returnOrigin.current === 'overview') returnToOverview();
        else pendingFocus.current = true;
      } else if (activeId) handleClose();
      else if (seated && liveMonitor && !overviewOpen) {
        // Typing at the keyboard zooms toward the monitor; Escape relaxes that view first and stays seated.
        e.preventDefault();
        setLiveMonitor(false);
        setTimeout(() => window.dispatchEvent(new Event('workspace:typing-end')), 0);
      }
      else if (seated && !overviewOpen) returnToOverview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeId, cancelArrival, handleClose, handleLeaveScreen, liveMonitor, overviewOpen, returnToOverview, screenPhase, seated]);

  const overviewOpenRef = useRef(overviewOpen);
  overviewOpenRef.current = overviewOpen;
  const isDeep = arrivalToken !== 0
    || screenPhase !== 'room'
    || seated
    || !overviewOpen
    || !!activeId
    || outside
    || aboutOpen
    || !!tour
    || !!linkCard
    || gfxOpen
    || cmdkOpen;
  const stepBack = useCallback(() => {
    if (document.querySelector('[data-testid="command-palette"]')) {
      window.dispatchEvent(new Event('v3:cmdk-close'));
      return;
    }
    // On the monitor, Back closes the front dhruvOS window first (Escape still leaves the monitor).
    if (screenPhase === 'inside' && !tour && !linkCard && !aboutOpen && !gfxOpen && arrivalToken === 0) {
      if (!dhruvRef.current?.requestBack()) {
        window.__v3Music?.pause();
        handleLeaveScreen();
      }
      return;
    }
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  }, [aboutOpen, arrivalToken, gfxOpen, handleLeaveScreen, linkCard, screenPhase, tour]);
  useRoomHistory(isDeep, stepBack);

  // The destination is prepared before the camera handoff commits. If the
  // child never answers, restore the room instead of leaving an inert overlay.
  useEffect(() => {
    if (screenPhase !== 'preparing') return undefined;
    const timer = window.setTimeout(() => {
      setScreenError('The computer did not respond. The room is still available.');
      setScreenPhase('room');
      setActiveId(null);
      launchLocked.current = false;
      if (returnOrigin.current === 'overview') returnToOverview();
    }, PREPARE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [returnToOverview, screenPhase]);

  useEffect(() => {
    if (screenPhase !== 'preparing' || !osReady) return;
    setScreenPhase(reduced ? 'inside' : 'entering');
  }, [osReady, reduced, screenPhase]);

  useEffect(() => {
    if (screenPhase !== 'entering') return undefined;
    const timer = window.setTimeout(() => setScreenPhase('inside'), reduced ? 0 : ENTRY_MS);
    return () => window.clearTimeout(timer);
  }, [reduced, screenPhase]);

  useEffect(() => {
    if (screenPhase !== 'leaving') return undefined;
    const timer = window.setTimeout(() => {
      setScreenPhase('room');
      setScreenError(null);
      if (returnOrigin.current === 'overview') {
        returnToOverview();
      } else if (!overviewOpenRef.current) {
        pendingFocus.current = true;
        launchLocked.current = false;
      }
    }, reduced ? 0 : RETURN_MS);
    return () => window.clearTimeout(timer);
  }, [reduced, returnToOverview, screenPhase]);

  useLayoutEffect(() => {
    if (!overviewOpen || !restoreOverviewFocus.current) return;
    restoreOverviewFocus.current = false;
    const action = overviewFocusAction.current;
    document.querySelector(`[data-launchpad-action="${action}"]`)?.focus();
  }, [overviewOpen]);

  // Runs after WorkspaceStage's own layout effect has restored marker
  // visibility (child effects commit before the parent's), so the marker is
  // focusable by the time we reach for it. The single reassert covers the
  // departing overlay pulling focus back as it unmounts.
  useLayoutEffect(() => {
    if (screenPhase !== 'room' || !pendingFocus.current) return undefined;
    pendingFocus.current = false;
    const target = lastTrigger.current;
    if (!target?.focus) return undefined;
    target.focus();
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement !== target) target.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [screenPhase]);

  const handleOSLoadError = useCallback((message) => {
    setOsReady(false);
    setScreenError(message || 'The embedded screen could not be loaded.');
    setScreenPhase('room');
    setActiveId(null);
    launchLocked.current = false;
    if (returnOrigin.current === 'overview') returnToOverview();
  }, [returnToOverview]);

  const handleOSReady = useCallback(() => {
    setOsReady(true);
    setScreenError(null);
  }, []);

  useEffect(() => {
    // Only while the hint is actually on screen, so the tour or an open object cannot use it up.
    if (!seated || overviewOpen || !hintOn || !introDone || tour || activeId || error) return undefined;
    const off = () => {
      setHintOn(false);
      try { sessionStorage.setItem('v3:seat-hint', '1'); } catch { /* private mode */ }
    };
    const timer = setTimeout(off, 12000);
    window.addEventListener('pointerdown', off, { once: true });
    window.addEventListener('keydown', off, { once: true });
    return () => { clearTimeout(timer); window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', off); };
  }, [seated, overviewOpen, hintOn, introDone, tour, activeId, error]);

  return (
    <div className="scan-root" data-entrance-state={screenPhase} data-seated={seated} data-overview={overviewOpen}>
      <style>{css}</style>

      <WorkspaceStage
        entryVisible={introDone}
        seated={seated}
        liveMonitor={liveMonitor && seated && !activeId}
        onTypeKey={key=>{setLiveMonitor(true);dhruvRef.current?.typeKey(key);}}
        onSit={() => { cancelArrival(); returnOrigin.current = 'room'; setOverviewOpen(false); setActiveId(null); setSeated(true); }}
        anchors={anchors}
        activeAnchorId={activeId}
        onAnchorSelect={handleSelect}
        onEnterScreen={handleEnterScreen}
        onReady={handleWorkspaceReady}
        arrivalToken={arrivalToken}
        onArrivalComplete={handleArrivalComplete}
        onStats={handleStats}
        onError={setError}
        onScreenRect={handleScreenRect}
        onTravel={handleTravel}
        onPhoneExit={handlePhoneExit}
        reducedMotion={reduced}
        paused={screenPhase === 'preparing' || screenPhase === 'inside' || outside}
        phase={screenPhase}
      />

      {load.pending > 0 && (
        <div className="room-load mono" role="progressbar" aria-label="Loading room detail" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(load.progress * 100)}>
          <i style={{ transform: `scaleX(${load.progress})` }} />
          <span>LOADING ROOM DETAIL · {Math.round(load.progress * 100)}%</span>
        </div>
      )}


      {introDone && overviewOpen && screenPhase === 'room' && !error && (
        <section className="launchpad" aria-labelledby="launchpad-name" data-testid="room-overview">
          <div className="launchpad-block">
            {/* Above the name: the block is bottom anchored, so removing this line moves nothing under the pointer. */}
            {welcomeOn && <p className="tour-welcome" role="status" data-testid="tour-welcome">The tour starts in <span className="tour-welcome-count">{tourWelcome}</span> s. Move the mouse or press a key to stop it.</p>}
            <h1 id="launchpad-name">{identity.name}</h1>
            <p className="launchpad-line">Software engineer. Everything on this desk works.</p>
            <div className="launchpad-choices">
              <button type="button" className="btn btn-primary launchpad-card" data-launchpad-action="tour" onClick={gate(startTour)}>
                <span className="launchpad-tag">Best for a first visit</span>
                <span className="launchpad-card-title">Take the 1-minute tour</span>
                <span className="launchpad-card-line">I walk you through my projects on the monitor and phone.</span>
              </button>
              <button type="button" className="btn btn-secondary launchpad-card" data-launchpad-action="explore-room" onClick={gate(handleExploreRoom)}>
                <span className="launchpad-card-title">Explore on your own</span>
                <span className="launchpad-card-line">You sit at my desk. Pick the monitor, the phone or the window.</span>
              </button>
            </div>
            <a className="launchpad-resume" href="/resume/" onClick={cancelArrival}>Résumé</a>
            {!roomRevealed && <p className="launchpad-pending" role="status">{queuedAction ? 'Getting the room ready. Your choice starts by itself.' : 'The 3D room is loading.'}</p>}
          </div>
        </section>
      )}

      {tour && !tour.done && (
        <div className="tour-ui tour-caption" role="status" aria-live="polite" data-testid="tour-caption" data-paused={tour.paused ? 'true' : 'false'} data-step={tour.step}>
          {/* Paused, the caption shrinks so it doesn't cover what the visitor stopped to use. */}
          <div className="tour-bar" aria-hidden="true">{tour.holdMs ? <i key={tour.holdKey} style={{ animationDuration: `${tour.holdMs}ms`, animationDelay: `${tour.holdDelay}ms` }} /> : null}</div>
          {tour.paused ? <p className="tour-paused">Paused. Look around, then resume.</p> : <p>{TOUR[tour.step].caption}</p>}
          <div className="tour-controls">
            <span className="tour-count">{tour.step + 1} / {TOUR.length}</span>
            <button className="btn btn-secondary" onClick={() => goTourRef.current(tour.step - 1)} disabled={tour.step === 0} aria-label="Previous step">Prev</button>
            <button className="btn btn-secondary tour-play" data-testid="tour-pause" onClick={() => (tour.paused ? resumeTour() : pauseTour())}>{tour.paused ? 'Resume' : 'Pause'}</button>
            <button className="btn btn-secondary" onClick={() => goTourRef.current(tour.step + 1)} aria-label="Next step">Next</button>
            <button className="btn btn-secondary btn-icon tour-exit" onClick={closeTour} aria-label="Exit tour">✕</button>
          </div>
        </div>
      )}
      {tour?.done && (
        <div className="tour-ui tour-end" role="dialog" aria-label="Tour finished" data-testid="tour-end">
          <p>That was the tour.</p>
          <div>
            <button className="btn btn-primary" onClick={() => { stopTour(); navigate('/work'); }}>See my work</button>
            <button className="btn btn-secondary" onClick={() => { stopTour(); navigate('/contact', { replace: true }); }}>Contact</button>
            <button className="btn btn-secondary" onClick={closeTour}>Stay in the room</button>
          </div>
          <button className="btn btn-secondary btn-icon tour-close" onClick={closeTour} aria-label="Close">✕</button>
        </div>
      )}

      {linkCard && (
        <div className="link-card-scrim"><div className="link-card" role="dialog" aria-label={`Open ${linkCard.project.name}`}>
          <b>{linkCard.project.name}</b>
          <p>{linkCard.project.tagline || linkCard.project.description}</p>
          <button type="button" className="btn btn-primary link-card-go" onClick={() => { const c = linkCard; setLinkCard(null); runDeepLinkRef.current(c.kind, c.arg); }}>
            Try the {linkCard.project.name} demo
          </button>
          <small>{linkCard.kind === 'phone' ? 'Opens it on the phone on the desk.' : 'Opens it on the monitor.'}</small>
          <button type="button" className="btn btn-secondary btn-icon link-card-x" onClick={() => setLinkCard(null)} aria-label="Dismiss">✕</button>
        </div></div>
      )}
      {aboutOpen && (
        <div className="about-scrim" onClick={(e) => { if (e.target === e.currentTarget) closeAbout(); }}>
          <section className="about-panel" role="dialog" aria-modal="true" aria-labelledby="about-name" data-testid="about-panel">
            <button className="btn btn-secondary btn-icon about-close" onClick={closeAbout} aria-label="Close about">✕</button>
            <p className="mono about-kicker">ABOUT</p>
            <h2 id="about-name">{identity.name}</h2>
            <p className="mono about-role">{identity.role} · {identity.location}</p>
            <p>{identity.statement}</p>
            <p className="about-muted">{education.degree}, {education.school} · {education.year}</p>
            <h3 className="mono">EXPERIENCE</h3>
            <ul>
              {experience.map((x) => (
                <li key={x.id}><strong>{x.role}</strong> · {x.org} <span className="about-muted mono">{x.from} – {x.to}</span><br /><span className="about-muted">{x.detail}</span></li>
              ))}
            </ul>
            <h3 className="mono">ACHIEVEMENTS</h3>
            <ul>
              {achievements.map((a) => (
                <li key={a.id}><strong>{a.result}</strong> · {a.label}</li>
              ))}
            </ul>
            <p className="mono about-links">
              <a href={`mailto:${contact.email}`}>EMAIL</a>
              <a href={contact.github} target="_blank" rel="noreferrer">GITHUB</a>
              <a href={contact.linkedin} target="_blank" rel="noreferrer">LINKEDIN</a>
              {contact.resume && <a href={contact.resume} download>RÉSUMÉ</a>}
            </p>
          </section>
        </div>
      )}

      {screenPhase === 'room' && seated && !overviewOpen && (
        <div className="seat-exit" data-open={controlsOpen}>
          {!activeId && !outside && !tour && <>
            <button type="button" className="btn btn-primary" data-testid="seat-tour" onClick={startTour}>Take the tour</button>
            <button type="button" className="btn btn-secondary" data-testid="go-outside" onClick={() => handleSelect('outside')}>Go outside and drive</button>
          </>}
          <button className="btn btn-secondary seat-exit-toggle" aria-expanded={controlsOpen} onClick={toggleControls}>Objects {controlsOpen ? '▾' : '▸'}</button>
          {controlsOpen && <>
            <button type="button" className="btn btn-secondary" aria-pressed={!roomMuted} onClick={toggleRoomMute}>Room sound {roomMuted ? 'off' : 'on'}</button>
            {arrivalToken === 0 && !activeId && <button className="btn btn-secondary" data-testid="replay-arrival" onClick={replayArrival}>Replay arrival</button>}
            <button className="btn btn-secondary" onClick={() => handleSelect('phone')}>Phone</button>
            {['lamp','coffee','award','resume','blinds','headphones','keyboard'].map(id=><button key={id} className="btn btn-secondary" onClick={()=>handleSelect(id)}>{id==='coffee'&&coffeeEmpty?'Refill coffee':id[0].toUpperCase()+id.slice(1)}</button>)}
            <button className="btn btn-secondary" onClick={() => handleSelect('window')}>Contact</button>
            <button className="btn btn-secondary" data-testid="step-outside" onClick={() => handleSelect('outside')}>Step outside</button>
            <button className="btn btn-secondary" onClick={() => handleEnterScreen()}>Monitor</button>
          </>}
          {activeId && <button className="btn btn-secondary seat-exit-back" onClick={handleClose}>Back to desk</button>}
          {(!activeId || controlsOpen) && <button className="btn btn-secondary seat-exit-back" onClick={returnToOverview}>Stand up</button>}
        </div>
      )}
      {/* ---- masthead ---------------------------------------------------- */}
      <header className="scan-head" aria-hidden={overviewOpen || seated} inert={overviewOpen || seated}>
        <div className="scan-id">
          <p className="scan-name">{identity.name}</p>
          <p className="mono">{identity.role} — {identity.location}</p>
        </div>
        <nav className="scan-nav mono">
          <Link to="/work" onClick={cancelArrival}>WORK</Link>
        </nav>
      </header>

      {/* ---- error state -------------------------------------------------- */}
      {error && (
        <div className="scan-error" role="alert">
          <p className="mono signal">WORKSPACE FAILED TO BUILD</p>
          <p>{error?.message || String(error)}</p>
          <Link to="/work" className="mono">CONTINUE TO TEXT VERSION →</Link>
        </div>
      )}

      {/* ---- instrument chrome -------------------------------------------- */}
      {showDebug && <LiveTelemetry sink={statsSink} anchorId={activeId} />}
      <FpsHud />
      {outside && <Suspense fallback={null}><Outside onExit={leaveOutside} /></Suspense>}
      <GraphicsSettings hidden={screenPhase !== 'room' || !!error} onOpenChange={setGfxOpen} />

      <AnchorPanel
        anchor={activeAnchor}
        project={activeProject}
        open={panelOpens && screenPhase === 'room'}
        onClose={handleClose}
      />

      {monitorIsActive && screenPhase === 'room' && (
        <div className="screen-cue-wrap">
          {screenError && <p className="screen-cue-error" role="alert">{screenError}</p>}
          <button className="btn btn-primary lab-cue" data-testid="enter-screen" onClick={() => handleEnterScreen()}>
            Enter the screen
          </button>
        </div>
      )}

      {screenError && screenPhase === 'room' && !monitorIsActive && (
        <div className="screen-failure mono" role="alert">{screenError}</div>
      )}

      <DhruvOSScreen
        ref={dhruvRef}
        phase={screenPhase}
        reducedMotion={reduced}
        prewarm={seated}
        onReady={handleOSReady}
        onLoadError={handleOSLoadError}
        onRequestLeave={handleLeaveScreen}
      />

      {arrivalToken !== 0 && (
        <div className="arrival-cue" role="status">
          <button type="button" className="btn btn-secondary arrival-skip" data-testid="arrival-skip" onClick={() => { markArrivalSeen(); cancelArrival(); }}>Skip</button>
        </div>
      )}

      {/* Hint shown once the scene is live and nothing is selected. */}
      {hintOn && seated && introDone && !overviewOpen && !activeId && !error && !tour && (
        <p className="scan-hint" role="status">Click a label to try it, or just type<button type="button" className="scan-hint-x" aria-label="Dismiss hint">✕</button></p>
      )}
    </div>
  );
}

const css = `
.launchpad { position:absolute; inset:0; z-index:var(--z-panel); pointer-events:none; color:var(--bone); animation:launchpad-in .6s var(--ease) both; }
.launchpad::before { content:''; position:absolute; inset:0; background:linear-gradient(90deg, rgba(8,9,11,.82) 0%, rgba(8,9,11,.35) 30%, rgba(8,9,11,0) 46%); }
.launchpad-block { position:absolute; left:var(--gutter); bottom:56px; width:min(620px, calc(100vw - 2*var(--gutter))); }
/* The tour has its own caption and exit, so the seat bar and typing hint stay out of its way. */
/* While the tour runs its caption owns the bottom of the screen: no Ask pill, no hotspots. */
body[data-tour-open] #ask-pill-root { display:none; }
body[data-tour-open] .workspace-marker { visibility:hidden !important; pointer-events:none !important; }
body[data-tour-open] .seat-exit { display:none; }
.launchpad h1 { margin:0; font-size:clamp(34px,3.6vw,52px); font-weight:500; line-height:1; letter-spacing:-.04em; text-shadow:0 2px 18px #000; }
.launchpad h1, .launchpad-choices { display:flex; gap:12px; pointer-events:auto; }
.launchpad .btn.launchpad-card { flex:1 1 0; height:auto; min-height:0; flex-direction:column; align-items:flex-start; justify-content:flex-start; gap:6px; padding:16px 18px; border-radius:22px; text-align:left; white-space:normal; }
.launchpad-card-title { font-size:17px; font-weight:600; line-height:1.2; }
.launchpad-card-line { font-size:13px; font-weight:400; line-height:1.4; opacity:.85; }
.launchpad-tag { font-size:11px; font-weight:600; padding:3px 8px; border-radius:999px; background:rgba(16,18,19,.12); }
.launchpad-resume { display:inline-block; margin-top:3px; padding:11px 0; pointer-events:auto; color:#d3d4cc; font-size:14px; text-decoration:underline; text-underline-offset:3px; text-shadow:0 1px 10px #000; }
.launchpad-line { width:fit-content; max-width:100%; }
.launchpad-actions { display:flex; flex-wrap:wrap; gap:8px; pointer-events:auto; }
.launchpad-line { margin:12px 0 20px; color:#d3d4cc; font-size:15px; line-height:1.45; text-shadow:0 1px 12px #000; }
.launchpad-pending { margin:12px 0 0; color:#d3d4cc; font-size:13px; text-shadow:0 1px 10px #000; }
.arrival-cue { position:absolute; top:64px; right:var(--gutter); z-index:var(--z-panel); pointer-events:auto; }
.room-load { position:fixed; left:0; right:0; top:0; z-index:calc(var(--z-panel) + 1); height:2px; background:#1d2122; pointer-events:none; }
.room-load i { position:absolute; inset:0; background:var(--signal); transform-origin:left; transition:transform .25s; }
.room-load span { position:absolute; top:8px; left:50%; transform:translateX(-50%); width:34ch; text-align:center; font-variant-numeric:tabular-nums; white-space:nowrap; color:#9ea39f; font-size:10px; letter-spacing:.16em; }
.tour-caption { position:fixed; left:50%; bottom:64px; transform:translateX(-50%); z-index:calc(var(--z-panel) + 4); width:min(640px, calc(100vw - 32px)); padding:14px 18px; border:1px solid #555b59; border-radius:20px; overflow:hidden; background:rgba(13,16,17,.92); color:var(--bone); display:flex; gap:16px; align-items:center; justify-content:space-between; }
.tour-bar { height:3px; margin:-14px -18px 12px; background:#2a2f2d; overflow:hidden; }
.tour-bar i { display:block; height:100%; background:var(--signal); transform-origin:left; transform:scaleX(0); animation:tour-fill linear forwards; }
.tour-caption[data-paused='true'] .tour-bar i { animation-play-state:paused; }
@keyframes tour-fill { to { transform:scaleX(1); } }
.tour-caption p { margin:0; font-size:15px; line-height:1.45; }
.tour-caption { flex-direction:column; align-items:stretch; }
.tour-caption .tour-paused { font-size:14px; color:var(--bone); }
.tour-controls { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
.tour-controls .tour-count { color:#9ea39f; font-size:13px; margin-right:auto; font-variant-numeric:tabular-nums; }
.tour-controls .btn:disabled { opacity:.35; cursor:default; }
/* The phone stage (fixed, z-index 100) covered the caption on the tour's phone steps.
   Above it, and in the free column right of the phone where there is room. */
.scan-root:has(.phone-presentation--stage) .tour-caption { z-index:101; }
@media (min-width:1100px) { .scan-root:has(.phone-presentation--stage) .tour-caption { left:auto; right:max(24px, calc(50% - 543px)); top:50%; bottom:auto; transform:translateY(-50%); width:300px; flex-direction:column; align-items:stretch; } }
.tour-end { position:fixed; padding-top:40px; left:50%; top:50%; transform:translate(-50%,-50%); z-index:calc(var(--z-panel) + 4); padding:26px 30px; border:1px solid #555b59; border-radius:20px; background:#0d1011; color:var(--bone); text-align:center; }
.tour-end p { margin:0 0 16px; color:var(--bone); font-size:16px; }
.tour-end div { display:flex; gap:10px; flex-wrap:wrap; justify-content:center; }
.tour-close { position:absolute; top:8px; right:8px; }
.about-scrim { position:fixed; inset:0; z-index:calc(var(--z-panel) + 5); background:rgba(0,0,0,.55); display:grid; place-items:center; padding:24px; }
.about-panel { position:relative; width:min(620px,100%); max-height:calc(100vh - 48px); overflow:auto; padding:28px 30px; border:1px solid #555b59; border-left:2px solid var(--signal); background:#0d1011; color:#d3d4cc; font-size:14px; line-height:1.6; }
.about-panel h2 { margin:4px 0 2px; color:var(--bone); font-size:30px; font-weight:500; letter-spacing:-.03em; }
.about-panel h3 { margin:22px 0 8px; color:#b7b9b2; font-size:11px; font-weight:400; letter-spacing:.18em; }
.about-panel ul { margin:0; padding:0; list-style:none; display:grid; gap:10px; }
.about-panel strong { color:var(--bone); font-weight:500; }
.about-kicker,.about-role { margin:0; color:#b7b9b2; font-size:11px; letter-spacing:.14em; text-transform:uppercase; }
.about-muted { color:#9ea39f; }
.link-card-x { position:absolute; top:8px; right:8px; }
.link-card-scrim { position:fixed; inset:0; z-index:40; display:grid; place-items:center; background:rgba(8,10,10,.72); padding:12px; }
.link-card { position:relative; width:min(92vw,380px); max-height:92vh; overflow:auto; padding:16px 18px; background:rgba(20,24,25,.94); color:#e8e4dc; border:1px solid #3b4442; display:grid; gap:8px; }
.link-card b { font:600 18px var(--font-sans,system-ui); }
.link-card p { font-size:14px; color:#b7b9b2; }
.link-card small { font:11px var(--font-mono); color:#8f948d; }
.about-close { position:absolute; top:12px; right:12px; }
.about-links { display:flex; gap:20px; margin-top:22px; font-size:12px; letter-spacing:.1em; }
.about-links a { color:var(--bone); }
.tour-welcome { margin:0 0 14px; color:var(--bone); font-size:14px; line-height:1.5; text-shadow:0 1px 10px #000; }
.tour-welcome-count { font-variant-numeric:tabular-nums; }
@keyframes launchpad-in { from { opacity:0; } }
@media(max-height:450px) { .scan-hint { display:none; } }
@media(max-width:640px) { .arrival-cue { top:68px; right:12px; } }

.seat-exit { display:flex; align-items:center; gap:8px; flex-wrap:wrap; max-width:calc(100% - 280px); width:max-content; position:absolute; bottom:calc(var(--gutter) + 48px); left:var(--gutter); z-index:var(--z-panel); }
.workspace-stage[data-phone-state="zoomed"] ~ .seat-exit,
.workspace-stage[data-phone-state="focuslock"] ~ .seat-exit {
  max-width: 260px;
  padding: 8px 12px;
  gap: 8px;
}
.workspace-stage[data-phone-state="zoomed"] ~ .seat-exit button:not(.seat-exit-back),
.workspace-stage[data-phone-state="focuslock"] ~ .seat-exit button:not(.seat-exit-back),
.workspace-stage[data-action-state$="-reading"] ~ .seat-exit button:not(.seat-exit-back),
.workspace-stage[data-action-state="drawing"] ~ .seat-exit button:not(.seat-exit-back) {
  display: none;
}
/* Bottom left holds the hackathon plaque from 700px up, so the bar sits bottom centre between it and the Ask pill. */
/* Below 1100px a centred bar would run under the Ask pill, so it stays to the left of it. */
@media (min-width: 700px) and (max-width: 1099px) { .seat-exit { bottom: var(--gutter); max-width: calc(100% - 320px); } }
@media (min-width: 1100px) { .seat-exit { left: 50%; transform: translateX(-50%); justify-content: center; max-width: calc(100% - 560px); } }
/* An open side panel is 420px wide (768px and down it is a bottom sheet): keep every exit button left of it. */
@media (min-width: 769px) { body:has(.anchor-panel-root.is-open) .seat-exit { max-width: calc(100% - 420px - 2 * var(--gutter)); } }
@media (min-width: 1100px) { body:has(.anchor-panel-root.is-open) .seat-exit { left: calc(50% - 210px); } }
.scan-root { position: fixed; inset: 0; overflow: hidden; }
/* The room is an interface, not a document: Ctrl+A must not paint everything blue. */
.scan-root, .scan-root * { -webkit-user-select: none; user-select: none; }
.scan-root input, .scan-root textarea { -webkit-user-select: text; user-select: text; }

.scan-head {
  position: absolute;
  top: 0; left: 0; right: 0;
  z-index: var(--z-hud);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: var(--gutter);
  pointer-events: none;
}
.scan-head > * { pointer-events: auto; }
.scan-head { transition: opacity .3s var(--ease); }
.scan-root[data-overview="true"] .scan-head { opacity: 0; visibility: hidden; }
.scan-root[data-seated="true"] .scan-head { opacity: 0; }
.scan-root[data-seated="true"] .scan-head > * { pointer-events: none; }
.scan-id .scan-name {
  font-size: 1.05rem;
  font-weight: 500;
  letter-spacing: var(--track-hero);
}
.scan-id .mono { margin-top: 0.15rem; }

.scan-nav { display: flex; align-items: center; gap: 0.6rem; }
.scan-nav a {
  color: var(--dim);
  transition: color var(--d-feedback) var(--ease);
  font-family: var(--font-mono);
  font-size: var(--t-data);
  letter-spacing: var(--track-data);
}
.scan-nav a:hover { color: var(--signal); }

.scan-hint {
  position: absolute;
  top: 22px;
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--z-hud);
  margin: 0;
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(13,16,17,.6);
  color: var(--bone);
  font-size: 14px;
  white-space: nowrap;
  pointer-events: auto;
  animation: hint-in var(--d-reveal) var(--ease) both;
}
.scan-hint-x { min-width: 44px; min-height: 44px; margin: -12px -8px -12px 0; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; }
@keyframes hint-in { from { opacity: 0 } }

@media (prefers-reduced-motion: reduce) {
  .scan-hint { animation: none; }
  .launchpad { animation: none; }
}

.screen-cue-wrap {
  position: absolute;
  left: 50%;
  bottom: calc(var(--gutter) * 2.5);
  z-index: var(--z-panel);
  display: flex;
  align-items: center;
  gap: 0.75rem;
  transform: translateX(-50%);
}
.screen-cue-error { font-size:13px;
  max-width: 18rem;
  color: var(--signal);
  text-align: right;
}
.screen-failure {
  position: absolute;
  left: 50%;
  bottom: var(--gutter);
  z-index: var(--z-panel);
  max-width: min(30rem, 80vw);
  padding: 0.65rem 0.9rem;
  border: var(--hair) solid var(--faint);
  color: var(--signal);
  background: var(--void-lift);
  transform: translateX(-50%);
}

.scan-error {
  position: absolute;
  top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  z-index: var(--z-panel);
  max-width: 32rem;
  padding: 1.5rem;
  border: var(--hair) solid var(--faint);
  background: var(--void-lift);
  text-align: center;
}
.scan-error p + p { margin-top: 0.5rem; }
.scan-error a { display: inline-block; margin-top: 1rem; color: var(--signal); }

@media (max-width: 640px) {
  .scan-hint { display: none; }
  .launchpad::before { background:linear-gradient(0deg, rgba(8,9,11,.92) 0%, rgba(8,9,11,.6) 40%, rgba(8,9,11,0) 65%); }
  .launchpad-choices { flex-direction:column; }
  .launchpad .btn.launchpad-card { flex:0 0 auto; }
  .launchpad-block { left:20px; right:20px; bottom:24px; width:auto; }
  .launchpad h1 { font-size:38px; }
  .launchpad-line { margin:10px 0 18px; font-size:16px; }
  .launchpad-actions .btn { flex:1 1 auto; padding:0 14px; }
  /* Start and the tour show nothing else on a phone: the Ask pill waits. */
  body[data-launchpad-open] #ask-pill-root { display:none; }
  .tour-caption { bottom:max(16px, env(safe-area-inset-bottom)); }
  /* Seated: the bar sits above the Ask pill (which is 68px up), and the pill steps aside while the bar is open and tall. */
  .seat-exit { bottom:124px; left:16px; max-width:calc(100% - 32px); }
  .seat-exit button { white-space:nowrap; }
  body:has(.seat-exit[data-open="true"]) #ask-pill-root { display:none; }
  .launchpad { inset:0; width:100%; }
}
`;
