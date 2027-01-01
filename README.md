# KinoYomi Plugins Repository

Repositorio multi-plugin compatible con KinoYomi y Hedon Haven (Pelisplus, SoloLatino, PimpBunny, AnimeLatinoHD).

## Conectar este repositorio en KinoYomi / Hedon Haven

> **Importante:** El repositorio de GitHub debe ser **Público** para que la app pueda descargar el índice y los `.zip` desde `raw.githubusercontent.com`.

- **Índice principal (formato Plugin-x / KinoYomi):** `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/plugins.json`
- **Índice alternativo:** `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/index.json` · `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins.json`

## Plugins incluidos

| Plugin | ID (`codeName`) | Versión | Descarga directa | SHA-256 |
| --- | --- | --- | --- | --- |
| Pelisplus | `com.angel4833.pelisplus` | `v0.3.0` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/pelisplus/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/pelisplus/update.yaml) | `70dffb09742a...` |
| SoloLatino | `com.angel4833.sololatino` | `v0.3.3` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/sololatino/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/sololatino/update.yaml) | `3877deb20269...` |
| PimpBunny | `com.angel4833.pimpbunny` | `v0.3.2` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/pimpbunny/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/pimpbunny/update.yaml) | `062f13f33bee...` |
| AnimeLatinoHD | `com.angel4833.animelatinohd` | `v0.7.0` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/animelatinohd/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/public/repo/animelatinohd/update.yaml) | `d79703d2914a...` |

## Compilar y actualizar el repositorio

```bash
bun run build:plugin
```

Al hacer push a GitHub, el workflow (`.github/workflows/build-plugins.yml`) recompila automáticamente todos los plugins con Bun y actualiza `public/repo/`, los índices y GitHub Releases.
