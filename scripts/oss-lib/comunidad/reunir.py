import os,re,json,hashlib,collections,subprocess
OUT='scripts'; os.makedirs(OUT,exist_ok=True)
decl=re.compile(r'^\s*(?:indicator|study|strategy|library)\s*\(',re.M)
SP={'mit':'MIT','mpl':'MPL-2.0','apache':'Apache-2.0','bsd':'BSD','unl':'Unlicense','cc0':'CC0','isc':'ISC','ccby':'CC BY 4.0'}
def repolic(d):
  for f in sorted(os.listdir(d)):
    if re.match(r'(un)?licen[cs]e|copying',f,re.I) and os.path.isfile(f'{d}/{f}'):
      t=open(f'{d}/{f}',errors='replace').read(6000); l=t.lower()
      own=re.search(r'copyright\s*(?:\(c\)|©)?\s*[\d\-, ]*\s*(.+)',t,re.I)
      own=own.group(1).strip()[:60] if own else ''
      if 'noncommercial' in l or 'non-commercial' in l or 'commons clause' in l: return 'NO:nc',own
      if 'gnu ' in l and 'mozilla' not in l[:200]: return 'NO:gpl',own
      if 'mozilla public license' in l: return 'MPL-2.0',''
      if 'apache license' in l: return 'Apache-2.0',''
      if 'permission is hereby granted, free of charge' in l: return 'MIT',own
      if 'redistribution and use in source' in l: return 'BSD',own
      if 'unencumbered software' in l: return 'Unlicense',''
      if 'cc0' in l: return 'CC0',''
      if 'permission to use, copy, modify' in l: return 'ISC',own
      if 'attribution 4.0' in l and 'sharealike' not in l: return 'CC BY 4.0',''
      return 'NO:?',own
  return '',''
BAD=re.compile(r'non-?commercial|by-nc|by-sa|sharealike|gnu (?:lesser |affero )?general public|\bA?GPL|all rights reserved|do not (?:copy|redistribute|share)|not (?:be )?(?:redistribut|resold)|proprietary|invite.only|private use only|without (?:prior |written |explicit )?permission|luxalgo|personal use',re.I)
rows=[];why=collections.Counter()
for r in sorted(os.listdir('r')):
  d='r/'+r; rl,own=repolic(d); 
  for b,ds,fs in os.walk(d):
    ds[:]=[x for x in ds if x not in('.git','node_modules')]
    for f in fs:
      p=f'{b}/{f}'
      if os.path.islink(p): continue
      s=os.path.getsize(p); e=os.path.splitext(f)[1].lower()
      if s<80 or s>300000 or e in('.png','.jpg','.html','.js','.ts','.py','.json','.md','.svg','.css','.gif','.webp','.csv','.ipynb','.cs','.mq5','.mq4','.lock','.yml','.yaml','.go','.rs','.java','.cpp','.h'): continue
      try:t=open(p,encoding='utf-8-sig').read()
      except: 
        continue
      m=decl.search(t)
      if not m: continue
      k=m.group(0).strip().rstrip('(').strip()
      if k=='library': continue
      head=t[:3500]
      if k!='strategy': why['total']+=1
      if BAD.search(t): why['bad-lic']+=(k!='strategy');continue
      L=''
      if re.search(r'mozilla|mpl[- ]?2|\bMPL\b',head,re.I): L='MPL-2.0'
      elif re.search(r'\bMIT\b',head): L='MIT'
      elif re.search(r'apache',head,re.I): L='Apache-2.0'
      elif re.search(r'creative ?commons',head,re.I): L='CC BY 4.0' if re.search(r'by/4\.0|attribution 4\.0',head,re.I) else 'NO'
      if L=='NO': why['cc?']+=(k!='strategy');continue
      am=re.search(r'(?:©|\(c\)|ⓒ)\s*(?:copyright\s*)?(?:20\d\d(?:\s*[-–]\s*20\d\d)?,?\s*)?@?([^\n]{2,60})',head,re.I)
      au=am.group(1).strip() if am else ''
      src='header'
      if not L:
        if rl and not rl.startswith('NO') and not au: L=rl;src='repo'
        elif rl and not rl.startswith('NO') and au: L=rl;src='repo+au'
        else: why['sin licencia']+=(k!='strategy');continue
      rows.append(dict(repo=r.replace('__','/',1),path=p[len(d)+1:],kind='strategy' if k=='strategy' else 'indicator',L=L,src=src,au=au,own=own,rl=rl,code=t.replace('\r\n','\n').replace('\r','\n')))
print(why); print(collections.Counter((x['kind'],x['src']) for x in rows)); 
seen={};
rank={'header':0,'repo+au':1,'repo':2}
rows.sort(key=lambda x:(rank[x['src']], x['repo'].startswith('theonetrade')))
def norm(c):
  c=re.sub(r'//[^\n]*','',c); return hashlib.md5(re.sub(r'\s+','',c).lower().encode()).hexdigest()
out=[]
for x in rows:
  h=norm(x['code'])
  if h in seen: continue
  seen[h]=1; x['h']=h; out.append(x)
print('unicos',collections.Counter((x['kind']) for x in out)); json.dump(out,open('cands.json','w'))
print(collections.Counter(x['repo'] for x in out if x['kind']=='indicator').most_common(45)); print(collections.Counter(x['L'] for x in out))
