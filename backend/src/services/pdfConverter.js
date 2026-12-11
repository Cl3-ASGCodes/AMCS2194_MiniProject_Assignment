const sharp = require('sharp');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const DEFAULT_TARGET_WIDTH = 1600;
const DEFAULT_MAX_PAGES = 500;
const MAX_PAGE_HEIGHT = 12000;
const MAX_SCALE = 8;

let mupdfPromise = null;
const loadMupdf = () => {
  if (!mupdfPromise) mupdfPromise = import('mupdf');
  return mupdfPromise;
};

const invalidPdf = () => new AppError(422, 'PDF_INVALID', 'Uploaded file is not a valid PDF');
const conversionFailed = () => new AppError(422, 'PDF_CONVERSION_FAILED', 'Could not convert this PDF into page images');

// Renders every PDF page to a WebP image in memory. MuPDF does the PDF
// rasterisation (pure WASM, no native/poppler dependency); sharp then
// re-encodes the page PNGs as compact WebP for the existing image reader.
exports.convertPdfToImages = async (buffer, { targetWidth = DEFAULT_TARGET_WIDTH, maxPages = DEFAULT_MAX_PAGES } = {}) => {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (bytes.length < 5 || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw invalidPdf();

  let doc;
  try {
    const mupdf = await loadMupdf();
    doc = mupdf.Document.openDocument(bytes, 'application/pdf');
    const pageCount = doc.countPages();
    if (!pageCount || pageCount < 1) throw new AppError(422, 'PDF_INVALID', 'PDF contains no pages');
    if (pageCount > maxPages) {
      throw new AppError(422, 'PDF_PAGE_LIMIT', `PDF has ${pageCount} pages; the maximum is ${maxPages}`);
    }

    const pages = [];
    for (let index = 0; index < pageCount; index += 1) {
      const page = doc.loadPage(index);
      const bounds = page.getBounds();
      const width = Number(bounds.x1 ?? bounds[2]) - Number(bounds.x0 ?? bounds[0]);
      const height = Number(bounds.y1 ?? bounds[3]) - Number(bounds.y0 ?? bounds[1]);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        throw new AppError(422, 'PDF_CONVERSION_FAILED', `Could not read page ${index + 1} of the PDF`);
      }

      const scale = Math.min(targetWidth / width, MAX_PAGE_HEIGHT / height, MAX_SCALE);
      const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB);
      const png = Buffer.from(pixmap.asPNG());
      if (!png.length) throw new AppError(422, 'PDF_CONVERSION_FAILED', `Could not render page ${index + 1} of the PDF`);

      const encoded = await sharp(png)
        .webp({ quality: 82, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      pages.push({
        pageNumber: index + 1,
        buffer: encoded.data,
        contentType: 'image/webp',
        width: encoded.info.width,
        height: encoded.info.height,
      });
    }
    return pages;
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn('PDF conversion failed', { err: err.message });
    throw conversionFailed();
  }
};

module.exports.MAX_PDF_PAGES = DEFAULT_MAX_PAGES;
