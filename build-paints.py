"""Compact TF2's war paint recipes. Usage: python3 build-paints.py warpaint_definitions.json tf_proto_obj_defs_english.json items_english.json warpaint_pictures.json  (writes paints/)
paints[] -> per weapon: item recipe id, material override, own variables. Wear 0-4 picks the variable set."""
import json,sys,re
W=json.load(open(sys.argv[1]));names=json.load(open(sys.argv[2]));T={'DEF_TYPE_PAINTKIT_OPERATION':'7','DEF_TYPE_PAINTKIT_ITEM_DEFINITION':'8'}
snake=lambda o,k:o.get(k,o.get(re.sub('([A-Z])',lambda m:'_'+m[1].lower(),k)))
ops,defs,used=W['7'],W['8'],{}
def val(v):
    if v is None:return None
    return '$'+v['variable']+('|'+v['string'] if v.get('string') else '') if v.get('variable') else v.get('string')
def node(n):
    st=n.get('stage')
    if not st:
        i=str(snake(n,'operationTemplate')['defindex']);op(i);return int(i)
    for kind,tag in(('textureLookup','t'),('combineAdd','a'),('combineLerp','l'),('combineMultiply','m'),('select','s'),('applySticker','k')):
        q=snake(st,kind)
        if q is not None:break
    r={'o':tag}
    for k,s in(('texture','x'),('textureRed','r'),('textureBlue','b'),('adjustBlack','ab'),('adjustOffset','ao'),('adjustGamma','ag'),('rotation','ro'),('translateU','tu'),('translateV','tv'),('scaleUv','sc'),('flipU','fu'),('flipV','fv'),('groups','g'),('destBl','bl'),('destTl','tl'),('destTr','tr')):
        v=val(snake(q,k))
        if v not in(None,''):r[s]=v
    if tag=='t' and r.get('r')==r.get('b') and 'r' in r:r['x']=r.pop('r');r.pop('b')
    if tag=='s':r['sel']=[val(v) for v in q.get('select',[])]
    if tag=='k':r['st']=[[val(v.get('base')),val(v.get('weight')) or '1'] for v in q.get('sticker',[])]
    c=snake(q,'operationNode')
    if c:r['c']=[node(x) for x in c]
    return r
def op(i):
    if i not in used:used[i]=1;used[i]=[node(x) for x in snake(ops[i],'operationNode')]
    return int(i)
vs=lambda L:{v['variable']:v.get('string','') for v in L or []}
hd=lambda h:[[v['name'],v.get('value',''),0 if v.get('inherit') in(0,False) else 1] for v in h.get('variables',[])]
items,out={},[]
base={v['defindex'].split('~')[0] for v in json.load(open(sys.argv[3]))['items'].values() if v.get('paintkit_base') and v['item_slot'] in('primary','secondary','melee') and 'kit tool' not in v['name']}
for pid,p in W['9'].items():
    entries=[v for v in p.values() if isinstance(v,dict) and snake(v,'itemDefinitionTemplate')]+p.get('item',[]);w={}
    for e in entries:
        did=str(snake(e,'itemDefinitionTemplate')['defindex']);d=defs.get(did)
        if not d:continue
        target=str(snake(d,'itemDefinitionIndex'))
        if target not in base:continue
        t=snake(p,'operationTemplate');per=[snake(x,'operationTemplate') for x in d.get('definition',[])]
        if not t and not any(per):continue
        if did not in items:items[did]={'h':hd(d['header']),'d':[vs(x.get('variable')) for x in d.get('definition',[])]}
        data=e.get('data') or {};r={'d':int(did)}
        if data.get('variable'):r['v']=vs(data['variable'])
        if snake(data,'materialOverride'):r['m']=snake(data,'materialOverride')
        r['o']=op(str(t['defindex'])) if t else [op(str(x['defindex'])) for x in per]
        w.setdefault(target,r)
    if not w:continue
    n=names.get(snake(p,'locDesctoken'))
    if not n:print('no name',pid,p['header']['name'],file=sys.stderr);continue
    out.append({'id':int(pid),'n':n,'h':hd(p['header']),'w':w})
print(len(out),'paints',len(used),'ops',len(items),'items',file=sys.stderr)
import os
pics=json.load(open(sys.argv[4]))['result'];os.makedirs('paints',exist_ok=True)
low={k.lower():v for k,v in pics.items()};out.sort(key=lambda p:p['n'].lower())
for p in out:json.dump({'h':p['h'],'w':p['w']},open(f"paints/{p['id']}.json",'w'),separators=(',',':'))
json.dump({'ops':used,'items':items},open('paints/base.json','w'),separators=(',',':'))
json.dump([[p['id'],p['n'],low.get(p['n'].lower(),'')] for p in out],open('paints/index.json','w'),separators=(',',':'),ensure_ascii=False)
print('no picture:',[p['n'] for p in out if p['n'].lower() not in low],file=sys.stderr)
