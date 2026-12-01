rpg-cards
=========

RPG spell/item/monster card generator

Preview
=======

Click [here](https://mephitrpg.github.io/rpg-cards/) for a live preview of this generator.

Documentation
=============

Click [here](https://mephitrpg.github.io/rpg-cards/documentation.html) to read the documentation.

Forum
=====

Click [here](https://github.com/mephitrpg/rpg-cards/discussions) for project updates or to start a discussion.


## Quick start

Use Node.js 24 with npm, the same version as CI. If you need a checkout, clone the fork and enter its directory.

```sh
git clone https://github.com/brewern5/rpg-cards.git
cd rpg-cards
```

Run these commands in the repository root.

```sh
npm ci
npm run build
npx playwright install chromium
npm run pdf -- --deck decks/players/example-player.json
```

Open `dist/pdf/example-player.pdf`. It contains two Daggers on one front page and one mirrored back page. Use the [print settings](#print-settings) below for duplex printing.

`npm run build` downloads the icon assets and font, and adds PNG or SVG files from `resources/custom-icons/`. Run it again after adding a custom icon, then refresh the editor. [Game Icons](https://game-icons.net/) · [Game-icons font](https://seiyria.com/gameicons-font/)

On Linux, use `npx playwright install --with-deps chromium` if Chromium needs system dependencies.

### Use the browser editor

1. After `npm ci` and `npm run build`, run `npm start` and open [http://localhost:8080](http://localhost:8080), or use the port shown in the terminal.
2. In **File**, choose **Add sample** or **Open** an editor-saved deck.
3. In **Page**, choose **US letter** and **Poker US**. Set **Cards/page** to 3 × 3 and both **Bleed** fields to `0mm`. Select **Double sided** and enable **Crop marks**.
4. Click **Generate**. Print the output tab with the settings below, or use **Save as PDF** in the print dialog.

## Print settings

| Setting | Value |
| --- | --- |
| Paper | US Letter, 8.5 × 11 in, portrait |
| Scale | Actual size or 100% |
| Margins | None when printing from the browser |
| Background graphics | On when printing from the browser |
| Headers and footers | Off when printing from the browser |
| Two-sided printing | Flip on the long edge |

The default `letter-poker-3x3` preset fits up to nine 2.5 × 3.5 in cards per side with crop marks and zero bleed. Print one test sheet, measure a card between the crop marks, and check front-to-back alignment before printing the rest. Use `--arrangement front_only` when you only need the fronts. The `letter-poker-3x3-bleed` preset adds 2 mm total bleed in each dimension. Its outer crop marks can extend beyond the printable area.

Generating a PDF
================

After setup, pass an editor-saved deck JSON file directly to `pdf`.

```sh
npm run pdf -- tools/fixtures/sample-deck.json
```

The example writes `dist/pdf/sample-deck.pdf`. Use `--deck` for a saved selection that uses the format described under [Decks](#decks).

To print a weapon directly from the game data, use `--card`. Each weapon card names the ability modifier in each roll formula and prints the full mastery effect. Apply the mastery if your character has Weapon Mastery with that weapon. The Dagger shows its Finesse rule and Nick effect on the front. Property cards print only when explicitly selected. Weight and cost are hidden by default. Add `--show-weight-cost` to print them on the weapon card.

```sh
npm run pdf -- --card weapon:dagger
npm run pdf -- --card weapon:dagger --show-weight-cost
npm run pdf -- --card weapon:dagger --no-reference-cards
npm run pdf -- --card 'property:*' --card 'mastery:*'
```

Repeat `--card` to select more cards. Use `weapon:<id>` for weapons, `property:<id>` for weapon properties, and `mastery:<id>` for weapon masteries. Quote `property:*` or `mastery:*` to select all references of that kind. When a player already has the references, use `--no-reference-cards` to print only the cards you explicitly select.

Use `npm run compile -- --card weapon:dagger` to save the same deck as editor JSON in `dist/cards/`.

Use `npm run pdf -- --card armor:chain-mail` for one armor card or `npm run pdf -- --deck decks/categories/armor.json` for all SRD armor and the shield. The cards show AC, any Dexterity cap, any Strength threshold and speed penalty, Stealth disadvantage where applicable, donning and doffing times, and armor training. Add `--show-weight-cost` to print weight and cost.

Use `npm run pdf -- --card spell:revivify` for one spell or `npm run pdf -- --deck decks/categories/spell-pilot.json` for the five-spell SRD pilot deck. Spell cards include level, school, casting time, range, components, duration, and the full effect. Longer effects can continue on the back in duplex output. The overflow check reports any spell that still clips and identifies its source record.

Use `magic-item:<id>` to select a magic item or quote `magic-item:*` to select all magic items. A magic item based on a weapon includes that weapon’s mastery reference by default. Compile, PDF, and check accept `--data <dir>` to select a different data directory for `--card` or `--deck`.

```sh
npm run pdf -- --data tools/fixtures/data-valid --card magic-item:moonlight-dagger
```

Compile writes the front layout to editor JSON. When rendering directly from records, PDF and overflow checking can move a long effect and its charges onto a continuation back. Use double-sided output for these cards. The tools report an error if the continuation still clips.

### Decks

Use `--deck` to print a saved selection and its print options. For a player deck, copy `decks/players/example-player.json`, give it a name, and adjust the cards and print options.

```sh
npm run pdf -- --deck decks/players/example-player.json
npm run pdf -- --deck decks/categories/simple-weapons.json --arrangement front_only
npm run pdf -- --deck decks/categories/martial-weapons.json
npm run pdf:all
```

A deck file has a `name`, a `cards` array, and an optional `print` object. The `cards` array accepts three kinds of entry.

- A ref such as `"weapon:dagger"`, `"armor:shield"`, or `"spell:fire-bolt"` selects one card. Wildcards such as `"spell:*"` select all records of that kind. The template types that support wildcards are armor, spell, property, mastery, and magic item.
- An entry such as `{ "ref": "weapon:dagger", "count": 2 }` sets the number of copies. Repeat the same weapon, armor, or item ref to add copies. Reference cards appear once each.
- A query such as `{ "select": "spell", "where": { "level": 0 } }` selects records whose top-level fields match exactly. Queries support `weapon`, `armor`, `spell`, `property`, `mastery`, and `magic-item`. They preserve the counts of cards already selected.

Print defaults are `preset: "letter-poker-3x3"`, `arrangement: "doublesided"`, `show_weight_cost: false`, and `reference_cards: true`. The deck’s `print` settings override the preset defaults. CLI flags such as `--preset`, `--arrangement`, `--show-weight-cost`, and `--no-reference-cards` take precedence over the deck settings. Explicitly selected reference cards still print with `--no-reference-cards`.

`npm run validate` and `npm run check` discover decks recursively under `decks/`. `npm run pdf:all` writes one PDF per deck to `dist/pdf/`. If deck filenames repeat in different folders, those PDFs keep the folder paths to avoid overwriting one another.

### Checking for overflow

Run `npm run check` to validate the game data and deck files and check the sample, example decks, and fixtures for clipping. The sample fixture intentionally clips `Unspeakable Vessel`. To check your own decks, use `--deck` for a saved selection or pass an editor-saved JSON file directly.

```sh
node tools/check.mjs my-deck.json another-deck.json
node tools/check.mjs --deck decks/players/example-player.json
```

Use the same `--preset` and `--arrangement` options as for PDF generation. The check exits with an error for clipped text or cards outside the page. It writes a JSON report and screenshots to `dist/report/`, with zero-based indices that match the cards in each deck file.

### Game data

Run `npm run validate` to check the SRD and homebrew JSON files. Use `npm run validate -- --data <dir>` for a separate data directory. See the [homebrew example](data/custom/README.md) for the file format.

### Continuous integration

The **Check card decks** workflow runs on pull requests and pushes to `master`. It builds or restores the icons, runs `npm run check:ci`, and generates the deck PDFs. The local `npm run check` runs the same suite with missing icons treated as warnings. CI treats missing icons as errors.

Open the workflow run and look under **Artifacts** for `pdfs` and `overflow-report`. The report includes JSON findings and screenshots. CI uploads any files it produced even when a check fails and keeps them for 14 days.

To host the editor, serve the built `generator/` directory from a static host. The GitHub Pages workflow on this fork runs manually after Pages is configured.

## SRD 5.2 attribution

This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

Support
=======

[Robert](https://github.com/crobi), the original author, is no longer maintaining the project. It is now maintained by [jure](https://github.com/mephitrpg) in his spare time, so updates may be infrequent.
Replies to questions, requests, and bug reports may also take some time.

Cloud integration
=================

The hosted generator can support Dropbox without using a shared Dropbox app. Each
user can create and configure their own Dropbox app, then connect it from the
generator. This keeps each user's Dropbox authorization separate.

FAQ
=====================

- What browsers are supported?
  - A modern browser (Chrome, Edge, Safari).
  - IE and Firefox are not supported (Firefox due to privacy concerns).
- Cards are generated without icons and background colors, what's wrong?
  - Run `npm run build` to generate the icons, and enable **Background graphics** in the browser print dialog. See [Print settings](#print-settings).
- The layout of the cards is broken (e.g., cards are placed outside the page), what's wrong?
  - Check your page size, card size, and cards/page settings. If you ask the generator to place 4x4 poker-sized cards on a A4 paper, they won't fit and they will overflow the page.

License
=======

This generator is provided under the terms of the MIT License.

Icons are made by various artists, available at [http://game-icons.net](http://game-icons.net).
They are provided under the terms of the Creative Commons 3.0 BY license.
