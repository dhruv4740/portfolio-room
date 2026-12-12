p='src/v3/desktop/Scan.jsx'
raw=open(p,encoding='utf-8',newline='').read(); CR='\r\n' in raw; s=raw.replace('\r\n','\n')
def rep(a,b):
    global s
    assert a in s, a[:70]
    s=s.replace(a,b,1)

rep("CrisisWatch checks claims, and I built it at MumbaiHacks.","Fact or Cap checks claims, and I built it at MumbaiHacks.")
i=s.index("      {introDone && screenPhase === 'room' && (\n        <p className=\"mumbai-readout")
j=s.index("</p>\n      )}\n",i)+len("</p>\n      )}\n")
s=s[:i]+s[j:]
rep('''            <p className="launchpad-line">Software engineer in Mumbai. Everything on this desk works.</p>
            <button className="launchpad-sit" data-launchpad-action="explore-room" onClick={gate(handleExploreRoom)}>
              Sit down <span aria-hidden="true">→</span>
            </button>
            <div className="launchpad-secondary mono">
              <button type="button" data-launchpad-action="tour" onClick={gate(startTour)}>Take the 60s tour</button>
              <Link to="/work" onClick={cancelArrival}>Skip to résumé</Link>
            </div>
            {!roomRevealed && <p className="launchpad-pending mono" role="status">''','''            <p className="launchpad-line">Software engineer. Everything on this desk works.</p>
            <div className="launchpad-actions">
              <button type="button" className="btn btn-primary" data-launchpad-action="explore-room" onClick={gate(handleExploreRoom)}>Sit down</button>
              <button type="button" className="btn btn-secondary" data-launchpad-action="tour" onClick={gate(startTour)}>Take the tour</button>
              <Link className="btn btn-secondary" to="/work" onClick={cancelArrival}>Résumé</Link>
            </div>
            {!roomRevealed && <p className="launchpad-pending" role="status">''')
