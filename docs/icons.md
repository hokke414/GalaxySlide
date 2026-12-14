# GalaxySlide icons

The same names are listed for agents in [`skills/edit-glx/references/icons.md`](../skills/edit-glx/references/icons.md). Keep the two lists identical.

The `<icon>` element references a stable icon name. Icons are rendered as Lucide SVGs and are embedded automatically when exporting PPTX.

```html
<icon left="88" top="120" width="64" height="64" icon="rocket" color="$accent" stroke-width="1.8" />
```

## Available names

| | | | | | |
|---|---|---|---|---|---|
| `activity` | `alert-triangle` | `arrow-down-right` | `arrow-right` | `arrow-up-right` | `atom` |
| `award` | `bar-chart` | `battery` | `bell` | `book` | `bot` |
| `box` | `brain` | `briefcase` | `building` | `calculator` | `calendar` |
| `check` | `check-circle` | `chevron-right` | `clapper` | `clock` | `cloud` |
| `code` | `coffee` | `compass` | `cpu` | `credit-card` | `crown` |
| `database` | `dollar-sign` | `download` | `figma` | `file-code` | `flag` |
| `flame` | `flask` | `folder` | `gauge` | `gem` | `git-branch` |
| `github` | `globe` | `graduation-cap` | `heart` | `info` | `layers` |
| `layout` | `leaf` | `lightbulb` | `linkedin` | `lock` | `mail` |
| `map-pin` | `megaphone` | `message` | `microscope` | `monitor` | `moon` |
| `mouse-pointer-click` | `orbit` | `package` | `palette` | `pen-tool` | `pie-chart` |
| `play` | `rocket` | `ruler` | `search` | `server` | `settings` |
| `shield` | `shopping-cart` | `sliders` | `smartphone` | `sparkles` | `star` |
| `sun` | `target` | `telescope` | `terminal` | `thumbs-up` | `trophy` |
| `trending-up` | `users` | `wallet` | `wand-sparkles` | `wifi` | `zap` |

If an unknown name is used, the editor falls back to `sparkles`. Use `npm run glx -- icons [search]` to search the list from a terminal.
