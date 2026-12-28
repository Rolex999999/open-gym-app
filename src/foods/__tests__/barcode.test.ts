import { readBarcode } from '@/foods/barcode';

test.each([
  ['3017620422003', '3017620422003'],
  ['5449000000996', '5449000000996'],
  ['96385074', '96385074'],
  ['042100005264', '042100005264'],
  [' 3 017620 422003 ', '3017620422003'],
])('accepts %s', (text, barcode) => expect(readBarcode(text)).toBe(barcode));

test.each(['3017620422004', '301762042200a', '30176204220', '', '0', 'https://example.com'])(
  'refuses "%s"',
  (text) => expect(readBarcode(text)).toBeNull(),
);

test('a 12 digit code is the same with or without its leading zero', () => {
  expect(readBarcode('0042100005264')).toBe('042100005264');
});

test('expands short UPC-E codes', () => {
  expect(readBarcode('04252614', 'upc_e')).toBe('042100005264');
  expect(readBarcode('04252614')).toBe('042100005264');
  expect(readBarcode('04252615', 'upc_e')).toBeNull();
});

test('eight digits are EAN-8 if they fit, unless the camera says otherwise', () => {
  expect(readBarcode('96385074', 'ean8')).toBe('96385074');
  expect(readBarcode('96385074', 'upc_e')).toBeNull();
});
