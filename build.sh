#!/bin/sh
# Collects the published files in _site.
# app.html keeps its name, so links only differ in the host. index.html is the same page for the root URL.
set -eu
cd "$(dirname "$0")"
rm -rf _site
mkdir _site
cp app.html gs1.js labels.js random.js _site/
cp app.html _site/index.html
