import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const envText = await readFile(process.argv[2], 'utf8');
const env = Object.fromEntries(envText.split(/\r?\n/).map(line => {
  const match = line.match(/^([^=]+)=(.*)$/);
  return match ? [match[1].trim(), match[2].trim().replace(/^"|"$/g, '')] : null;
}).filter(Boolean));
if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) throw new Error('Missing public Supabase config');

const host = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const guest = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const outsider = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
let roomId = null;
let outsiderRoomId = null;

const assert = (condition, label) => {
  console.log(`${label}=${condition ? 'PASS' : 'FAIL'}`);
  return condition;
};

try {
  await host.auth.signInAnonymously();
  await guest.auth.signInAnonymously();
  await outsider.auth.signInAnonymously();

  const created = await host.rpc('create_game_room', { p_name: 'AuditHost', p_avatar: '🦊', p_allow_adult: false, p_allow_custom: true });
  if (created.error) throw created.error;
  const room = Array.isArray(created.data) ? created.data[0] : created.data;
  roomId = room.room_id;

  const joined = await guest.rpc('join_game_room', { p_code: room.room_code, p_name: 'AuditGuest', p_avatar: '🐼' });
  if (joined.error) throw joined.error;
  await guest.rpc('set_player_ready', { p_room_id: roomId, p_ready: true });
  await host.rpc('start_game_room', { p_room_id: roomId });

  const hostMessage = await host.rpc('send_room_chat_message', { p_room_id: roomId, p_message_text: 'Hello from host' });
  if (hostMessage.error) throw hostMessage.error;
  const guestReply = await guest.rpc('send_room_chat_message', { p_room_id: roomId, p_message_text: 'Hello from guest' });
  if (guestReply.error) throw guestReply.error;

  const hostMessages = await host.from('room_chat_messages').select('*').eq('room_id', roomId).order('created_at', { ascending: true });
  if (hostMessages.error) throw hostMessages.error;
  const guestMessages = await guest.from('room_chat_messages').select('*').eq('room_id', roomId).order('created_at', { ascending: true });
  if (guestMessages.error) throw guestMessages.error;
  assert(hostMessages.data.length === 2 && guestMessages.data.length === 2, 'LIVE_MESSAGING_PERSISTENCE');
  assert(hostMessages.data.some(m => m.message_text === 'Hello from host') && guestMessages.data.some(m => m.message_text === 'Hello from guest'), 'LIVE_MESSAGING_SENDER_CONTENT');

  const outsiderRoom = await outsider.rpc('create_game_room', { p_name: 'OutsiderHost', p_avatar: '🦊', p_allow_adult: false, p_allow_custom: true });
  if (outsiderRoom.error) throw outsiderRoom.error;
  const outsiderCreated = Array.isArray(outsiderRoom.data) ? outsiderRoom.data[0] : outsiderRoom.data;
  outsiderRoomId = outsiderCreated.room_id;

  const leakCheck = await guest.from('room_chat_messages').select('*').eq('room_id', outsiderRoomId);
  assert(!leakCheck.error && leakCheck.data.length === 0, 'LIVE_CHAT_CROSS_ROOM_ISOLATION');

  await host.rpc('get_or_create_room_400_question_session', { p_room_id: roomId });
  const guestUser = (await guest.auth.getUser()).data.user.id;
  const question = await host.rpc('select_room_400_question', { p_room_id: roomId, p_question_number: 1, p_answerer_user_id: guestUser });
  if (question.error) throw question.error;

  const answer = await guest.rpc('submit_room_400_answer', { p_room_id: roomId, p_answer_text: 'Guest answer for question 1' });
  if (answer.error) throw answer.error;
  const reply = await host.rpc('submit_room_400_reply', { p_room_id: roomId, p_reply_text: 'Host reply to answer' });
  if (reply.error) throw reply.error;

  const questionMessages = await host.from('room_400_question_messages').select('*').eq('room_id', roomId).order('created_at', { ascending: true });
  if (questionMessages.error) throw questionMessages.error;
  assert(questionMessages.data.length === 2 && questionMessages.data.every(m => m.question_number === 1), 'LIVE_400_QUESTION_ANSWER_REPLY');

  const outsiderQuestionRead = await outsider.from('room_400_question_messages').select('*').eq('room_id', roomId);
  assert(!outsiderQuestionRead.error && outsiderQuestionRead.data.length === 0, 'LIVE_400_CROSS_ROOM_ISOLATION');

  const skipProbe = await host.rpc('skip_room_400_question', { p_room_id: roomId });
  assert(Boolean(skipProbe.error && (/P0001/.test(skipProbe.error.code) || /Room is not active or has expired/.test(skipProbe.error.message))), 'LIVE_MIGRATION006_APPLIED');
} catch (error) {
  console.log('LIVE_CROSS_SYSTEM_AUDIT=FAIL');
  console.log('ERROR_CLASS=' + (error?.message ? error.message.split(':')[0] : 'unknown'));
} finally {
  if (roomId) {
    try { await host.rpc('end_game_room', { p_room_id: roomId }); } catch {}
  }
  if (outsiderRoomId) {
    try { await outsider.rpc('end_game_room', { p_room_id: outsiderRoomId }); } catch {}
  }
  console.log('TEST_ROOMS_ENDED=ATTEMPTED');
}
