import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { getNumberedQuestionStatus } from './lib/questions400';

export default function NumberedQuestionPicker({
  questions,
  askedQuestionAt = {},
  askedQuestionNumbers = [],
  selectedNumber,
  onSelect,
  searchTerm,
  onSearchChange,
  searchId,
}) {
  const [now, setNow] = useState(Date.now());
  const askedSet = useMemo(() => new Set(askedQuestionNumbers), [askedQuestionNumbers]);
  const filteredQuestions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return questions.filter(question =>
      !query
      || question.text.toLowerCase().includes(query)
      || String(question.number).includes(query)
    );
  }, [questions, searchTerm]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const askedCount = askedSet.size;

  return (
    <section className="numbered-question-picker" aria-label="400 question deck">
      <div className="numbered-picker-heading">
        <div>
          <span className="numbered-picker-eyebrow">THE QUESTION DECK</span>
          <h3>Pick a question</h3>
          <p>Repeat any question whenever you like.</p>
        </div>
        <div className="numbered-progress-count" aria-label={`${askedCount} unique questions asked out of 400`}>
          <strong>{askedCount}</strong><span>/ 400<br/>asked</span>
        </div>
      </div>
      <div className="numbered-progress-track" role="progressbar" aria-label="Unique questions asked" aria-valuemin={0} aria-valuemax={400} aria-valuenow={Math.min(400, askedCount)}>
        <span style={{ width: `${Math.min(100, askedCount / 4)}%` }}/>
      </div>
      <div className="numbered-question-legend" aria-label="Question status legend">
        <span><i className="recent"/> Asked recently</span>
        <span><i className="older"/> Asked 5+ minutes ago</span>
      </div>
      <label className="numbered-question-search" htmlFor={searchId}>
        <Search size={17}/>
        <input
          id={searchId}
          value={searchTerm}
          onChange={event => onSearchChange(event.target.value)}
          placeholder="Search the 400 questions"
          autoComplete="off"
        />
        <small>{filteredQuestions.length} {filteredQuestions.length === 1 ? 'match' : 'matches'}</small>
      </label>
      <div className="numbered-grid" role="group" aria-label="Choose from the question deck">
        {filteredQuestions.map(question => {
          const wasAsked = askedSet.has(question.number);
          const status = getNumberedQuestionStatus(askedQuestionAt[question.number], now, wasAsked);
          return (
            <button
              type="button"
              key={question.number}
              className={`numbered-question-btn status-${status}${selectedNumber === question.number ? ' selected' : ''}`}
              onClick={() => onSelect(question.number)}
              aria-pressed={selectedNumber === question.number}
              aria-label={`Question ${question.number}${status === 'recent' ? ', asked recently' : status === 'older' ? ', asked at least five minutes ago' : ''}`}
            >
              <span className="numbered-question-number">{question.number}</span>
              {status !== 'unasked' && <span className="numbered-question-check" aria-hidden="true"><Check size={12}/></span>}
              <small>{question.text}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
