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

export function readRoomInvite(search) {
  const params = new URLSearchParams(search);
  if (!params.has('join')) return null;
  const code = normalizeRoomCode(params.get('join'));
  return { code, error: validateRoomCode(code) };
}

export function createRoomInviteUrl(currentUrl, roomCode) {
  const codeError = validateRoomCode(roomCode);
  if (codeError) throw new Error(codeError);
  const inviteUrl = new URL(currentUrl);
  inviteUrl.search = '';
  inviteUrl.hash = '';
  inviteUrl.searchParams.set('join', normalizeRoomCode(roomCode));
  return inviteUrl.toString();
}

export function validateDisplayName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) return 'Enter a display name to continue.';
  if (name.length > 18) return 'Display names must be 18 characters or fewer.';
  return '';
}
