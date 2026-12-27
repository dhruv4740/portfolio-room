// Browser Back steps back one level inside the room instead of leaving /room/.
//
// While the visitor is deeper than the opening screen, a small stack of our own
// history entries sits on top of the room's entry, and each Back uses up one.
// They are added together on a click, never in answer to a Back: Chrome's Back
// button skips entries that a page adds without a user gesture, so adding the
// entry again after every Back let the second press leave the room.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const KEY = 'v3RoomDepth';
const SPARE = 8; // more than the deepest chain: dialog, app screens, phone home, desk, opening screen

const level = () => window.history.state?.[KEY] || 0;
const tagged = (n) => ({ ...(window.history.state || {}), [KEY]: n });

function fill(from) {
  // Everything below the top entry points at the plain room: popping to a deep link would open it again.
  const { href, pathname, search } = window.location;
  const plain = `${pathname}${search}#/`;
  window.history.replaceState(window.history.state, '', plain);
  for (let n = from + 1; n <= SPARE; n += 1) window.history.pushState(tagged(n), '', n === SPARE ? href : plain);
}

export default function useRoomHistory(isDeep, onBack) {
  // A reload keeps our entries: adopt them, so they are used or removed rather than left as dead Backs.
  const at = useRef(level());
  const expectPop = useRef(false);
  const isDeepRef = useRef(isDeep);
  const onBackRef = useRef(onBack);
  isDeepRef.current = isDeep;
  onBackRef.current = onBack;
  // A router replace wipes our tag, so the effect also runs on every route change.
  const location = useLocation();
  const navType = useNavigationType();

  useLayoutEffect(() => {
    if (isDeep) {
      if (at.current) {
        // Never after a POP: the router can re-render before onPop has run.
        if (navType === 'REPLACE' && !level() && !window.history.state?.askOpen && !expectPop.current) {
          window.history.replaceState(tagged(at.current), '');
        }
      } else if (!expectPop.current && !level()) {
        fill(0);
        at.current = SPARE;
      }
      return undefined;
    }
    if (!at.current) return undefined;
    // Wait a beat: a hand-off (monitor to phone) is shallow for one render while it navigates,
    // and going back then would undo that navigation.
    const timer = setTimeout(() => {
      at.current = 0;
      const extra = level();
      if (extra && !expectPop.current) {
        expectPop.current = true;
        window.history.go(-extra);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [isDeep, location, navType]);

  useEffect(() => {
    const topUp = () => {
      if (!isDeepRef.current || expectPop.current || window.history.state?.askOpen || level() !== at.current || at.current >= SPARE) return;
      fill(at.current);
      at.current = SPARE;
    };
    // After the click's own handlers, while it still counts as a user gesture.
    const onGesture = (event) => { if (event.key !== 'Escape') setTimeout(topUp); };
    const onPop = () => {
      const now = level();
      if (expectPop.current) {
        expectPop.current = false;
        // Entered a deeper level again before our own history.go() landed.
        if (isDeepRef.current && !now) { fill(0); at.current = SPARE; }
        return;
      }
      if (now === at.current) return; // Ask's entry closing above ours
      if (now > at.current) {
        // Forward onto a used entry: keep it if deep, otherwise step straight off it.
        if (isDeepRef.current) at.current = now;
        else { expectPop.current = true; window.history.go(-now); }
        return;
      }
      at.current = now;
      // Already at the opening screen, entries not yet removed: let this Back leave.
      if (!isDeepRef.current) { at.current = 0; window.history.go(-now - 1); return; }
      onBackRef.current();
      if (!now) { fill(0); at.current = SPARE; }
    };
    const onShow = () => { expectPop.current = false; };
    window.addEventListener('click', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('os:user-input', onGesture);
    window.addEventListener('popstate', onPop);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('click', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('os:user-input', onGesture);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);
}
