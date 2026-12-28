"""Index the standing poses in each class's animation file, so phones fetch ~50 KB instead of 5 MB.
Usage: python3 build-poses.py DIR_WITH_<class>_animations.mdl > poses.json"""
import struct,json,sys
R={}
for c in 'scout soldier pyro demo heavy engineer medic sniper spy'.split():
    b=open(f'{sys.argv[1]}/{c}_animations.mdl','rb').read()
    i=lambda o:struct.unpack_from('<i',b,o)[0]
    f=lambda o,n:[float('%.7g'%x) for x in struct.unpack_from(f'<{n}f',b,o)]
    s=lambda o:b[o:b.index(b'\0',o)].decode('latin1')
    bones=[]
    for k in range(i(156)):
        o=i(160)+216*k;bones.append([s(o+i(o)).lower(),f(o+32,3),f(o+44,4),f(o+60,3),f(o+72,3),f(o+84,3)])
    A=[i(184)+100*k for k in range(i(180))]
    starts=sorted({a+i(a+56) for a in A if i(a+52)==0}|{i(192),i(184),len(b)})
    seq={}
    for k in range(i(188)):
        o=i(192)+212*k;n=s(o+i(o+4)).upper()
        if not n.startswith('STAND_') or 'DEPLOYED' in n or n in('STAND_LOSER','STAND_STUN'):continue
        a=A[struct.unpack_from('<h',b,o+i(o+60))[0]];p=a+i(a+56)
        assert i(a+52)==0 and i(a+84)==0,(c,n)
        seq[n[6:]]=[p,next(x for x in starts if x>p)-p,i(a+16)]
    R[c]={'size':len(b),'bones':bones,'seq':seq};print(c,seq,file=sys.stderr)
json.dump(R,sys.stdout,separators=(',',':'))
