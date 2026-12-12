import re
s=open('edit2.py',encoding='utf-8').read()
for k in ['.arrival-cue {','.seat-exit {','.scan-hint {','.lab-cue {','.screen-cue-wrap {']:
    s=s.replace("s.index('%s')"%k,"(s.index(chr(10)+'%s')+1)"%k)
s=s.replace("s=s[:i]+s[j:]\nrep('.screen-cue-error","s=s[:i]+s[j:]\nrep('.screen-cue-error")
open('edit2.py','w',encoding='utf-8',newline='').write(s)
