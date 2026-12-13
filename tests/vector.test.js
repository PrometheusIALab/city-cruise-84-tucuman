/* node --test tests/vector.test.js */
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const {create}=require('../maps/vector-city.js');
const nodes=Array.from({length:25},(_,i)=>[100+(i%5)*150,100+Math.floor(i/5)*150]);
const roads=Array.from({length:10},(_,i)=>({
  name:'Calle de prueba '+i,kind:i%2?'primary':'residential',oneway:i===2?1:i===6?-1:0,
  nodes:i<5?Array.from({length:5},(_,j)=>i*5+j):Array.from({length:5},(_,j)=>i-5+j*5)
}));
test('calles, colisiones, cruce y asas para la física',()=>{
  const m=create({bounds:[0,0,800,800],nodes,roads,parks:[]});
  assert(m.street(m.spawn.x,m.spawn.y));
  assert.equal(m.surface(m.spawn.x,m.spawn.y),0);
  assert.equal(m.surface(-1,0),3);
  const [x,y]=m.nodes[12]; assert.equal(m.surface(x,y),0);
  for(const a of [0,Math.PI/4,Math.PI/2]){
    for(const [px,py] of [[-4,-7],[4,-7],[-4,7],[4,7],[0,8],[0,-8]])
      assert.notEqual(m.surface(x+px*Math.cos(a)-py*Math.sin(a),y+px*Math.sin(a)+py*Math.cos(a)),3);
  }
  const [u,v]=m.nodes[0];assert.equal(m.surface(u+100,v+100),3);
  assert(m.dirs.some(d=>d.e===m.edges.find(e=>e.oneway===1)&&d.u===d.e.u));
  assert(!m.dirs.some(d=>d.e.oneway===1&&d.u===d.e.v || d.e.oneway===-1&&d.u===d.e.u));
});
test('tráfico queda sobre la calzada y destinos de taxi son alcanzables',()=>{
  const m=create({bounds:[0,0,800,800],nodes,roads,parks:[]});
  let seed=.13; const rnd=()=>{seed=(seed*19.313+0.315)%1;return seed;};
  for(let i=0;i<20;i++){
    const t={...m.trafficAt(i),base:34};
    for(let j=0;j<1800;j++){
      m.advance(t,.05,rnd);assert.notEqual(m.surface(t.x,t.y),3);
    }
    const s=m.curb(rnd);assert.equal(m.surface(s.rx,s.ry),0);
  }
});
test('si está incluido el recorte OSM, arranca y mantiene una red conectada',{skip:!fs.existsSync('maps/tucuman-data.js')},()=>{
  const {window}=vm.runInNewContext(fs.readFileSync('maps/tucuman-data.js','utf8')+';({window})',{window:{}});
  const d=window.TUCUMAN_MAP,m=create(d);
  assert(d.roads.length>=100);assert(d.parks.length>0);assert(m.routes.length>=100);
  assert.equal(m.surface(m.spawn.x,m.spawn.y),0);
  for(let i=0;i<100;i++){
    const q=m.curb(()=>i/101); assert.equal(m.surface(q.rx,q.ry),0);
  }
  for(let i=0;i<30;i++){
    const t={...m.trafficAt(i),base:40};
    for(let j=0;j<1800;j++){m.advance(t,.05,()=>.42);assert.notEqual(m.surface(t.x,t.y),3);}
  }
  console.log(JSON.stringify({stats:d.stats,usableDirections:m.routes.length,width:m.width,height:m.height,spawn:m.street(m.spawn.x,m.spawn.y)}));
});

test('plano de Tucumán: sendas sin encimarse, ni flechas o nombres encima',()=>{
  const sandbox={window:{}}; vm.runInNewContext(fs.readFileSync(__dirname+'/../maps/tucuman-data.js','utf8'),sandbox);
  const m=create(sandbox.window.TUCUMAN_MAP), M=m.markings();
  const choques=(a,b)=>a.reduce((n,x,i)=>n+b.filter((y,j)=>(a!==b||j>i)&&m.touches(x,y,0)).length,0);
  assert.equal(choques(M.zebras,M.zebras),0);
  assert.equal(choques(M.arrows,M.zebras),0);
  assert.equal(choques(M.arrows,M.arrows),0);
  assert.equal(choques(M.labels,M.zebras),0);
  assert.equal(choques(M.arrows,M.labels),0);
  // Solo pueden quedar sin senda las puntas sin salida del borde.
  assert.deepEqual(M.missing.filter(x=>!x.deadEnd),[]);
});

