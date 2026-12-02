# Third-party material

Standard libraries are listed in `package.json`. Bundled assets that are not code:

| Asset | Source | Licence | Location |
|---|---|---|---|
| IBM Plex Mono 400, 600 (latin subset, woff2) | `@fontsource/ibm-plex-mono` 5.3.0, from IBM Plex | SIL OFL 1.1 | `public/fonts/ibm-plex-mono-latin-*.woff2`, licence in `public/fonts/OFL-ibm-plex-mono.txt` |
| Noto Sans 400, 600 (latin subset, woff2) | `@fontsource/noto-sans` 5.3.0, from the Noto Project | SIL OFL 1.1 | `public/fonts/noto-sans-latin-*.woff2`, licence in `public/fonts/OFL-noto-sans.txt` |

The font files were copied once from the npm packages (not added as dependencies). Japanese text uses the system Japanese font (Hiragino, Yu Gothic or Noto Sans CJK JP): a Japanese web font is several megabytes and is not worth precaching.
