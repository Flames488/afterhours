export const roomChatMediaBucket = 'room-chat-media';
export const maxRoomChatImageBytes = 5 * 1024 * 1024;
export const maxRoomChatAudioBytes = 8 * 1024 * 1024;

const signedUrlCache = new Map();
const signedUrlRefreshWindowMs = 60 * 1000;
const maxCachedSignedUrls = 1000;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const audioTypes = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav']);

export function getCachedRoomChatMediaUrl(path, now = Date.now()) {
  const cached = signedUrlCache.get(path);
  if (!cached) return null;
  if (cached.expiresAt - now <= signedUrlRefreshWindowMs) {
    signedUrlCache.delete(path);
    return null;
  }
  return cached.url;
}

export function cacheRoomChatMediaUrl(path, url, expiresAt) {
  signedUrlCache.set(path, { url, expiresAt });
  if (signedUrlCache.size > maxCachedSignedUrls) {
    signedUrlCache.delete(signedUrlCache.keys().next().value);
  }
}

export function validateRoomChatMedia(file, type) {
  if (!file || typeof file.type !== 'string' || !Number.isFinite(file.size)) {
    return 'Choose a valid image or audio file.';
  }
  if (file.size < 1) return 'That attachment is empty. Choose another file.';

  if (type === 'image') {
    if (!imageTypes.has(file.type)) return 'Choose a JPEG, PNG, WebP, or GIF image.';
    if (file.size > maxRoomChatImageBytes) return 'Images must be 5 MB or smaller.';
    return '';
  }

  if (type === 'audio') {
    if (!audioTypes.has(file.type)) return 'This browser produced an unsupported voice-note format.';
    if (file.size > maxRoomChatAudioBytes) return 'Voice notes must be 8 MB or smaller.';
    return '';
  }

  return 'Unsupported chat attachment type.';
}

export function getRoomChatMediaExtension(mimeType) {
  const extensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
  };
  return extensions[mimeType] || null;
}
