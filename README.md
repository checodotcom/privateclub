# 🎵 Private Club — Music Blog

Blog personal de música con estética Windows 95, construido con [Eleventy (11ty)](https://11ty.dev).

## Estructura del proyecto

```
privateclub/
├── src/
│   ├── _layouts/
│   │   ├── base.njk       ← Layout principal (taskbar, sidebar, header)
│   │   └── post.njk       ← Layout para posts individuales
│   ├── posts/
│   │   ├── posts.njk      ← Página /posts/ (lista de todos)
│   │   └── *.md           ← Tus posts aquí
│   ├── css/
│   │   └── win95.css      ← Todos los estilos Windows 95
│   ├── index.njk          ← Homepage
│   ├── about.njk          ← Página About
│   └── tags.njk           ← Página de tags
├── .eleventy.js           ← Configuración de 11ty
└── package.json
```

## Instalación

```bash
npm install
```

## Comandos

```bash
npm run build   # Genera el sitio en ./_site/
npm start       # Servidor local en http://localhost:8080
```

## Escribir un nuevo post

Crea un archivo `.md` en `src/posts/`:

```markdown
---
layout: post.njk
title: "Nombre del álbum o tema"
date: 2024-12-01
tags:
  - posts
  - ambient
  - electronic
excerpt: "Descripción corta que aparece en la lista de posts."
---

Contenido del post aquí en Markdown...
```

### Tags disponibles
`ambient` · `electronic` · `jazz` · `noise` · `post-punk` · `experimental` · `world`

(Puedes agregar los que quieras — se crean automáticamente)

## Personalización

- **Sidebar "Now Playing"** → edita `src/_layouts/base.njk`, busca `np-track`
- **Marquee de arriba** → edita el texto en `base.njk`, busca `marquee-inner`
- **Color acento** (magenta neón) → en `win95.css`, busca `--accent`
- **Paleta** → todas las variables CSS están al inicio de `win95.css`

## Deploy

El output es estático (carpeta `_site/`). Compatible con:
- GitHub Pages
- Netlify (`npm run build`, publish dir: `_site`)
- Vercel
- Cualquier hosting estático

## Avisos de Radio en vivo

El sitio escucha /radio-events mediante una conexión de eventos. Icecast envía
el estado cuando se conecta o desconecta Mixxx. El audio sigue en /live. El
sitio usa esas rutas en el mismo dominio de Funnel de la radio por defecto.
Si cambias la URL de audio, configura también RADIO_EVENTS_URL en Eleventy.

En Ubuntu, copia los dos archivos de ops y ejecuta desde esa carpeta:

```sh
sudo install -d /usr/local/lib/privateclub
sudo install -m 0755 radio-events.py /usr/local/lib/privateclub/radio-events.py
sudo ln -s /usr/local/lib/privateclub/radio-events.py /usr/local/lib/privateclub/source-start
sudo ln -s /usr/local/lib/privateclub/radio-events.py /usr/local/lib/privateclub/source-end
sudo install -m 0644 privateclub-radio-events.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now privateclub-radio-events
```

En /etc/icecast2/icecast.xml, añade las dos opciones al bloque del mount
/privateclub.mp3. Si ya existe ese bloque, reutilízalo. Si Icecast usa otro
usuario, grupo o mount, ajusta el servicio para que el proceso y los hooks
compartan usuario y mount. Luego recarga la configuración con
sudo systemctl reload icecast2.

```xml
<mount>
    <mount-name>/privateclub.mp3</mount-name>
    <on-connect>/usr/local/lib/privateclub/source-start</on-connect>
    <on-disconnect>/usr/local/lib/privateclub/source-end</on-disconnect>
</mount>
```

Publica la ruta de eventos en el nodo de Tailscale que ya sirve el audio.
Comprueba que el comando de estado muestre /live y /radio-events. Si /live
seguía en una sesión de terminal en primer plano, puedes volver a configurarlo
en segundo plano con el segundo comando. Abre la URL pública de /radio-events
con curl -N y conecta y desconecta Mixxx. Debes recibir el estado inicial y
los cambios de estado.

```sh
sudo tailscale funnel --bg --set-path=/radio-events http://127.0.0.1:8090
# Solo si /live no figura en el estado:
sudo tailscale funnel --bg --set-path=/live http://127.0.0.1:8000/privateclub.mp3
tailscale funnel status
```
