import assert from 'node:assert/strict';
import test from 'node:test';
import { isRoomReaction, roomReactionEmojis } from '../src/lib/roomReactions.js';

test('room reaction allowlist accepts supported quick reactions', () => {
  for (const emoji of roomReactionEmojis) assert.equal(isRoomReaction(emoji), true);
});

test('room reaction allowlist rejects arbitrary or non-string values', () => {
  for (const value of ['hello', '💣', '', null, undefined, 42, {}]) {
    assert.equal(isRoomReaction(value), false);
  }
});
