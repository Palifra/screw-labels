# Contributing

Thank you for helping. Small changes are as welcome as large ones. If you do not write code, open an [issue](https://github.com/Palifra/screw-labels/issues): a missing size, a wrong number or a better word is already a help.

For a larger change, open an issue first, so that we agree on it before you spend time on it.

## Run it from the code

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm ci
npm run build      # the page
npm start          # the program, on http://localhost:4912
```

While you work on the page, run `npm start` and `npm run dev` side by side and open the address that Vite prints.

The tests need no printer, they bring a simulated one:

```bash
npm run check      # types
npm test           # core and server
npm run test:e2e   # in a browser, needs Microsoft Edge and a fresh npm run build
```

GitHub runs the same checks on every pull request.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/core` | Catalogue, drawings, labels, ZPL and DXF. Plain functions that need neither Node.js nor a browser. |
| `src/core/lang` | All texts, one file per language. |
| `src/server` | The small server: settings, history and talking to the printer. No framework. |
| `src/web` | The page. No framework. |
| `packaging`, `install.sh`, `Dockerfile` | Installers. |
| `tests` | `core` and `server` with Vitest, `e2e` with Playwright. |

A selection becomes a label like this: `selection.ts` fills in the sizes, `geometry.ts` draws the part, `facts.ts` and `label.ts` lay out the label, the page turns it into dots (`raster.ts`) and `zpl.ts` packs the dots for the printer.

## Add a size

Sizes are rows in `src/core/catalog.ts` and `src/core/catalog-extra.ts`. The comment above each table, or above the function that reads it, says what the numbers mean. For DIN 912:

```ts
// d, head, height, drive, shortest and longest length
[8, 13, 8, hexIn(6), 10, 150],
```

Take the numbers from a table you can link to, and add the address to `sources` of that type. If a number is an estimate or the tables disagree, write it down in [docs/catalog-sources.md](docs/catalog-sources.md).

## Add a type

1. Add the type to `catalog-extra.ts`. Use an existing `shape` if one fits.
2. Add its name to every file in `src/core/lang`: the name on the screen and the name on the label.
3. If it needs a new drawing, add it to `shapes.ts`, or to `shapes-lift.ts` for eyes and rope.

Run `npm test`. The tests go through the whole catalogue: they check the sizes, the drawings and whether the text fits on all label sizes in all languages.

## Add a language

1. Copy `src/core/lang/en.ts` to a file with the code of the language and translate it.
2. Add it to `LANGUAGES` in `src/core/i18n.ts`.
3. If the letters are not Latin or Cyrillic, the font needs them as well: see `scripts/font-metrics.ts`, `src/web/main.ts` and `src/web/raster.ts`.

The tests find missing texts and names that are too long for a label. Names on a label have only a few millimetres, so short is better than complete. Use the words people say in a workshop.

## Code

- TypeScript that Node.js runs as it is, so no enums and no parameter properties.
- Comments are in English and say why, not what.
- A change in behaviour comes with a test.
- Every new dependency needs a good reason; the installed program has only two, and both are for the page.

By contributing you agree that your work is published under the [MIT licence](LICENSE).

## Make the installers

```bash
npm run build
npm run package                # build/screw-labels.tar.gz, for install.sh --from
npm run package -- --windows   # also build/ScrewLabels-Setup.exe, needs Inno Setup 6
```

A release is made by GitHub when a tag such as `v1.2.3` is pushed. It must match `version` in `package.json`.
