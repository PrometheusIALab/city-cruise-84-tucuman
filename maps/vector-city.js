/* Motor reutilizable de mapas vectoriales. PrometheusIALab. */
(function (root) {
  'use strict';
  const ROAD = { motorway:42, trunk:42, primary:42, secondary:38, tertiary:34,
    residential:30, unclassified:30, living_street:28, service:24 };
  const CELL = 80;
  const angle = (dx,dy) => Math.atan2(dx,-dy);
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  const pointIn = (x,y,pts) => {
    let inside=false;
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      const [a,b]=pts[i], [c,d]=pts[j];
      if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
    }
    return inside;
  };
  const SW = 10; // ancho de vereda, como en la ciudad clásica
  const LONG = 280; // más largo que esto (px) es una cuadra larga; la común mide unos 190
  // Ángulo dominante de la cuadrícula (0..90°), para enderezar el damero como en la ciudad clásica.
  function gridAngle(data){
    const bins=new Float64Array(90), seg=[];
    for(const r of data.roads)for(let i=1;i<r.nodes.length;i++){
      const [a,b]=data.nodes[r.nodes[i-1]],[c,d]=data.nodes[r.nodes[i]],L=Math.hypot(c-a,d-b);
      const deg=((Math.atan2(d-b,c-a)*180/Math.PI)%90+90)%90; seg.push([deg,L]); bins[Math.floor(deg)%90]+=L;
    }
    const peak=bins.indexOf(Math.max(...bins))+.5; let s=0,w=0;
    for(const [deg,L] of seg){const z=((deg-peak+135)%90+90)%90-45; if(Math.abs(z)<4){s+=z*L;w+=L;}}
    return w?(peak+s/w)*Math.PI/180:0;
  }
  function create(data) {
    if(!data || data.nodes.length<2) throw new Error('Mapa sin geometría');
    const rot=gridAngle(data), rc=Math.cos(-rot), rs=Math.sin(-rot);
    const turn=([x,y])=>[x*rc-y*rs,x*rs+y*rc];
    const turned=data.nodes.map(turn), xs=turned.map(p=>p[0]), ys=turned.map(p=>p[1]);
    const x0=Math.min(...xs),y0=Math.min(...ys),x1=Math.max(...xs),y1=Math.max(...ys), pad=60;
    // Tope de ~11 Mpx para que el lienzo del mundo entre en la memoria de un celular.
    const scale=Math.min(1.7,Math.sqrt(11e6/((x1-x0+pad*2)*(y1-y0+pad*2)))*.97);
    const width=Math.ceil((x1-x0)*scale+pad*2), height=Math.ceil((y1-y0)*scale+pad*2);
    const project=p=>{const [x,y]=turn(p);return [(x-x0)*scale+pad,(y-y0)*scale+pad];};
    const nodes=data.nodes.map(project), parks=(data.parks||[]).map(p=>(p.points||p).map(project));
    const mask=data.boundary?.map(project);
    const blocks=(data.blocks||[]).map(face=>face.map(id=>nodes[id]));
    const allowed=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&(!mask || pointIn(x,y,mask));
    const edges=[], dirs=[], adj=nodes.map(()=>[]), tiles=new Map();
    const walks=[];   // peatonales registradas: {x0,y0,x1,y1,half,label}
    const isVert=w=>Math.abs(w.y1-w.y0)>Math.abs(w.x1-w.x0);
    // Coordenada transversal de la peatonal a la altura t de su eje largo (pueden venir apenas inclinadas).
    const walkAt=(w,t)=>isVert(w)?w.x0+(w.x1-w.x0)*(t-w.y0)/(w.y1-w.y0):w.y0+(w.y1-w.y0)*(t-w.x0)/(w.x1-w.x0);
    const onWalk=(x,y,m=0)=>walks.some(w=>{const v=isVert(w),t=v?y:x,a=v?w.y0:w.x0,b=v?w.y1:w.x1;
      return t>=Math.min(a,b)-m&&t<=Math.max(a,b)+m&&Math.abs((v?x:y)-walkAt(w,t))<=w.half+m;});
    const key=(x,y)=>y*1000+x;
    function insert(grid,x0,y0,x1,y1,item) {
      for(let y=Math.floor(y0/CELL);y<=Math.floor(y1/CELL);y++) for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++){
        const k=key(x,y); if(!grid.has(k))grid.set(k,[]); grid.get(k).push(item);
      }
    }
    function directed(e,u,v,sign) {
      const d={e,u,v,dx:sign*e.dx,dy:sign*e.dy,a:angle(sign*e.dx,sign*e.dy)};
      adj[u].push(d); dirs.push(d);
    }
    for(const r of data.roads) for(let i=1;i<r.nodes.length;i++){
      const u=r.nodes[i-1],v=r.nodes[i], [x,y]=nodes[u],[xx,yy]=nodes[v];
      const dx=xx-x,dy=yy-y,len=Math.hypot(dx,dy);
      if(len<0.01)continue;
      const half=(ROAD[r.kind.replace(/_link$/,'')]||26)/2;
      const e={u,v,x,y,xx,yy,len,dx:dx/len,dy:dy/len,half,name:r.name||'',kind:r.kind,oneway:r.oneway||0}; edges.push(e);
      if(e.oneway!==-1)directed(e,u,v,1);
      if(e.oneway!==1)directed(e,v,u,-1);
      const q=half+50; insert(tiles,Math.min(x,xx)-q,Math.min(y,yy)-q,Math.max(x,xx)+q,Math.max(y,yy)+q,e);
    }
    function nearest(x,y){
      let hit=null,dist2=Infinity, t0=0;
      for(const e of tiles.get(key(Math.floor(x/CELL),Math.floor(y/CELL)))||[]){
        const t=Math.max(0,Math.min(e.len,(x-e.x)*e.dx+(y-e.y)*e.dy));
        const dx=x-e.x-t*e.dx,dy=y-e.y-t*e.dy,q=dx*dx+dy*dy;
        // Compare distance to the paved edge, rather than just to the axis.
        if(!hit || Math.sqrt(q)-e.half < Math.sqrt(dist2)-hit.half){hit=e;dist2=q;t0=t;}
      }
      return hit&&{e:hit,d:Math.sqrt(dist2),t:t0};
    }
    const lane=(d,t,side=1,offset=d.e.oneway?0:Math.min(8,d.e.half*.46))=>{
      const [x,y]=nodes[d.u];
      return {x:x+d.dx*t-d.dy*side*offset,y:y+d.dy*t+d.dx*side*offset,a:d.a};
    };
    // Restrict persistent destinations to the main strongly connected component.
    const rev=nodes.map(()=>[]); for(const d of dirs)rev[d.v].push(d.u);
    function reachable(root,reverse){
      const visited=new Set([root]), stack=[root];
      while(stack.length){const u=stack.pop(); for(const v of reverse?rev[u]:adj[u].map(d=>d.v)) if(!visited.has(v)){visited.add(v);stack.push(v);}}
      return visited;
    }
    const plaza=parks.flatMap(p=>p.length&&[[p.reduce((s,v)=>s+v[0],0)/p.length,p.reduce((s,v)=>s+v[1],0)/p.length]]);
    const hub=data.parkNames?.indexOf('Plaza Independencia') ?? -1;
    const hint=data.spawn ? project(data.spawn) : (plaza[hub]||[width*.5,height*.5]);
    const ranked=dirs.filter(d=>d.e.name&&d.e.len>38&&adj[d.v].length)
      .sort((a,b)=>Math.hypot(a.e.x-hint[0],a.e.y-hint[1])-Math.hypot(b.e.x-hint[0],b.e.y-hint[1]));
    const core=(ranked.slice(0,20).map(d=>{const a=reachable(d.u,false), b=reachable(d.u,true);
      return {d,ids:new Set([...a].filter(id=>b.has(id)))};}).sort((a,b)=>b.ids.size-a.ids.size)[0]);
    const routes=dirs.filter(d=>core?.ids.has(d.u)&&core.ids.has(d.v));
    const usable=routes.filter(d=>d.e.len>45 && allowed(lane(d,d.e.len*.5).x,lane(d,d.e.len*.5).y));
    if(!usable.length)throw new Error('Mapa sin calles navegables');
    const spawnDir=ranked.find(d=>usable.includes(d)) || usable[0];
    const spawn=lane(spawnDir,spawnDir.e.len*.34);
    const street=(x,y)=>{const r=nearest(x,y);return r&&r.d<r.e.half+18?r.e.name:'';};
    const endSpots=usable.filter(d=>d.e.len>75);
    const nearBorder=(x,y)=>mask && !pointIn(x,y,mask);
    function surface(x,y){
      if(x<0||y<0||x>=width||y>=height)return 3;
      const r=nearest(x,y);
      // The boundary avenues remain driveable along both sides of their axes.
      if(r&&r.d<=r.e.half)return 0;
      if(nearBorder(x,y))return 3;
      if(r&&r.d<=r.e.half+SW)return 1;
      // Block interiors stop the vehicle: se circula por calles y veredas.
      return 3;
    }
    function suggestedAngle(x,y,a){
      const n=nearest(x,y);
      if(!n||n.d>n.e.half)return a;
      const f=angle(n.e.dx,n.e.dy),b=wrap(f+Math.PI);
      const z=wrap(f-a),t=wrap(b-a); return a+(Math.abs(z)<Math.abs(t)?z:t);
    }
    // ---------- Dibujo con la estética de la ciudad clásica ----------
    const ROOFS=['#b5543c','#d9893a','#8a8fa3','#c8b67f','#6a7fae','#a35d7a','#7c9c6a','#d4d0c2'];
    const deg=nodes.map(()=>new Set()), nodeHalf=nodes.map(()=>0);
    for(const e of edges){deg[e.u].add(e.v);deg[e.v].add(e.u);nodeHalf[e.u]=Math.max(nodeHalf[e.u],e.half);nodeHalf[e.v]=Math.max(nodeHalf[e.v],e.half);}
    const cross=id=>deg[id].size>=3?nodeHalf[id]:0;
    // Semáforos en las esquinas donde cruza una avenida o calle principal (como la clásica: ciclo de 16 s).
    // axis 0 = tramo vertical, 1 = horizontal (el plano ya está enderezado).
    const axisOf=e=>Math.abs(e.dx)>=Math.abs(e.dy)?1:0;
    const incident=nodes.map(()=>[]); for(const e of edges){incident[e.u].push(e);incident[e.v].push(e);}
    const lights=[], lightAt=new Map();
    let lseed=1984; const lrnd=()=>{lseed=(Math.imul(lseed,1664525)+1013904223)>>>0;return lseed/4294967296;};
    for(const [id,es] of incident.entries()){
      if(deg[id].size<3||new Set(es.map(axisOf)).size<2||!es.some(e=>/^(primary|secondary)/.test(e.kind)))continue;
      const [nx,ny]=nodes[id], heads=[];
      for(const e of es){
        if(e.u===id?e.oneway===1:e.oneway===-1)continue;   // por este tramo no se llega a la esquina
        const s=e.u===id?-1:1, ax=e.dx*s, ay=e.dy*s, back=nodeHalf[id]+14, side=e.half+5;
        heads.push({x:Math.round(nx-ax*back-ay*side),y:Math.round(ny-ay*back+ax*side),axis:axisOf(e)});
      }
      // Las dos calzadas de una misma avenida cambian juntas.
      const twin=lights.find(o=>Math.hypot(o.x-nx,o.y-ny)<70), off=twin?twin.off:lrnd()*16;
      const L={id,x:nx,y:ny,off,stop:nodeHalf[id],heads}; lights.push(L); lightAt.set(id,L);
    }
    const lightState=(L,axis,time)=>{const t=(time+L.off)%16;
      return axis===0?(t<6.5?'G':t<8?'Y':'R'):(t<8?'R':t<14.5?'G':'Y');};
    const snap=a=>{const q=Math.round(a/(Math.PI/2))*(Math.PI/2);return Math.abs(a-q)<.04?q:a;};
    const ABBR=[[/^Avenida /i,'Av. '],[/\bGeneral\b/i,'Gral.'],[/\bDoctor\b/i,'Dr.'],[/\bPresidente\b/i,'Pte.'],
      [/\bPasaje\b/i,'Pje.'],[/\bCoronel\b/i,'Cnel.'],[/\bRepública\b/i,'Rep.'],[/\bMonseñor\b/i,'Mons.'],[/\bTeniente\b/i,'Tte.']];
    const labelsFor=name=>{
      let s=name; for(const [a,b] of ABBR)s=s.replace(a,b);
      s=s.toUpperCase().replace(/[ÁÉÍÓÚÜ]/g,c=>'AEIOUU'['ÁÉÍÓÚÜ'.indexOf(c)]);
      if(/^(GIRO|GIRO LIBRE|ROTONDA)$/.test(s))return [];
      // Si no entra, se acorta: sin el año ("9 DE JULIO"), sin "AV."/"PJE." y, por último, el apellido.
      const noYear=s.replace(/ DE \d{4}$/,''), bare=noYear.replace(/^(AV|PJE)\. /,''), last=bare.split(' ').pop();
      return [...new Set([s,noYear,bare,/^[A-ZÑ]{4,}$/.test(last)&&!/^(SAN|SANTA|LA|LAS|LOS|DON|RIO) \S+$/.test(bare)?last:bare])];
    };

    // ---------- Pintura de la calle: se calcula aparte del dibujo para poder verificarla ----------
    // Una pieza es un rectángulo orientado: centro, dirección (ux,uy), medio largo y medio ancho.
    const piece=(x,y,ux,uy,hl,hw)=>({x,y,ux,uy,hl,hw});
    function touches(a,b,m=0){
      const dx=b.x-a.x, dy=b.y-a.y;
      for(const [ax,ay] of [[a.ux,a.uy],[-a.uy,a.ux],[b.ux,b.uy],[-b.uy,b.ux]]){
        const r=q=>q.hl*Math.abs(q.ux*ax+q.uy*ay)+q.hw*Math.abs(q.ux*ay-q.uy*ax);
        if(Math.abs(dx*ax+dy*ay)>=r(a)+r(b)+m)return false;
      }
      return true;
    }
    const segDist=(x,y,e)=>{const t=Math.max(0,Math.min(e.len,(x-e.x)*e.dx+(y-e.y)*e.dy));return Math.hypot(x-e.x-t*e.dx,y-e.y-t*e.dy);};
    // ¿La pieza pisa el asfalto de otra calle? Las calzadas paralelas (avenidas) no cuentan.
    function onCross(q,own){
      for(let i=-1;i<=1;i+=.5)for(let j=-1;j<=1;j+=.25){
        const x=q.x+q.ux*q.hl*i-q.uy*q.hw*j, y=q.y+q.uy*q.hl*i+q.ux*q.hw*j;
        for(const e of tiles.get(key(Math.floor(x/CELL),Math.floor(y/CELL)))||[])
          if(!own.has(e)&&Math.abs(e.dx*q.ux+e.dy*q.uy)<.87&&segDist(x,y,e)<e.half-.5)return true;
      }
      return false;
    }
    let markCache=null;
    function markings(){
      if(markCache)return markCache;
      const incid=nodes.map(()=>[]); for(const e of edges){incid[e.u].push(e);if(e.v!==e.u)incid[e.v].push(e);}
      const other=(e,n)=>e.u===n?e.v:e.u, isJ=n=>deg[n].size>=3;
      // Cadena: desde un cruce por un tramo, siguiendo los nodos intermedios hasta el próximo cruce o el final.
      function chain(n,e){
        const segs=[]; let at=n, len=0; const seen=new Set();
        while(e&&!seen.has(e)){
          seen.add(e); const to=other(e,at); segs.push({e,from:at,start:len}); len+=e.len; at=to;
          if(isJ(at))break; e=incid[at].find(f=>!seen.has(f));
        }
        return {node:n,end:at,segs,len,own:new Set(seen)};
      }
      // Dos cruces tan juntos que no entra una senda entre ellos son un mismo cruce (avenidas de dos manos).
      const boss=nodes.map((_,i)=>i), find=i=>boss[i]===i?i:(boss[i]=find(boss[i]));
      const arms=[];
      for(let n=0;n<nodes.length;n++)if(isJ(n))for(const e of incid[n]){
        const c=chain(n,e); arms.push(c);
        if(isJ(c.end)&&c.len<nodeHalf[n]+nodeHalf[c.end]+14)boss[find(n)]=find(c.end);
      }
      const groups=new Map();
      for(const c of arms){const g=find(c.node); if(!groups.has(g))groups.set(g,[]);
        if(!(isJ(c.end)&&find(c.end)===g))groups.get(g).push(c);}
      const at=(c,d)=>{const sg=c.segs.findLast(x=>x.start<=d)||c.segs[0], e=sg.e, sign=e.u===sg.from?1:-1, t=d-sg.start;
        const [x,y]=nodes[sg.from]; return {e,x:x+e.dx*sign*t,y:y+e.dy*sign*t,ux:e.dx*sign,uy:e.dy*sign,t};};
      const crossings=[];
      for(const [id,list] of groups){
        // Es un cruce solo si llegan calles en direcciones distintas (una bifurcación no cuenta).
        const dirs2=list.map(c=>at(c,0));
        if(!dirs2.some((a,i)=>dirs2.some((b,j)=>j>i&&Math.abs(a.ux*b.ux+a.uy*b.uy)<.87)))continue;
        for(const c of list)crossings.push({id,c});
      }
      const zebras=[], missing=[];
      // Primero las avenidas, para que las calles se acomoden a ellas.
      crossings.sort((a,b)=>b.c.segs[0].e.half-a.c.segs[0].e.half);
      for(const {id,c} of crossings){
        const max=c.len-(isJ(c.end)?nodeHalf[c.end]:0)-5;
        let done=false;
        for(let d=7;d<=max&&!done;d+=1){
          const p=at(c,d), q=piece(p.x,p.y,p.ux,p.uy,4,p.e.half-3);
          if(onCross(q,c.own))continue;
          const hit=zebras.find(z=>touches(z,q,2));
          if(!hit){Object.assign(q,{node:c.node,group:id,edges:[p.e],far:d+4,arms:1});zebras.push(q);done=true;break;}
          // Paralelas que se pisan (dos manos pegadas): se unen en una sola senda más ancha.
          const par=Math.abs(hit.ux*q.ux+hit.uy*q.uy)>.95, along=(q.x-hit.x)*hit.ux+(q.y-hit.y)*hit.uy;
          if(par&&Math.abs(along)<14){
            const side=(q.x-hit.x)*-hit.uy+(q.y-hit.y)*hit.ux, lo=Math.min(-hit.hw,side-q.hw), hi=Math.max(hit.hw,side+q.hw), mid=(lo+hi)/2;
            const wide={...hit,x:hit.x-hit.uy*mid,y:hit.y+hit.ux*mid,hw:(hi-lo)/2};
            if(zebras.some(z=>z!==hit&&touches(z,wide,1)))continue;
            Object.assign(hit,wide); hit.arms++; hit.edges.push(p.e); done=true;
          }
        }
        if(!done)missing.push({node:c.node,x:nodes[c.node][0],y:nodes[c.node][1],len:c.len,name:c.segs[0].e.name,deadEnd:deg[c.end].size===1});
      }
      // Flechas y nombres: solo donde no pisan sendas, cruces ni otra pintura.
      const arrows=[], labels=[], dashes=[];
      const onPaving=q=>walks.some(w=>touches(piece((w.x0+w.x1)/2,(w.y0+w.y1)/2,(w.x1-w.x0)/Math.hypot(w.x1-w.x0,w.y1-w.y0),(w.y1-w.y0)/Math.hypot(w.x1-w.x0,w.y1-w.y0),Math.hypot(w.x1-w.x0,w.y1-w.y0)/2,w.half),q,3));
      const free=(q,own,list,m)=>!onPaving(q)&&!zebras.some(z=>touches(z,q,m))&&!onCross(q,own)&&!list.some(o=>touches(o,q,3));
      const order=t0=>t1=>pref=>{const out=[];for(let k=0;k<=t1-t0;k++)for(const t of k?[pref-k,pref+k]:[pref])if(t>=t0&&t<=t1)out.push(t);return out;};
      const solo=e=>new Set([e,...incid[e.u].concat(incid[e.v]).filter(f=>Math.abs(f.dx*e.dx+f.dy*e.dy)>.87)]);
      // Flechas y nombres por cuadra (de cruce a cruce), en el sentido de marcha:
      //   cuadra corta: una flecha al entrar y el nombre después;
      //   cuadra larga: flecha y nombre al empezar, nombre y flecha al terminar.
      // En doble mano no hay flechas: un nombre (dos si es larga).
      const cuadras=[], hechas=new Set(), eid=new Map(edges.map((e,i)=>[e,i]));
      for(const c of arms){
        const first=c.segs[0].e, name=first.name, k=[...c.own].map(e=>eid.get(e)).sort((a,b)=>a-b).join();
        if(hechas.has(k))continue; hechas.add(k);
        const L=c.len, dir=c.segs[0].from===first.u?first.oneway:-first.oneway, long=L>LONG;
        if(L<30)continue;
        const own=new Set([...c.own].flatMap(e=>[...solo(e)]));
        // s se mide desde donde el auto entra a la cuadra.
        const spot=(s,hl,hw)=>{const p=at(c,dir<0?L-s:s), f=dir<0?-1:1;
          const q=piece(p.x,p.y,p.ux*f,p.uy*f,hl,hw); q.e=p.e; return q;};
        const info={name,len:L,long,oneway:dir,arrows:[],labels:[]}; cuadras.push(info);
        const arrow=(from,to)=>{ if(!dir||L<=55)return null; const step=from<to?1:-1;
          for(let s=from;(to-s)*step>=0;s+=step){const q=spot(s,6,5);
            if(free(q,own,[...labels,...arrows],4)){arrows.push(q);info.arrows.push(s);return s;}}
          return null; };
        const label=(pref,lo,hi)=>{ if(!name)return;
          for(const text of labelsFor(name)){
            const w=text.length*8, a=lo+w/2, b=hi-w/2; if(b<a)continue;
            const t=order(a)(b)(Math.round(Math.max(a,Math.min(b,pref(w))))).find(t=>free(spot(t,w/2,5),own,[...labels,...arrows],2));
            if(t===undefined)continue;
            const q=spot(t,w/2,5); Object.assign(q,{text,name,t});
            // Las dos calzadas de una avenida comparten el nombre.
            if(!labels.some(o=>o.name===name&&!c.own.has(o.e)&&Math.hypot(o.x-q.x,o.y-q.y)<90)){labels.push(q);info.labels.push(t);}
            return; } };
        const a0=arrow(6,L*(long?.35:.45)), after=a0===null?6:a0+12;
        if(!long){ label(w=>Math.max(L/2,after+w/2),after,L-6); continue; }
        if(dir){ label(w=>after+w/2,after,L/2);
          const a1=arrow(Math.round(L-6),Math.round(L*.65)), before=a1===null?L-6:a1-12;
          label(w=>before-w/2,L/2,before); }
        else { label(()=>L*.2,6,L/2); label(()=>L*.8,L/2,L-6); }
      }
      // Línea amarilla de las calles de doble mano.
      for(const e of edges){
        if(e.oneway)continue;
        const own=solo(e), cu=cross(e.u), cv=cross(e.v), t0=cu?cu+13:6, t1=e.len-(cv?cv+13:6);
        if(t1-t0>20)for(let t=t0;t+8<=t1;t+=16){
          const q=piece(e.x+e.dx*(t+4),e.y+e.dy*(t+4),e.dx,e.dy,4,1);
          if(free(q,own,labels,3))dashes.push(q);
        }
      }
      // Hasta dónde llega la senda en cada tramo: el tráfico frena antes.
      for(const z of zebras)for(const e of z.edges){
        for(const n of [e.u,e.v])if(n===z.node){(e.stop||(e.stop={}))[n]=Math.max(e.stop[n]||0,z.far);}
      }
      return markCache={zebras,arrows,labels,dashes,missing,crossings:crossings.length,cuadras};
    }
    // Semáforos: ninguno sobre el asfalto ni encimado a otro.
    {
      const kept=[];
      for(const L of lights)L.heads=L.heads.filter(h=>{
        for(let k=0;k<40;k++){const n=nearest(h.x,h.y); if(!n||n.d>n.e.half+4)break;
          const t=(h.x-n.e.x)*n.e.dx+(h.y-n.e.y)*n.e.dy, c=Math.max(0,Math.min(n.e.len,t));
          const ox=h.x-n.e.x-c*n.e.dx, oy=h.y-n.e.y-c*n.e.dy, m=Math.hypot(ox,oy)||1; h.x=Math.round(h.x+ox/m*2); h.y=Math.round(h.y+oy/m*2);}
        if(kept.some(o=>Math.hypot(o.x-h.x,o.y-h.y)<12))return false; kept.push(h); return true;
      });
    }
    const box=p=>{const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];};
    const clear=(x,y)=>{const n=nearest(x,y);return allowed(x,y)&&!onWalk(x,y,SW)&&(!n||n.d>n.e.half+SW+2);};
    function splitBox(q){
      let parts=[q];
      for(const w of walks){const v=isVert(w), next=[];
        for(const [ax,ay,bx,by] of parts){
          const a0=Math.max(v?ay:ax,Math.min(v?w.y0:w.x0,v?w.y1:w.x1)), a1=Math.min(v?by:bx,Math.max(v?w.y0:w.x0,v?w.y1:w.x1));
          const c=a1-a0>40?walkAt(w,(a0+a1)/2):null;
          if(c===null||c<=(v?ax:ay)+24||c>=(v?bx:by)-24)next.push([ax,ay,bx,by]);
          else if(v)next.push([ax,ay,c,by],[c,ay,bx,by]); else next.push([ax,ay,bx,c],[ax,c,bx,by]);
        }
        parts=next;
      }
      return parts;
    }
    const inPark=(x,y)=>parks.some(p=>pointIn(x,y,p));
    // Edificio emblemático: la manzana vecina a una plaza ({park, dir}) o a una esquina ({at:[calle,calle], dir}),
    // hacia dir ([0,-1] = norte, [1,-1] = noreste), y el rectángulo libre adentro. ax/ay: punto con el que alinearse.
    function landmarkSpot(o){
      let ox,oy,own=-1;
      if(o.park){const i=data.parkNames?.indexOf(o.park); if(!(i>=0)||!plaza[i])return null;
        [ox,oy]=plaza[i]; own=blocks.findIndex(p=>pointIn(ox,oy,p));}
      else {const ends=n=>new Set(edges.filter(e=>e.name===n).flatMap(e=>[e.u,e.v]));
        const a=ends(o.at[0]), id=[...ends(o.at[1])].find(v=>a.has(v)); if(id===undefined)return null; [ox,oy]=nodes[id];}
      if(o.rect)return {block:-1,x:Math.round(ox+o.rect[0]),y:Math.round(oy+o.rect[1]),w:o.rect[2],h:o.rect[3],ax:null,ay:null};
      const dir=o.dir, n=Math.hypot(dir[0],dir[1]);
      for(let k=20;k<700;k+=8){
        const x=ox+dir[0]/n*k,y=oy+dir[1]/n*k; if(inPark(x,y))continue;
        const b=blocks.findIndex(p=>pointIn(x,y,p)); if(b<0||b===own||plaza.some((c,i)=>c&&/plaza/i.test(data.parkNames?.[i]||"")&&pointIn(c[0],c[1],blocks[b])))continue;
        const part=splitBox(box(blocks[b])).find(([a,c,d,e])=>x>=a&&x<=d&&y>=c&&y<=e); if(!part||onWalk(x,y,SW))continue;
        const [ax,ay,bx,by]=part;
        for(let q=12;q<60;q+=2){const x0=ax+q,y0=ay+q,w=bx-ax-2*q,h=by-ay-2*q; if(w<20||h<20)break;
          if([[x0,y0],[x0+w,y0],[x0,y0+h],[x0+w,y0+h],[x0+w/2,y0],[x0+w/2,y0+h],[x0,y0+h/2],[x0+w,y0+h/2]].every(([a,c])=>clear(a,c)&&pointIn(a,c,blocks[b])))
            return {block:b,x:Math.ceil(x0),y:Math.ceil(y0),w:Math.floor(w),h:Math.floor(h),ax:ox,ay:oy};}
        return null;
      }
      return null;
    }
    // Peatonal (OSM no la trae como calle). Desde la esquina at: hasta la esquina end, o derecho hacia dir
    // hasta el asfalto de la calle to. Queda registrada: nada del plano se dibuja encima. Registrar antes de pintar.
    function peatonal(o){
      const ends=n=>new Set(edges.filter(e=>e.name===n).flatMap(e=>[e.u,e.v]));
      const corner=([p,q])=>{const a=ends(p), id=[...ends(q)].find(v=>a.has(v));return id===undefined?null:nodes[id];};
      const from=corner(o.at); if(!from)return null;
      const [x0,y0]=from; let to=null;
      if(o.end)to=corner(o.end);
      else for(let k=4,left=false;k<1500&&!to;k+=2){const x=x0+o.dir[0]*k,y=y0+o.dir[1]*k,sf=surface(x,y);
        if(sf===3)left=true; else if(left&&sf===0&&street(x,y)===o.to)to=[x,y];}
      if(!to)return null;
      const w={x0,y0,x1:to[0],y1:to[1],half:o.half||16,label:o.label||''};
      walks.push(w); markCache=null; return w;
    }
    // Cómo diría un pasajero dónde queda un punto: la plaza de enfrente o la esquina más cercana.
    function place(x,y){
      for(const [i,p] of parks.entries()){const n=data.parkNames?.[i];if(n&&/plaza/i.test(n)&&plaza[i]&&Math.hypot(plaza[i][0]-x,plaza[i][1]-y)<130)return n;}
      const r=nearest(x,y); if(!r||!r.e.name)return '';
      const id=r.t<r.e.len/2?r.e.u:r.e.v, other=edges.find(e=>(e.u===id||e.v===id)&&e.name&&e.name!==r.e.name);
      const short=n=>n.replace(/ de \d{4}$/,'');
      return other?short(r.e.name)+' y '+short(other.name):short(r.e.name);
    }
    function paint(g,P,marks=[]){
      // La imagen trae el frente abajo: se gira para que mire hacia face y se pega a ese lado de su lugar.
      // Devuelve la prueba "está junto al edificio" para no tapar el patio con otros edificios.
      function drawMark(mark,b){
        const im=mark.img, f=mark.face||[-mark.dir[0],-mark.dir[1]], turned=Math.abs(f[0])>.5;
          const {x,y,w,h}=mark.spot, IW=turned?im.height:im.width, IH=turned?im.width:im.height;
          const k=Math.min(w/IW,h/IH,1,124/Math.max(IW,IH)), iw=Math.round(IW*k), ih=Math.round(IH*k);
          // Pegado al lado que mira; a lo largo, centrado frente a la plaza si la hay (sin salirse de la manzana).
          const along=(a0,len,size,anchor)=>anchor==null?a0+((len-size)>>1):Math.round(Math.max(a0,Math.min(a0+len-size,anchor-size/2)));
          const px=f[0]>.5?x+w-iw:f[0]<-.5?x:along(x,w,iw,mark.spot.ax), py=f[1]>.5?y+h-ih:f[1]<-.5?y:along(y,h,ih,mark.spot.ay);
          mark.rect=[px,py,iw,ih];
          const fx=px-6,fy=py-6,fw=iw+12,fh=ih+12, nearMark=(a,c)=>a>=fx&&a<=fx+fw&&c>=fy&&c<=fy+fh;
          g.save();g.beginPath();g.rect(fx,fy,fw,fh);g.clip();checker(b,P.plaza,P.plaza2);g.restore();
          // Se achica y gira en un lienzo chico y se pega sin escalar: en celulares, escalar sobre el plano grande lo corrompía.
          g.drawImage(small(iw,ih,x=>{x.translate(iw/2,ih/2);x.rotate(Math.atan2(f[1],f[0])-Math.PI/2);x.drawImage(im,-im.width*k/2,-im.height*k/2,im.width*k,im.height*k);}),px,py);
        return nearMark;
      }
      const small=(w,h,draw)=>{const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);
        const x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';draw(x);return c;};
      let seed=19840615;
      const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1)), pick=a=>a[Math.floor(rnd()*a.length)];
      const shade=(hex,f)=>{const n=parseInt(hex.slice(1),16),c=v=>Math.max(0,Math.min(255,Math.round(v*f)));return 'rgb('+c(n>>16)+','+c(n>>8&255)+','+c(n&255)+')';};
      const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
      const disc=(cx,cy,r,c)=>{g.fillStyle=c;for(let dy=-r;dy<=r;dy++){const dx=Math.floor(Math.sqrt(r*r-dy*dy));g.fillRect(cx-dx,cy+dy,dx*2+1,1);}};
      const tree=(x,y,r)=>{disc(x+2,y+3,r,P.shadow);disc(x,y,r,P.tree1);disc(x-1,y-1,r-2,P.tree2);disc(x-2,y-2,Math.max(1,r-4),P.tree3);};
      const specks=(x,y,w,h,n,c)=>{g.fillStyle=c;for(let i=0;i<n;i++)g.fillRect(x+ri(0,w-2),y+ri(0,h-2),1,1);};
      const poly=p=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();};
      const fits=(x,y,w,h,inside)=>[[x,y],[x+w,y],[x,y+h],[x+w,y+h],[x+w/2,y],[x+w/2,y+h],[x,y+h/2],[x+w,y+h/2],[x+w/2,y+h/2]]
        .every(([a,b])=>clear(a,b)&&inside(a,b));
      // Recorre el interior de la manzana en celdas parejas, como las cuadras clásicas.
      function cells(p,size,fn){
        for(const [ax,ay,bx,by] of splitBox(box(p))){
          const q=15+SW+3, w=bx-ax-2*q, h=by-ay-2*q;
          if(w<20||h<20)continue;
          const nx=Math.max(1,Math.round(w/size)), ny=Math.max(1,Math.round(h/size)), cw=w/nx, ch=h/ny;
          for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)fn(Math.round(ax+q+i*cw),Math.round(ay+q+j*ch),Math.floor(cw),Math.floor(ch));
        }
      }
      function building(x,y,w,h){
        const hgt=ri(3,7); rect(x+hgt,y+hgt,w,h,P.shadow);
        const c=pick(ROOFS);
        rect(x,y,w,h,shade(c,.6)); rect(x+1,y+1,w-2,h-2,c);
        rect(x+1,y+1,w-2,1,shade(c,1.25)); rect(x+1,y+1,1,h-2,shade(c,1.12));
        if(w>14&&h>12)for(let n=ri(1,3);n>0;n--){const dx=x+3+ri(0,Math.max(0,w-12)),dy=y+3+ri(0,Math.max(0,h-10));
          rect(dx+1,dy+1,6,4,'rgba(0,0,0,.3)'); rect(dx,dy,6,4,'#d8d8d8'); rect(dx+1,dy+1,4,1,'#a9a9a9');}
      }
      function house(x,y,hw,hh){
        g.fillStyle=P.shadow; g.fillRect(x+3,y+3,hw,hh);
        const c=pick(ROOFS), half=hw>>1;
        rect(x,y,half,hh,c); rect(x+half,y,hw-half,hh,shade(c,.72)); rect(x+half,y,1,hh,shade(c,1.25));
        rect(x,y,hw,1,shade(c,.5)); rect(x,y+hh-1,hw,1,shade(c,.5));
        if(rnd()<.5)rect(x+3,y+3,3,4,'#7a4a3a');
      }
      function checker(p,a,b){poly(p);g.fillStyle=a;g.fill();const [ax,ay,bx,by]=box(p);g.fillStyle=b;
        for(let y=Math.floor(ay/8)*8;y<by;y+=8)for(let x=Math.floor(ax/8)*8;x<bx;x+=8)if(((x+y)>>3)&1)g.fillRect(x,y,8,8);}
      function grass(p,n){poly(p);g.fillStyle=P.grass;g.fill();const [ax,ay,bx,by]=box(p),w=bx-ax|0,h=by-ay|0;
        specks(ax,ay,w,h,w*h/n|0,P.grass2);specks(ax,ay,w,h,w*h/(n*2.5)|0,P.grassD);}

      // 1. Fondo: fuera del perímetro, oscuro; adentro, patios.
      rect(0,0,width,height,'#2b2e3a');
      g.save(); if(mask){poly(mask);g.clip();}
      rect(0,0,width,height,P.yard);
      // 2. Manzanas: edificios, casas, playas de estacionamiento y plazoletas.
      const busy=[
        ...marks.filter(m=>m.spot?.block===-1).map(({spot:p})=>[p.x-8,p.y-8,p.x+p.w+8,p.y+p.h+8])];
      const isBusy=(x,y)=>busy.some(q=>x>=q[0]&&x<=q[2]&&y>=q[1]&&y<=q[3]);
      for(const [bi,b] of blocks.entries()){
        const inside=(x,y)=>pointIn(x,y,b)&&!inPark(x,y)&&!isBusy(x,y);
        const r=rnd(), t=r<.58?'edif':r<.82?'casas':r<.88?'estac':'plaza', mark=marks.find(m=>m.spot?.block===bi);
        g.save(); poly(b); g.clip();
        if(mark){
          const nearMark=drawMark(mark,b);
          cells(b,ri(46,60),(cx,cy,cw,ch)=>{const m=ri(3,7),W=cw-2*m-2,H=ch-2*m-2;
            if(W>10&&H>10&&fits(cx+m,cy+m,W,H,(a,c)=>inside(a,c)&&!nearMark(a,c)))building(cx+m,cy+m,W,H);});
        } else if(t==='edif'){
          if(rnd()<.2) cells(b,140,(x,y,w,h)=>{const m=ri(4,8);if(fits(x+m,y+m,w-2*m,h-2*m,inside))building(x+m,y+m,w-2*m,h-2*m);});
          else cells(b,ri(46,60),(x,y,w,h)=>{const m=ri(3,7),W=w-2*m-2,H=h-2*m-2;if(W>10&&H>10&&fits(x+m,y+m,W,H,inside))building(x+m,y+m,W,H);});
        } else if(t==='casas'){
          grass(b,70);
          cells(b,46,(x,y,w,h)=>{const hw=Math.min(w-8,ri(22,30)),hh=Math.min(h-14,ri(18,24)),hx=x+((w-hw)>>1),hy=y+4;
            if(hw>10&&hh>8&&fits(hx,hy,hw,hh,inside)){rect(hx+(hw>>1)-2,hy+hh,4,y+h-hy-hh,P.path);house(hx,hy,hw,hh);
              if(rnd()<.5&&fits(x+3,y+h-11,8,8,inside))tree(x+7,y+h-7,4);}});
        } else if(t==='estac'){
          poly(b);g.fillStyle=P.lot;g.fill();
          cells(b,32,(x,y,w,h)=>{if(!fits(x,y,w,h,inside))return;
            for(let k=0;k+10<=w;k+=16){rect(x+k,y+2,1,22,P.white);if(rnd()<.55){const c=pick(['#2f6fd0','#e9e9e9','#3a3a3a','#4ea84a','#8f5bc4','#e07b2f']);
              rect(x+k+3,y+5,10,16,shade(c,.55));rect(x+k+4,y+6,8,14,c);rect(x+k+4,y+9,8,2,'#a8dcf2');}}});
        } else {
          checker(b,P.plaza,P.plaza2);
          cells(b,40,(x,y,w,h)=>{if(rnd()<.6&&fits(x+w/2-7,y+h/2-7,14,14,inside))tree(x+(w>>1),y+(h>>1),6);});
        }
        g.restore();
      }
      // Zonas que el plano no cerró como manzana (cuadras muy grandes o con pasajes): edificios.
      const bb=blocks.map(box), inBlock=(x,y)=>bb.some((q,i)=>x>=q[0]&&x<=q[2]&&y>=q[1]&&y<=q[3]&&pointIn(x,y,blocks[i]));
      const loose=(x,y)=>!inBlock(x,y)&&!inPark(x,y);
      for(let y=pad;y<height-pad;y+=52)for(let x=pad;x<width-pad;x+=52){
        const m=ri(3,7),W=46-2*m,H=46-2*m; if(fits(x+m,y+m,W,H,loose))building(x+m,y+m,W,H);
      }
      // 3. Plazas reales de OpenStreetMap.
      for(const [i,p] of parks.entries()){
        const [qa,qb,qc,qd]=box(p);
        if(marks.some(m=>{const r=m.spot?.block===-1?[m.spot.x,m.spot.y,m.spot.w,m.spot.h]:m.rect;return r&&qa<r[0]+r[2]&&qc>r[0]&&qb<r[1]+r[3]&&qd>r[1];}))continue;
        const name=data.parkNames?.[i]||'', [ax,ay,bx,by]=box(p), cx=Math.round((ax+bx)/2), cy=Math.round((ay+by)/2);
        const plaza=/plaza|plazoleta/i.test(name), inside=(x,y)=>pointIn(x,y,p);
        g.save(); poly(p); g.clip(); grass(p,45);
        const pm=marks.find(m=>m.plaza===name&&m.img);
        if(pm){
          // Plaza dibujada: la imagen cubre la plaza entera (recortada a su forma).
          const W=Math.round(bx-ax),H=Math.round(by-ay),c=pm.center;
          g.drawImage(small(W,H,x=>{x.drawImage(pm.img,0,0,W,H);
            if(c?.img){const d=Math.min(W,H)*c.size;x.drawImage(c.img,(W-d)/2,(H-d)/2,d,d);}}),Math.round(ax),Math.round(ay));
          g.restore(); continue;
        }
        if(plaza && bx-ax>70 && by-ay>70){
          rect(cx-5,ay,10,by-ay,P.path); rect(ax,cy-5,bx-ax,10,P.path);
          g.strokeStyle=P.path;g.lineWidth=8;g.beginPath();g.moveTo(ax,ay);g.lineTo(bx,by);g.moveTo(bx,ay);g.lineTo(ax,by);g.stroke();
          disc(cx,cy,24,P.path); disc(cx+2,cy+3,17,P.shadow); disc(cx,cy,17,P.stone); disc(cx,cy,14,P.water); disc(cx,cy,6,P.water2); disc(cx,cy,2,'#ffffff');
        }
        for(let k=0;k<90;k++){const x=ri(ax|0,bx|0),y=ri(ay|0,by|0),r=ri(5,7);
          if(plaza&&(Math.abs(x-cx)<14||Math.abs(y-cy)<14||Math.abs(Math.abs(x-cx)-Math.abs(y-cy)*(bx-ax)/(by-ay))<12))continue;
          if(fits(x-r,y-r,2*r,2*r,inside))tree(x,y,r);}
        g.restore();
      }
      g.restore();
      // Peatonales: primero todos los cordones y después los adoquines, para que los cruces queden limpios.
      const band=(w,half,fn)=>{const v=isVert(w), a=Math.round(Math.min(v?w.y0:w.x0,v?w.y1:w.x1)), b=Math.round(Math.max(v?w.y0:w.x0,v?w.y1:w.x1));
        for(let t=a;t<b;t+=4){const c=Math.round(walkAt(w,t+2))-half, h=Math.min(4,b-t);
          fn(v?c:t, v?t:c, v?2*half:h, v?h:2*half, t, c);}};
      for(const w of walks)band(w,w.half,(x,y,W,H)=>rect(x,y,W,H,'#e0d6c4'));
      for(const w of walks){const v=isVert(w);
        band(w,w.half-2,(x,y,W,H,t,c)=>{rect(x,y,W,H,'#a8927a');
          const r=t>>2;
          for(let k=-(r%2)*3;k<2*w.half-4;k+=6){const p=Math.max(0,k), n=Math.min(k+5,2*w.half-4)-p; if(n<=0)continue;
            rect(v?c+p:t, v?t:c+p, v?n:Math.min(3,H||3,W), v?Math.min(3,H):n, (r*7+c+k)%5?'#c2ad92':'#b7a084');}});
      }
      // Árboles en maceta a los costados, sin pisar calles ni el cruce con otra peatonal.
      for(const w of walks){const v=isVert(w), a=Math.min(v?w.y0:w.x0,v?w.y1:w.x1), b=Math.max(v?w.y0:w.x0,v?w.y1:w.x1);
        for(let t=a+30,n=0;t<b-20;t+=28,n++){const c=walkAt(w,t)+(n%2?1:-1)*(w.half-7), x=Math.round(v?c:t), y=Math.round(v?t:c), r=nearest(x,y);
          if((r&&r.d<r.e.half+SW+5)||walks.some(o=>o!==w&&isVert(o)!==v&&Math.abs((v?y:x)-walkAt(o,v?x:y))<o.half+5))continue;
          tree(x,y,4);}
      }
      // Edificios fuera de las manzanas jugables (al otro lado de la avenida del borde): solo se ven.
      for(const m of marks)if(m.spot?.block===-1){const {x,y,w,h}=m.spot;drawMark(m,[[x-6,y-6],[x+w+6,y-6],[x+w+6,y+h+6],[x-6,y+h+6]]);}
      // 4. Calles: vereda con baldosas, cordón y asfalto.
      const tc=g.canvas.ownerDocument.createElement('canvas'); tc.width=tc.height=8;
      const tg=tc.getContext('2d'); tg.fillStyle=P.side;tg.fillRect(0,0,8,8);tg.fillStyle=P.sideLine;tg.fillRect(0,0,8,1);tg.fillRect(0,0,1,8);
      g.lineJoin='round';g.lineCap='round';
      for(const [col,b] of [[g.createPattern(tc,'repeat'),SW],[P.curb,1],[P.road,0]])for(const e of edges){
        g.lineWidth=e.half*2+b*2;g.strokeStyle=col;g.beginPath();g.moveTo(e.x,e.y);g.lineTo(e.xx,e.yy);g.stroke();
      }
      g.lineCap='butt';
      // 5. Pintura del piso: cebras, línea amarilla, flechas y el nombre de la calle sobre el asfalto.
      const M=markings();
      const local=(q,fn)=>{g.save();g.translate(Math.round(q.x),Math.round(q.y));g.rotate(snap(Math.atan2(q.uy,q.ux)));fn();g.restore();};
      for(const q of M.dashes)local(q,()=>{g.fillStyle=P.line;g.fillRect(-4,-1,8,2);});
      for(const z of M.zebras)local(z,()=>{g.fillStyle=P.white;const h=Math.round(z.hw);
        for(let y=-h+Math.floor(((2*h-3)%6)/2);y<=h-3;y+=6)g.fillRect(-4,y,8,3);});
      for(const q of M.arrows)local(q,()=>{g.fillStyle='rgba(244,241,230,.6)';
        for(let k=0;k<5;k++)g.fillRect(5-k,-k,1,2*k+1);g.fillRect(-6,-1,7,3);});
      g.font='8px "Press Start 2P", ui-monospace, monospace';g.textAlign='center';g.textBaseline='middle';
      for(const q of M.labels)local(q,()=>{const a=snap(Math.atan2(q.uy,q.ux));if(a>Math.PI/2+.01||a<-Math.PI/2+.01)g.rotate(Math.PI);
        g.fillStyle='rgba(0,0,0,.25)';g.fillText(q.text,1,2);g.fillStyle='rgba(236,234,226,.78)';g.fillText(q.text,0,1);});
      // Nombre de cada peatonal: una vez por cuadra, entre calle y calle.
      for(const w of walks){ if(!w.label)continue;
        const v=isVert(w), a=Math.min(v?w.y0:w.x0,v?w.y1:w.x1), b=Math.max(v?w.y0:w.x0,v?w.y1:w.x1), W=w.label.length*8;
        const free=t=>{const c=walkAt(w,t), r=nearest(v?c:t,v?t:c); return (!r||r.d>r.e.half+SW)&&!walks.some(o=>o!==w&&isVert(o)!==v&&Math.abs(t-walkAt(o,c))<o.half);};
        for(let t=a,s=null;t<=b+1;t++){
          if(t<=b&&free(t)){if(s===null)s=t;continue;}
          if(s!==null&&t-s>W+12){const m=(s+t)/2,c=walkAt(w,m); g.save(); g.translate(Math.round(v?c:m),Math.round(v?m:c)); if(v)g.rotate(Math.PI/2);
            g.fillStyle='rgba(0,0,0,.3)';g.fillText(w.label,1,2);g.fillStyle='#f4f1e6';g.fillText(w.label,0,1);g.restore();}
          s=null;}
      }
      // Nombre de las plazas
      for(const [i,p] of parks.entries()){const name=data.parkNames?.[i];if(!name||marks.some(m=>m.plaza===name&&m.img))continue;
        const [ax,ay,bx,by]=box(p),w=g.measureText(name.toUpperCase()).width;
        if(w>bx-ax-16||by-ay<60)continue;
        const x=Math.round((ax+bx)/2),y=Math.round(ay+(by-ay)*.25);
        g.fillStyle='rgba(0,0,0,.55)';g.fillRect(x-w/2-3|0,y-6,w+6|0,12);g.fillStyle='#f4f1e6';g.fillText(name.toUpperCase().replace(/[ÁÉÍÓÚ]/g,c=>'AEIOU'['ÁÉÍÓÚ'.indexOf(c)]),x,y+1);}
      g.textAlign='left';g.textBaseline='alphabetic';
    }
    function curb(rand=Math.random){
      const choices=endSpots.length?endSpots:usable;
      const d=choices[Math.floor(rand()*choices.length)], t=d.e.len*(.35+rand()*.3);
      const s=lane(d,t,1,Math.max(4,d.e.half-8)), person=lane(d,t,1,d.e.half+4);
      return {rx:s.x,ry:s.y,px:person.x,py:person.y};
    }
    function trafficAt(i){
      const d=usable[(i*37+7)%usable.length];
      return {d,s:d.e.len*(.3+(i%4)*.1), ...lane(d,d.e.len*(.3+(i%4)*.1))};
    }
    // avoid(e): tramo cortado (evento); se elige otro camino, y si no hay otro, el auto reaparece en otra parte.
    function advance(c,dt,rand=Math.random,avoid){
      c.s+=c.base*dt;
      if(c.s>=c.d.e.len){
        const opts=adj[c.d.v].filter(v=>core.ids.has(v.v)&&!(avoid&&avoid(v.e)));
        const onward=opts.filter(d=>d.v!==c.d.u), list=onward.length?onward:opts;
        if(!list.length){Object.assign(c,trafficAt(Math.floor(rand()*usable.length)));return;}
        c.s-=c.d.e.len;c.d=list[Math.floor(rand()*list.length)];
      }
      const p=lane(c.d,c.s);
      const endpoint=Math.min(1,Math.min(c.s,c.d.e.len-c.s)/9);
      const mid=lane(c.d,c.s,1,0);
      c.x=mid.x+(p.x-mid.x)*endpoint;c.y=mid.y+(p.y-mid.y)*endpoint;c.a=p.a;
    }
    return {width,height,edges,dirs,nodes,parks,routes,spawn,surface,nearest,street,suggestedAngle,paint,curb,trafficAt,advance,landmarkSpot,peatonal,place,lights,lightAt,lightState,axisOf,markings,touches};
  }
  const api={create};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.VectorCity=api;
})(globalThis);
