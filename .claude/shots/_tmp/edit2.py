import re
p='src/v3/desktop/Scan.jsx'
raw=open(p,encoding='utf-8',newline='').read(); CR='\r\n' in raw; s=raw.replace('\r\n','\n')
lines=s.split('\n')
out=[]
drop_prefix=['.launchpad-sit','.launchpad-secondary','.arrival-cue-label','.arrival-skip','.mumbai-readout','.tour-controls button','.tour-caption button','.tour-end div button','.tour-welcome-actions button','.tour-welcome-actions .tour-welcome-primary','.link-card-go','.link-card-x','.about-close','.seat-exit-toggle','.lab-cue:hover','.scan-nav a:hover { color']
for ln in lines:
    t=ln.strip()
    if any(t.startswith(d) for d in drop_prefix): continue
    if t.startswith('@media(max-width:640px) { .mumbai-readout'): continue
    out.append(ln)
s='\n'.join(out)
def rep(a,b):
    global s
    assert a in s, a[:70]
    s=s.replace(a,b,1)
# launchpad block width and actions
rep('width:min(340px, calc(100vw - 2*var(--gutter)));','width:min(440px, calc(100vw - 2*var(--gutter)));')
rep('.launchpad-line { margin:12px 0 22px;','.launchpad-actions { display:flex; flex-wrap:wrap; gap:8px; pointer-events:auto; }\n.launchpad-line { margin:12px 0 20px;')
rep('.launchpad-pending { margin:8px 0 0; color:#d3d4cc; font-size:11px; letter-spacing:.06em;','.launchpad-pending { margin:12px 0 0; color:#d3d4cc; font-size:13px;')
# arrival cue box -> single pill
i=(s.index(chr(10)+'.arrival-cue {')+1); j=s.index('\n',i)
s=s[:i]+'.arrival-cue { position:absolute; top:64px; right:var(--gutter); z-index:var(--z-panel); pointer-events:auto; }'+s[j:]
# tour caption paused and counts
rep('.tour-caption .tour-paused { font-size:10.5px; letter-spacing:.14em; color:var(--signal); }','.tour-caption .tour-paused { font-size:14px; color:var(--bone); }')
rep('.tour-controls .tour-count { color:#9ea39f; font-size:10.5px; letter-spacing:.12em; margin-right:auto; }','.tour-controls .tour-count { color:#9ea39f; font-size:13px; margin-right:auto; font-variant-numeric:tabular-nums; }\n.tour-controls .btn:disabled { opacity:.35; cursor:default; }')
rep('.tour-end p { margin:0 0 16px; color:#b7b9b2; font-size:11px; letter-spacing:.18em; }','.tour-end p { margin:0 0 16px; color:var(--bone); font-size:16px; }')
rep('.tour-close { position:absolute; top:6px; right:10px; color:#9ea39f; min-height:28px; }','.tour-close { position:absolute; top:8px; right:8px; }')
rep('.about-links { display:flex; gap:20px; margin-top:22px; font-size:12px; letter-spacing:.1em; }','.about-close { position:absolute; top:12px; right:12px; }\n.about-links { display:flex; gap:20px; margin-top:22px; font-size:12px; letter-spacing:.1em; }')
rep('.link-card-scrim {','.link-card-x { position:absolute; top:8px; right:8px; }\n.link-card-scrim {')
rep('.tour-end { position:fixed;','.tour-end { position:fixed; padding-top:40px;')
# seat-exit styling
i=(s.index(chr(10)+'.seat-exit {')+1); j=s.index('\n',i)
s=s[:i]+'.seat-exit { display:flex; align-items:center; gap:8px; flex-wrap:wrap; max-width:calc(100% - 280px); position:absolute; bottom:calc(var(--gutter) + 48px); left:var(--gutter); z-index:var(--z-panel); }'+s[j:]
# scan-hint
i=(s.index(chr(10)+'.scan-hint {')+1); j=s.index('@keyframes hint-in')
s=s[:i]+'''.scan-hint {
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
  pointer-events: none;
  animation: hint-in var(--d-reveal) var(--ease) both, hint-out .6s var(--ease) 4.4s forwards;
}
@keyframes hint-out { to { opacity: 0 } }
'''+s[j:]
# lab-cue block
i=(s.index(chr(10)+'.lab-cue {')+1); j=(s.index(chr(10)+'.screen-cue-wrap {')+1)
s=s[:i]+s[j:]
rep('.screen-cue-error {','.screen-cue-error { font-size:13px;')
# mobile
rep('  .launchpad-line { margin:10px 0 18px; font-size:16px; }\n','  .launchpad-line { margin:10px 0 18px; font-size:16px; }\n  .launchpad-actions .btn { flex:1 1 auto; padding:0 14px; }\n')
open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n') if CR else s)
print('ok')
