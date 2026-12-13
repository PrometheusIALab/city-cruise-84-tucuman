/* Vehículos de emergencia vistos desde arriba, dibujo propio en píxeles. PrometheusIALab.
   Cada función devuelve dos cuadros (las luces alternan). El frente mira hacia arriba. */
window.VEHICULOS = (() => {
  function sprite(w, h, paint){
    return [0, 1].map(frame => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'), f = (a,b,ww,hh,col) => { x.fillStyle = col; x.fillRect(a,b,ww,hh); };
      paint(f, frame); return c;
    });
  }
  const ambulancia = () => sprite(12, 23, (f, n) => {
    f(0,3,1,4,'#151515'); f(11,3,1,4,'#151515'); f(0,16,1,4,'#151515'); f(11,16,1,4,'#151515');
    f(2,0,8,1,'#8a93a0'); f(1,1,10,7,'#e8ebef'); f(2,1,2,1,'#ffe98a'); f(8,1,2,1,'#ffe98a');     // trompa
    f(2,4,8,3,'#1d2b3a'); f(3,4,2,1,'#8fd0f0');                                                   // parabrisas
    f(1,8,10,15,'#b9bec6'); f(2,9,8,13,'#fbfbf8');                                                // caja
    f(1,9,1,13,'#e2562c'); f(10,9,1,13,'#e2562c');                                                // franjas
    f(5,12,2,8,'#1f7ac2'); f(2,15,8,2,'#1f7ac2');                                                 // cruz azul
    f(2,7,4,2, n ? '#ff3b30' : '#7d1c18'); f(6,7,4,2, n ? '#143a66' : '#3d9bff');                  // balizas
    f(2,22,2,1,'#ff6a5a'); f(8,22,2,1,'#ff6a5a');
  });
  const patrullero = () => sprite(10, 18, (f, n) => {
    f(0,3,1,4,'#151515'); f(9,3,1,4,'#151515'); f(0,12,1,4,'#151515'); f(9,12,1,4,'#151515');
    f(1,0,8,18,'#101a30'); f(2,1,6,16,'#1d2f57');
    f(2,0,2,1,'#ffe98a'); f(6,0,2,1,'#ffe98a');
    f(2,5,6,2,'#8fd0f0'); f(3,5,1,1,'#e8f8ff');                                                   // parabrisas
    f(1,7,8,6,'#f4f6f8');                                                                         // techo y puertas blancas
    f(2,9,3,2, n ? '#ff3b30' : '#7d1c18'); f(5,9,3,2, n ? '#1c3f80' : '#4aa3ff');                  // barral
    f(2,13,6,1,'#5f93b5'); f(3,15,4,1,'#f4f6f8');
    f(2,17,2,1,'#ff6a5a'); f(6,17,2,1,'#ff6a5a');
  });
  return { ambulancia, patrullero };
})();
