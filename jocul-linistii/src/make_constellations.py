"""Regenerează constellations.json din datele d3-celestial (BSD-3-Clause, github.com/ofrohn/d3-celestial).
Rulare: curl -sLo lines.json https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json
         python3 make_constellations.py lines.json"""
import json, math, sys
d=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'lines.json'))
F={f['id']:f for f in d['features']}
EN={'Ari':'Aries, the Ram','Tau':'Taurus, the Bull','Gem':'Gemini, the Twins','Cnc':'Cancer, the Crab','Leo':'Leo, the Lion','Vir':'Virgo, the Maiden','Lib':'Libra, the Scales','Sco':'Scorpius, the Scorpion','Sgr':'Sagittarius, the Archer','Cap':'Capricornus, the Sea-Goat','Aqr':'Aquarius, the Water Bearer','Psc':'Pisces, the Fish','UMa':'Ursa Major (with the Big Dipper)','UMi':'Ursa Minor (the Little Dipper)','Cas':'Cassiopeia','Ori':'Orion','Cyg':'Cygnus, the Swan','Lyr':'Lyra, the Lyre','Aql':'Aquila, the Eagle','Peg':'Pegasus','CMa':'Canis Major, the Great Dog','Per':'Perseus','Boo':'Boötes, the Herdsman','Cru':'Crux, the Southern Cross'}
SEL=[('Ari','Berbecul',1),('Tau','Taurul',1),('Gem','Gemenii',1),('Cnc','Racul',1),('Leo','Leul',1),('Vir','Fecioara',1),
('Lib','Balanța',1),('Sco','Scorpionul',1),('Sgr','Săgetătorul',1),('Cap','Capricornul',1),('Aqr','Vărsătorul',1),('Psc','Peștii',1),
('UMa','Ursa Mare (cu Carul Mare)',0),('UMi','Ursa Mică (Carul Mic)',0),('Cas','Cassiopeia',0),('Ori','Orion',0),('Cyg','Lebăda',0),
('Lyr','Lira',0),('Aql','Vulturul',0),('Peg','Pegas',0),('CMa','Câinele Mare',0),('Per','Perseu',0),('Boo','Boarul',0),('Cru','Crucea Sudului',0)]
out=[]
for cid,name,z in SEL:
  lines=F[cid]['geometry']['coordinates']
  allp=[p for l in lines for p in l]
  ref=allp[0][0]
  unwrap=lambda ra:(ra-ref+540)%360-180+ref
  ras=[unwrap(p[0]) for p in allp]; decs=[p[1] for p in allp]
  ra0=sum(ras)/len(ras); d0=math.radians(sum(decs)/len(decs))
  def proj(p):
    ra=math.radians(unwrap(p[0])-ra0); dd=math.radians(p[1])
    c=math.sin(d0)*math.sin(dd)+math.cos(d0)*math.cos(dd)*math.cos(ra)
    x=math.cos(dd)*math.sin(ra)/c; y=(math.cos(d0)*math.sin(dd)-math.sin(d0)*math.cos(dd)*math.cos(ra))/c
    return (-x,-y)
  key=lambda p:(round(p[0],3),round(p[1],3))
  idx={};pts=[];segs=set()
  for l in lines:
    prev=None
    for p in l:
      k=key(p)
      if k not in idx: idx[k]=len(pts); pts.append(proj(p))
      i=idx[k]
      if prev is not None and prev!=i: segs.add(tuple(sorted((prev,i))))
      prev=i
  xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
  w=max(xs)-min(xs); h=max(ys)-min(ys); s=max(w,h)
  norm=[((p[0]-min(xs))/s,(p[1]-min(ys))/s) for p in pts]
  # BFS order
  adj={i:[] for i in range(len(pts))}
  for a,b in segs: adj[a].append(b); adj[b].append(a)
  order=[];seen=set()
  start=min(range(len(pts)),key=lambda i:norm[i][0])
  for st in [start]+list(range(len(pts))):
    if st in seen: continue
    q=[st];seen.add(st)
    while q:
      u=q.pop(0);order.append(u)
      for v in sorted(adj[u],key=lambda v:norm[v][0]):
        if v not in seen: seen.add(v);q.append(v)
  rank={u:r for r,u in enumerate(order)}
  P=[[round(norm[u][0],3),round(norm[u][1],3)] for u in order]
  E=[[rank[a],rank[b]] for a,b in sorted(segs)]
  out.append({'id':cid,'ro':name,'en':EN[cid],'z':z,'w':round(w/s,3),'h':round(h/s,3),'p':P,'e':E})
  print(cid,name,len(P),'stele',len(E),'linii','aspect',round(w/s,2),round(h/s,2))
open('constellations.json','w',encoding='utf-8').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
print(len(out),'constelații')
