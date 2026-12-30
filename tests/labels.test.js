const test = require('node:test');
const assert = require('node:assert/strict');
const Labels = require('../labels.js');

const GS = '\u001d';
const raws = text => Labels.parseList(text).items.map(item => item.raw);

test('imports a table from a spreadsheet', () => {
    const list = Labels.parseList('\uFEFFGTIN (01)\t10\tName\tCopies\r\n09506000134352\tA1\tFoo\t3\r\n09506000134352\tA2\tBar\t\r\n\t\tempty\t\r\n');
    assert.deepEqual(list.items.map(({ raw, copies }) => ({ raw, copies })), [
        { raw: `010950600013435210A1${GS}`, copies: 3 },
        { raw: `010950600013435210A2${GS}`, copies: 1 }]);
    assert.deepEqual(list.ignored, ['Name']);
    assert.equal(list.skipped, 1);
});

test('imports csv with quotes, semicolons and lost leading zeros in titles', () => {
    assert.deepEqual(raws('1;10\n09506000134352;"A;""1"'), [`010950600013435210A;"1${GS}`]);
    assert.deepEqual(raws('01,3103\n09506000134352,001250'), ['01095060001343523103001250']);
});

test('imports one code per line in every notation', () => {
    assert.deepEqual(raws('0109506000134352\n\n(01)09506000134352(10)A1␝(17)301231\n?10=B%2F2\nhello, world'), [
        '0109506000134352', `010950600013435210A1${GS}17301231`, `10B/2${GS}`, 'hello, world']);
});

test('a GTIN without its leading zero is reported and can be fixed', () => {
    const [item] = Labels.parseList('01;10;Copies\n9506000134352;A1;4').items;
    const advice = Labels.itemAdvice(item);
    assert.equal(advice.fix.label, 'Add leading zeros');
    Labels.fixItem(item, advice);
    assert.equal(item.raw, `010950600013435210A1${GS}`);
    assert.equal(item.copies, 4);
    assert.equal(Labels.itemAdvice(item), null);
});

test('formats fit on their page', () => {
    for (const f of Labels.FORMATS) {
        assert.ok(f.left + (f.cols - 1) * f.pitchX + f.w <= f.pageW + 0.01, f.name);
        assert.ok(f.top + (f.rows - 1) * f.pitchY + f.h <= f.pageH + 0.01, f.name);
    }
});

test('content stays inside the label', () => {
    const code = {
        matrix: { size: 24, rects: [[0, 0, 24]] },
        linear: { size: 300, rects: [[0, 0, 300]] },
        lines: ['(01) 09506000134352', '(10) ' + 'X'.repeat(20), '(21) ' + 'Y'.repeat(20)]
    };
    for (const f of [...Labels.FORMATS, Labels.customFormat(30, 60), Labels.customFormat(15, 15)]) {
        for (const parts of [code, { matrix: code.matrix, lines: code.lines }, { linear: code.linear, lines: code.lines }, { matrix: code.matrix, lines: [] }]) {
            const label = Labels.layoutLabel(parts, f.w, f.h);
            for (const s of label.shapes) {
                const n = s.ux === s.uy ? 24 : 300;
                assert.ok(s.x >= 0 && s.y >= 0 && s.x + n * s.ux <= f.w && s.y + (s.ux === s.uy ? n : 1) * s.uy <= f.h, f.name);
            }
            for (const t of label.texts) {
                assert.ok(t.x >= 0 && t.x + t.text.length * t.size * 0.6 <= f.w && t.y <= f.h, f.name);
            }
        }
    }
});

test('start position and page count', () => {
    const f = Labels.FORMATS[0];
    const label = { shapes: [], texts: [{ x: 0, y: 0, size: 1, text: 'a' }] };
    assert.equal(Labels.pageCount(f, 24, 1), 1);
    assert.equal(Labels.pageCount(f, 24, 2), 2);
    const first = Labels.layoutPage(f, Array(24).fill(label), 5, 0, true);
    assert.equal(first.texts.length, 20);
    assert.deepEqual([first.frames[0].x, first.frames[0].y], [70, 37.5]);
    assert.equal(Labels.layoutPage(f, Array(24).fill(label), 5, 1, false).texts.length, 4);
});

test('pdf offsets, lengths and escaping are valid', () => {
    const page = { frames: [], shapes: [], texts: [{ x: 1, y: 2, size: 3, text: '(01) \\ ä €' }] };
    const pdf = Buffer.from(Labels.createPdf(Labels.FORMATS[0], [page, page])).toString('latin1');
    const xref = Number(/startxref\n(\d+)/.exec(pdf)[1]);
    assert.ok(pdf.slice(xref).startsWith('xref'));
    [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].forEach(([, offset], i) =>
        assert.ok(pdf.slice(Number(offset)).startsWith(`${i + 1} 0 obj`)));
    assert.equal(/stream\n([^]*?)\nendstream/.exec(pdf)[1].length, Number(/\/Length (\d+)/.exec(pdf)[1]));
    assert.ok(pdf.includes('(\\(01\\) \\\\ ä ?) Tj'));
    assert.ok(pdf.includes('/MediaBox [0 0 595.2756 841.8898]'));
});
