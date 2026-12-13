/* Peatones para ciudades vectoriales. PrometheusIALab.
   Caminan por veredas y peatonales, y cruzan por la senda cuando el semáforo frena a los autos.
   No depende de Tucumán: usa el objeto que devuelve vector-city.js. */
window.crearGente = function({ city, walks = [], peds, shirts, hair }){
  const WALKERS = 60, PROMENADE = 22;             // máximo en veredas y, aparte, en las peatonales
  const METROS = 60;                              // como mucho un caminante cada tantos px de cuadra cercana
  const ESPACIO = 18, MAX_CRUCE = 12;             // separación al aparecer y máximo de gente en sendas
  const rnd = Math.random, pick = a => a[Math.floor(rnd()*a.length)];
  const deg = city.nodes.map(() => []);
  for (const e of city.edges){ deg[e.u].push(e); if (e.v !== e.u) deg[e.v].push(e); }
  // Una senda por cada brazo de semáforo. "Algunos semáforos": en dos de cada tres cruza gente.
  const sendas = city.markings().zebras.map(z => ({ z, L: city.lightAt.get(z.node), axis: city.axisOf(z.edges[0]), busy: 0 }))
    .filter(s => s.L && s.L.id % 3 !== 0);
  const look = () => ({ shirt: pick(shirts), hair: pick(hair), sp: 7 + rnd()*5, step: rnd()*2 });

  function onEdge(p){
    const e = p.e, off = e.half + e.sw/2 + p.jit;
    p.x = e.x + e.dx*p.t - e.dy*p.side*off; p.y = e.y + e.dy*p.t + e.dx*p.side*off;
  }
  function onWalk(p){
    const w = p.w, len = p.len;
    p.x = w.x0 + (w.x1-w.x0)*p.t/len - (w.y1-w.y0)/len*p.off;
    p.y = w.y0 + (w.y1-w.y0)*p.t/len + (w.x1-w.x0)/len*p.off;
  }
  // ¿El punto sirve de vereda? Ni asfalto, ni adentro de una manzana, ni cuadra cortada.
  function sidewalk(x, y, env){
    const n = city.nearest(x, y);
    return !(n && n.d < n.e.half - .5) && env.surfAt(x, y) !== 3;
  }
  const free = (x, y, d) => !peds.some(o => Math.abs(o.x-x) < d && Math.abs(o.y-y) < d);
  const inView = (x, y, env, m) => Math.abs(x-env.cam.x) < env.vw/2+m && Math.abs(y-env.cam.y) < env.vh/2+m;

  let near = [], nearWalks = [], nearAt = null, cupo = WALKERS;
  function refresh(env){
    if (nearAt && Math.hypot(env.cam.x-nearAt.x, env.cam.y-nearAt.y) < 80) return;
    nearAt = { x: env.cam.x, y: env.cam.y };
    near = city.edges.filter(e => e.len > 12 && inView(e.x+e.dx*e.len/2, e.y+e.dy*e.len/2, env, 190));
    // En los bordes del plano hay pocas cuadras: ahí entra menos gente.
    cupo = Math.min(WALKERS, Math.floor(near.reduce((s, e) => s + e.len, 0) / METROS));
    nearWalks = walks.filter(w => inView((w.x0+w.x1)/2, (w.y0+w.y1)/2, env, Math.hypot(w.x1-w.x0, w.y1-w.y0)/2 + 60));
  }
  function spawnWalker(env, anywhere){
    if (!near.length) return;
    const e = pick(near), p = { kind: 'vereda', e, t: rnd()*e.len, side: rnd() < .5 ? 1 : -1, dir: rnd() < .5 ? 1 : -1, jit: rnd()*4-2, ...look() };
    onEdge(p);
    if (sidewalk(p.x, p.y, env) && free(p.x, p.y, ESPACIO) && (anywhere || !inView(p.x, p.y, env, 8))) peds.push(p);
  }
  function spawnPromenade(env, anywhere){
    if (!nearWalks.length) return;
    const w = pick(nearWalks), len = Math.hypot(w.x1-w.x0, w.y1-w.y0) || 1;
    const p = { kind: 'peatonal', w, len, t: rnd()*len, off: (rnd()*2-1)*Math.max(0, w.half-3), dir: rnd() < .5 ? 1 : -1, ...look() };
    onWalk(p);
    if (free(p.x, p.y, ESPACIO) && (anywhere || !inView(p.x, p.y, env, 8))) peds.push(p);
  }
  // Grupo de 1 o 2 personas que espera en el cordón de una senda. Uno solo por esquina.
  function spawnGroup(s){
    const z = s.z, side = rnd() < .5 ? 1 : -1, far = z.hw + 7, n = 1 + Math.floor(rnd()*2);
    const cx = z.x + z.uy*far*side, cy = z.y - z.ux*far*side;
    if (peds.some(o => o.kind === 'cruce' && !o.go && Math.hypot(o.x-cx, o.y-cy) < 45)) return;
    for (let k = 0; k < n; k++){
      const p = { kind: 'cruce', s, side, q: -far - rnd()*3, far, along: (k - (n-1)/2)*8, go: false, ...look() };
      p.sp = 14 + rnd()*5; onZebra(p); s.busy++; peds.push(p);
    }
  }
  function onZebra(p){
    const z = p.s.z, q = p.q*p.side;
    p.x = z.x - z.uy*q + z.ux*p.along; p.y = z.y + z.ux*q + z.uy*p.along;
  }
  // Al terminar de cruzar siguen caminando por la vereda.
  function toSidewalk(p){
    // Se queda en la vereda donde terminó (la del tramo más cercano), sin saltar de lugar.
    const e = city.nearest(p.x, p.y).e, t = (p.x-e.x)*e.dx + (p.y-e.y)*e.dy, o = -(p.x-e.x)*e.dy + (p.y-e.y)*e.dx;
    p.s.busy--;
    Object.assign(p, { kind: 'vereda', e, t: Math.max(0, Math.min(e.len, t)), side: o > 0 ? 1 : -1,
      dir: rnd() < .5 ? 1 : -1, jit: Math.abs(o) - e.half - e.sw/2, sp: 7 + rnd()*5 });
    delete p.s;
  }
  // No avanza contra el auto del jugador.
  const facing = (p, x, y, car) => Math.hypot(car.x-x, car.y-y) < 13 && Math.hypot(car.x-x, car.y-y) < Math.hypot(car.x-p.x, car.y-p.y);

  function walk(p, dt, env){
    const old = { e: p.e, t: p.t, side: p.side, dir: p.dir, x: p.x, y: p.y };
    p.t += p.dir*p.sp*dt;
    if (p.kind === 'peatonal'){
      if (p.t < 0 || p.t > p.len){ p.dir = -p.dir; p.t = old.t; }
      onWalk(p);
    } else {
      if (p.t < 0 || p.t > p.e.len){
        const node = p.dir > 0 ? p.e.v : p.e.u, next = deg[node].length === 2 && deg[node].find(e => e !== p.e);
        if (next){                                    // la calle sigue: misma vereda en el tramo siguiente
          const hand = p.side*p.dir, dir = next.u === node ? 1 : -1;
          p.e = next; p.dir = dir; p.side = hand*dir; p.t = dir > 0 ? 0 : next.len;
        } else { p.dir = -p.dir; p.t = old.t; }
      }
      // Cada sentido va por su mano; quien se corrió de la vereda vuelve de a poco.
      const mano = p.side*p.dir*2.5, lejos = Math.abs(p.jit) > 3;
      p.jit += Math.max(-p.sp*dt, Math.min(p.sp*dt, mano - p.jit));
      onEdge(p);
      if (!lejos && !sidewalk(p.x, p.y, env)){ Object.assign(p, old); p.dir = -old.dir; return; }
    }
    if (facing(old, p.x, p.y, env.car)){ Object.assign(p, old); return; }
    p.step += dt;
  }
  function cross(p, dt, env){
    const { s } = p;
    if (!p.go){
      // Sale solo si la luz sigue en rojo (para los autos) hasta que termine de cruzar.
      const need = (p.far - p.q)/p.sp + .3;
      if (![0, need/2, need].every(t => city.lightState(s.L, s.axis, env.clock + t) === 'R')) return;
      p.go = true;
    }
    const x = p.x, y = p.y; p.q += p.sp*dt; onZebra(p);
    if (facing({ x, y }, p.x, p.y, env.car)){
      p.q -= p.sp*dt; onZebra(p);
      // Si el auto queda en el paso, a los 2 segundos pega la vuelta: no deja el tránsito trabado.
      p.wait = (p.wait || 0) + dt; if (p.wait > 2){ p.side = -p.side; p.q = -p.q; p.wait = 0; }
      return;
    }
    p.step += dt;
    // Si del otro lado todavía hay asfalto (la otra mano de una avenida), sigue hasta la vereda.
    if (p.q >= p.far){
      if (sidewalk(p.x, p.y, env)) toSidewalk(p);
      else if (p.q > p.far + 50){ p.gone = true; s.busy--; }    // no hay vereda de ese lado
    }
  }

  // Después de correrse, la posición nueva pasa a ser su lugar en la vereda, la peatonal o la senda.
  function reanchor(p){
    if (p.kind === 'cruce'){
      const z = p.s.z, dx = p.x-z.x, dy = p.y-z.y;
      p.q = (-dx*z.uy + dy*z.ux)*p.side; p.along = dx*z.ux + dy*z.uy;
    } else if (p.kind === 'peatonal'){
      const w = p.w, ux = (w.x1-w.x0)/p.len, uy = (w.y1-w.y0)/p.len, dx = p.x-w.x0, dy = p.y-w.y0;
      p.t = Math.max(0, Math.min(p.len, dx*ux + dy*uy)); p.off = -dx*uy + dy*ux;
    } else {
      const e = p.e, dx = p.x-e.x, dy = p.y-e.y;
      p.t = Math.max(0, Math.min(e.len, dx*e.dx + dy*e.dy));
      p.jit = (-dx*e.dy + dy*e.dx)*p.side - e.half - e.sw/2;
    }
  }
  // Si el auto quiere moverse y está frenado, quien lo tapa (adelante o atrás) se corre al costado.
  function dodge(p, dt, env){
    const { car } = env, fx = Math.sin(car.a), fy = -Math.cos(car.a), dx = p.x-car.x, dy = p.y-car.y;
    const lat = dy*fx - dx*fy;
    if (!env.driving || Math.abs(car.v) > 10 || Math.abs(dx*fx + dy*fy) > 16 || Math.abs(lat) > 9){ p.away = 0; return false; }
    p.away = p.away || (lat < 0 ? -1 : 1);
    const x = p.x - fy*p.away*24*dt, y = p.y + fx*p.away*24*dt;
    if (env.surfAt(x, y) === 3) p.away = -p.away;                  // pared: sale por el otro lado
    else { p.x = x; p.y = y; p.step += dt; reanchor(p); }
    return true;
  }

  let first = true;
  function update(dt, env){
    refresh(env);
    for (let i = peds.length-1; i >= 0; i--){
      const p = peds[i];
      if (!inView(p.x, p.y, env, 230)){ if (p.kind === 'cruce') p.s.busy--; peds.splice(i, 1); continue; }
      if (!dodge(p, dt, env)){ if (p.kind === 'cruce') cross(p, dt, env); else walk(p, dt, env); }
      if (p.gone) peds.splice(i, 1);
    }
    // Los que cruzaron se suman a la vereda: si sobran, se van los que no se ven.
    let sobran = peds.reduce((n, p) => n + (p.kind === 'vereda'), 0) - cupo;
    for (let i = peds.length-1; i >= 0 && sobran > 0; i--)
      if (peds[i].kind === 'vereda' && !inView(peds[i].x, peds[i].y, env, 8)){ peds.splice(i, 1); sobran--; }
    let nv = 0, np = 0;
    for (const p of peds) if (p.kind === 'vereda') nv++; else if (p.kind === 'peatonal') np++;
    for (let k = first ? 900 : 4; k > 0 && nv < cupo; k--){ const n = peds.length; spawnWalker(env, first); nv += peds.length - n; }
    for (let k = first ? 200 : 2; k > 0 && np < PROMENADE; k--){ const n = peds.length; spawnPromenade(env, first); np += peds.length - n; }
    let enSenda = peds.reduce((n, p) => n + (p.kind === 'cruce'), 0);
    for (const s of sendas)
      if (enSenda < MAX_CRUCE && !s.busy && inView(s.z.x, s.z.y, env, 140) && (first || !inView(s.z.x, s.z.y, env, 10))){ const n = peds.length; spawnGroup(s); enSenda += peds.length - n; }
    first = false;
  }
  // ¿Hay alguien cruzando justo delante de este vehículo? El tráfico lo espera.
  function blocking(c){
    const fx = Math.sin(c.a), fy = -Math.cos(c.a), reach = 17 + (c.long || 0);
    return peds.some(p => { if (p.kind !== 'cruce' || !p.go) return false;
      const dx = p.x-c.x, dy = p.y-c.y, z = dx*fx + dy*fy; return z > 4 && z < reach && Math.abs(dx*fy - dy*fx) < 8; });
  }
  return { update, blocking, sendas };
};
