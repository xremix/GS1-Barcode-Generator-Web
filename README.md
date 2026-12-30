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
- Hints for check digits, dates, lengths and characters. They never block you, so invalid test data is possible
- Raw input: paste a GS1 string and it is split into the fields
- Download as PNG or SVG, copy the image, the raw string or a link to the current values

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