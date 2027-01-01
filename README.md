# GS1 Barcode Web Generator

A small web page that generates GS1 test barcodes as Data Matrix and Code 128. Fill in application identifiers (AIs)
such as GTIN, batch number and expiration date, and the barcodes update as you type.

[Run Generator](https://xremix.github.io/GS1-Barcode-Generator-Web/)

The previous address keeps working with the same parameters:
[raw.githack.com](https://raw.githack.com/xremix/GS1-Barcode-Generator-Web/main/app.html)

![Screenshot](./Screenshot.png)

## Features

- GTIN, batch number, expiration date, serial number and quantity at a glance
- 80 more AIs in an expandable, searchable section: dates, logistics, locations, measures, prices, healthcare and more
- Choose Data Matrix, Code 128 or both
- Hints for check digits, dates, lengths and characters. They never block you, so invalid test data is possible
- Raw input: paste a GS1 string and it is split into the fields. The group separator is shown as a symbol and copied as the real character
- Print list with several codes: add them one by one or import them from a spreadsheet, then create a PDF with labels
- Random values for testing: one click fills the form, or adds up to 500 different codes to the print list
- Download as PNG or SVG, copy the image, the raw string or a link to the current values

## Printing Several Codes

Add codes to the print list, or import them under **Import several codes**:

```text
01;10;17;Copies
09506000134352;BATCH-1;301231;2
09506000134352;BATCH-2;311231;1
```

Column titles are AIs, separated by tab, semicolon or comma, so cells can be pasted directly from a spreadsheet.
Without titles, each line is one code: a raw string, `(01)09506000134352(10)BATCH-1` or `01=09506000134352&10=BATCH-1`.

The PDF contains the barcodes as vectors in real size, for A4 label sheets or label printers. Print it at 100 %.
Everything happens in the browser. The list is not saved and is gone after a reload.

## Random Test Codes

**Random values** replaces the identifiers in use with new values, or fills the basic fields if the form is empty.
**Generate random codes** in the print list does the same for many codes at once.
Check digits and dates are valid. GTINs and other GS1 keys use the prefix 952, which GS1 reserves for examples.

## Prefilling Form Values Using URL Parameters

Use the AI as the key: `?<AI>=<value>`. This works the same on GitHub Pages and on raw.githack.com.

| Example | Prefills |
| --- | --- |
| `app.html?01=12345678` | GTIN |
| `app.html?01=12345678&10=Batch123&17=230101&21=Serial001&30=100` | GTIN, batch, expiration date, serial number, quantity |
| `app.html?01=09506000134352&3103=001250` | GTIN and a net weight of 1.250 kg |

For measures and prices, the last digit of the AI is the number of decimals, so `3103` has three.
Encode special characters in values, for example `/` as `%2F`.

**These links are used by others.** Do not rename parameters, change how values are handled or move `app.html`.
The tests in `tests/gs1.test.js` compare the output with the originally published version.

## Development

There are no dependencies to install. Both barcode libraries are loaded from a CDN.

| File | Purpose |
| --- | --- |
| `app.html` | Page, styles and user interface |
| `gs1.js` | AI catalogue, parameters, building and parsing GS1 strings |
| `labels.js` | List import, label layout and PDF output |
| `random.js` | Random test values |
| `tools/separator-font.py` | Generates the embedded font for the group separator symbol |
| `build.sh` | Collects the published files in `_site` |

```sh
git clone https://github.com/xremix/GS1-Barcode-Generator-Web.git
cd GS1-Barcode-Generator-Web
python3 -m http.server 8000   # then open http://localhost:8000/app.html
node --test tests/*.test.js
```

## Deployment

Every push to `main` runs the tests and deploys to GitHub Pages (`.github/workflows/pages.yml`).
This needs one setting, once: **Settings > Pages > Build and deployment > Source: GitHub Actions**.

## Contributing

Contributions are welcome! Please fork the repository and submit a pull request.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.