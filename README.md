# ColorPlates

Juego de acomodar colores para niños, hecho con HTML, CSS y JavaScript puro. Corre en el navegador del celular sin instalar nada.

## Cómo se juega

- En cada plato caben 4 piezas. La cantidad de platos depende del nivel.
- Arrastra la pieza de arriba de un plato y suéltala en otro.
- Solo puedes soltarla en un plato vacío o encima de una pieza del mismo color.
- Ganas cuando cada plato tiene 4 piezas del mismo color.

También se puede jugar con toques: toca un plato para levantar su pieza y luego toca el plato a donde quieres moverla.

## Niveles

En ⚙️ **Configuración** se elige el nivel. Cada nivel agrega platos y colores, y siempre sobran 2 platos de espacio para poder mover:

| Nivel | Platos | Colores |
|---|---|---|
| 1 | 5 | 3 |
| 2 | 6 | 4 |
| 3 | 7 | 5 |
| 4 | 8 | 6 |
| 5 | 10 | 8 |
| 6 | 12 | 10 |

En Configuración también está el interruptor **🎵 Música**, que reproduce o pausa una música de fondo chillwave instrumental (`music.mp3`) que se repite en bucle sin cortes. Empieza con el primer toque, porque los navegadores no dejan sonar audio antes. El botón 🔇 también la silencia, y se pausa cuando la app queda en segundo plano.

Al ganar aparece el botón **Siguiente nivel**. El nivel elegido se guarda en el celular. Los platos se acomodan solos y cambian de tamaño para que siempre quepan en la pantalla.

Para cambiar los niveles, edita el arreglo `LEVELS` al inicio de `game.js`.

## Botones

| Botón | Qué hace |
|---|---|
| ↩️ | Deshacer la última jugada |
| 💡 | Pista: la pieza que conviene mover se mueve y el plato destino brilla |
| 🔄 | Juego nuevo |
| 🔊 | Activar o quitar el sonido (efectos y música) |

Si el niño se queda quieto unos segundos, aparece una pista sola. Cada juego nuevo se revisa con un solucionador para asegurar que tenga solución.

## Jugar en el celular (GitHub Pages)

El juego se publica solo en **https://devjuliovilla.github.io/ColorPlates/** cada vez que hay cambios en `main` (workflow `.github/workflows/pages.yml`).

La primera vez: en GitHub ve a **Settings → Pages** y en **Source** elige **GitHub Actions**. En el celular puedes usar "Agregar a pantalla de inicio" para abrirlo como app.

## Probarlo en tu computadora

Abre `index.html` en el navegador. Para verlo en el celular desde tu red local:

```bash
python3 -m http.server 8000
```

Luego abre `http://IP-DE-TU-COMPU:8000` en el celular.

## Publicarlo con GitHub Pages

1. En el repositorio entra a **Settings → Pages**.
2. En **Source** elige **Deploy from a branch**, rama `main` y carpeta `/ (root)`.
3. Guarda. En uno o dos minutos queda en `https://devjuliovilla.github.io/ColorPlates/`.

En el celular se puede usar "Agregar a pantalla de inicio" para abrirlo como app.

## Archivos

- `index.html` — estructura de la página
- `style.css` — diseño, colores y animaciones
- `game.js` — lógica del juego, arrastre, sonidos, pistas y celebraciones
- `manifest.webmanifest` e `icon.svg` — para instalarlo como app
