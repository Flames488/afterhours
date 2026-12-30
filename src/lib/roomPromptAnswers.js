export function getRoomQuestionForTurn(questions, roomId, turnNumber) {
  return questions.find(question =>
    question.room_id === roomId &&
    question.game_turn_number === turnNumber
  ) || null;
}

export function getPromptAnswerView(question, userId) {
  if (!question || !userId) return null;

  const answered = Boolean(question.answered_at);
  const answerText = answered ? question.answer_text : null;
  if (question.asker_user_id === userId) {
    return {
      role: 'asker',
      hasAnswer: answered,
      canSeeAnswer: answered,
      answerText,
    };
  }

  if (question.recipient_user_id === userId) {
    return {
      role: 'answerer',
      hasAnswer: answered,
      canSeeAnswer: answered,
      answerText,
    };
  }

  return null;
}
