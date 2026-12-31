import { getRoomNumberedReplyForRecipient } from './questions400.js';

const screensToPreserve = new Set(['chat', '400', 'truth-categories', 'dare-categories']);

export function getAutomaticQuestionRecipient(players, userId) {
  if (!userId || players?.length !== 2 || !players.some(player => player.user_id === userId)) return null;
  return players.find(player => player.user_id !== userId)?.user_id || null;
}

export function getRoomScreenAfterRefresh(currentScreen, roomStatus) {
  if (roomStatus === 'finished') return 'finished';
  if (roomStatus === 'waiting') return screensToPreserve.has(currentScreen) ? currentScreen : 'lobby';
  if (roomStatus === 'playing') return screensToPreserve.has(currentScreen) ? currentScreen : 'game';
  return currentScreen;
}

export function getRoomBackScreen(roomStatus) {
  if (roomStatus === 'waiting') return 'lobby';
  if (roomStatus === 'finished') return 'finished';
  return 'game';
}

export function getRoomPresenceUsers(presenceState, userId) {
  const presenceEntries = Object.values(presenceState || {})
    .flat()
    .filter(presence => typeof presence?.user_id === 'string');
  const onlineUserIds = [...new Set(presenceEntries.map(presence => presence.user_id))];
  const typingUserIds = [...new Set(
    presenceEntries
      .filter(presence => presence.user_id !== userId && presence.typing)
      .map(presence => presence.user_id)
  )];
  return { onlineUserIds, typingUserIds };
}

export function getNumberedQuestionNotification(session, messages, userId) {
  if (!session || !userId) return null;

  if (session.state === 'answering' && session.answerer_user_id === userId) {
    return {
      key: `${session.id}:answering:${session.current_question_number}`,
      text: `Question ${session.current_question_number} is waiting for your answer.`,
    };
  }

  if (session.state === 'replying' && session.asker_user_id === userId) {
    return {
      key: `${session.id}:replying:${session.current_question_number}`,
      text: `An answer to Question ${session.current_question_number} is ready for you.`,
    };
  }

  const reply = getRoomNumberedReplyForRecipient(session, messages, userId);
  if (reply) {
    return {
      key: `${session.id}:reply:${reply.id}`,
      text: `A reply to Question ${reply.question_number} is ready for you.`,
    };
  }

  return null;
}
