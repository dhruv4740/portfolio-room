// Keeps exactly one extra history entry while the visitor is deeper than the
// room's opening screen, so browser Back steps back one level instead of
// leaving /room/. Mirrors public/os/shell/ask-pill.js.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const KEY = 'v3RoomDepth';

function mergeDepth(state) {
  return state && typeof state === 'object' ? { ...state, [KEY]: 1 } : { [KEY]: 1 };
}

export default function useRoomHistory(isDeep, onBack) {
  // A reload keeps our extra entry: adopt it, so it is used or removed rather than left as a dead Back.
  const pushed = useRef(!!window.history.state?.[KEY]);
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
      if (pushed.current) {
        // Re-attach the tag if a HashRouter replaceState cleared it.
        // Never after a POP: the router can re-render before onPop has run.
        if (navType === 'REPLACE' && !window.history.state?.[KEY] && !window.history.state?.askOpen && !expectPop.current) {
          window.history.replaceState(mergeDepth(window.history.state), '');
        }
        return undefined;
      }
      pushed.current = true;
      if (!expectPop.current && !window.history.state?.[KEY]) {
        // The entry left underneath must not keep a deep link: popping to it would open it again.
        const { href, pathname, search } = window.location;
        window.history.replaceState(window.history.state, '', `${pathname}${search}#/`);
        window.history.pushState(mergeDepth(window.history.state), '', href);
      }
      return undefined;
    }
    if (!pushed.current) return undefined;
    // Wait a beat: a hand-off (monitor to phone) is shallow for one render while it navigates,
    // and going back then would undo that navigation.
    const timer = setTimeout(() => {
      pushed.current = false;
      if (window.history.state?.[KEY] && !expectPop.current) {
        expectPop.current = true;
        window.history.back();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [isDeep, location, navType]);

  useEffect(() => {
    const onPop = () => {
      if (expectPop.current) {
        expectPop.current = false;
        // Entered a deeper level again before our own history.back() landed.
        if (pushed.current && isDeepRef.current && !window.history.state?.[KEY]) {
          window.history.pushState(mergeDepth(window.history.state), '');
        }
        return;
      }
      if (window.history.state?.[KEY]) {
        // Forward onto a used entry: keep it if deep, otherwise step straight off it.
        // (While pushed, this is just Ask's entry closing above ours.)
        if (!pushed.current) {
          if (isDeepRef.current) pushed.current = true;
          else { expectPop.current = true; window.history.back(); }
        }
        return;
      }
      if (!pushed.current) return;
      // Already at the opening screen, entry not yet removed: let this Back leave.
      if (!isDeepRef.current) { pushed.current = false; window.history.back(); return; }
      // Put the entry back at once, so a second quick Back cannot slip past and leave the room.
      // If this step reaches the opening screen, the effect above removes it again.
      window.history.pushState(mergeDepth(window.history.state), '');
      onBackRef.current();
    };
    const onShow = () => { expectPop.current = false; };
    window.addEventListener('popstate', onPop);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);
}
