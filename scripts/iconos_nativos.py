"""Genera iconos y pantallas de carga de la app nativa (Android e iOS) con el mismo dibujo que la web.

Uso (desde la raíz del proyecto, después de «npx cap add»): python scripts/iconos_nativos.py
"""
import glob
import os

from PIL import Image, ImageDraw

# Verde de la bandera de Valverde, blanco cal y oro del escudo.
VERDE, CAL, ORO = (30, 91, 67), (250, 248, 243), (212, 162, 60)
RES = 'android/app/src/main/res'


def bandera(d, o, u, color_mastil=CAL, color_punto=ORO):
    """El símbolo: un mástil con banderín y un punto de oro, en una rejilla de 64 unidades."""
    p = lambda x, y: (o[0] + x * u, o[1] + y * u)
    d.rounded_rectangle((*p(19.5, 14), *p(24.5, 52)), radius=int(2.5 * u), fill=color_mastil)
    d.polygon([p(24, 15), p(46, 15), p(40, 23), p(46, 31), p(24, 31)], fill=color_mastil)
    d.ellipse((*p(39, 41), *p(49, 51)), fill=color_punto)


def icono(lado, escala=1.0, redondeo=0.0, fondo=VERDE):
    s = lado * 4
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if fondo:
        if redondeo >= 0.5:
            d.ellipse((0, 0, s, s), fill=fondo)
        else:
            d.rounded_rectangle((0, 0, s, s), radius=int(s * redondeo), fill=fondo)
    u = s / 64 * escala
    o = ((s - 64 * u) / 2, (s - 64 * u) / 2)
    bandera(d, o, u)
    return img.resize((lado, lado), Image.LANCZOS)


def carga(ancho, alto):
    """Pantalla de carga: fondo cal y el icono en el centro."""
    img = Image.new('RGB', (ancho, alto), CAL)
    lado = int(min(ancho, alto) * 0.28)
    ic = icono(lado, 1.0, 0.22)
    img.paste(ic, ((ancho - lado) // 2, (alto - lado) // 2), ic)
    return img


# ——— Android ———
DENSIDADES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for nombre, f in DENSIDADES.items():
    carpeta = f'{RES}/mipmap-{nombre}'
    icono(int(48 * f), 1.0, 0.22).save(f'{carpeta}/ic_launcher.png')
    icono(int(48 * f), 1.0, 0.5).save(f'{carpeta}/ic_launcher_round.png')
    # Icono adaptable: 108 dp con el dibujo dentro de la zona segura (66 dp); el fondo lo pone el color.
    icono(int(108 * f), 66 / 108 * 0.95, fondo=None).save(f'{carpeta}/ic_launcher_foreground.png')

for ruta in glob.glob(f'{RES}/drawable*/splash.png'):
    ancho, alto = Image.open(ruta).size
    carga(ancho, alto).save(ruta)

with open(f'{RES}/values/ic_launcher_background.xml', 'w', encoding='utf-8', newline='\n') as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1E5B43</color>\n</resources>\n')

# Icono pequeño de las notificaciones: silueta blanca (Android la tiñe).
with open(f'{RES}/drawable/ic_stat_aviso.xml', 'w', encoding='utf-8', newline='\n') as f:
    f.write('''<?xml version="1.0" encoding="utf-8"?>
<!-- Silueta del banderín para la barra de notificaciones. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="64" android:viewportHeight="64">
    <path android:fillColor="#FFFFFFFF" android:pathData="M19.5,16.5 a2.5,2.5 0 0 1 5,0 v33 a2.5,2.5 0 0 1 -5,0 Z" />
    <path android:fillColor="#FFFFFFFF" android:pathData="M24,15 H46 L40,23 L46,31 H24 Z" />
    <path android:fillColor="#FFFFFFFF" android:pathData="M44,41 a5,5 0 1 1 0,10 a5,5 0 1 1 0,-10 Z" />
</vector>
''')

# ——— iOS ———
icono(1024, 1.0, 0.0).convert('RGB').save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
for ruta in glob.glob('ios/App/App/Assets.xcassets/Splash.imageset/*.png'):
    carga(2732, 2732).save(ruta)

print('Iconos y pantallas de carga generados.')
