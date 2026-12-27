import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeImei,
  computeLuhnCheckDigit,
  calculateAge,
  calculateDateDifference,
  calculateGstVat,
  calculateStorageCapacity,
  calculateRecommendedRam,
  convertUnit,
  estimatePasswordEntropy,
  generateSecurePassword,
  processJson,
  formatHtml,
  minifyCss,
  minifyJs,
  encodeBase64Utf8,
  decodeBase64Utf8,
  validateSocialUrl,
  parsePageRanges,
} from './toolEngines';

test('IMEI Luhn validation identifies valid and invalid 15-digit IMEIs', () => {
  const prefix = '35326305123456';
  const check = computeLuhnCheckDigit(prefix);
  const valid = analyzeImei(`${prefix}${check}`);
  assert.equal(valid.validLength, true);
  assert.equal(valid.luhnValid, true);
  assert.equal(valid.tac, '35326305');
  assert.match(valid.vendorHint, /Apple/);

  const wrongDigit = (check + 1) % 10;
  const invalid = analyzeImei(`${prefix}${wrongDigit}`);
  assert.equal(invalid.validLength, true);
  assert.equal(invalid.luhnValid, false);
  assert.equal(invalid.expectedCheckDigit, check);

  const short = analyzeImei('12345');
  assert.equal(short.validLength, false);
});

test('Age and Date Difference calculators handle exact calendar boundaries', () => {
  const age = calculateAge('2000-01-15', '2026-01-15');
  assert.ok(age);
  assert.equal(age.years, 26);
  assert.equal(age.months, 0);
  assert.equal(age.days, 0);
  assert.equal(age.nextBirthdayDays, 0);

  assert.equal(calculateAge('2030-01-01', '2026-01-01'), null);

  const diff = calculateDateDifference('2026-01-05', '2026-01-12'); // Mon to Mon
  assert.ok(diff);
  assert.equal(diff.totalDays, 7);
  assert.equal(diff.businessDays, 5);
  assert.equal(diff.weekendDays, 2);
});

test('GST/VAT exclusive and inclusive math stay balanced', () => {
  const ex = calculateGstVat(100, 18, 'exclusive');
  assert.equal(ex.taxAmount, 18);
  assert.equal(ex.grossAmount, 118);
  assert.equal(ex.halfTax, 9);

  const inc = calculateGstVat(118, 18, 'inclusive');
  assert.equal(inc.baseAmount, 100);
  assert.equal(inc.taxAmount, 18);
});

test('Storage and RAM calculators return realistic binary capacity', () => {
  const st = calculateStorageCapacity(128, 10);
  assert.ok(st.usableGib > 118 && st.usableGib < 120);
  assert.ok(st.availableForUserGb > 100);

  const ram = calculateRecommendedRam({
    osOverheadGb: 3.5,
    browserTabs: 20,
    heavyApps: 2,
    gamingOrEditing: true,
    localAi: false,
  });
  assert.ok(ram.recommendedGb >= 16);
});

test('Unit converter handles linear and temperature scales', () => {
  assert.equal(Math.round(convertUnit(100, 'temperature', 'C', 'F')), 212);
  assert.equal(Math.round(convertUnit(32, 'temperature', 'F', 'C')), 0);
  assert.equal(Number(convertUnit(1, 'length', 'km', 'm').toFixed(2)), 1000);
  assert.equal(Number(convertUnit(1024, 'data', 'KiB', 'MiB').toFixed(2)), 1);
});

test('Password generator and entropy estimator work deterministically for constraints', () => {
  const pw = generateSecurePassword({
    length: 20,
    upper: true,
    lower: true,
    numbers: true,
    symbols: true,
  });
  assert.equal(pw.length, 20);
  const ent = estimatePasswordEntropy(pw);
  assert.ok(ent.bits >= 80);
});

test('Developer formatters, minifiers, and Base64 UTF-8 codecs', () => {
  const json = processJson('{"b":1,"a":[2,3]}', 2, true);
  assert.equal(json.valid, true);
  assert.equal(json.minified, '{"a":[2,3],"b":1}');
  assert.equal(json.stats?.keys, 2);

  const badJson = processJson('{bad}');
  assert.equal(badJson.valid, false);
  assert.ok(badJson.error);

  const html = formatHtml('<div><p>Hello</p></div>', 2);
  assert.equal(html, '<div>\n  <p>\n    Hello\n  </p>\n</div>');

  const css = minifyCss('/* note */ body { color: #fff; margin: 0px; }');
  assert.equal(css, 'body{color:#fff;margin:0px}');

  const js = minifyJs('// comment\nconst a = "https://example.com"; /* multi */\nconst b = a + 1;');
  assert.equal(js, 'const a="https://example.com";const b=a+1;');

  const encoded = encodeBase64Utf8('Mr.X Tools ⚡');
  assert.equal(decodeBase64Utf8(encoded), 'Mr.X Tools ⚡');
});

test('Social URL validator allows only supported platforms and valid schemes', () => {
  assert.equal(validateSocialUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube').valid, true);
  assert.equal(validateSocialUrl('https://x.com/openai/status/123', 'x').valid, true);
  assert.equal(validateSocialUrl('javascript:alert(1)').valid, false);
  assert.equal(validateSocialUrl('https://evil.example/video').valid, false);
  assert.equal(validateSocialUrl('https://vimeo.com/123', 'youtube').valid, false);
});

test('PDF page range parser returns deduplicated sorted zero-based indices', () => {
  assert.deepEqual(parsePageRanges('1-3, 2, 5, 99', 6), [0, 1, 2, 4]);
});
