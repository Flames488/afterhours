import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheRoomChatMediaUrl, getCachedRoomChatMediaUrl, validateRoomChatMedia, getRoomChatMediaExtension } from '../src/lib/roomChatMedia.js';

const file = (type, size) => ({ type, size });

test('validates supported image and audio attachments within their limits', () => {
  assert.equal(validateRoomChatMedia(file('image/webp', 5 * 1024 * 1024), 'image'), '');
  assert.equal(validateRoomChatMedia(file('audio/webm', 8 * 1024 * 1024), 'audio'), '');
});

test('rejects unsupported or oversized room-chat media', () => {
  assert.match(validateRoomChatMedia(file('image/png', 0), 'image'), /attachment is empty/);
  assert.match(validateRoomChatMedia(file('image/svg+xml', 100), 'image'), /JPEG, PNG, WebP, or GIF/);
  assert.match(validateRoomChatMedia(file('image/png', 5 * 1024 * 1024 + 1), 'image'), /5 MB/);
  assert.match(validateRoomChatMedia(file('audio/webm', 8 * 1024 * 1024 + 1), 'audio'), /8 MB/);
  assert.match(validateRoomChatMedia(file('text/plain', 10), 'audio'), /unsupported voice-note format/);
});

test('maps supported upload MIME types to safe extensions', () => {
  assert.equal(getRoomChatMediaExtension('image/jpeg'), 'jpg');
  assert.equal(getRoomChatMediaExtension('audio/mp4'), 'm4a');
  assert.equal(getRoomChatMediaExtension('application/octet-stream'), null);
});

test('reuses attachment URLs until they are close to expiry', () => {
  const path = 'room/user/cache-test.jpg';
  cacheRoomChatMediaUrl(path, 'signed-url', 100_000);

  assert.equal(getCachedRoomChatMediaUrl(path, 1_000), 'signed-url');
  assert.equal(getCachedRoomChatMediaUrl(path, 50_000), null);
});
