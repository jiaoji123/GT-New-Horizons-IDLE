import gzip, json, sys
from pathlib import Path
import xml.etree.ElementTree as ET
from tinkers_snbt import convert_tool_tag

config = Path(sys.argv[1])
root = Path(__file__).resolve().parents[1]
index = next((root/'data/gtnh').glob('*/resource-index.json.gz'))
with gzip.open(index, 'rt', encoding='utf8') as stream:
    resources = {r['id'].lower(): r for r in json.load(stream)['resourceIndex'] if r['kind'] == 'item'}
names = json.loads((root/'src/localization/generated/resources.json').read_text(encoding='utf8'))
art = {}

def item(raw):
    base, sep, meta = raw.rpartition(':')
    normalized = f'{base}@{meta}' if sep and ':' in base and meta.isdecimal() else raw
    key = normalized.lower()
    data = resources.get(key) or (resources.get(key[:-2]) if key.endswith('@0') else resources.get(key+'@0') if '@' not in key else None)
    item_id = data['id'] if data else normalized
    art[item_id] = {k: data[k] for k in ('displayName', 'iconPath', 'dominantColor') if k in data} if data else {}
    name = names.get('item:'+item_id)
    if isinstance(name, str):
        art[item_id]['translatedName'] = name
    return item_id

pools = []
for group in ET.parse(config/'EnhancedLootBags/LootBags.xml').getroot().findall('LootGroup'):
    a = group.attrib
    meta = int(a['GroupMetaID'])
    entries = []
    for row in group.findall('Loot'):
        r = row.attrib
        amount = int(r['Amount'])
        entries.append(dict(item=item(r['ItemName']), raw=r['ItemName'], min=1 if r['RandomAmount']=='true' and amount else amount,
            max=amount, weight=float(r['Chance']), id=r['Identifier'], group=r.get('ItemGroup', ''),
            limit=int(r['LimitedDropCount']), nbt=r['NBTTag']))
    icon = item(f'enhancedlootbags:lootbag:{meta}')
    pools.append(dict(kind='bag', key=str(meta), name=art[icon].get('translatedName', a['GroupName']), icon=icon,
        min=int(a['MinItems']), max=int(a['MaxItems']), mode='', rarity=int(a['Rarity']),
        trash=str(a['TrashGroup']) if a['CombineTrashGroup']=='true' else '', entries=entries))
for path in sorted((config/'TooMuchLoot/loot').glob('*.xml')):
    a = ET.parse(path).getroot()
    entries = []
    for row in a.findall('loot'):
        r = row.attrib
        raw = r['item']+':'+r.get('damage','0')
        entries.append(dict(item=item(raw), raw=raw, min=int(r['count_min']), max=int(r['count_max']), weight=float(r['weight']), nbt=r.get('nbt','')))
    pools.append(dict(kind='world', key=a.attrib['category'], name=a.attrib['category'], icon=item('minecraft:chest'),
        min=int(a.attrib['count_min']), max=int(a.attrib['count_max']), mode=a.attrib['loading_mode'], entries=entries))
for pool in pools:
    for entry in pool['entries']:
        old = entry['nbt']
        converted = convert_tool_tag(old)
        if converted != old:
            entry['sourceNbt'] = old
            entry['nbt'] = converted
output = root/'src/recipes/browser/loot-data.json'
output.write_text(json.dumps(dict(pools=pools, resources=art), ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf8')
def clean(value):
    return str(value).replace('|','\\|').replace('\n',' ')
lines = ['# GTNH 2.9.0 战利品数据表', '', '| 类别 | 池 ID | 名称 | 抽取范围 | 条目 | 稀有度 | 合并杂物池 | 加载方式 |', '|---|---|---|---|---:|---|---|---|']
for p in pools:
    lines.append('| '+' | '.join(map(clean, ['战利品袋' if p['kind']=='bag' else '世界生成',p['key'],p['name'],f"{p['min']}–{p['max']}",len(p['entries']),p.get('rarity',''),p.get('trash',''),p['mode']]))+' |')
for p in pools:
    lines.extend(['', '<details>', f"<summary>{clean(p['name'])}（{p['kind']} / {p['key']}）</summary>", '',
        '| 物品 | 注册 ID | 数量 | 权重 | 分组 | 限掉 | 掉落 ID | NBT |', '|---|---|---|---:|---|---|---|---|'])
    for e in p['entries']:
        r = art[e['item']]
        n = str(e['min']) if e['min']==e['max'] else f"{e['min']}–{e['max']}"
        lines.append('| '+' | '.join(map(clean,[r.get('translatedName',r.get('displayName',e['raw'])),e['raw'],n,f"{e['weight']:g}",e.get('group',''),e.get('limit',''),e.get('id',''),e['nbt']]))+' |')
    lines.extend(['','</details>'])
(root/'docs/战利品数据表.md').write_text('\n'.join(lines)+'\n', encoding='utf8')
for kind in ('bag','world'):
    found=[p for p in pools if p['kind']==kind]
    print(kind,len(found),sum(len(p['entries']) for p in found))
print('art',len(art),sum(bool(r.get('iconPath')) for r in art.values()))
