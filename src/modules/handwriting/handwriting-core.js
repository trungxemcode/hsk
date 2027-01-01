/* Local shape matcher. Experimental suggestions; the user always confirms the character. */
(function(root){
 'use strict';
 const SIZE=32,CELLS=SIZE*SIZE,DIAGONAL=Math.SQRT2,NBINS=6,G1=3,G2=6;
 // Smooth only dense touch samples, keeping stroke ends and long segments intact,
 // then canonicalize into sorted undirected segments (invariant to order, reversal, split and join).
 function canonicalSegments(strokes,live){
  if(live){
   let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
   for(const stroke of strokes)for(const [x,y] of stroke){
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   const span=Math.max(right-left,bottom-top);
   if(span>0){
    strokes=strokes.map(line=>line.map((point,i)=>{
     const prev=line[i-1],next=line[i+1];
     if(!prev||!next)return point;
     const [x,y]=point;
     if(Math.hypot(prev[0]-x,prev[1]-y)>span*.05||Math.hypot(next[0]-x,next[1]-y)>span*.05)return point;
     return [(prev[0]+2*x+next[0])/4,(prev[1]+2*y+next[1])/4];
    }));
   }
  }
  const map=new Map();
  for(const stroke of strokes){
   for(let i=1;i<stroke.length;i++){
    let a=stroke[i-1],b=stroke[i];
    if(!Number.isFinite(a[0])||!Number.isFinite(a[1])||!Number.isFinite(b[0])||!Number.isFinite(b[1]))continue;
    if(a[0]===b[0]&&a[1]===b[1])continue;
    if(a[0]>b[0]||a[0]===b[0]&&a[1]>b[1])[a,b]=[b,a];
    const key=a[0]+','+a[1]+','+b[0]+','+b[1];
    if(!map.has(key))map.set(key,[a[0],a[1],b[0],b[1]]);
   }
  }
  return Array.from(map.values()).sort((u,v)=>u[0]-v[0]||u[1]-v[1]||u[2]-v[2]||u[3]-v[3]);
 }
 // Extract undirected skeleton segments from a 32x32 bitmap (e.g. external Tomoe prototypes).
 function bitmapSegments(bitmap){
  const segs=[];
  for(let y=0;y<SIZE;y++){
   for(let x=0;x<SIZE;x++){
    if(!bitmap[y*SIZE+x])continue;
    const right=x+1<SIZE&&bitmap[y*SIZE+x+1];
    const down=y+1<SIZE&&bitmap[(y+1)*SIZE+x];
    if(right)segs.push([x,y,x+1,y]);
    if(down)segs.push([x,y,x,y+1]);
    // Add diagonals only when orthogonal bridge is absent so staircase pixels do not double-count.
    if(x+1<SIZE&&y+1<SIZE&&bitmap[(y+1)*SIZE+x+1]&&!right&&!down)segs.push([x,y,x+1,y+1]);
    if(x>0&&y+1<SIZE&&bitmap[(y+1)*SIZE+x-1]&&!bitmap[y*SIZE+x-1]&&!down)segs.push([x-1,y+1,x,y]);
   }
  }
  return segs;
 }
 // Extract maximal smooth sub-stroke chains, absorbing tiny Kaiti brush-entry serifs.
 function extractSubstrokes(segs,mx,my,sx,sy){
  const nSeg=segs.length;
  const nsegs=segs.map(([x1,y1,x2,y2])=>[(x1-mx)*sx,(y1-my)*sy,(x2-mx)*sx,(y2-my)*sy]);
  const vAdj=new Map();
  for(let idx=0;idx<nSeg;idx++){
   const [x1,y1,x2,y2]=segs[idx],[nx1,ny1,nx2,ny2]=nsegs[idx];
   const k1=x1+','+y1,k2=x2+','+y2;
   if(!vAdj.has(k1))vAdj.set(k1,[]);
   if(!vAdj.has(k2))vAdj.set(k2,[]);
   vAdj.get(k1).push({idx,end:0,ox:nx2-nx1,oy:ny2-ny1});
   vAdj.get(k2).push({idx,end:1,ox:nx1-nx2,oy:ny1-ny2});
  }
  const partner=Array.from({length:nSeg},()=>[-1,-1]);
  for(const list of vAdj.values()){
   if(list.length!==2)continue;
   const [e1,e2]=list;
   const l1=Math.hypot(e1.ox,e1.oy),l2=Math.hypot(e2.ox,e2.oy);
   if(!(l1>0&&l2>0))continue;
   const cos=(e1.ox*e2.ox+e1.oy*e2.oy)/(l1*l2);
   const s1=segs[e1.idx],s2=segs[e2.idx];
   const e1OtherDeg=vAdj.get(e1.end===0?s1[2]+','+s1[3]:s1[0]+','+s1[1]).length;
   const e2OtherDeg=vAdj.get(e2.end===0?s2[2]+','+s2[3]:s2[0]+','+s2[1]).length;
   if(cos<-.61||l1<.24&&e1OtherDeg===1||l2<.24&&e2OtherDeg===1){
    partner[e1.idx][e1.end]=e2.idx;
    partner[e2.idx][e2.end]=e1.idx;
   }
  }
  const visited=new Uint8Array(nSeg),subs=[];
  for(let i=0;i<nSeg;i++){
   if(visited[i])continue;
   let cur=i,prev=-1;
   for(let step=0;step<=nSeg;step++){
    const [p0,p1]=partner[cur];
    const next=p0!==-1&&p0!==prev?p0:p1!==-1&&p1!==prev?p1:-1;
    if(next===-1||next===i)break;
    prev=cur;cur=next;
   }
   const chain=[];
   prev=-1;
   while(cur!==-1&&!visited[cur]){
    visited[cur]=1;
    chain.push(cur);
    const [p0,p1]=partner[cur];
    const next=p0!==-1&&p0!==prev&&!visited[p0]?p0:p1!==-1&&p1!==prev&&!visited[p1]?p1:-1;
    prev=cur;cur=next;
   }
   let len=0,cx=0,cy=0,c2=0,s2=0;
   for(const idx of chain){
    const [ax,ay,bx,by]=nsegs[idx];
    const dx=bx-ax,dy=by-ay,l=Math.hypot(dx,dy);
    if(!(l>0))continue;
    const a=Math.atan2(dy,dx);
    len+=l;cx+=l*(ax+bx)/2;cy+=l*(ay+by)/2;
    c2+=l*Math.cos(2*a);s2+=l*Math.sin(2*a);
   }
   if(len>.20){
    cx/=len;cy/=len;
    const norm=Math.hypot(c2,s2)||1,uc2=c2/norm,us2=s2/norm;
    const halfAng=.5*Math.atan2(us2,uc2),ux=Math.cos(halfAng),uy=Math.sin(halfAng);
    let minProj=Infinity,maxProj=-Infinity;
    for(const idx of chain){
     const [ax,ay,bx,by]=nsegs[idx];
     const p1=(ax-cx)*ux+(ay-cy)*uy,p2=(bx-cx)*ux+(by-cy)*uy;
     if(p1<minProj)minProj=p1;if(p1>maxProj)maxProj=p1;
     if(p2<minProj)minProj=p2;if(p2>maxProj)maxProj=p2;
    }
    subs.push({cx,cy,x1:cx+minProj*ux,y1:cy+minProj*uy,x2:cx+maxProj*ux,y2:cy+maxProj*uy,c2:uc2,s2:us2,len});
   }
  }
  return subs;
 }
 function addGrid(grid,G,x,y,bin,mix,mass){
  const gx=Math.max(.001,Math.min(G-1.001,(G-1)/2+x*((G-1)/4.2)));
  const gy=Math.max(.001,Math.min(G-1.001,(G-1)/2+y*((G-1)/4.2)));
  const u=Math.floor(gx),v=Math.floor(gy),fx=gx-u,fy=gy-v;
  const b0=bin%NBINS,b1=(b0+1)%NBINS;
  for(let r=v;r<=v+1;r++){
   const wy=r===v?1-fy:fy;
   for(let c=u;c<=u+1;c++){
    const w=mass*wy*(c===u?1-fx:fx),off=(r*G+c)*NBINS;
    grid[off+b0]+=w*(1-mix);
    grid[off+b1]+=w*mix;
   }
  }
 }
 function buildFeaturesFromSegs(segs,withSubs){
  if(!segs.length)return null;
  let L=0,mx=0,my=0;
  for(const [x1,y1,x2,y2] of segs){
   const l=Math.hypot(x2-x1,y2-y1);
   L+=l;mx+=l*(x1+x2)/2;my+=l*(y1+y2)/2;
  }
  if(!(L>0))return null;
  mx/=L;my/=L;
  let vx=0,vy=0;
  for(const [x1,y1,x2,y2] of segs){
   const l=Math.hypot(x2-x1,y2-y1);
   const dx1=x1-mx,dx2=x2-mx,dy1=y1-my,dy2=y2-my;
   vx+=l*(dx1*dx1+dx1*dx2+dx2*dx2)/3;
   vy+=l*(dy1*dy1+dy1*dy2+dy2*dy2)/3;
  }
  const stdX=Math.sqrt(vx/L),stdY=Math.sqrt(vy/L),stdMax=Math.max(stdX,stdY);
  if(!(stdMax>0))return null;
  // Blend moment scaling with isotropic scale so narrow/flat glyphs keep natural proportions.
  const sx=1/(.65*Math.max(stdX,stdMax*.45)+.35*stdMax);
  const sy=1/(.65*Math.max(stdY,stdMax*.45)+.35*stdMax);
  const h1=new Float64Array(G1*G1*NBINS),h2=new Float64Array(G2*G2*NBINS);
  let normLen=0,qCount=0;
  for(const [x1,y1,x2,y2] of segs){
   const ax=(x1-mx)*sx,ay=(y1-my)*sy,bx=(x2-mx)*sx,by=(y2-my)*sy;
   const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
   if(!(len>0))continue;
   normLen+=len;
   let ang=Math.atan2(dy,dx);
   if(ang<0)ang+=Math.PI;
   const pos=ang*NBINS/Math.PI,bin=Math.floor(pos),mix=pos-bin;
   const steps=Math.max(1,Math.ceil(len*6)),w=len/steps;
   for(let k=0;k<steps;k++){
    const f=(k+.5)/steps,px=ax+dx*f,py=ay+dy*f;
    addGrid(h1,G1,px,py,bin,mix,w);
    addGrid(h2,G2,px,py,bin,mix,w);
   }
   if(withSubs)qCount+=Math.max(1,Math.ceil(len*3));
  }
  if(!normLen)return null;
  let quanta=null;
  if(withSubs){
   quanta=new Float32Array(qCount*5);
   let offset=0;
   for(const [x1,y1,x2,y2] of segs){
    const ax=(x1-mx)*sx,ay=(y1-my)*sy,bx=(x2-mx)*sx,by=(y2-my)*sy;
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
    if(!(len>0))continue;
    let ang=Math.atan2(dy,dx);
    if(ang<0)ang+=Math.PI;
    const c2=Math.cos(2*ang),s2=Math.sin(2*ang);
    const qSteps=Math.max(1,Math.ceil(len*3)),qw=len/qSteps;
    for(let k=0;k<qSteps;k++){
     const f=(k+.5)/qSteps;
     quanta[offset++]=ax+dx*f;
     quanta[offset++]=ay+dy*f;
     quanta[offset++]=c2;
     quanta[offset++]=s2;
     quanta[offset++]=qw;
    }
   }
  }
  return {
   v1:Float32Array.from(h1,v=>Math.sqrt(v/normLen)),
   v2:Float32Array.from(h2,v=>Math.sqrt(v/normLen)),
   normLen:Math.fround(normLen),
   aspect:Math.fround(Math.log((stdX+.1*stdMax)/(stdY+.1*stdMax))),
   subs:withSubs?extractSubstrokes(segs,mx,my,sx,sy):null,
   quanta
  };
 }
 function fastHistCost(a,b){
  let s1=0,s2=0;
  for(let i=0;i<a.v1.length;i++){const d=a.v1[i]-b.v1[i];s1+=d*d;}
  for(let i=0;i<a.v2.length;i++){const d=a.v2[i]-b.v2[i];s2+=d*d;}
  return .45*s1+.55*s2+.25*Math.abs(Math.log(a.normLen/b.normLen))+.12*Math.abs(a.aspect-b.aspect);
 }
 // Rectangular Hungarian min-cost assignment between smooth sub-stroke sets.
 function substrokeMatchCost(subsA,subsB){
  const m=subsA.length,n=subsB.length,k=Math.max(m,n);
  if(!k)return 0;
  const UNMATCHED=1.65;
  const cost=Array.from({length:k+1},()=>new Float64Array(k+1));
  let totalLen=0;
  for(const s of subsA)totalLen+=s.len;
  for(const s of subsB)totalLen+=s.len;
  for(let i=0;i<k;i++){
   for(let j=0;j<k;j++){
    if(i<m&&j<n){
     const a=subsA[i],b=subsB[j];
     const pos2=(a.cx-b.cx)**2+(a.cy-b.cy)**2;
     const epDirect=(a.x1-b.x1)**2+(a.y1-b.y1)**2+(a.x2-b.x2)**2+(a.y2-b.y2)**2;
     const epFlip=(a.x1-b.x2)**2+(a.y1-b.y2)**2+(a.x2-b.x1)**2+(a.y2-b.y1)**2;
     const ep2=.25*Math.min(epDirect,epFlip);
     const dir2=(a.c2-b.c2)**2+(a.s2-b.s2)**2;
     const avgL=(a.len+b.len)/2;
     const matchCost=avgL*(.30*pos2+.32*ep2+.38*dir2)+.55*Math.abs(a.len-b.len);
     cost[i+1][j+1]=Math.min(matchCost,UNMATCHED*(a.len+b.len));
    }else if(i<m)cost[i+1][j+1]=UNMATCHED*subsA[i].len;
    else if(j<n)cost[i+1][j+1]=UNMATCHED*subsB[j].len;
   }
  }
  const u=new Float64Array(k+1),v=new Float64Array(k+1);
  const p=new Int32Array(k+1),way=new Int32Array(k+1);
  for(let i=1;i<=k;i++){
   p[0]=i;let j0=0;
   const minv=new Float64Array(k+1).fill(Infinity),used=new Uint8Array(k+1);
   do{
    used[j0]=1;const i0=p[j0];let delta=Infinity,j1=0;
    for(let j=1;j<=k;j++)if(!used[j]){
     const cur=cost[i0][j]-u[i0]-v[j];
     if(cur<minv[j]){minv[j]=cur;way[j]=j0;}
     if(minv[j]<delta){delta=minv[j];j1=j;}
    }
    for(let j=0;j<=k;j++)if(used[j]){u[p[j]]+=delta;v[j]-=delta;}else minv[j]-=delta;
    j0=j1;
   }while(p[j0]!==0);
   do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0);
  }
  return (-v[0])/(totalLen/2||1);
 }
 // Symmetric weighted 4D oriented chamfer over flat Float32Array [x,y,cos2t,sin2t,w].
 function orientedCloudCost(a,b){
  const qa=a.quanta,qb=b.quanta,na=qa.length,nb=qb.length;
  if(!na||!nb)return 0;
  let fwd=0,fw=0;
  for(let i=0;i<na;i+=5){
   const ax=qa[i],ay=qa[i+1],ac=qa[i+2],as=qa[i+3],aw=qa[i+4];
   let best=Infinity;
   for(let j=0;j<nb;j+=5){
    const dx=ax-qb[j],dy=ay-qb[j+1],dc=ac-qb[j+2],ds=as-qb[j+3];
    const d2=dx*dx+dy*dy+.32*(dc*dc+ds*ds);
    if(d2<best)best=d2;
   }
   fwd+=aw*best;fw+=aw;
  }
  let bwd=0,bw=0;
  for(let j=0;j<nb;j+=5){
   const bx=qb[j],by=qb[j+1],bc=qb[j+2],bs=qb[j+3],w=qb[j+4];
   let best=Infinity;
   for(let i=0;i<na;i+=5){
    const dx=qa[i]-bx,dy=qa[i+1]-by,dc=qa[i+2]-bc,ds=qa[i+3]-bs;
    const d2=dx*dx+dy*dy+.32*(dc*dc+ds*ds);
    if(d2<best)best=d2;
   }
   bwd+=w*best;bw+=w;
  }
  return fwd/fw+bwd/bw;
 }
 function rasterize(strokes){
  const points=strokes.flat();
  if(!points.length)return null;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [x,y] of points){if(!Number.isFinite(x)||!Number.isFinite(y))return null;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
  const span=Math.max(right-left,bottom-top);if(span<=0)return null;
  const scaleX=(SIZE-5)/(right-left||span),scaleY=(SIZE-5)/(bottom-top||span),offsetX=(SIZE-1-(right-left)*scaleX)/2,offsetY=(SIZE-1-(bottom-top)*scaleY)/2;
  const bitmap=new Uint8Array(CELLS);
  function paint(x,y){const xx=Math.max(0,Math.min(SIZE-1,Math.round(x))),yy=Math.max(0,Math.min(SIZE-1,Math.round(y)));bitmap[yy*SIZE+xx]=1;}
  for(const stroke of strokes){
   if(!stroke.length)continue;
   let previous=null;
   for(const p of stroke){
    const next=[(p[0]-left)*scaleX+offsetX,(p[1]-top)*scaleY+offsetY];
    if(previous){const [a,b]=previous[0]<next[0]||previous[0]===next[0]&&previous[1]<=next[1]?[previous,next]:[next,previous];const steps=Math.max(1,Math.ceil(Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]))*3));for(let n=0;n<=steps;n++)paint(a[0]+(b[0]-a[0])*n/steps,a[1]+(b[1]-a[1])*n/steps);}
    else paint(...next);
    previous=next;
   }
  }
  return bitmap;
 }
 function distance(bitmap){
  const values=new Float32Array(CELLS);for(let i=0;i<CELLS;i++)values[i]=bitmap[i]?0:100;
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
   const i=y*SIZE+x;let d=values[i];
   if(x)d=Math.min(d,values[i-1]+1);
   if(y){d=Math.min(d,values[i-SIZE]+1);if(x)d=Math.min(d,values[i-SIZE-1]+DIAGONAL);if(x<SIZE-1)d=Math.min(d,values[i-SIZE+1]+DIAGONAL);}values[i]=d;
  }
  for(let y=SIZE-1;y>=0;y--)for(let x=SIZE-1;x>=0;x--){
   const i=y*SIZE+x;let d=values[i];
   if(x<SIZE-1)d=Math.min(d,values[i+1]+1);
   if(y<SIZE-1){d=Math.min(d,values[i+SIZE]+1);if(x)d=Math.min(d,values[i+SIZE-1]+DIAGONAL);if(x<SIZE-1)d=Math.min(d,values[i+SIZE+1]+DIAGONAL);}values[i]=d;
  }
  return values;
 }
 function fromBitmap(character,bitmap,source='base',skipDirections=false){
  if(!bitmap||bitmap.length!==CELLS)return null;
  const ink=[];for(let i=0;i<CELLS;i++)if(bitmap[i])ink.push(i);
  if(ink.length<4)return null;
  return {character,source,ink,distances:distance(bitmap),directions:!skipDirections&&source!=='personal'?buildFeaturesFromSegs(bitmapSegments(bitmap),false):null};
 }
 function template(character,strokes){
  const bitmap=rasterize(strokes),item=fromBitmap(character,bitmap,'base',true);
  if(item)item.directions=buildFeaturesFromSegs(canonicalSegments(strokes,!character),true);
  return item;
 }
 function prepare(data){if(data.version!==1||data.characters.length!==data.samples.length)throw Error('Dữ liệu mẫu chữ không hợp lệ.');return Array.from(data.characters,(character,i)=>template(character,data.samples[i])).filter(Boolean);}
 function shapeScore(query,candidate){
  let a=0,b=0;for(const i of query.ink)a+=candidate.distances[i]**2;for(const i of candidate.ink)b+=query.distances[i]**2;
  return a/query.ink.length+b/candidate.ink.length+4*Math.abs(Math.log(query.ink.length/candidate.ink.length));
 }
 function recognize(strokes,templates,limit=10){
  const query=template('',strokes);if(!query||query.ink.length<4)return [];
  // Conflicting labels for identical personal bitmaps provide no reliable evidence.
  const labels=new Map();for(const candidate of templates)if(candidate.source==='personal'){
   const key=candidate.ink.join(','),set=labels.get(key)||new Set();set.add(candidate.character);labels.set(key,set);
  }
  const scores=new Map();let hasVector=false;
  for(const candidate of templates){
   const score=shapeScore(query,candidate);
   const group=scores.get(candidate.character)||{base:Infinity,hist:Infinity,publishedHist:Infinity,vectorTmpl:null,personal:[]};
   if(query.directions&&candidate.directions){
    const h=fastHistCost(query.directions,candidate.directions);
    if(candidate.directions.subs){hasVector=true;if(h<group.hist){group.hist=h;group.vectorTmpl=candidate.directions;}}
    else if(candidate.source!=='personal')group.publishedHist=Math.min(group.publishedHist,h);
   }
   if(candidate.source==='personal'){
    const key=candidate.ink.join(',');
    if(labels.get(key).size===1&&!group.personal.some(item=>item.key===key))group.personal.push({score,candidate,key});
   }else group.base=Math.min(group.base,score);
   scores.set(candidate.character,group);
  }
  const pre=Array.from(scores,([character,group])=>{
   const dirHist=Number.isFinite(group.publishedHist)?Math.min(group.hist,.72*group.hist+.30*group.publishedHist):group.hist;
   const coarse=Number.isFinite(dirHist)?3.8*dirHist+.04*group.base:group.base;
   return {character,group,dirHist,coarse,score:coarse};
  }).sort((a,b)=>a.coarse-b.coarse||a.character.codePointAt(0)-b.character.codePointAt(0));
  if(hasVector&&query.directions?.subs){
   const topK=Math.min(90,pre.length);
   for(let idx=0;idx<topK;idx++){
    const item=pre[idx],vt=item.group.vectorTmpl;
    if(vt){
     const sub=substrokeMatchCost(query.directions.subs,vt.subs);
     const cloud=orientedCloudCost(query.directions,vt);
     const fine=1.9*item.dirHist+1.85*sub+1.15*cloud+.025*item.group.base;
     item.score=Math.min(item.group.base*.85,fine);
    }
   }
   for(let idx=topK;idx<pre.length;idx++)pre[idx].score=pre[idx].coarse+2;
  }
  for(const item of pre){
   const group=item.group;
   if(group.personal.length&&Number.isFinite(group.base)){
    const personal=group.personal.sort((a,b)=>a.score-b.score),nearest=personal[0];
    // A saved shape can be recalled immediately when nearly identical. Generalize
    // only with a distinct nearby confirmed sample; unrelated styles are not averaged.
    const supported=personal.slice(1).some(p=>p.score<=3&&shapeScore(nearest.candidate,p.candidate)<=3);
    if(nearest.score<=.35||supported&&nearest.score<=3){
     const residual=supported?.15:.35;
     item.score=Math.min(item.score,nearest.score+item.score*residual);
    }
   }
  }
  pre.sort((a,b)=>a.score-b.score||a.character.codePointAt(0)-b.character.codePointAt(0));
  return pre.slice(0,Math.max(0,Math.min(10,limit))).map(({character,score})=>({character,score}));
 }
 const api={SIZE,rasterize,distance,fromBitmap,prepare,recognize};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.HSKHandwritingCore=api;
})(typeof self==='object'?self:globalThis);
