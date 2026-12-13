#!/usr/bin/env python3
"""Prepara una ilustración cenital (edificio o plaza) para el plano. PrometheusIALab.

Edificio (quita el fondo liso desde los bordes, recorta y reduce):
    python3 tools/recortar_ilustracion.py original.png maps/nombre.png
Plaza (recorta al cuadrado de la vereda, en píxeles del original):
    python3 tools/recortar_ilustracion.py original.png maps/nombre.png --caja x0 y0 x1 y1
Requiere: opencv-python y numpy.
"""
import argparse
import cv2
import numpy as np


def sin_fondo(im, tolerancia):
    borde = np.concatenate([im[:8].reshape(-1, 3), im[-8:].reshape(-1, 3),
                            im[:, :8].reshape(-1, 3), im[:, -8:].reshape(-1, 3)])
    fondo = np.median(borde, 0)
    cerca = (np.sqrt(((im.astype(np.float32) - fondo) ** 2).sum(2)) < tolerancia).astype(np.uint8)
    _, lab = cv2.connectedComponents(cerca, connectivity=4)
    afuera = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    alfa = (~np.isin(lab, list(afuera))).astype(np.uint8) * 255
    alfa = cv2.morphologyEx(alfa, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    _, lab, datos, _ = cv2.connectedComponentsWithStats(alfa)
    mayor = 1 + np.argmax(datos[1:, 4])
    alfa = np.where(lab == mayor, 255, 0).astype(np.uint8)
    x, y, w, h = datos[mayor, :4]
    return np.dstack([im, alfa])[y:y + h, x:x + w]


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('entrada')
    p.add_argument('salida')
    p.add_argument('--caja', type=int, nargs=4, metavar=('X0', 'Y0', 'X1', 'Y1'))
    p.add_argument('--lado', type=int, default=256)
    p.add_argument('--tolerancia', type=float, default=30)
    a = p.parse_args()
    im = cv2.imread(a.entrada)
    if im is None:
        raise SystemExit('No se pudo leer ' + a.entrada)
    if a.caja:
        x0, y0, x1, y1 = a.caja
        out = cv2.resize(im[y0:y1, x0:x1], (a.lado, a.lado), interpolation=cv2.INTER_AREA)
    else:
        out = sin_fondo(im, a.tolerancia)
        h, w = out.shape[:2]
        s = a.lado / max(w, h)
        out = cv2.resize(out, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(a.salida, out)


if __name__ == '__main__':
    main()
