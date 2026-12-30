/*
 * Print labels without any DOM access: list import, label layout and PDF output.
 * All lengths are millimetres, measured from the top left corner.
 */
const Labels = (function (GS1) {
    'use strict';

    const MAX_CODES = 500;
    const MAX_LABELS = 5000;
    const MIN_MODULE = 0.25; // below this, many scanners and printers struggle

    const sheet = (id, name, cols, rows, w, h, left, top, pitchX) =>
        ({ id, name, cols, rows, w, h, left, top, pitchX: pitchX || w, pitchY: h, pageW: 210, pageH: 297 });
    const single = (id, name, w, h) =>
        ({ id, name, cols: 1, rows: 1, w, h, left: 0, top: 0, pitchX: w, pitchY: h, pageW: w, pageH: h });

    const FORMATS = [
        sheet('a4-24', 'A4, 24 labels, 70 × 37 mm', 3, 8, 70, 37, 0, 0.5),
        sheet('a4-21', 'A4, 21 labels, 63.5 × 38.1 mm', 3, 7, 63.5, 38.1, 7.21, 15.15, 66.04),
        sheet('a4-14', 'A4, 14 labels, 99.1 × 38.1 mm', 2, 7, 99.1, 38.1, 4.65, 15.15, 101.6),
        sheet('a4-40', 'A4, 40 labels, 48.5 × 25.4 mm', 4, 10, 48.5, 25.4, 8, 21.5),
        single('100x50', 'Label printer, 100 × 50 mm', 100, 50),
        single('57x32', 'Label printer, 57 × 32 mm', 57, 32)
    ];

    const customFormat = (w, h) => single('custom', 'Custom', w, h);

    /* ---------- Import ---------- */

    function parseTable(text, delimiter) {
        const rows = [[]];
        let cell = '';
        let quoted = false;
        for (let i = 0; i < text.length; i++) {
            const c = text[i];
            if (quoted) {
                if (c !== '"') cell += c;
                else if (text[i + 1] === '"') { cell += '"'; i++; }
                else quoted = false;
            } else if (c === '"' && !cell) quoted = true;
            else if (c === delimiter) { rows[rows.length - 1].push(cell); cell = ''; }
            else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
            else cell += c;
        }
        rows[rows.length - 1].push(cell);
        return rows.map(row => row.map(value => value.trim())).filter(row => row.some(Boolean));
    }

    const isKnownAi = ai => GS1.elementsFromParams({ [ai]: '1' }).length > 0;

    /* "01", "(01)", "GTIN (01)" or "1" (Excel drops the zero) -> "01" */
    function columnFor(title) {
        if (/^(copies|anzahl)$/i.test(title)) return 'copies';
        const match = /^(?:.*\()?\s*(\d{1,4})\s*\)?$/.exec(title);
        const ai = match && match[1].padStart(2, '0');
        return ai && isKnownAi(ai) ? ai : null;
    }

    const toCopies = value => Math.min(999, Math.max(1, parseInt(value, 10) || 1));

    /* elements keeps values that would not parse back from the raw string, such as a 13-digit GTIN */
    const itemFromElements = (elements, copies) => ({ raw: GS1.build(elements).raw, elements, copies });

    const itemFromRaw = raw => ({ raw, elements: GS1.parse(raw), copies: 1 });

    function itemFromParams(params, copies) {
        const elements = GS1.elementsFromParams(params);
        return elements.length ? itemFromElements(elements, toCopies(copies)) : null;
    }

    function itemFromLine(line) {
        if (line.startsWith('(')) {
            const params = {};
            const parts = line.replace(/␝/g, '').split(/\((\d{2,4})\)/);
            for (let i = 1; i < parts.length; i += 2) {
                // Brackets are allowed in values, so only a known AI starts a new element
                if (isKnownAi(parts[i])) params[parts[i]] = parts[i + 1];
                else return itemFromRaw(line);
            }
            return itemFromParams(params) || itemFromRaw(line);
        }
        if (/^\??\d{2,4}=/.test(line)) {
            const item = itemFromParams(GS1.parseQuery(line));
            if (item) return item;
        }
        return itemFromRaw(line.replace(/␝/g, GS1.GS));
    }

    /*
     * Accepts a table with AIs as column titles (CSV or pasted from a spreadsheet),
     * or one code per line: raw string, (01)... notation or 01=...&10=...
     */
    function parseList(text) {
        text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
        const firstLine = text.split('\n').find(line => line.trim()) || '';
        const delimiter = ['\t', ';', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
        const rows = parseTable(text, delimiter);
        const columns = rows.length ? rows[0].map(columnFor) : [];
        let items;
        let ignored = [];

        if (columns.some(column => column && column !== 'copies')) {
            ignored = rows[0].filter((title, i) => title && !columns[i]);
            items = rows.slice(1).map(row => {
                const params = {};
                let copies = 1;
                columns.forEach((column, i) => {
                    if (column === 'copies') copies = row[i];
                    else if (column && row[i]) params[column] = row[i];
                });
                return itemFromParams(params, copies);
            });
        } else {
            items = text.split('\n').map(line => line.trim()).filter(Boolean).map(itemFromLine);
        }
        return { items: items.filter(Boolean), skipped: items.filter(item => !item).length, ignored };
    }

    /* First warning of an item as { element, text, fix? }, or null */
    function itemAdvice(item) {
        for (const element of item.elements || []) {
            const advice = GS1.check(element.field, element.value, element.ai);
            if (advice && advice.level === 'warn') return Object.assign({ element }, advice);
        }
        return null;
    }

    /* Applies the suggested fix of itemAdvice */
    function fixItem(item, { element, fix }) {
        const elements = item.elements.map(other => other === element ? Object.assign({}, other, { value: fix.value }) : other);
        Object.assign(item, itemFromElements(elements, item.copies));
    }

    /* ---------- Layout ---------- */

    const CHAR_WIDTH = 0.6; // Courier, relative to the font size
    const LINE_HEIGHT = 1.2;

    /* Largest text that fits the box, wrapped by character */
    function fitText(lines, x, y, w, h, centered) {
        let size = 3.2;
        let wrapped;
        for (; ; size -= 0.1) {
            const columns = Math.max(1, Math.floor(w / (size * CHAR_WIDTH) + 1e-6));
            wrapped = lines.flatMap(line => line.match(new RegExp(`[^]{1,${columns}}`, 'g')) || []);
            if (wrapped.length * size * LINE_HEIGHT <= h || size <= 1.45) break;
        }
        const fitting = Math.max(0, Math.floor(h / (size * LINE_HEIGHT) + 1e-6));
        const cut = wrapped.length > fitting;
        wrapped = wrapped.slice(0, fitting);
        const top = centered ? y + (h - wrapped.length * size * LINE_HEIGHT) / 2 : y;
        const texts = wrapped.map((text, i) => ({
            text,
            size,
            x: centered ? x : x + (w - text.length * size * CHAR_WIDTH) / 2,
            y: top + i * size * LINE_HEIGHT + size * 0.85
        }));
        return { texts, cut };
    }

    /*
     * code: { matrix?: { size, rects }, linear?: { size, rects }, lines: [] }, rects as [x, y, width] in modules.
     * Returns shapes and texts relative to the label, plus the smallest module size.
     */
    function layoutLabel(code, w, h) {
        const margin = Math.min(2.5, w * 0.06, h * 0.08);
        const box = { x: margin, y: margin, w: w - 2 * margin, h: h - 2 * margin };
        const shapes = [];
        const texts = [];
        let cut = false;
        const write = (...args) => {
            const result = fitText(...args);
            texts.push(...result.texts);
            cut = cut || result.cut;
        };
        const { matrix, linear, lines } = code;

        if (linear) {
            const share = matrix ? 0.38 : lines.length ? 0.6 : 1;
            const height = Math.min(25, box.h * share);
            const unit = Math.min(0.5, box.w / (linear.size + 20)); // 10 modules quiet zone on each side
            const y = matrix ? box.y + box.h - height : lines.length ? box.y : box.y + (box.h - height) / 2;
            shapes.push({ x: box.x + (box.w - linear.size * unit) / 2, y, ux: unit, uy: height, rects: linear.rects });
            if (matrix) box.h -= height + 1.5;
            else if (lines.length) write(lines, box.x, y + height + 1, box.w, box.h - height - 1, false);
        }
        if (matrix) {
            const beside = lines.length && box.w >= box.h * 1.4;
            const side = beside || !lines.length ? Math.min(box.w, box.h) : Math.min(box.w, box.h * 0.6);
            const unit = Math.min(1, side / (matrix.size + 2)); // 1 module quiet zone on each side
            const length = matrix.size * unit;
            shapes.push({
                x: beside ? box.x + unit : box.x + (box.w - length) / 2,
                y: beside || !lines.length ? box.y + (box.h - length) / 2 : box.y + unit,
                ux: unit, uy: unit, rects: matrix.rects
            });
            if (beside) {
                const x = box.x + length + 2 * unit + 1.5;
                write(lines, x, box.y, box.x + box.w - x, box.h, true);
            } else if (lines.length) {
                const y = box.y + length + 2 * unit + 0.5;
                write(lines, box.x, y, box.w, box.y + box.h - y, false);
            }
        }
        return { shapes, texts, cut, module: Math.min(...shapes.map(shape => shape.ux)) };
    }

    const pageCount = (format, labels, start) => Math.ceil((start - 1 + labels) / (format.cols * format.rows));

    /* labels: one laid out label per sticker. start: first free position on the first sheet, from 1. */
    function layoutPage(format, labels, start, page, outlines) {
        const perPage = format.cols * format.rows;
        const result = { shapes: [], texts: [], frames: [] };
        for (let position = 0; position < perPage; position++) {
            const label = labels[page * perPage + position - (start - 1)];
            if (!label) continue;
            const x = format.left + (position % format.cols) * format.pitchX;
            const y = format.top + Math.floor(position / format.cols) * format.pitchY;
            const move = part => Object.assign({}, part, { x: part.x + x, y: part.y + y });
            result.shapes.push(...label.shapes.map(move));
            result.texts.push(...label.texts.map(move));
            if (outlines) result.frames.push({ x, y, w: format.w, h: format.h });
        }
        return result;
    }

    /* ---------- PDF ---------- */

    const number = value => String(Number(value.toFixed(4)));

    const pdfText = text => text
        .replace(/[^\u0020-\u007e\u00a0-\u00ff]/g, '?')
        .replace(/[\\()]/g, '\\$&');

    function pageContent(page, format) {
        const k = 72 / 25.4;
        // From here on: millimetres with the origin at the top left
        const out = [`${number(k)} 0 0 ${number(-k)} 0 ${number(format.pageH * k)} cm`];
        page.frames.forEach(({ x, y, w, h }) => out.push(`0.1 w 0.6 G ${[x, y, w, h].map(number).join(' ')} re S`));
        page.shapes.forEach(({ x, y, ux, uy, rects }) => {
            out.push(`q ${number(ux)} 0 0 ${number(uy)} ${number(x)} ${number(y)} cm`);
            out.push(rects.map(([rx, ry, width]) => `${rx} ${ry} ${width} 1 re`).join('\n'), 'f Q');
        });
        page.texts.forEach(({ x, y, size, text }) =>
            out.push(`BT /F1 ${number(size)} Tf 1 0 0 -1 ${number(x)} ${number(y)} Tm (${pdfText(text)}) Tj ET`));
        return out.join('\n');
    }

    /* Vector PDF in real size. Returns a Uint8Array. */
    function createPdf(format, pages) {
        const size = [format.pageW, format.pageH].map(mm => number(mm * 72 / 25.4)).join(' ');
        const objects = [
            '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
            `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
            '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'
        ];
        pages.forEach((page, i) => {
            const content = pageContent(page, format);
            objects.push(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
                `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
        });
        let pdf = '%PDF-1.4\n';
        const offsets = objects.map((object, i) => {
            const offset = pdf.length;
            pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
            return offset;
        });
        const xref = pdf.length;
        pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
        pdf += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
        pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
        return Uint8Array.from(pdf, c => c.charCodeAt(0));
    }

    return { FORMATS, MAX_CODES, MAX_LABELS, MIN_MODULE, customFormat, parseList, itemFromElements, itemAdvice, fixItem, toCopies, layoutLabel, layoutPage, pageCount, createPdf };
})(typeof module !== 'undefined' ? require('./gs1.js') : GS1);

if (typeof module !== 'undefined') module.exports = Labels;
