"""Collect source declarations for every registered GT multiblock; no guessed limits.
Usage: python tools/audit-multiblock-rules.py <GT5U src/main/java>
"""
import json, pathlib, re, sys
root=pathlib.Path(__file__).resolve().parents[1]
folder=root/'src/factory/machines'
src=pathlib.Path(sys.argv[1]); classes={p.stem:p for p in src.rglob('*.java')}
layouts=json.loads((folder/'multiblock-layouts.json').read_text(encoding='utf8'))
expansion=json.loads((folder/'multiblock-expansion.json').read_text(encoding='utf8'))['machines']
quantity=json.loads((folder/'construction/hatch-quantity-rules.json').read_text(encoding='utf8'))
geometry=json.loads((folder/'construction/spatial-rule-data.json').read_text(encoding='utf8'))
entries={**layouts,**expansion,'gregtech:gt.blockmachines@1000':{'name':'工业高炉','source':'MTEElectricBlastFurnace'}}
spatial={'gregtech:gt.blockmachines@'+str(n) for n in (140,1000,1126,357)}|{id for id in geometry if "#" not in id}
def calls(s,pattern):
 for m in re.finditer(pattern+r'\s*\(',s):
  start=m.end(); depth=1; quote=None; slash=False
  for i in range(start,len(s)):
   ch=s[i]
   if quote:
    if slash:slash=False
    elif ch=='\\':slash=True
    elif ch==quote:quote=None
   elif ch in '\"\'':quote=ch
   elif ch=='(':depth+=1
   elif ch==')':
    depth-=1
    if not depth:
     yield m.group(0).rstrip(' (').split('.')[-1],re.sub(r'\s+',' ',s[start:i]).strip();break

def ranges(s):
 m=re.match(r'"(\d+)(?:-(\d+)|(\+))?"\s*,',s)
 if not m:return None
 return [int(m[1]),int(m[2]) if m[2] else None if m[3] else int(m[1])]
output={}; docs=['# 多方块结构源码规则明细','','由 `tools/audit-multiblock-rules.py` 读取本地 GT5U Java 源码生成。最低、最大值优先记录原文；未解析的表达式、位置及扩展结构不推测。运行时状态仅表示已接入的判定范围，不等于原版所有特殊机制已实现。','','| 控制器 | 机器 | 主体及其他结构材料（源码数量） | 仓室数量与位置（源码声明） | 游戏规则 |','|---|---|---|---|---|']
for id,m in entries.items():
 name=m['source'].split('.')[-1];path=classes.get(name) or classes.get(re.sub(r"T[123]$","",name));s=path.read_text(encoding='utf8') if path else '';materials=[];hatches=[]
 for call,args in calls(s,r'\.add(?:Casing|\w*Hatch|\w*Bus|InputAny|OutputAny|Dynamo)'):
  if call=='addCasing': materials.append({'range':ranges(args),'source':args})
  else:hatches.append({'kind':call,'range':ranges(args),'source':args})
 checks=[{'kind':call,'source':args} for call,args in calls(s,r'\b(?:checkCasingMin|checkHatch|checkHatchCount|checkHatchExact|checkHatchMin|checkHatchMax|checkMaintenance|atLeast|atMost|exactly|withHatches|withUnlimitedHatches|addShape|checkPiece)') if call not in ('addShape','checkPiece')]
 shapes=[re.sub(r'\s+',' ',a.split(',',1)[0]) for c,a in calls(s,r'\.addShape')]
 checks+= [{'kind':'checkPiece','source':args} for _,args in calls(s,r'\bcheckPiece')]
 mode='spatial' if id in spatial else 'quantity-pool' if id in quantity else 'baseline-only'
 output[id]={'name':m['name'],'class':name,'sourcePath':path.relative_to(src).as_posix() if path else None,'materials':materials,'hatches':hatches,'checks':checks,'shapeNames':shapes,'tierDeclarations':[{'kind':c,'source':a} for c,a in calls(s,r'\b(?:ofBlocksTiered|ofCoil|ofSolenoidCoil|chainAllGlasses|addSubChannel|addStructureInfo)')], 'mode':mode,'baseline':m.get('parts',[])}
 text=lambda x:str(x).replace('|','／').replace('\n',' ')
 docs.append('| '+' | '.join(map(text,[id,m['name'],'；'.join(x['source'] for x in materials) or '未提取／见基线','；'.join(x['kind']+': '+x['source'] for x in hatches) or '未提取／无声明',mode]))+' |')
(folder/'construction/multiblock-source-audit.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
(root/'docs/多方块结构源码规则明细.md').write_text('\n'.join(docs)+'\n',encoding='utf8')
print(f'{len(output)} controllers, {sum(bool(v["sourcePath"]) for v in output.values())} source classes, {len(spatial)} spatial definitions')
