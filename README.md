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


Installation and Updating
=========================

This project consists almost exclusively of static HTML/CSS/JavaScript files, but it needs to be build at least one time to work.

The build will update /generator/icons folder with content from:
- The [game-icons](http://game-icons.net) project.
- Fonts from the [gameicons-font](https://seiyria.com/gameicons-font) project.
- And any .png or .svg files you have added to ./resources/custom-icons (you must build the project and refresh the page in the browser in order to use them).

To setup or update this project:

1. Checkout this GIT repository
2. Make sure you have [Node.js](https://nodejs.org/) installed. The Node installation usually bundles the `npm` command-line interface. We strongly recommend using a Node version manager like [nvm](https://github.com/nvm-sh/nvm) to install Node.js and npm.
3. Open the Terminal (or Command Prompt for Windows)
4. Go to the repository folder
4. Run `npm install`

To build this project:

- Run `npm run build`

To lanunch the generator locally on your browser:

- Run `npm start` to run the local HTTP server, then open one of the indicated URLs (e.g. http://localhost:8080) in your browser. Please use localhost instead of other aliases, since it is treated as a [secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts). This enables access to more advanced JavaScript features.

To deply the generator into a website:

- Deploy the content of the `./generator` folder to your server (i.e. using an FTP client)

Generating a PDF
================

From the repository root, install the dependencies and Chromium, then pass an editor-saved deck JSON file to `pdf`.

```sh
npm ci
npx playwright install chromium
npm run pdf -- tools/fixtures/sample-deck.json
```

The example writes `dist/pdf/sample-deck.pdf`. The default preset lays out poker-size cards on US Letter with crop marks and alternating front and back pages. Print double-sided PDFs at actual size and flip on the long edge. Use `--arrangement front_only` for fronts only. Run `npm run build` before rendering decks that use icons.

To print a weapon directly from the game data, use `--card`. Weapon cards show stats and name their properties and mastery. The full rules print on separate reference cards, once per deck. The dagger deck includes Finesse, Light, Range, Thrown, and Nick. Weight and cost are hidden by default. Add `--show-weight-cost` to print them on the weapon card.

```sh
npm run pdf -- --card weapon:dagger
npm run pdf -- --card weapon:dagger --show-weight-cost
npm run pdf -- --card weapon:dagger --no-reference-cards
npm run pdf -- --card 'property:*' --card 'mastery:*'
```

Repeat `--card` to select more cards. Use `weapon:<id>` for weapons, `property:<id>` for weapon properties, and `mastery:<id>` for weapon masteries. Quote `property:*` or `mastery:*` to select all references of that kind. When a player already has the references, use `--no-reference-cards` to print only the cards you explicitly select.

Use `npm run compile -- --card weapon:dagger` to save the same deck as editor JSON in `dist/cards/`.

Use `magic-item:<id>` to select a magic item or quote `magic-item:*` to select all magic items. A magic item based on a weapon shares that weapon’s reference cards. Compile, PDF, and check accept `--data <dir>` to select a different data directory for `--card` or `--deck`.

```sh
npm run pdf -- --data tools/fixtures/data-valid --card magic-item:moonlight-dagger
```

Compile writes the front layout to editor JSON. When rendering directly from records, PDF and overflow checking can move a long effect and its charges onto a continuation back. Use double-sided output for these cards. The tools report an error if the continuation still clips.

### Decks

Use `--deck` to print a saved selection and its print options. For a player deck, copy `decks/players/example-player.json`, give it a name, and adjust the cards and print options.

```sh
npm run pdf -- --deck decks/players/example-player.json
npm run pdf -- --deck decks/categories/simple-weapons.json --arrangement front_only
npm run pdf:all
```

A deck file has a `name`, a `cards` array, and an optional `print` object. The `cards` array accepts three kinds of entry.

- A ref such as `"weapon:dagger"`, `"property:finesse"`, or `"magic-item:moonlight-dagger"` selects one card. `"property:*"`, `"mastery:*"`, and `"magic-item:*"` select all records of that kind.
- An entry such as `{ "ref": "weapon:dagger", "count": 2 }` sets the number of copies. Repeat the same weapon ref to add copies. Reference cards appear once each.
- A query such as `{ "select": "weapon", "where": { "category": "simple" } }` selects records whose top-level fields match exactly. Queries support `weapon`, `property`, `mastery`, and `magic-item`. They preserve the counts of weapons and items already selected.

Print defaults are `preset: "letter-poker-3x3"`, `arrangement: "doublesided"`, `show_weight_cost: false`, and `reference_cards: true`. The deck’s `print` settings override the preset defaults. CLI flags such as `--preset`, `--arrangement`, `--show-weight-cost`, and `--no-reference-cards` take precedence over the deck settings. Explicitly selected reference cards still print with `--no-reference-cards`.

`npm run validate` and `npm run check` discover decks recursively under `decks/`. `npm run pdf:all` writes one PDF per deck to `dist/pdf/`. If deck filenames repeat in different folders, those PDFs keep the folder paths to avoid overwriting one another.

### Checking for overflow

Run `npm run check` to test the sample deck. It expects `Unspeakable Vessel` to overflow. To check your own editor-saved decks, pass one or more files to the script.

```sh
node tools/check.mjs my-deck.json another-deck.json
```

Use the same `--preset` and `--arrangement` options as for PDF generation. The check exits with an error for clipped text or cards outside the page. It writes a JSON report and screenshots to `dist/report/`, with zero-based indices that match the cards in each deck file.

### Game data

Run `npm run validate` to check the SRD and homebrew JSON files. Use `npm run validate -- --data <dir>` for a separate data directory. See the [homebrew example](data/custom/README.md) for the file format.

This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

### Continuous integration

The **Check card decks** workflow runs on pull requests and pushes to `master`. It builds or restores the icons, runs `npm run check:ci`, and generates the deck PDFs. The local `npm run check` runs the same suite with missing icons treated as warnings. CI treats missing icons as errors.

Open the workflow run and look under **Artifacts** for `pdfs` and `overflow-report`. The report includes JSON findings and screenshots. CI uploads any files it produced even when a check fails and keeps them for 14 days.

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
  - Enable printing backround images in your browser print dialog
- The layout of the cards is broken (e.g., cards are placed outside the page), what's wrong?
  - Check your page size, card size, and cards/page settings. If you ask the generator to place 4x4 poker-sized cards on a A4 paper, they won't fit and they will overflow the page.

License
=======

This generator is provided under the terms of the MIT License.

Icons are made by various artists, available at [http://game-icons.net](http://game-icons.net).
They are provided under the terms of the Creative Commons 3.0 BY license.