test('peatonales: cuadras completas, nada encima y máximo 2 flechas y 2 nombres por cuadra',()=>{
  const sandbox={window:{}}; vm.runInNewContext(fs.readFileSync(__dirname+'/../maps/tucuman-data.js','utf8'),sandbox);
  const m=create(sandbox.window.TUCUMAN_MAP);
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  const defs=vm.runInNewContext(html.match(/const PEATONALES_DEF = (\[[\s\S]*?\n\]);/)[1]);
  const walks=defs.map(o=>m.peatonal({...o,at:[...o.at],end:o.end&&[...o.end]}));
  assert.equal(walks.filter(Boolean).length,3);
  const M=m.markings();
  const paving=walks.map(w=>{const dx=w.x1-w.x0,dy=w.y1-w.y0,L=Math.hypot(dx,dy);
    return {x:(w.x0+w.x1)/2,y:(w.y0+w.y1)/2,ux:dx/L,uy:dy/L,hl:L/2,hw:w.half};});
  for(const q of [...M.arrows,...M.labels,...M.dashes])assert(!paving.some(p=>m.touches(p,q,0)));
  // Por cuadra: corta = 1 flecha al entrar y el nombre después; larga = como mucho 2 y 2.
  for(const c of M.cuadras){
    assert(c.arrows.length<=(c.long?2:1),c.name); assert(c.labels.length<=(c.long?2:1),c.name);
    if(c.oneway&&c.arrows.length){
      assert(c.arrows[0]<c.len*.46,'flecha al final: '+c.name);
      for(const t of c.labels)assert(t>c.arrows[0],c.name);
    }
    if(c.long&&c.arrows.length===2)assert(c.arrows[1]>c.len*.64,c.name);
  }
});

test('manzanas de ciudad: en todo el plano, fuera de calles, veredas y pintura; variadas y sin dibujar afuera',()=>{
  const {rects,plan,draw}=require('../maps/manzanas.js');
  const m=create(require('../maps/tucuman.json'));
  const libre=(x,y)=>m.surface(x,y)===3;
  const R=rects(libre,m.width,m.height);
  assert(R.length>200);
  const M=m.markings(), pintura=[...M.zebras,...M.arrows,...M.labels,...M.dashes];
  for(const r of R){
    for(let y=r.y;y<=r.y+r.h;y+=3)for(let x=r.x;x<=r.x+r.w;x+=3)assert(libre(x,y));
    assert(!pintura.some(q=>q.x>=r.x&&q.x<r.x+r.w&&q.y>=r.y&&q.y<r.y+r.h));
    let n=0;
    const g={fillStyle:'',beginPath(){},moveTo(){},lineTo(){},fill(){},
      fillRect(x,y,w,h){n++; assert(x>=0&&y>=0&&x+w<=r.w&&y+h<=r.h);}};
    draw(g,r.w,r.h,plan(r,.5));
    assert(n>5);
  }
  const P=R.map(r=>plan(r,.5));
  assert.equal(new Set(P.map(p=>p.disposicion)).size,3);
  assert.equal(new Set(P.map(p=>p.paleta)).size,3);
  assert(P.some(p=>p.torres===0)&&P.some(p=>p.torres>0));
  assert.deepEqual(plan(R[0],.5),P[0]);
});

test('redAhead: frena solo con el semáforo en rojo y antes de la esquina', () => {
  const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../maps/tucuman-data.js'), 'utf8'), box);
  const city = require('../maps/vector-city.js').create(box.window.TUCUMAN_MAP);
  let tried = 0;
  for (const d of city.dirs) {
    const L = city.lightAt.get(d.v);
    if (!L || d.e.len < 90) continue;
    const [nx, ny] = city.nodes[d.v], back = L.stop + 40;
    const x = nx - d.dx * back, y = ny - d.dy * back, a = Math.atan2(d.dx, -d.dy);
    const seen = [];
    for (let t = 0; t < 16; t += .5) seen.push(city.redAhead(x, y, a, t));
    assert.ok(seen.some(v => v === null), 'con verde no frena');
    assert.ok(seen.some(v => v !== null && v > 0), 'con rojo frena');
    if (++tried === 20) break;
  }
  assert.equal(tried, 20);
});

test('ajustes: angosta y corre una calle, y estira la plaza del norte', () => {
  const base = () => ({ nodes: [[0,0],[200,0],[0,100],[200,100]], parks: [[[20,10],[180,10],[180,95],[20,95]]],
    roads: [{ nodes: [0,1], name: 'Norte', kind: 'residential' }, { nodes: [2,3], name: 'Pasaje', kind: 'residential' },
            { nodes: [0,2], name: 'Oeste', kind: 'residential' }, { nodes: [1,3], name: 'Este', kind: 'residential' }] });
  const a = create(base()), b = create({ ...base(), ajustes: { Pasaje: { ancho: 16, vereda: 3, correr: -10 } } });
  const calle = c => c.edges.find(e => e.name === 'Pasaje');
  assert.equal(calle(b).half, 8);
  assert.equal(calle(b).y, calle(a).y - 10);
  assert.equal(Math.max(...b.parks[0].map(p => p[1])), calle(b).y);
});
