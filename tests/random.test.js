const test = require('node:test');
const assert = require('node:assert/strict');
const GS1 = require('../gs1.js');
const GS1Random = require('../random.js');

const all = GS1.FIELDS.map(field => ({ field, ai: field.type === 'decimal' ? field.ai + field.decimals : field.ai }));

test('random values for every identifier pass the hints', () => {
    for (let i = 0; i < 300; i++) {
        GS1Random.elements(all).forEach(({ field, ai, value }) => {
            const advice = GS1.check(field, value, ai);
            assert.notEqual(advice && advice.level, 'warn', `(${ai}) ${value}: ${advice && advice.text}`);
            assert.ok(value.length >= field.min && value.length <= field.max, `(${ai}) ${value}`);
        });
    }
});

test('random codes survive building and parsing', () => {
    for (let i = 0; i < 300; i++) {
        const elements = GS1Random.elements(all);
        assert.deepEqual(GS1.parse(GS1.build(elements).raw), elements);
    }
});

test('without a template the basic fields are used and fit into GS1-128', () => {
    const seen = new Set();
    for (let i = 0; i < 500; i++) {
        const elements = GS1Random.elements([]);
        assert.deepEqual(elements.map(({ ai }) => ai), ['01', '10', '17', '21', '30']);
        const { raw } = GS1.build(elements);
        assert.ok(raw.length <= 48, raw);
        assert.match(elements[0].value, /^0952\d{10}$/);
        seen.add(raw);
    }
    assert.equal(seen.size, 500);
});

test('a template keeps its identifiers, including decimals', () => {
    const template = GS1.elementsFromParams({ '01': '1', 3102: '5' });
    assert.deepEqual(GS1Random.elements(template).map(({ ai }) => ai), ['01', '3102']);
});

test('expiration is in the future, production in the past', () => {
    const date = ai => {
        const { year, month, day } = GS1.parseDate(GS1Random.value(GS1.FIELDS.find(field => field.ai === ai)));
        return new Date(year, month - 1, day);
    };
    for (let i = 0; i < 100; i++) {
        assert.ok(date('17') > new Date());
        assert.ok(date('11') < new Date());
    }
});

test('check characters of model numbers and IBANs', () => {
    assert.equal(GS1Random.modelCheck('1987654Ad4X4bL5ttr2310c'), '2K'); // example from the GS1 specification
    const iban = GS1Random.value(GS1.FIELDS.find(field => field.ai === '8007'));
    assert.equal(BigInt(iban.slice(4) + '1314' + iban.slice(2, 4)) % 97n, 1n);
});
