const { convertPdfToImages } = require('../../src/services/pdfConverter');
const { makeTwoPagePdf } = require('../helpers/pdf');

test('converts every PDF page to a WebP image', async () => {
  const pages = await convertPdfToImages(makeTwoPagePdf());

  expect(pages).toHaveLength(2);
  expect(pages.map((p) => p.pageNumber)).toEqual([1, 2]);
  pages.forEach((page) => {
    expect(page.contentType).toBe('image/webp');
    expect(page.buffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(page.width).toBeGreaterThan(0);
    expect(page.height).toBeGreaterThan(0);
  });
});

test('rejects non-PDF buffers', async () => {
  await expect(convertPdfToImages(Buffer.from('not a pdf'))).rejects.toMatchObject({
    status: 422,
    code: 'PDF_INVALID',
  });
});

test('rejects PDFs over the page limit', async () => {
  await expect(convertPdfToImages(makeTwoPagePdf(), { maxPages: 1 })).rejects.toMatchObject({
    status: 422,
    code: 'PDF_PAGE_LIMIT',
  });
});
