# Lying

A private, customizable web browser for Windows. It is a look, a home page, privacy settings and a small launcher that sit on top of an unmodified copy of Mozilla Firefox. Search is DuckDuckGo only.

Lying is not made or endorsed by Mozilla. Firefox is a trademark of the Mozilla Foundation, and Firefox itself is not included here.

## Updating

Lying checks this repository when it opens and every 6 hours. When there's a new version, an **Update** button appears on the home page. You can also check in **Customize > Updates**.

## What's here

| Folder | What it is |
|---|---|
| `lying/` | The look, home page, Customize panel, tab sleeping and updater |
| `config/` | Privacy and memory settings |
| `launcher/` | `Lying.exe`: starts the browser, installs updates, copies data from Firefox |
| `updates/` | The newest update, which the browser downloads |
| `test/` | Tests that run the real browser |

Your bookmarks, passwords and history live in the `data` folder on your own computer. They are never part of this repository.

The fonts in `lying/fonts` are from Google Fonts, under the SIL Open Font License.
