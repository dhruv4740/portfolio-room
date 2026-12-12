import re
BS=chr(92)
nl=BS+'n'; crlf=BS+'r'+BS+'n'
head=("raw=open(p,encoding='utf-8',newline='').read(); CR='"+crlf+"' in raw; s=raw.replace('"+crlf+"','"+nl+"')")
tail=("open(p,'w',encoding='utf-8',newline='').write(s.replace('"+nl+"','"+crlf+"') if CR else s)")
for n in (1,2):
    p=f'edit{n}.py'
    s=open(p,encoding='utf-8').read()
    s=s.replace("raw=open(p,encoding='utf-8',newline='').read(); CR='\n' in raw; s=raw.replace('\n','\n')",head)
    s=s.replace("open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\n') if CR else s)",tail)
    open(p,'w',encoding='utf-8',newline='').write(s)
