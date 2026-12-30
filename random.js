/*
 * Random but well-formed test values, without any DOM access.
 *
 * Company prefixes start with 952, which GS1 reserves for demonstrations and examples,
 * so generated GTINs and other keys do not collide with real products.
 */
const GS1Random = (function (GS1) {
    'use strict';

    const DEMO_PREFIX = '952';
    const DIGITS = '0123456789';
    const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I and O, they look like 1 and 0
    const DAY = 86400000;

    const integer = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    const pick = list => list[integer(0, list.length - 1)];
    const text = (length, characters) => Array.from({ length }, () => pick(characters)).join('');
    const digits = length => text(length, DIGITS);
    const code = length => text(length, LETTERS + DIGITS);
    const withCheckDigit = body => body + GS1.checkDigit(body);
    const key = (length, start) => {
        const prefix = (start || '') + DEMO_PREFIX;
        return withCheckDigit(prefix + digits(length - 1 - prefix.length));
    };
    const country = () => pick(['276', '040', '756', '250', '528', '380', '724', '840']);

    /* YYMMDDHHMMSS, between the given numbers of days from today */
    function moment(from, to) {
        const time = new Date(Date.now() + integer(from, to) * DAY);
        const parts = [time.getFullYear() % 100, time.getMonth() + 1, time.getDate(), integer(0, 23), integer(0, 59), integer(0, 59)];
        return parts.map(part => String(part).padStart(2, '0')).join('');
    }

    /* Check character pair of a Global Model Number (GS1 General Specifications, mod 1021) */
    function modelCheck(body) {
        const characters = '!"%&\'()*+,-./0123456789:;<=>?ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
        const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83];
        const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        const sum = [...body].reverse().reduce((total, character, i) => total + characters.indexOf(character) * primes[i], 0) % 1021;
        return alphabet[sum >> 5] + alphabet[sum & 31];
    }

    /* German format with the bank code 00000000, which no bank uses */
    function iban() {
        const account = '00000000' + digits(10);
        const check = 98n - BigInt(account + '131400') % 97n;
        return 'DE' + String(check).padStart(2, '0') + account;
    }

    function pzn() {
        for (;;) {
            const body = digits(7);
            const check = [...body].reduce((sum, digit, i) => sum + Number(digit) * (i + 1), 0) % 11;
            if (check < 10) return body + check;
        }
    }

    const PAST_DATES = ['11', '13', '7006', '8008'];

    // Values with an inner structure. Everything else follows from the field type.
    // Batch, serial number and quantity are short, so the basic fields fit into the 48 characters of GS1-128.
    const SPECIAL = {
        '00': () => key(18, String(integer(0, 9))),
        '01': () => key(14, '0'),
        '02': () => key(14, '0'),
        '10': () => text(2, LETTERS) + digits(4),
        '21': () => code(7),
        '30': () => String(integer(1, 99)),
        '37': () => String(integer(1, 99)),
        '253': () => key(13) + code(6),
        '401': () => DEMO_PREFIX + code(12),
        '420': () => digits(5),
        '421': () => '276' + digits(5),
        '422': country,
        '426': country,
        '710': pzn,
        '7004': () => String(integer(1, 9999)),
        '8003': () => key(14, '0') + code(6),
        '8004': () => DEMO_PREFIX + code(12),
        '8006': () => { const total = integer(2, 9); return key(14, '0') + `0${integer(1, total)}0${total}`; },
        '8007': iban,
        '8013': () => { const body = DEMO_PREFIX + digits(6) + code(8); return body + modelCheck(body); },
        '8200': () => `https://example.com/${code(8)}`
    };

    function value(field) {
        if (SPECIAL[field.ai]) return SPECIAL[field.ai]();
        switch (field.type) {
            case 'key': return key(field.max);
            case 'date':
            case 'datetime': {
                const range = PAST_DATES.includes(field.ai) ? [-720, -1] : [30, 1080];
                return moment(...range).slice(0, field.max);
            }
            case 'decimal': {
                const number = String(integer(100, 19999));
                if (field.currency) return '978' + number;
                return field.min === field.max ? number.padStart(field.max, '0') : number;
            }
            case 'n': return digits(field.max);
            default: return code(8);
        }
    }

    /* New values for the given elements [{ field, ai }], or for the basic fields when there are none. */
    function elements(template) {
        const source = template && template.length ? template : GS1.CORE.map(field => ({ field, ai: field.ai }));
        return source.map(({ field, ai }) => ({ field, ai, value: value(field) }));
    }

    return { elements, value, modelCheck };
})(typeof module !== 'undefined' ? require('./gs1.js') : GS1);

if (typeof module !== 'undefined') module.exports = GS1Random;
