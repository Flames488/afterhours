import React from 'react';
import { ArrowLeft, ArrowRight, Check, PartyPopper, RotateCcw, ShieldCheck } from 'lucide-react';
import NumberedQuestionPicker from './NumberedQuestionPicker';

export default function LocalNumberedSession({
  players,
  current,
  session,
  bank,
  searchTerm,
  onSearchChange,
  answerDraft,
  onAnswerDraftChange,
  replyDraft,
  onReplyDraftChange,
  answerer,
  onAnswererChange,
  selectedQuestion,
  onSelectQuestion,
  onBack,
  onRestart,
  onAcceptHandoff,
  onSendQuestion,
  onSubmitAnswer,
  onSubmitReply,
  onSkipQuestion,
}) {
  const phaseLabel = session.phase === 'selecting'
    ? 'QUESTION SELECTION'
    : session.phase === 'answering'
      ? 'YOUR ANSWER'
      : session.phase === 'replying'
        ? 'YOUR REPLY'
        : 'SESSION COMPLETE';

  return (
    <section className="panel numbered-session-page">
      <button className="back-link" type="button" onClick={onBack}><ArrowLeft size={16}/> Back to game</button>
      <header className="numbered-session-header">
        <div>
          <span className="step-label">PASS AND PLAY · 400 QUESTIONS</span>
          <h2>Ask. Answer. Connect.</h2>
          <p>Take turns with the full question deck. Keep it honest, kind, and fun.</p>
        </div>
        {session.phase !== 'complete' && <button className="secondary-btn numbered-restart" type="button" onClick={onRestart}><RotateCcw size={15}/> Restart</button>}
      </header>
      {session.phase !== 'complete' && <div className="numbered-phase-pill"><span/>{phaseLabel}</div>}
      {!bank.valid ? (
        <div className="qa-empty-state" role="status">
          <ShieldCheck size={22}/>
          <h3>Collection not loaded</h3>
          <p>{bank.error}</p>
          <small>No replacement or fabricated questions are used.</small>
        </div>
      ) : session.phase === 'complete' ? (
        <div className="qa-complete-state numbered-finish">
          <PartyPopper size={30}/>
          <h3>Every question has had a turn</h3>
          <p>You’ve explored all 400 unique questions. Start again whenever you’re ready.</p>
          <button className="primary-btn" type="button" onClick={onRestart}><RotateCcw size={16}/> Start a fresh session</button>
        </div>
      ) : session.handoff ? (
        <section className="handoff numbered-handoff">
          <div className="handoff-orb">{session.handoff === 'answerer' ? players[session.answererIndex]?.avatar : session.handoff === 'asker' ? players[session.askerIndex]?.avatar : players[session.nextAskerIndex]?.avatar}</div>
          <div className="step-label">{session.handoff === 'answerer' ? 'PRIVATE ANSWER' : 'PRIVATE HANDOFF'}</div>
          <h2>Pass the phone to<br/><span>{session.handoff === 'answerer' ? players[session.answererIndex]?.name : session.handoff === 'asker' ? players[session.askerIndex]?.name : players[session.nextAskerIndex]?.name}</span></h2>
          {session.handoff === 'answerer' && <p className="muted">Question {session.questionNumber}: {bank.questions[session.questionNumber - 1]?.text}</p>}
          <button className="primary-btn" type="button" onClick={onAcceptHandoff}>I’m ready <ArrowRight size={17}/></button>
        </section>
      ) : session.phase === 'answering' ? (
        <form className="numbered-answer-form" onSubmit={event => { event.preventDefault(); onSubmitAnswer(); }}>
          <div className="numbered-question"><span>QUESTION {session.questionNumber}</span><h3>{bank.questions[session.questionNumber - 1]?.text}</h3></div>
          {session.answererIndex === current ? (
            <>
              <label htmlFor="numbered-answer">Your answer</label>
              <textarea id="numbered-answer" value={answerDraft} maxLength={1000} onChange={event => onAnswerDraftChange(event.target.value)} placeholder="Answer honestly…"/>
              <div className="chat-compose-footer"><small>{answerDraft.length}/1000</small><div className="answer-actions"><button className="secondary-btn" type="button" onClick={onSkipQuestion}>Skip</button><button className="primary-btn" type="submit" disabled={!answerDraft.trim()}>Done <Check size={16}/></button></div></div>
            </>
          ) : <p className="qa-turn-state">Pass the phone to {players[session.answererIndex]?.name} to answer.</p>}
        </form>
      ) : session.phase === 'replying' ? (
        <div className="numbered-reply-stage">
          <div className="numbered-question"><span>QUESTION {session.questionNumber}</span><h3>{bank.questions[session.questionNumber - 1]?.text}</h3></div>
          <div className="numbered-message"><span>Answer from {players[session.answererIndex]?.name}</span><p>{session.answer}</p></div>
          {session.askerIndex === current ? (
            <form className="numbered-answer-form" onSubmit={event => { event.preventDefault(); onSubmitReply(); }}>
              <label htmlFor="numbered-reply">Your reply</label>
              <textarea id="numbered-reply" value={replyDraft} maxLength={1000} onChange={event => onReplyDraftChange(event.target.value)} placeholder="Respond or tap Done to pass the turn…"/>
              <div className="chat-compose-footer"><small>{replyDraft.length}/1000</small><div className="answer-actions"><button className="secondary-btn" type="button" onClick={onSkipQuestion}>Skip</button><button className="primary-btn" type="submit" disabled={!replyDraft.trim()}>Done <Check size={16}/></button></div></div>
            </form>
          ) : <p className="qa-turn-state">Pass the phone to {players[session.askerIndex]?.name} to read and reply.</p>}
        </div>
      ) : (
        <div className="numbered-select-stage">
          <div className="numbered-turn-note">
            <span className="avatar">{players[session.nextAskerIndex]?.avatar || '🎮'}</span>
            <div><strong>{session.nextAskerIndex === current ? 'Your turn to choose' : `${players[session.nextAskerIndex]?.name} is choosing`}</strong><small>Choose any question. Repeats are welcome.</small></div>
          </div>
          {session.nextAskerIndex === current && <>
            <label className="field-label numbered-answerer-label" htmlFor="numbered-answerer">PLAYER TO ANSWER</label>
            <select id="numbered-answerer" value={answerer} onChange={event => onAnswererChange(event.target.value)}>
              <option value="">Choose a player</option>
              {players.map((player, index) => index !== session.nextAskerIndex && <option value={index} key={index}>{player.name}</option>)}
            </select>
            {selectedQuestion && <div className="selected-question-confirmation"><div><span>QUESTION {selectedQuestion}</span><h3>{bank.questions[selectedQuestion - 1]?.text}</h3></div><div className="selected-question-actions"><button className="secondary-btn" type="button" onClick={() => onSelectQuestion(null)}>Clear</button><button className="primary-btn" type="button" disabled={!answerer} onClick={onSendQuestion}>Send question <ArrowRight size={16}/></button></div></div>}
            <NumberedQuestionPicker
              questions={bank.questions}
              askedQuestionAt={session.askedQuestionAt}
              askedQuestionNumbers={session.usedQuestionNumbers}
              selectedNumber={selectedQuestion}
              onSelect={onSelectQuestion}
              searchTerm={searchTerm}
              onSearchChange={onSearchChange}
              searchId="numbered-question-search"
            />
          </>}
        </div>
      )}
    </section>
  );
}
