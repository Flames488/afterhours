const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;

export function normalizeRoomCode(value) {
  return typeof value === 'string'
    ? value.trim().replace(/[\s-]/g, '').toUpperCase()
    : '';
}

export function validateRoomCode(value) {
  const code = normalizeRoomCode(value);
  if (code.length !== 8) return 'Enter the full 8-character room code.';
  if (!ROOM_CODE_PATTERN.test(code)) {
    return 'Room codes use letters A–H, J–N, P–Z and digits 2–9.';
  }
  return '';
}

export function validateDisplayName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) return 'Enter a display name to continue.';
  if (name.length > 18) return 'Display names must be 18 characters or fewer.';
  return '';
}
