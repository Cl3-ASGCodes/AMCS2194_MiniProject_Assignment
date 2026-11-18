const sanitizeHtml = require('sanitize-html');

const RICH = {
  allowedTags: ['p', 'br', 'strong', 'em', 'u', 's', 'blockquote', 'ul', 'ol', 'li', 'h2', 'h3', 'code', 'pre', 'a', 'img', 'hr'],
  allowedAttributes: { a: ['href', 'title', 'rel', 'target'], img: ['src', 'alt', 'title'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow', target: '_blank' }) },
};

// Forum threads, comments, bios: formatted text from the Tiptap editor.
// NOTE: <img src> is allowed from any http(s) host. Tighten to your CDN host if you want to block hotlinking.
const rich = (html, maxLength = 20000) => sanitizeHtml(String(html || '').slice(0, maxLength), RICH);

// Titles, usernames, tag names: no markup at all.
const plain = (text, maxLength = 500) =>
  sanitizeHtml(String(text || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .trim().slice(0, maxLength);

module.exports = { rich, plain };
