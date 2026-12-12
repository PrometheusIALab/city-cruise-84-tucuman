# Manzanas de ciudad vistas desde arriba

Desarrollado por PrometheusIALab · prometheusialab.com · © 2026 PrometheusIALab

Método y código para que un plano cenital en canvas 2D se vea como ciudad. Pensado para reutilizar en otros proyectos.

## Cómo se trabaja (metodología)

1. Elegir una **manzana piloto**: visible, chica, sin edificios especiales ni peatonales.
2. Acordar el estilo antes de programar.
3. Hacer **varios prototipos** por código, con un selector en el link de prueba, y aprobarlos por separado.
4. Convertir lo aprobado en un generador con variaciones y aplicarlo a todo el plano.
5. Probar en el teléfono con el link de prueba. A `main` solo con el OK.
6. Registrar en la bitácora y en este documento.

Prototipos de este proyecto (12/12/2026): A centro comercial, B torres, C galería, D casco antiguo. El autor eligió **A como base con torres de B en algunas manzanas**. El código de C y D no se conserva.

## Código: `maps/manzanas.js`

No depende del juego. En navegador queda en `window.Manzanas`; en Node, `require`.

| Función | Qué hace |
|---|---|
| `rects(isFree, ancho, alto, celda=3, min=24)` | Devuelve rectángulos `{x,y,w,h}` que cubren las zonas libres. Sirve con manzanas torcidas o partidas. |
| `plan(rect, centro)` | Variaciones repetibles según la posición: disposición, paleta, cantidad de torres. `centro` de 0 a 1 sube la chance de torres. |
| `draw(g, w, h, plan)` | Pinta la manzana en `(0,0,w,h)` sin salirse. |

Uso mínimo:

```js
for (const r of Manzanas.rects(libre, ancho, alto)) {
  g.save(); g.translate(r.x, r.y); g.beginPath(); g.rect(0, 0, r.w, r.h); g.clip();
  Manzanas.draw(g, r.w, r.h, Manzanas.plan(r, 0.5));
  g.restore();
}
```

`libre(x, y)` lo define cada proyecto. Acá: dentro del perímetro, ni asfalto ni vereda, fuera de plazas, peatonales y edificios emblemáticos (`paint` en `maps/vector-city.js`).

## Qué varía

- Disposición: `anillo` (frentes y patio central), `filas` o `columnas` (lotes en tiras, cambia el sentido).
- 3 paletas de azoteas, anchos de lote, toldos, tanques, aires, claraboyas y alturas.
- Torres: 0, 1 o 2, con fachada visible. Franjas de menos de 56 px: una sola hilera.
- La sombra siempre cae igual (luz del noroeste). Por eso se varía la disposición y no se rota el dibujo.

## Reglas

- Nada sobre asfalto, vereda, sendas, flechas ni nombres: lo garantiza `libre` y lo controla `tests/vector.test.js`.
- Los toldos quedan dentro de la manzana.
- Se pinta una sola vez sobre el plano, sin escalar ni rotar imágenes (ver bitácora, problemas en celulares).
