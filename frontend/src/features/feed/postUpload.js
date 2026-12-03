import { uploads } from '../../api/modules';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_SIZE = 10 * 1024 * 1024;

export async function uploadFile(file) {
  if (!file || !ALLOWED_TYPES.has(file.type)) {
    throw new Error('Unsupported file type. Use a JPEG, PNG, WebP or GIF image.');
  }
  if (file.size > MAX_SIZE) {
    throw new Error('File too large. Maximum image size is 10MB.');
  }
  const signed = await uploads.presign({ kind: 'post', contentType: file.type, size: file.size });
  const details = signed?.data ?? signed;
  if (!details?.uploadUrl || !details?.key) throw new Error('Upload details are missing from the presigned response');
  await uploads.upload({
    uploadUrl: details.uploadUrl,
    headers: details.headers ?? {},
    file,
  });
  return details.key;
}

export default uploadFile;
