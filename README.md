# KinoYomi Plugins Repository

Repositorio multi-plugin compatible con KinoYomi y Hedon Haven (Pelisplus, SoloLatino, PimpBunny, AnimeLatinoHD).

## Conectar este repositorio en tu app

Usa cualquiera de las siguientes URLs de índice en tu aplicación (KinoYomi / Hedon Haven):

- **Índice JSON (recomendado):** `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins.json`
- **Alternativos:** `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/repo.json` · `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/index.json` · `https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins.yaml`

## Plugins incluidos

| Plugin | ID (`codeName`) | Versión | Descarga directa | SHA-256 |
| --- | --- | --- | --- | --- |
| Pelisplus | `com.angel4833.pelisplus` | `v0.3.0` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/pelisplus/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/pelisplus/update.yaml) | `7e3ab484e7dd...` |
| SoloLatino | `com.angel4833.sololatino` | `v0.3.3` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/sololatino/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/sololatino/update.yaml) | `32dedf9715bf...` |
| PimpBunny | `com.angel4833.pimpbunny` | `v0.3.2` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/pimpbunny/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/pimpbunny/update.yaml) | `0134b0138c13...` |
| AnimeLatinoHD | `com.angel4833.animelatinohd` | `v0.7.0` | [plugin.zip](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/animelatinohd/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/Plugins-alfa/main/plugins/animelatinohd/update.yaml) | `b7de4c9915a2...` |

## Compilar y actualizar el repositorio

```bash
# Usa automáticamente GITHUB_REPO o repo.config.json
GITHUB_REPO=tu-usuario/tu-repo npm run build:plugin
```

Al hacer push a GitHub, el workflow de GitHub Actions (`.github/workflows/build-plugins.yml`) recompila automáticamente todos los `plugin.zip`, actualiza los índices y publica los assets en GitHub Releases.
