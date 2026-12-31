import { ensureGuestSession, rpc, supabase } from './supabase';
import { normalizeRoomCode, validateDisplayName, validateRoomCode } from './roomInput';
import { isRoomReaction } from './roomReactions';
import { cacheRoomChatMediaUrl, getCachedRoomChatMediaUrl, getRoomChatMediaExtension, roomChatMediaBucket, validateRoomChatMedia } from './roomChatMedia';
import { getRoomPresenceUsers } from './onlineRoomState';

export async function createRoom({ name, avatar, allowAdult = false, allowCustom = true }) {
  const nameError = validateDisplayName(name);
  if (nameError) throw new Error(nameError);
  await ensureGuestSession();
  return rpc('create_game_room', { p_name: name.trim(), p_avatar: avatar, p_allow_adult: allowAdult, p_allow_custom: allowCustom });
}
export async function joinRoom({ code, name, avatar }) {
  const codeError = validateRoomCode(code);
  if (codeError) throw new Error(codeError);
  const nameError = validateDisplayName(name);
  if (nameError) throw new Error(nameError);
  await ensureGuestSession();
  return rpc('join_game_room', { p_code: normalizeRoomCode(code), p_name: name.trim(), p_avatar: avatar });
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
export async function askRoomQuestion(roomId, recipientUserId, questionText) {
  return rpc('ask_room_question', {
    p_room_id: roomId,
    p_recipient_user_id: recipientUserId,
    p_question_text: questionText,
  });
}
export async function answerRoomQuestion(questionId, answerText) {
  return rpc('answer_room_question', {
    p_question_id: questionId,
    p_answer_text: answerText,
  });
}
export async function sendRoomChatMessage(roomId, messageText) {
  return rpc('send_room_chat_message', {
    p_room_id: roomId,
    p_message_text: messageText,
  });
}
export async function editRoomChatMessage(messageId, messageText) {
  return rpc('edit_room_chat_message', {
    p_message_id: messageId,
    p_message_text: messageText,
  });
}
export async function deleteRoomChatMessage(messageId) {
  const mediaPath = await rpc('delete_room_chat_message', {
    p_message_id: messageId,
  });
  if (!mediaPath) return { mediaCleanupFailed: false };

  try {
    const { error } = await supabase.storage.from(roomChatMediaBucket).remove([mediaPath]);
    if (error) throw error;
    return { mediaCleanupFailed: false };
  } catch (error) {
    console.error('The message was deleted, but its room chat attachment could not be removed:', error);
    return { mediaCleanupFailed: true };
  }
}
export async function sendRoomChatMediaMessage(roomId, type, file) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const validationError = validateRoomChatMedia(file, type);
  if (validationError) throw new Error(validationError);

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in before sending room media.');

  const extension = getRoomChatMediaExtension(file.type);
  if (!extension) throw new Error('Unsupported chat attachment type.');
  const path = `${roomId}/${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from(roomChatMediaBucket)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;

  try {
    return await rpc('send_room_chat_media_message', {
      p_room_id: roomId,
      p_message_type: type,
      p_media_path: path,
      p_media_mime_type: file.type,
      p_media_size_bytes: file.size,
    });
  } catch (error) {
    if (error?.code) {
      const { error: cleanupError } = await supabase.storage.from(roomChatMediaBucket).remove([path]);
      if (cleanupError) console.error('Could not clean up an unsent room chat attachment:', cleanupError);
    }
    throw error;
  }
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
export async function fetchRoomQuestions(roomId) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('room_questions')
    .select('id,room_id,asker_user_id,recipient_user_id,question_text,answer_text,created_at,answered_at,expires_at')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
export async function fetchRoomChatMessages(roomId, { before = null, limit = 50 } = {}) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const pageSize = Math.min(Math.max(Number.isInteger(limit) ? limit : 50, 1), 100);
  let query = supabase
    .from('room_chat_messages')
    .select('id,room_id,sender_user_id,message_text,created_at,edited_at,deleted_at,message_type,media_path,media_mime_type')
    .eq('room_id', roomId);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(pageSize + 1);
  if (error) throw error;
  const rows = data || [];
  const hasMore = rows.length > pageSize;
  const messages = await Promise.all(rows.slice(0, pageSize).reverse().map(async message => {
    if (!message.media_path) return message;
    const cachedUrl = getCachedRoomChatMediaUrl(message.media_path);
    if (cachedUrl) return { ...message, media_url: cachedUrl };
    const { data: signed, error: signedUrlError } = await supabase.storage
      .from(roomChatMediaBucket)
      .createSignedUrl(message.media_path, 60 * 60);
    if (signedUrlError) {
      console.error('Could not create a signed URL for a room chat attachment:', signedUrlError);
      return { ...message, media_url: null };
    }
    cacheRoomChatMediaUrl(message.media_path, signed.signedUrl, Date.now() + 60 * 60 * 1000);
    return { ...message, media_url: signed.signedUrl };
  }));
  return { messages, hasMore };
}
export async function fetchRoomChatReadReceipts(roomId, messageIds) {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!messageIds.length) return [];
  const { data, error } = await supabase
    .from('room_chat_read_receipts')
    .select('message_id,reader_user_id,read_at')
    .eq('room_id', roomId)
    .in('message_id', messageIds);
  if (error) throw error;
  return data || [];
}
export async function markRoomChatMessagesRead(roomId, messageIds) {
  if (!messageIds.length) return;
  return rpc('mark_room_chat_messages_read', {
    p_room_id: roomId,
    p_message_ids: messageIds,
  });
}
export async function getOrCreate400QuestionSession(roomId) {
  return rpc('get_or_create_room_400_question_session', { p_room_id: roomId });
}
export async function restart400QuestionSession(roomId) {
  return rpc('restart_room_400_question_session', { p_room_id: roomId });
}
export async function select400Question(roomId, questionNumber, answererUserId) {
  return rpc('select_room_400_question', {
    p_room_id: roomId,
    p_question_number: questionNumber,
    p_answerer_user_id: answererUserId,
  });
}
export async function submit400Answer(roomId, answerText) {
  return rpc('submit_room_400_answer', { p_room_id: roomId, p_answer_text: answerText });
}
export async function submit400Reply(roomId, replyText) {
  return rpc('submit_room_400_reply', { p_room_id: roomId, p_reply_text: replyText });
}
export async function skip400Question(roomId) {
  return rpc('skip_room_400_question', { p_room_id: roomId });
}
export async function fetch400QuestionState(roomId) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [{ data: sessions, error: sessionError }, { data: messages, error: messageError }] = await Promise.all([
    supabase.from('room_400_question_sessions').select('*').eq('room_id', roomId).eq('is_active', true).limit(1),
    supabase.from('room_400_question_messages').select('*').eq('room_id', roomId).order('created_at', { ascending: true }),
  ]);
  if (sessionError) throw sessionError;
  if (messageError) throw messageError;
  return { session: sessions?.[0] || null, messages: messages || [] };
}
export function subscribeRoom(roomId, onChange) {
  const channel = supabase.channel(`game-room-${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_rooms', filter: `id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_custom_prompts', filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => supabase.removeChannel(channel);
}
export function subscribeRoomQuestions(roomId, onChange) {
  if (!supabase) return () => {};
  const channel = supabase.channel(`room-questions-${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_questions', filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => supabase.removeChannel(channel);
}
export function subscribeRoomChat(roomId, { onChange, onStatus = () => {}, onTyping = () => {}, onPresence = () => {}, onCapture = () => {}, onReaction = () => {}, userId }) {
  if (!supabase) return { unsubscribe: () => {}, setTyping: () => {}, notifyCapture: () => {}, sendReaction: async () => { throw new Error('Supabase is not configured.'); } };
  let subscribed = false;
  let typing = false;
  const channel = supabase.channel(`room-chat-${roomId}`, {
    config: { private: true, presence: { key: `${userId}:${Math.random().toString(36).slice(2)}` } },
  })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_chat_messages', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_chat_read_receipts', filter: `room_id=eq.${roomId}` }, onChange)
    .on('presence', { event: 'sync' }, () => {
      const { onlineUserIds, typingUserIds } = getRoomPresenceUsers(channel.presenceState(), userId);
      onPresence(onlineUserIds);
      onTyping(typingUserIds);
    })
    .on('broadcast', { event: 'capture-alert' }, ({ payload }) => {
      if (payload?.user_id !== userId) onCapture(payload);
    })
    .on('broadcast', { event: 'room-reaction' }, ({ payload }) => {
      if (payload && payload.user_id !== userId && isRoomReaction(payload.emoji)) onReaction(payload);
    })
    .subscribe(status => {
      subscribed = status === 'SUBSCRIBED';
      onStatus(status);
        if (subscribed) channel.track({ user_id: userId, typing }).catch(error => console.error('Could not update chat typing status:', error));
    });
  return {
    unsubscribe: () => supabase.removeChannel(channel),
    setTyping: value => {
        typing = value;
        if (subscribed) channel.track({ user_id: userId, typing }).catch(error => console.error('Could not update chat typing status:', error));
    },
    notifyCapture: kind => {
        if (subscribed) channel.send({
        type: 'broadcast',
        event: 'capture-alert',
        payload: { user_id: userId, kind, sent_at: new Date().toISOString() },
        }).catch(error => console.error('Could not send chat capture alert:', error));
    },
    sendReaction: async emoji => {
      if (!isRoomReaction(emoji)) throw new Error('Unsupported room reaction.');
      if (!subscribed) throw new Error('Live reactions are unavailable while reconnecting.');
      await channel.send({
        type: 'broadcast',
        event: 'room-reaction',
        payload: { user_id: userId, emoji, sent_at: new Date().toISOString() },
      });
    },
  };
}
export function subscribe400Questions(roomId, onChange) {
  if (!supabase) return () => {};
  const channel = supabase.channel(`room-400-${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_400_question_sessions', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_400_question_messages', filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => supabase.removeChannel(channel);
}
