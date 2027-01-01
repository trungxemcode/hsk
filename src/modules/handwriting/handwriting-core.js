/* Local shape matcher. Experimental suggestions; the user always confirms the character. */
(function(root){
 'use strict';
 const SIZE=32,CELLS=SIZE*SIZE,DIAGONAL=Math.SQRT2;
 // Accumulate local stroke directions without relying on pen order or direction.
 function descriptor(strokes,live){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const stroke of strokes)for(const [x,y] of stroke){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  const w=right-left,h=bottom-top,span=Math.max(w,h);
  // Smooth only dense touch samples, keeping stroke ends and long segments intact.
  if(live)strokes=strokes.map(line=>line.map((point,i)=>{
   const prev=line[i-1],next=line[i+1];
   if(!prev||!next)return point;
   const [x,y]=point;
   if(Math.hypot(prev[0]-x,prev[1]-y)>span*.05||Math.hypot(next[0]-x,next[1]-y)>span*.05)return point;
   return [(prev[0]+2*x+next[0])/4,(prev[1]+2*y+next[1])/4];
  }));
  const sx=1/Math.max(w,span*.45),sy=1/Math.max(h,span*.45);
  const bins=new Float64Array(5*5*4);
  const seen=new Set();
  let length=0;
  for(const stroke of strokes)for(let i=1;i<stroke.length;i++){
   let a=stroke[i-1],b=stroke[i];
   if(a[0]>b[0]||a[0]===b[0]&&a[1]>b[1])[a,b]=[b,a];
   const key=a[0]+','+a[1]+','+b[0]+','+b[1];
   if(seen.has(key))continue;
   seen.add(key);
   const dx=(b[0]-a[0])*sx,dy=(b[1]-a[1])*sy;
   const len=Math.hypot(dx,dy);
   if(!len||!Number.isFinite(len))continue;
   // Four orientations per cell. Blend adjacent bins near angle boundaries.
   const angle=Math.atan2(dy,dx)*4/Math.PI;
   const dir=Math.floor(angle),mix=Math.max(0,Math.min(1,(angle-dir-.25)*2));
   const steps=Math.ceil(len*20),weight=len/steps;
   length+=len;
   for(let j=0;j<steps;j++){
    const f=(j+.5)/steps;
    // Keep both interpolation neighbours inside the 5 x 5 grid.
    const x=2+3.98*((a[0]-left-w/2)*sx+dx*f),y=2+3.98*((a[1]-top-h/2)*sy+dy*f);
    const u=Math.floor(x),v=Math.floor(y);
    for(let row=v;row<=v+1;row++)for(let col=u;col<=u+1;col++){
     const offset=(row*5+col)*4;
     const mass=weight*(1-Math.abs(x-col))*(1-Math.abs(y-row));
     bins[offset+(dir&3)]+=mass*(1-mix);
     bins[offset+((dir+1)&3)]+=mass*mix;
    }
   }
  }
  if(!length)return null;
  const vector=Float32Array.from(bins,v=>Math.sqrt(v/length));
  return {vector,length:Math.fround(length)};
 }
 function directionCost(a,b){
  let sum=0;
  for(let i=0;i<a.vector.length;i++)sum+=(a.vector[i]-b.vector[i])**2;
  // Reference glyphs leave small gaps at junctions that writers often connect.
  return sum+0.45*Math.abs(Math.log(a.length/b.length*.83));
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
 function fromBitmap(character,bitmap,source='base'){if(!bitmap||bitmap.length!==CELLS)return null;const ink=[];for(let i=0;i<CELLS;i++)if(bitmap[i])ink.push(i);if(ink.length<4)return null;return {character,source,ink,distances:distance(bitmap)};}
 function template(character,strokes){const bitmap=rasterize(strokes),item=fromBitmap(character,bitmap);
  if(item)item.directions=descriptor(strokes,!character);
  return item;}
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
  const scores=new Map();for(const candidate of templates){
   const score=shapeScore(query,candidate);
   const group=scores.get(candidate.character)||{base:Infinity,direction:Infinity,personal:[]};
   if(query.directions&&candidate.directions)group.direction=Math.min(group.direction,directionCost(query.directions,candidate.directions));
   if(candidate.source==='personal'){
    const key=candidate.ink.join(',');
    if(labels.get(key).size===1&&!group.personal.some(item=>item.key===key))group.personal.push({score,candidate,key});
   }else group.base=Math.min(group.base,score);
   scores.set(candidate.character,group);
  }
  const ranked=Array.from(scores,([character,group])=>{
   // Retain tight bitmap matches. For distorted outlines, use direction
   // evidence with a smaller contribution from the original shape distance.
   let score=Math.min(group.base,6*group.direction+.09*group.base);
   if(group.personal.length&&Number.isFinite(group.base)){
    const personal=group.personal.sort((a,b)=>a.score-b.score),nearest=personal[0];
    // A saved shape can be recalled immediately when nearly identical. Generalize
    // only with a distinct nearby confirmed sample; unrelated styles are not averaged.
    const supported=personal.slice(1).some(item=>item.score<=3&&shapeScore(nearest.candidate,item.candidate)<=3);
    if(nearest.score<=.35||supported&&nearest.score<=3){
     const residual=supported?.15:.35;
     score=Math.min(score,nearest.score+group.base*residual);
    }
   }
   return {character,score};
  }).sort((a,b)=>a.score-b.score||a.character.codePointAt(0)-b.character.codePointAt(0));
  return ranked.slice(0,Math.max(0,Math.min(10,limit)));
 }
 const api={SIZE,rasterize,distance,fromBitmap,prepare,recognize};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.HSKHandwritingCore=api;
})(typeof self==='object'?self:globalThis);
