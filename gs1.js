/*
 * GS1 logic without any DOM access: the application identifier (AI) catalogue,
 * URL parameters, building and parsing element strings, and input hints.
 *
 * URL CONTRACT: other people link to this page with ?<AI>=<value>.
 * Keys, value handling and the order of the first five fields must not change.
 * tests/gs1.test.js guards this.
 */
const GS1 = (function () {
    'use strict';

    const GS = String.fromCharCode(29);

    // AI prefixes with a predefined length. Everything else is followed by a group separator.
    const NO_SEPARATOR = /^(0[0-4]|1[1-9]|20|3[1-6]|41)/;

    /*
     * Field types
     *   n / an    numeric / alphanumeric, min to max characters
     *   gtin, key numeric with a check digit at the end (key: fixed length)
     *   date      YYMMDD
     *   datetime  YYMMDD followed by HH[MM[SS]]
     *   decimal   the last digit of the AI is the number of decimals (310n -> 3103)
     */
    const f = (ai, label, type, min, max, extra) => Object.assign({ ai, label, type, min, max }, extra);
    const n = (ai, label, min, max, extra) => f(ai, label, 'n', min, max === undefined ? min : max, extra);
    const an = (ai, label, max, extra) => f(ai, label, 'an', 1, max, extra);
    const key = (ai, label, length) => f(ai, label, 'key', length, length);
    const date = (ai, label) => f(ai, label, 'date', 6, 6);
    const measure = (ai, label, unit) => f(ai, label, 'decimal', 6, 6, { unit, decimals: 3, maxDecimals: 5 });
    const amount = (ai, label, extra) => f(ai, label, 'decimal', 1, 15, Object.assign({ decimals: 2, maxDecimals: 9 }, extra));

    // Always visible. This order defines the element order in the barcode.
    const CORE = [
        f('01', 'GTIN', 'gtin', 8, 14, { hint: '8, 12, 13 or 14 digits' }),
        an('10', 'Batch number', 20),
        date('17', 'Expiration date'),
        an('21', 'Serial number', 20),
        n('30', 'Quantity', 1, 8)
    ];

    const GROUPS = [
        {
            title: 'Dates',
            fields: [
                date('11', 'Production date'),
                date('12', 'Due date'),
                date('13', 'Packaging date'),
                date('15', 'Best before date'),
                date('16', 'Sell by date'),
                f('7003', 'Expiration date and time', 'datetime', 10, 10, { hint: 'YYMMDDHHMM' }),
                date('7006', 'First freeze date'),
                f('8008', 'Production date and time', 'datetime', 8, 12, { hint: 'YYMMDDHH, optional MMSS' })
            ]
        },
        {
            title: 'Logistics and shipping',
            fields: [
                key('00', 'SSCC (logistic unit)', 18),
                key('02', 'GTIN of contained items', 14),
                n('37', 'Count of contained items', 1, 8),
                an('400', 'Customer order number', 30),
                an('401', 'Consignment number (GINC)', 30),
                key('402', 'Shipment number (GSIN)', 17),
                an('403', 'Routing code', 30),
                an('420', 'Ship to postal code', 20),
                f('421', 'Ship to postal code with country', 'an', 4, 12, { hint: '3-digit country code, then postal code', pattern: /^\d{3}/ })
            ]
        },
        {
            title: 'Locations and parties (GLN)',
            fields: [
                key('410', 'Ship to', 13),
                key('411', 'Bill to', 13),
                key('412', 'Purchased from', 13),
                key('413', 'Ship for', 13),
                key('414', 'Physical location', 13),
                key('415', 'Invoicing party', 13),
                key('416', 'Production or service location', 13),
                key('417', 'Party', 13),
                an('254', 'Location extension', 20)
            ]
        },
        {
            title: 'Weights and measures',
            fields: [
                measure('310', 'Net weight', 'kg'),
                measure('330', 'Gross weight', 'kg'),
                measure('311', 'Length', 'm'),
                measure('312', 'Width', 'm'),
                measure('313', 'Height', 'm'),
                measure('314', 'Area', 'm²'),
                measure('315', 'Net volume', 'l'),
                measure('316', 'Net volume', 'm³'),
                measure('320', 'Net weight', 'lb'),
                measure('340', 'Gross weight', 'lb'),
                measure('357', 'Net weight', 'oz')
            ]
        },
        {
            title: 'Prices and payment',
            fields: [
                amount('392', 'Price'),
                amount('393', 'Price with currency', { min: 4, max: 18, currency: true, hint: '3-digit currency code, then amount' }),
                amount('390', 'Amount payable'),
                amount('391', 'Amount payable with currency', { min: 4, max: 18, currency: true, hint: '3-digit currency code, then amount' }),
                n('8005', 'Price per unit of measure', 6),
                an('8020', 'Payment slip reference', 25),
                an('8007', 'IBAN', 34)
            ]
        },
        {
            title: 'Product details',
            fields: [
                n('20', 'Internal product variant', 2),
                an('22', 'Consumer product variant', 20),
                an('235', 'Third-party serial number (TPX)', 28),
                an('240', 'Additional product ID', 30),
                an('241', 'Customer part number', 30),
                n('242', 'Made-to-order variation', 1, 6),
                an('243', 'Packaging component number', 20),
                an('250', 'Secondary serial number', 30),
                an('251', 'Reference to source entity', 30),
                n('422', 'Country of origin', 3, 3, { hint: '3-digit country code, 276 for Germany' }),
                n('426', 'Country of full processing', 3, 3, { hint: '3-digit country code' }),
                an('8013', 'Global Model Number (GMN)', 25),
                an('8200', 'Extended packaging URL', 70)
            ]
        },
        {
            title: 'Healthcare',
            fields: [
                an('710', 'Germany (PZN)', 20),
                an('711', 'France (CIP)', 20),
                an('712', 'Spain (CN)', 20),
                an('713', 'Brazil (DRN)', 20),
                an('714', 'Portugal (AIM)', 20),
                n('7001', 'NATO stock number', 13),
                n('7004', 'Active potency', 1, 4),
                key('8018', 'Service recipient (GSRN)', 18),
                key('8017', 'Service provider (GSRN)', 18)
            ]
        },
        {
            title: 'Assets',
            fields: [
                f('8003', 'Returnable asset (GRAI)', 'an', 14, 30, { hint: '14 digits, optional serial number', pattern: /^\d{14}/ }),
                an('8004', 'Individual asset (GIAI)', 30),
                n('8006', 'Item trade piece (ITIP)', 18),
                f('253', 'Document type (GDTI)', 'an', 13, 30, { hint: '13 digits, optional serial number', pattern: /^\d{13}/ })
            ]
        },
        {
            title: 'Internal use',
            fields: [an('90', 'Agreed between partners', 30)].concat(
                [91, 92, 93, 94, 95, 96, 97, 98, 99].map(ai => an(String(ai), 'Company internal', 90)))
        }
    ];

    const FIELDS = CORE.concat(...GROUPS.map(group => group.fields));

    const needsSeparator = ai => !NO_SEPARATOR.test(ai);

    function safeDecode(text) {
        try { return decodeURIComponent(text); } catch (e) { return text; }
    }

    /* "+" stays a plus sign and later duplicates win, as it always was. */
    function parseQuery(search) {
        const params = {};
        const regex = /([^&=]+)=([^&]*)/g;
        const query = search.replace(/^\?/, '');
        let match;
        while ((match = regex.exec(query))) {
            params[safeDecode(match[1])] = safeDecode(match[2]);
        }
        return params;
    }

    /* Returns [{ field, ai, value }] in barcode order. Values are never altered or rejected. */
    function elementsFromParams(params) {
        const elements = [];
        FIELDS.forEach(field => {
            const candidates = field.type === 'decimal'
                ? Array.from({ length: field.maxDecimals + 1 }, (_, d) => field.ai + d)
                : [field.ai];
            const ai = candidates.find(candidate => params[candidate]);
            if (ai) elements.push({ field, ai, value: params[ai] });
        });
        return elements;
    }

    function build(elements) {
        let raw = '';
        let readable = '';
        elements.forEach(({ ai, value }) => {
            value = value.trim();
            if (!value) return;
            const separator = needsSeparator(ai);
            raw += ai + value + (separator ? GS : '');
            readable += `(${ai})${value}` + (separator ? '␝' : '');
        });
        return { raw, readable };
    }

    function toQuery(elements) {
        return elements
            .map(({ ai, value }) => [ai, value.trim()])
            .filter(([, value]) => value)
            .map(([ai, value]) => `${ai}=${encodeURIComponent(value)}`)
            .join('&');
    }

    function matchField(text) {
        for (const field of FIELDS) {
            if (!text.startsWith(field.ai)) continue;
            if (field.type !== 'decimal') return { field, ai: field.ai };
            const digit = text.charAt(field.ai.length);
            if (/\d/.test(digit) && Number(digit) <= field.maxDecimals) return { field, ai: field.ai + digit };
        }
        return null;
    }

    /* Splits a raw string into elements. Returns null when it is not a clean GS1 element string. */
    function parse(raw) {
        const elements = [];
        let rest = raw;
        while (rest) {
            const hit = matchField(rest);
            if (!hit || elements.some(element => element.field === hit.field)) return null;
            rest = rest.slice(hit.ai.length);
            let value;
            if (needsSeparator(hit.ai)) {
                const end = rest.indexOf(GS);
                value = end < 0 ? rest : rest.slice(0, end);
                rest = end < 0 ? '' : rest.slice(end + 1);
            } else {
                value = rest.slice(0, hit.field.max);
                rest = rest.slice(hit.field.max);
                if (value.length < hit.field.max) return null;
                if (rest.charAt(0) === GS) rest = rest.slice(1);
            }
            if (!value || value.length > hit.field.max || (hit.field.type !== 'an' && /\D/.test(value))) return null;
            elements.push({ field: hit.field, ai: hit.ai, value });
        }
        return elements.length ? elements : null;
    }

    function checkDigit(digits) {
        let sum = 0;
        for (let i = 0; i < digits.length; i++) {
            sum += Number(digits[digits.length - 1 - i]) * (i % 2 ? 1 : 3);
        }
        return String((10 - (sum % 10)) % 10);
    }

    /* YYMMDD -> { year, month, day } with the GS1 century rule, or null. Day 00 means end of month. */
    function parseDate(value, today) {
        const match = /^(\d\d)(\d\d)(\d\d)$/.exec(value);
        if (!match) return null;
        const [yy, month, day] = match.slice(1).map(Number);
        const currentYear = (today || new Date()).getFullYear();
        let year = Math.floor(currentYear / 100) * 100 + yy;
        if (year - currentYear >= 51) year -= 100;
        else if (year - currentYear <= -50) year += 100;
        const lastDay = month >= 1 && month <= 12 ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 0;
        if (!lastDay || day > lastDay) return null;
        return { year, month, day: day || lastDay };
    }

    function formatDate({ year, month, day }) {
        const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${day} ${names[month - 1]} ${year}`;
    }

    function describe(field) {
        if (field.hint) return field.hint;
        const range = field.min === field.max ? `${field.max}` : `up to ${field.max}`;
        switch (field.type) {
            case 'date': return 'YYMMDD';
            case 'an': return `Up to ${field.max} characters`;
            case 'key': return `${field.max} digits`;
            case 'decimal': return field.min === field.max ? `e.g. 1.25 or ${field.max} digits` : 'e.g. 9.99';
            default: return field.min === field.max ? `${range} digits` : `Up to ${field.max} digits`;
        }
    }

    /*
     * Advice for one value: null or { level: 'warn' | 'info', text, fix?: { label, value } }.
     * It never blocks anything, incomplete test data is a valid use of this tool.
     */
    function check(field, value, ai) {
        value = value.trim();
        if (!value) return null;
        const warn = (text, fix) => ({ level: 'warn', text, fix });
        const info = text => ({ level: 'info', text });

        if (field.type === 'an') {
            if (value.length > field.max) return warn(`Longer than ${field.max} characters`);
            if (value.length < field.min || (field.pattern && !field.pattern.test(value))) return warn(`Expected: ${describe(field)}`);
            if (/[^!"%&'()*+,\-./0-9:;<=>?A-Z_a-z]/.test(value)) return warn('Contains characters outside the GS1 character set');
            return null;
        }
        if (field.type === 'decimal' && /^\d*[.,]\d+$/.test(value)) return info('Will be converted when you leave the field');
        if (/\D/.test(value)) return warn('Only digits are allowed');
        if (value.length > field.max) return warn(`Longer than ${field.max} digits`);

        if (field.type === 'date' || field.type === 'datetime') {
            if (value.length < field.min || value.length % 2) return warn(`Expected: ${describe(field)}`);
            const parsed = parseDate(value.slice(0, 6));
            if (!parsed) return warn('Not a valid calendar date');
            const time = value.slice(6).match(/\d\d/g) || [];
            if (time.some((part, i) => Number(part) > (i ? 59 : 23))) return warn('Not a valid time');
            if (time.length === 1) time.push('00');
            return info(formatDate(parsed) + (time.length ? `, ${time.join(':')}` : ''));
        }
        if (field.type === 'gtin' || field.type === 'key') {
            if (field.type === 'gtin' ? ![8, 12, 13, 14].includes(value.length) : value.length !== field.max) {
                return warn(`Expected: ${describe(field)}`);
            }
            const body = value.slice(0, -1);
            const digit = checkDigit(body);
            if (digit !== value.slice(-1)) return warn(`Check digit should be ${digit}`, { label: `Use ${digit}`, value: body + digit });
            if (value.length < field.max) {
                return warn(`GS1 expects ${field.max} digits in a barcode`, { label: 'Add leading zeros', value: value.padStart(field.max, '0') });
            }
            return info('Check digit is correct');
        }
        if (value.length < field.min) return warn(`Expected: ${describe(field)}`);
        if (field.type === 'decimal') {
            const decimals = Number(ai.slice(-1));
            const currency = field.currency ? value.slice(0, 3) : '';
            const digits = value.slice(currency.length).padStart(decimals + 1, '0');
            const integer = digits.slice(0, digits.length - decimals).replace(/^0+(?=\d)/, '');
            const number = decimals ? `${integer}.${digits.slice(-decimals)}` : integer;
            return info(number + (field.unit ? ` ${field.unit}` : '') + (currency ? `, currency ${currency}` : ''));
        }
        return null;
    }

    /* "1,25" typed into a decimal field -> { decimals: 2, value: '000125' }; null when it does not apply. */
    function normalizeDecimal(field, value) {
        value = value.trim();
        if (field.type !== 'decimal' || field.currency) return null;
        const match = /^(\d*)[.,](\d+)$/.exec(value);
        if (match && match[2].length > field.maxDecimals) return null;
        if (!match && !/^\d+$/.test(value)) return null;
        let digits = match ? match[1] + match[2] : value;
        if (match) digits = digits.replace(/^0+/, '').padStart(match[2].length + 1, '0');
        if (digits.length > field.max) return null;
        if (field.min === field.max) digits = digits.padStart(field.max, '0');
        return { decimals: match ? match[2].length : null, value: digits };
    }

    return {
        GS, CORE, GROUPS, FIELDS, needsSeparator, parseQuery, elementsFromParams, build, toQuery,
        parse, checkDigit, parseDate, describe, check, normalizeDecimal
    };
})();

if (typeof module !== 'undefined') module.exports = GS1;
