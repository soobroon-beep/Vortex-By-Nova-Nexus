import json,re,collections,sys,os
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))
R={}
for i in(0,1):
  if os.path.exists(f"res{i}.json"): R|=json.load(open(f"res{i}.json"))
C=json.load(open('cands.json')); why=collections.Counter(); out=[]
lib=open(''+ROOT+'/oss-creditos.txt').read(); lib=re.sub(r'═+ COMUNIDAD.*?(?=\n═+ LIBRER)','',lib,flags=re.S)
nz=lambda s:re.sub(r'[^a-z0-9]+','',re.sub(r'[\[(][^\])]*[\])]','',s.lower()))
have=set()
for m in re.finditer(r'^(\S.*)\n  Autor: (.*)$',lib,re.M): have.add((nz(m[1]),nz(m[2])[:10]))
import glob,hashlib
def norm(c): return hashlib.md5(re.sub(r'\s+','',re.sub(r'//[^\n]*','',c)).lower().encode()).hexdigest()
haveh={norm(open(f).read()) for f in glob.glob(''+ROOT+'/oss/oss-*.txt')}
def author(x):
  own=x['repo'].split('/')[0]; a=x['au']
  if a:
    a=re.sub(r'^(-present,?|present,?)\s*','',a); a=re.sub(r'https?://\S*|www\.\S*','',a); a=re.sub(r'\|.*$','',a); a=re.sub(r'\s*\(\s*\)?\s*$','',a)
    a=re.sub(r'\b(MIT License|under .*|licensed .*|all rights.*|aka .*)$','',a,flags=re.I); a=re.sub(r'[\s\-–—,.;:/*=|]+$','',a).strip()
    m=re.match(r'^Alex Orekhov',a); a='Alex Orekhov (everget)' if m else a
    a=re.sub(r'^(by|author:?)\s+','',a,flags=re.I); a=re.sub(r'\s*\[\d.*$|\s*:\s*\d.*$|\s+-\s+\d\d\..*$|\s*\(github.*$|\s*\[?\.com.*$|^CC BY,\s*|\s*Contributors?$|^\]\s*\[|\]$|\s*—.*$','',a,flags=re.I).strip()
    a={'viprasol':'Viprasol','Viprasol-Tech':'Viprasol','Piotr Kowalski "piecioshka"':'Piotr Kowalski (piecioshka)','FxCloudTrader - Harry':'FxCloudTrader','Ahmed - Quant-Edge Indicators':'Ahmed','whentotrade / L':'whentotrade','whentotrade / Lars von Thienen':'whentotrade (Lars von Thienen)'}.get(a,a)
    return a[:40]
  return ''
SPAM=re.compile(r't\.me/|telegram|discord\.(?:gg|com)|whatsapp|patreon|join (?:us|my|our)|subscribe|instagram|gumroad|whop\.|promo|onlyfans',re.I)
for x in C:
  r=R.get(x['h'])
  if x['kind']!='indicator' or not r or 'ok' not in r: continue
  def no(k): why[k]+=1
  c=x['code']; own=x['repo'].split('/')[0]
  hd=c[:3500]
  if x['src']=='header' and x['L']=='MPL-2.0' and not re.search(r'mozilla|MPL[- ]?(?:v)?2|MPL-2|MPL 2',hd,re.I): no('mpl?');continue
  if x['h'] in haveh: no('ya');continue
  if x['src']=='repo' and re.match('theonetrade|PyneSys|pineforge|7PH|empenoso|trugurpala',x['repo']): no('repo recopilador sin cabecera');continue
  a=author(x)
  if x['src']=='repo+au' and not (nz(a)[:6] in nz(own+x['own']) or nz(own)[:6] in nz(a)): no('autor distinto al del repo');continue
  a=a or (x['own'] if x['src']=='repo' and x['own'] and len(x['own'])<40 and not re.search('<|contributors',x['own']) else own)
  if re.search(r'(^|/)(tests?|research|templates?|debug|examples?|archive|old|deprecated|rta)(/|$)',x['path'],re.I): no('prueba/ejemplo');continue
  strs=' '.join(re.findall(r'"([^"\n]*)"|\'([^\'\n]*)\'',c) and [p or q for p,q in re.findall(r'"([^"\n]*)"|\'([^\'\n]*)\'',c)])
  if re.search(r'[\w.]+@[\w-]+\.[a-z]{2,}',c): no('trae un correo');continue
  if re.search(r'/(errors|numerics|probability|distributions)/',x['path']) : no('matemática, no trading');continue
  if 'â€' in c or 'Ã' in c: no('caracteres rotos');continue
  if SPAM.search(strs): no('publicidad');continue
  t=re.sub(r'[\U0001F000-\U0001FFFF\u2600-\u27BF\uFE0F\u200d\u2B00-\u2BFF\u25A0-\u25FF]','',r.get('title') or '').strip(); t=re.sub(r'\s+',' ',t).strip(' -|·')
  if len(t)<2 or re.fullmatch(r'(my |untitled|test|script|new |indicator|demo).{0,14}',t,re.I): no('sin nombre');continue
  if re.match(r'\s*(nova|nexus|vortex by)',t,re.I): no('marca');continue
  if a in('theonetrade','PyneSys') or len(a)<2: no('sin autor conocido');continue
  if re.search(r'hello world|tuples|unicode|watermark|^notes|paste check|namespace|inspector|probe|repaint check|financials on|calculator|koşul|piramitleme|kademeli|\blab$|alerts & automation|mini screener|central bank|ltf history|research|exploring|webhook|drawdown simulator|goal setting|different rsi$|position tool|volume rank|pring.*special|finding zero|last time at price|dirty data|relative ott|v\d\S*split|distribution cdf|trade windows|support and resistance$.{0}ahmad|solar cycle|arctangent',t,re.I): no('no es un indicador');continue
  if (nz(t),nz(a)[:10]) in have: no('ya en la app');continue
  x.update(title=t,author=a,r=r); out.append(x)
# mismo título y autor: la versión más completa
g={}
for x in sorted(out,key=lambda x:-len(x['code'])):
  k=(nz(re.sub(r'\bv?\d+(\.\d+)*\b','',x['title'])) or x['title'],nz(x['author'])[:8])
  if k in g: why['versión repetida']+=1
  else: g[k]=x
out=list(g.values())
print(why,len(out)); json.dump(out,open('sel.json','w'))
if len(sys.argv)>1: print('\n'.join(f"{x['title'][:58]} · {x['author'][:22]} · {x['L']}" for x in out if x['author'] not in('mihakralj','Alex Orekhov (everget)')))
