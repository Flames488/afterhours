import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoomInviteUrl, readRoomInvite } from '../src/lib/roomInput.js';

test('room invite URLs preserve the app path and normalize the room code', () => {
  const invite = createRoomInviteUrl('https://example.test/afterhours?old=1#home', 'abcd-efgh');
  assert.equal(invite, 'https://example.test/afterhours?join=ABCDEFGH');
});

test('room invite parsing validates codes without treating normal URLs as invites', () => {
  assert.equal(readRoomInvite('?mode=online'), null);
  assert.deepEqual(readRoomInvite('?join=abcd-efgh'), { code: 'ABCDEFGH', error: '' });
  assert.match(readRoomInvite('?join=bad-code').error, /8-character room code/);
});