rep('className="tour-welcome-primary" onClick={startWelcomeTour}','className="btn btn-primary" onClick={startWelcomeTour}')
rep('className="tour-welcome-secondary" onClick={() => setTourWelcome(null)}','className="btn btn-secondary" onClick={() => setTourWelcome(null)}')
rep('<p className="tour-paused mono">PAUSED · LOOK AROUND, THEN RESUME</p>','<p className="tour-paused">Paused. Look around, then resume.</p>')
rep('<span className="mono tour-count">','<span className="tour-count">')
rep('<button className="mono" onClick={() => goTourRef.current(tour.step - 1)} disabled={tour.step === 0} aria-label="Previous step">◀ PREV</button>','<button className="btn btn-secondary" onClick={() => goTourRef.current(tour.step - 1)} disabled={tour.step === 0} aria-label="Previous step">Prev</button>')
rep('''<button className="mono tour-play" data-testid="tour-pause" onClick={() => (tour.paused ? resumeTour() : pauseTour())}>{tour.paused ? '▶ RESUME' : '❚❚ PAUSE'}</button>''','''<button className="btn btn-secondary tour-play" data-testid="tour-pause" onClick={() => (tour.paused ? resumeTour() : pauseTour())}>{tour.paused ? 'Resume' : 'Pause'}</button>''')
rep('<button className="mono" onClick={() => goTourRef.current(tour.step + 1)} aria-label="Next step">NEXT ▶</button>','<button className="btn btn-secondary" onClick={() => goTourRef.current(tour.step + 1)} aria-label="Next step">Next</button>')
rep('<button className="mono tour-exit" onClick={closeTour} aria-label="Exit tour">✕</button>','<button className="btn btn-secondary btn-icon tour-exit" onClick={closeTour} aria-label="Exit tour">✕</button>')
rep('<p className="mono">THAT WAS THE TOUR</p>','<p>That was the tour.</p>')
rep('className="mono tour-end-primary" onClick','className="btn btn-primary" onClick')
rep("<button className=\"mono\" onClick={() => { stopTour(); navigate('/contact'); }}>Contact","<button className=\"btn btn-secondary\" onClick={() => { stopTour(); navigate('/contact'); }}>Contact")
rep('<button className="mono" onClick={closeTour}>Stay in the room','<button className="btn btn-secondary" onClick={closeTour}>Stay in the room')
rep('<button className="mono tour-close" onClick={closeTour} aria-label="Close">✕</button>','<button className="btn btn-secondary btn-icon tour-close" onClick={closeTour} aria-label="Close">✕</button>')
rep('className="link-card-go" onClick','className="btn btn-primary link-card-go" onClick')
rep('Try the {linkCard.project.name} demo →','Try the {linkCard.project.name} demo')
rep('className="link-card-x" onClick','className="btn btn-secondary btn-icon link-card-x" onClick')
rep('className="about-close mono" onClick={closeAbout} aria-label="Close about">ESC ✕','className="btn btn-secondary btn-icon about-close" onClick={closeAbout} aria-label="Close about">✕')
rep('<div className="seat-exit mono" data-open={controlsOpen}>','<div className="seat-exit" data-open={controlsOpen}>')
rep('''<button className="seat-exit-toggle" aria-expanded={controlsOpen} onClick={toggleControls}>OBJECTS {controlsOpen ? '▾' : '▸'}</button>''','''<button className="btn btn-secondary seat-exit-toggle" aria-expanded={controlsOpen} onClick={toggleControls}>Objects {controlsOpen ? '▾' : '▸'}</button>''')
rep('''<button type="button" aria-pressed={!roomMuted} onClick={toggleRoomMute}>ROOM SOUND {roomMuted ? 'OFF' : 'ON'}</button>''','''<button type="button" className="btn btn-secondary" aria-pressed={!roomMuted} onClick={toggleRoomMute}>Room sound {roomMuted ? 'off' : 'on'}</button>''')
rep('<button data-testid="replay-arrival" onClick={replayArrival}>REPLAY ARRIVAL</button>','<button className="btn btn-secondary" data-testid="replay-arrival" onClick={replayArrival}>Replay arrival</button>')
rep("<button onClick={() => handleSelect('phone')}>PHONE</button>","<button className=\"btn btn-secondary\" onClick={() => handleSelect('phone')}>Phone</button>")
rep("""{['lamp','coffee','award','resume','blinds','headphones','keyboard'].map(id=><button key={id} onClick={()=>handleSelect(id)}>{id==='coffee'&&coffeeEmpty?'REFILL COFFEE':id.toUpperCase()}</button>)}""","""{['lamp','coffee','award','resume','blinds','headphones','keyboard'].map(id=><button key={id} className="btn btn-secondary" onClick={()=>handleSelect(id)}>{id==='coffee'&&coffeeEmpty?'Refill coffee':id[0].toUpperCase()+id.slice(1)}</button>)}""")
rep("<button onClick={() => handleSelect('window')}>CONTACT</button>","<button className=\"btn btn-secondary\" onClick={() => handleSelect('window')}>Contact</button>")
rep("<button onClick={() => handleEnterScreen()}>MONITOR</button>","<button className=\"btn btn-secondary\" onClick={() => handleEnterScreen()}>Monitor</button>")
rep('<button className="seat-exit-back" onClick={handleClose}>BACK TO SEAT</button>','<button className="btn btn-secondary seat-exit-back" onClick={handleClose}>Back</button>')
rep('<button className="seat-exit-back" onClick={returnToOverview}>BACK TO OVERVIEW</button>','<button className="btn btn-secondary seat-exit-back" onClick={returnToOverview}>Back</button>')
rep("""<button className="seat-exit-back" onClick={() => { setActiveId(null); setSeated(false); returnToOverview(); }}>STAND UP / ESC</button>""","""<button className="btn btn-secondary seat-exit-back" onClick={() => { setActiveId(null); setSeated(false); returnToOverview(); }}>Stand up</button>""")
rep('''<p className="screen-cue-error mono" role="alert">''','''<p className="screen-cue-error" role="alert">''')
rep('''className="lab-cue mono" data-testid="enter-screen" onClick={() => handleEnterScreen()}>
            ENTER THE SCREEN <span aria-hidden="true">→</span>''','''className="btn btn-primary lab-cue" data-testid="enter-screen" onClick={() => handleEnterScreen()}>
            Enter the screen''')
rep('''          <span className="arrival-cue-label mono">ARRIVAL</span>
          <button type="button" className="arrival-skip mono" data-testid="arrival-skip" onClick={() => { markArrivalSeen(); cancelArrival(); }}>SKIP</button>''','''          <button type="button" className="btn btn-secondary arrival-skip" data-testid="arrival-skip" onClick={() => { markArrivalSeen(); cancelArrival(); }}>Skip</button>''')
rep('''      {introDone && !overviewOpen && !activeId && !error && (
        <p className="scan-hint mono">{seated ? 'DRAG TO LOOK / SELECT AN OBJECT' : 'SIT TO ENTER'}</p>
      )}''','''      {hintOn && seated && introDone && !overviewOpen && !activeId && !error && !tour && (
        <p className="scan-hint" role="status">Type, or click anything on the desk</p>
      )}''')
rep('''  const [activeId, setActiveId] = useState(null);
''','''  // One short hint once seated. It fades after about 5 s or on the first touch.
  const [hintOn, setHintOn] = useState(true);
  const [activeId, setActiveId] = useState(null);
''')
rep('''  return (
    <div className="scan-root"''','''  useEffect(() => {
    if (!seated || overviewOpen || !hintOn) return undefined;
    const off = () => setHintOn(false);
    const timer = setTimeout(off, 5000);
    window.addEventListener('pointerdown', off, { once: true });
    window.addEventListener('keydown', off, { once: true });
    return () => { clearTimeout(timer); window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', off); };
  }, [seated, overviewOpen, hintOn]);

  return (
    <div className="scan-root"''')
open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n') if CR else s)
print('ok')
