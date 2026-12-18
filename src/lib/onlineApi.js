import { ensureGuestSession, rpc, supabase } from './supabase';

export async function createRoom({ name, avatar, allowAdult = false, allowCustom = true }) {
  await ensureGuestSession();
  return rpc('create_game_room', { p_name: name, p_avatar: avatar, p_allow_adult: allowAdult, p_allow_custom: allowCustom });
}
export async function joinRoom({ code, name, avatar }) {
  await ensureGuestSession();
  return rpc('join_game_room', { p_code: code.trim().toUpperCase(), p_name: name, p_avatar: avatar });
}
export async function setReady(roomId, ready) { return rpc('set_player_ready', { p_room_id: roomId, p_ready: ready }); }
export async function updateRoomSettings(roomId, allowAdult, allowCustom) { return rpc('update_game_room_settings', { p_room_id: roomId, p_allow_adult: allowAdult, p_allow_custom: allowCustom }); }
export async function leaveRoom(roomId) { return rpc('leave_game_room', { p_room_id: roomId }); }
export async function startRoom(roomId) { return rpc('start_game_room', { p_room_id: roomId }); }
export async function setAdultConsent(roomId, optIn) { return rpc('set_player_adult_consent', { p_room_id: roomId, p_opt_in: optIn }); }
export async function selectPrompt(roomId, { type, category, prompt, turnNumber }) {
  return rpc('select_game_prompt', { p_room_id: roomId, p_type: type, p_category: category, p_prompt: prompt, p_expected_turn: turnNumber });
}
export async function advanceTurn(roomId, turnNumber) { return rpc('advance_game_turn', { p_room_id: roomId, p_expected_turn: turnNumber }); }
export async function removePlayer(roomId, playerId) { return rpc('remove_game_player', { p_room_id: roomId, p_player_id: playerId }); }
export async function endRoom(roomId) { return rpc('end_game_room', { p_room_id: roomId }); }
export async function addRoomPrompt(roomId, { type, category, prompt }) {
  return rpc('add_room_custom_prompt', { p_room_id: roomId, p_type: type, p_category: category, p_prompt: prompt });
}
export async function fetchRoom(roomId) {
  const [{ data: room, error: roomError }, { data: players, error: playersError }, { data: custom, error: customError }] = await Promise.all([
    supabase.from('game_rooms').select('*').eq('id', roomId).single(),
    supabase.from('game_players').select('*').eq('room_id', roomId).order('joined_at'),
    supabase.from('game_custom_prompts').select('*').eq('room_id', roomId).order('created_at'),
  ]);
  if (roomError) throw roomError;
  if (playersError) throw playersError;
  if (customError) throw customError;
  if (room && room.expires_at && new Date(room.expires_at).getTime() <= Date.now()) {
    throw new Error('This room has expired. Create or join another room.');
  }
  return { room, players, custom };
}
export function subscribeRoom(roomId, onChange) {
  const channel = supabase.channel(`game-room-${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_rooms', filter: `id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_custom_prompts', filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => supabase.removeChannel(channel);
}
