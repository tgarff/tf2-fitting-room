"""Trim loadout.tf's public item list to what this app needs. Usage: python3 build-items.py items_english.json > items.json"""
import json,sys,re
C=['scout','soldier','pyro','demoman','heavy','engineer','medic','sniper','spy']
# Where an item with no equip region really sits, by its type (used only by the dice)
SITS={'Antlers':'hat','Horns':'hat','Hat':'hat','Hair':'hat','Lantern':'hat','Aura of Incorruptibility':'hat','Headphones':'hat','Bird Head':'whole_head','Bear Head':'whole_head','Dog Head':'whole_head',
'Dragon Head':'whole_head','Robotic Head':'whole_head','Arcade Machine':'whole_head','Mask':'whole_head','Glasses':'glasses','Goggles':'glasses','Eyes':'glasses','Facial Hair':'beard','Wound':'head_skin',
'Cosmetic Armor':'shirt','Apparel':'pants','Holster':'belt_misc','Tool Belt':'belt_misc','Electronic Device':'shirt','Candy Cane':'hat','Speaker':'back','Ring':'scout_hands'}
SITS_ID={"Soldier's Stash":'hat','Trick Stabber':'hat','Tux':'right_shoulder','Wild Whip':'hat',"Free Mann's Fashion":'glasses'}
# 2010-2012 Halloween items whose files carry no event name
OLD_HALLOWEEN=set('277 287 289 290 291 570 571 575 576 578 579 580 869 917 919 920 921 922 924 925 935 936 937 938 941'.split())
src=json.load(open(sys.argv[1]))['items'];G={}
for key,v in src.items():
    slot=v['item_slot'];slot='cosmetic' if slot in('misc','head','hat') else slot
    if slot not in('cosmetic','primary','secondary','melee') or v.get('hide'):continue
    if not(v.get('model_player') or v.get('model_player_per_class') or v.get('extra_wearable')):continue
    if v.get('paintkit_proto_def_index'):continue
    if v['defindex']=='9536':continue  # the war paint tool itself, not a weapon
    base=v.get('realname') or v['name'];d=v['defindex'].split('~')[0]
    cl={str(C.index(c)):(s if s in('primary','secondary','melee') else 1) for c,s in v['used_by_classes'].items() if c in C}
    if slot=='primary':cl.pop('8',None)  # Spy has no primary
    if not cl:continue
    st={'k':key,'m':v.get('model_player') or '','img':v['image_inventory'].lower()}
    m=re.match(re.escape(base)+r'\s*\((.*)\)\s*$',v['name'])
    st['n']=m.group(1).strip() if m else ''
    for a,b in(('model_player_per_class','pc'),('player_bodygroups','bg'),('extra_wearable','x')):
        if v.get(a):st[b]=v[a]
    if v.get('skin_red'):st['r']=int(v['skin_red'])
    if v.get('skin_blu') is not None:st['b']=int(v['skin_blu'])
    if v.get('attached_models'):st['am']=v['attached_models']
    if v.get('set_item_tint_rgb'):st['t']=['#%06x'%int(float(x)) for x in(v['set_item_tint_rgb'],v.get('set_item_tint_rgb_2') or v['set_item_tint_rgb'])]
    if v.get('model_player_per_class_blue'):st['pr'],st['pb']=v.get('model_player_per_class_red'),v['model_player_per_class_blue']
    if v.get('material_override'):st['mo']=v['material_override']
    g=G.setdefault(d,{'id':d,'n':base,'t':v.get('item_type_name') or '','s':slot,'c':cl,'e':[r.lower() for r in v.get('equip_regions',[])],'st':[]})
    if v.get('paintable'):g['p']=1
    if v.get('paintkit_base'):g['wp']=1
    if v.get('anim_slot'):g['a']=v['anim_slot'].upper()
    if v.get('item_class','').startswith('tf_wearable') and slot!='cosmetic':g['w']=1
    if v.get('holiday_restriction'):g['h']=1
    if slot=='cosmetic':
        # event and year come from the item's folder name (hwn2024_, dec23_ ...) or its collection
        m=re.search(r'(?:^|[/_])(hwn|hw|xms|dec|sum|summer|spr|jul|fall|sbox|short)(20\d\d|\d\d)(?=[_/]|$)',st['img'])
        if m:
            g['y']=int(m[2][-2:])
            ev={'hwn':'h','hw':'h','xms':'w','dec':'w','sum':'s','summer':'s'}.get(m[1])
            if ev:g['v']=ev
        elif re.match(r'(Winter|Summer) 20\d\d',v.get('collection') or ''):
            g['v']='w' if v['collection'][0]=='W' else 's';g['y']=int(v['collection'][9:11])
        if g.get('h') or d in OLD_HALLOWEEN:g['v']='h'
        if v.get('grade'):g['g']=v['grade'][0]
        if not g['e']:
            t=v.get('item_type_name') or '';n=v['name']
            g['q']=v.get('equip_regions_bug') or ([SITS_ID[base]] if base in SITS_ID else ['whole_head'] if n.startswith('Romevision') and n.endswith('hat') else ['shirt','pants'] if n.startswith('Romevision') else [SITS[t]] if t in SITS else ['hat'])
    g['st'].append(st)
L=sorted(G.values(),key=lambda g:g['n'].lower().removeprefix('the '))
json.dump(L,sys.stdout,separators=(',',':'),ensure_ascii=False)
