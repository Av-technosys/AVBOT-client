export const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
const mimeTypes: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  '3gp': 'video/3gpp',
  '3gpp': 'video/3gpp',
  aac: 'audio/aac',
  amr: 'audio/amr',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  txt: 'text/plain',
  text: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export const MEDIA_ACCEPT = [
  ...Object.keys(mimeTypes).map((extension) => `.${extension}`),
  ...new Set(Object.values(mimeTypes)),
].join(',');
export const MEDIA_UPLOAD_HELP =
  'Images up to 20 MB, audio and video up to 16 MB, documents up to 100 MB.';

export function mediaKind(mime: string) {
  if (mime === 'image/webp') return 'STICKER';
  if (['image/jpeg', 'image/png'].includes(mime)) return 'IMAGE';
  if (['video/mp4', 'video/3gpp', 'video/3gp'].includes(mime)) return 'VIDEO';
  if (['audio/aac', 'audio/amr', 'audio/mpeg', 'audio/mp4', 'audio/ogg'].includes(mime))
    return 'AUDIO';
  if (Object.values(mimeTypes).includes(mime)) return 'DOCUMENT';
  return null;
}

export function canSendMedia(file: { mimeType: string; size: number }, format?: string) {
  const kind = mediaKind(file.mimeType);
  if (!kind || file.size <= 0) return false;
  if (format && (kind !== format || (format === 'DOCUMENT' && file.mimeType !== 'application/pdf')))
    return false;
  const limit =
    kind === 'STICKER'
      ? 500 * 1024
      : (kind === 'IMAGE' ? 5 : kind === 'DOCUMENT' ? 100 : 16) * 1024 * 1024;
  return file.size <= limit;
}

export function mediaSupportsCaption(file: { mimeType: string }) {
  const kind = mediaKind(file.mimeType);
  return kind !== 'AUDIO' && kind !== 'STICKER';
}

export function fileMime(file: File) {
  const mime = mimeTypes[file.name.split('.').pop()?.toLowerCase() ?? ''];
  if (!mime) throw new Error('Choose a supported image, video, audio, or document file.');
  if (!file.size) throw new Error('The selected file is empty.');
  const kind = mediaKind(mime);
  const limit = kind === 'DOCUMENT' ? 100 : kind === 'AUDIO' || kind === 'VIDEO' ? 16 : 20;
  if (file.size > limit * 1024 * 1024) throw new Error(`This file must be ${limit} MB or smaller.`);
  return mime;
}
