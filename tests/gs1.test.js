const test = require('node:test');
const assert = require('node:assert/strict');
const GS1 = require('../gs1.js');

const GS = '\u001d';
const field = ai => GS1.FIELDS.find(f => f.ai === ai);
const fromUrl = search => GS1.build(GS1.elementsFromParams(GS1.parseQuery(search)));

// Recorded from the version published before the redesign. Do not adjust these to make a change pass.
const PUBLISHED = {
    '?01=': ['', ''],
    '?01=12345678': ['0112345678', '(01)12345678'],
    '?01=12345678&10=Batch123&17=230101&21=Serial001&30=100': [
        `011234567810Batch123${GS}1723010121Serial001${GS}30100${GS}`,
        '(01)12345678(10)Batch123␝(17)230101(21)Serial001␝(30)100␝'],
    '?21=S%2F1&01=09506000134352': [`010950600013435221S/1${GS}`, '(01)09506000134352(21)S/1␝'],
    '?10=A+B%20C': [`10A+B C${GS}`, '(10)A+B C␝'],
    '?10=%20x%20': [`10x${GS}`, '(10)x␝'],
    '?30=5&utm_source=x': [`305${GS}`, '(30)5␝'],
    '?17=2301019999&10=ABCDEFGHIJKLMNOPQRSTUVWXYZ': [
        `10ABCDEFGHIJKLMNOPQRSTUVWXYZ${GS}172301019999`,
        '(10)ABCDEFGHIJKLMNOPQRSTUVWXYZ␝(17)2301019999']
};

for (const [search, [raw, readable]] of Object.entries(PUBLISHED)) {
    test(`published link ${search} is unchanged`, () => {
        assert.deepEqual(fromUrl(search), { raw, readable });
    });
}

test('every AI is unique and works as a URL parameter', () => {
    assert.equal(new Set(GS1.FIELDS.map(f => f.ai)).size, GS1.FIELDS.length);
    for (const f of GS1.FIELDS) {
        const ai = f.type === 'decimal' ? f.ai + '2' : f.ai;
        assert.match(ai, /^\d{2,4}$/);
        assert.equal(fromUrl(`?${ai}=123`).readable.replace('␝', ''), `(${ai})123`);
    }
});

test('new AIs follow the original five', () => {
    assert.equal(fromUrl('?3103=001250&11=260101&01=09506000134352').raw, '01095060001343521126010131' + '03001250');
});

test('group separators follow the predefined length table', () => {
    ['00', '02', '11', '20', '3103', '410', '417'].forEach(ai => assert.equal(GS1.needsSeparator(ai), false, ai));
    ['10', '37', '3922', '400', '420', '422', '7003', '8008', '99'].forEach(ai => assert.equal(GS1.needsSeparator(ai), true, ai));
});

test('malformed percent encoding does not break the page', () => {
    assert.equal(fromUrl('?10=100%').raw, `10100%${GS}`);
});

test('links round-trip', () => {
    const elements = GS1.elementsFromParams(GS1.parseQuery('?10=A%26B%2B1%25&3922=999'));
    assert.deepEqual(GS1.elementsFromParams(GS1.parseQuery('?' + GS1.toQuery(elements))), elements);
});

test('parses clean element strings and rejects others', () => {
    const { raw } = fromUrl('?01=09506000134352&10=AB1&17=301231&3103=001250&8200=https%3A%2F%2Fexample.com');
    assert.equal(GS1.build(GS1.parse(raw)).raw, raw);
    ['hello', '0112345678', '', '01095060001343520109506000134352', '0195060001343ab'].forEach(text => assert.equal(GS1.parse(text), null, text));
});

test('check digits', () => {
    assert.equal(GS1.checkDigit('0950600013435'), '2');
    assert.equal(GS1.checkDigit('400638133393'), '1');
    assert.equal(GS1.check(field('01'), '09506000134350', '01').fix.value, '09506000134352');
    assert.equal(GS1.check(field('01'), '4006381333931', '01').fix.value, '04006381333931');
});

test('dates', () => {
    const today = new Date(2026, 5, 1);
    assert.deepEqual(GS1.parseDate('280200', today), { year: 2028, month: 2, day: 29 });
    assert.equal(GS1.parseDate('990101', today).year, 1999);
    assert.equal(GS1.parseDate('261301', today), null);
    assert.equal(GS1.parseDate('260230', today), null);
    assert.equal(GS1.check(field('7003'), '2612311430', '7003').text, '31 Dec 2026, 14:30');
    assert.equal(GS1.check(field('7003'), '2612312500', '7003').level, 'warn');
});

test('decimal values', () => {
    assert.deepEqual(GS1.normalizeDecimal(field('310'), '1,25'), { decimals: 2, value: '000125' });
    assert.deepEqual(GS1.normalizeDecimal(field('310'), '1250'), { decimals: null, value: '001250' });
    assert.deepEqual(GS1.normalizeDecimal(field('392'), '0.05'), { decimals: 2, value: '005' });
    assert.equal(GS1.normalizeDecimal(field('310'), '1.1234567'), null);
    assert.equal(GS1.check(field('310'), '001250', '3103').text, '1.250 kg');
    assert.equal(GS1.check(field('393'), '978999', '3932').text, '9.99, currency 978');
});

test('GS1 character set', () => {
    assert.equal(GS1.check(field('10'), 'AB-1/2_x', '10'), null);
    assert.equal(GS1.check(field('10'), 'AB#1', '10').level, 'warn');
    assert.equal(GS1.check(field('8200'), 'https://example.com/a?b=1', '8200'), null);
});
