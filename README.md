# KinoYomi Plugins Repository

Repositorio multi-plugin compatible con KinoYomi y Hedon Haven (Pelisplus, SoloLatino, PimpBunny, AnimeLatinoHD).

## Conectar este repositorio en tu app

Usa cualquiera de las siguientes URLs de índice en tu aplicación (KinoYomi / Hedon Haven):

- **Índice JSON (recomendado):** `https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins.json`
- **Alternativos:** `https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/repo.json` · `https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/index.json` · `https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins.yaml`

## Plugins incluidos

| Plugin | ID (`codeName`) | Versión | Descarga directa | SHA-256 |
| --- | --- | --- | --- | --- |
| Pelisplus | `com.angel4833.pelisplus` | `v0.3.0` | [plugin.zip](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/pelisplus/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/pelisplus/update.yaml) | `b6d402680b30...` |
| SoloLatino | `com.angel4833.sololatino` | `v0.3.3` | [plugin.zip](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/sololatino/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/sololatino/update.yaml) | `f8693196d220...` |
| PimpBunny | `com.angel4833.pimpbunny` | `v0.3.2` | [plugin.zip](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/pimpbunny/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/pimpbunny/update.yaml) | `3292ff8023bf...` |
| AnimeLatinoHD | `com.angel4833.animelatinohd` | `v0.7.0` | [plugin.zip](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/animelatinohd/plugin.zip) · [update.yaml](https://raw.githubusercontent.com/angel4833/kinoyomi-plugins/main/plugins/animelatinohd/update.yaml) | `a3eb4f9604b2...` |

## Compilar y actualizar el repositorio

```bash
# Usa automáticamente GITHUB_REPO o repo.config.json
GITHUB_REPO=tu-usuario/tu-repo npm run build:plugin
```

Al hacer push a GitHub, el workflow de GitHub Actions (`.github/workflows/build-plugins.yml`) recompila automáticamente todos los `plugin.zip`, actualiza los índices y publica los assets en GitHub Releases.
