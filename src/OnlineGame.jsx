import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Globe2, LoaderCircle, MessageCircle, Plus, RefreshCw, Send, ShieldCheck, Users, X } from 'lucide-react';
import prompts from './data/prompts.json';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { addRoomPrompt, advanceTurn, answerRoomQuestion, askRoomQuestion, createRoom, endRoom, fetchRoom, fetchRoomQuestions, joinRoom, removePlayer, selectPrompt, setReady, setAdultConsent, startRoom, subscribeRoom, subscribeRoomQuestions, updateRoomSettings, leaveRoom } from './lib/onlineApi';
import { validateCustomPrompt } from './lib/gameEngine';
import { validateRoomAnswer, validateRoomQuestion } from './lib/roomQuestions';

const avatars = ['🦊','🐼','🐸','🐯','🐨','🐙','🦄','🐻','🐵','🐧','🐺','🐰'];
const truthCategories = Object.keys(prompts.truth);
const dareCategories = Object.keys(prompts.dare);

export default function OnlineGame({ onBack }) {
  const [screen,setScreen] = useState('entry');
  const [name,setName] = useState('');
  const [avatar,setAvatar] = useState('🦊');
  const [code,setCode] = useState('');
  const [allowAdult,setAllowAdult] = useState(false);
  const [allowCustom,setAllowCustom] = useState(true);
  const [roomId,setRoomId] = useState(null);
  const [roomCode,setRoomCode] = useState('');
  const [room,setRoom] = useState(null);
  const [players,setPlayers] = useState([]);
  const [custom,setCustom] = useState([]);
  const [userId,setUserId] = useState(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [customOpen,setCustomOpen] = useState(false);
  const [customType,setCustomType] = useState('truth');
  const [customCategory,setCustomCategory] = useState('Getting to Know You');
  const [customText,setCustomText] = useState('');
  const [roomQuestions,setRoomQuestions] = useState([]);
  const [questionTarget,setQuestionTarget] = useState('');
  const [questionDraft,setQuestionDraft] = useState('');
  const [answerDrafts,setAnswerDrafts] = useState({});
  const [returnScreen,setReturnScreen] = useState('game');


  const me = players.find(p => p.user_id === userId);
  const host = room?.host_user_id === userId;
  const currentPlayer = players.find(p => p.id === room?.current_player_id);
  const myTurn = currentPlayer?.user_id === userId;

  const refresh = useCallback(async () => {
    if (!roomId || !supabase) return;
    const result = await fetchRoom(roomId);
    setRoom(result.room); setPlayers(result.players); setCustom(result.custom);
  }, [roomId]);
  const loadRoomQuestions = useCallback(async () => {
    if (!roomId) return;
    const result = await fetchRoomQuestions(roomId);
    setRoomQuestions(result);
  }, [roomId]);

  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem('afterhours-online-room') || 'null'); if(saved?.roomId){setRoomId(saved.roomId);setRoomCode(saved.roomCode || '');} } catch {}
  }, []);

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    const load = async () => { try { const r = await fetchRoom(roomId); if(active){setRoom(r.room);setPlayers(r.players);setCustom(r.custom);setScreen(current=>current==='ask-anything'?current:r.room.status==='waiting'?'lobby':r.room.status==='finished'?'finished':'game');} } catch(e){ if(active){setError(e.message);if(/expired/i.test(e.message)){setScreen('finished');localStorage.removeItem('afterhours-online-room');}} } };
    load();
    const unsubscribe = subscribeRoom(roomId, () => load().catch(e=>active&&setError(e.message)));
    const poll = window.setInterval(() => load().catch(()=>{}), 7000);
    return () => { active=false; unsubscribe(); window.clearInterval(poll); };
  }, [roomId]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({data})=>setUserId(data.user?.id || null));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,session)=>setUserId(session?.user?.id || null));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!roomId || screen !== 'ask-anything') return;
    let active = true;
    const load = () => fetchRoomQuestions(roomId).then(result => {
      if (active) setRoomQuestions(result);
    }).catch(e => {
      if (active) setError(e.message || 'Could not load room questions.');
    });
    load();
    const unsubscribe = subscribeRoomQuestions(roomId, load);
    const poll = window.setInterval(load, 7000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(poll);
    };
  }, [roomId, screen, loadRoomQuestions]);

  const run = async (fn, success) => {
    setLoading(true); setError(''); setNotice('');
    try { const result = await fn(); if(success) setNotice(success); return result; }
    catch(e){ setError(e.message || 'Something went wrong. Please try again.'); }
    finally { setLoading(false); }
  };

  const makeRoom = async () => {
    const result = await run(()=>createRoom({name,avatar,allowAdult,allowCustom}));
    const created = Array.isArray(result) ? result[0] : result; if(created?.room_id){setRoomId(created.room_id);setRoomCode(created.room_code);localStorage.setItem('afterhours-online-room',JSON.stringify({roomId:created.room_id,roomCode:created.room_code}));setScreen('lobby');}
  };
  const enterRoom = async () => {
    const result = await run(()=>joinRoom({code,name,avatar}));
    if(result){setRoomId(result);setRoomCode(code.trim().toUpperCase());localStorage.setItem('afterhours-online-room',JSON.stringify({roomId:result,roomCode:code.trim().toUpperCase()}));setScreen('lobby');}
  };
  const doReady = async () => run(async()=>{await setReady(roomId,!me?.is_ready);await refresh();}, me?.is_ready?'You are marked as not ready.':'You are ready.');
  const doStart = async () => run(async()=>{await startRoom(roomId);await refresh();},'Game started.');
  const copy = async () => { try { await navigator.clipboard.writeText(roomCode); setNotice('Room code copied.'); } catch { setNotice(`Share this code: ${roomCode}`); } };

  const getPrompt = async (type,category) => {
    if(!myTurn){setError('It is not your turn yet.');return;}
    if(category.includes('18+') && (!room?.allow_adult || players.some(p=>!p.adult_opt_in))){setError('Every player must agree before using 18+ prompts. Enable your own consent first.');return;}
    const base = (prompts[type][category] || []).map((text,i)=>({text,id:`${type}:${category}:${i}`}));
    const extra = room?.allow_custom ? custom.filter(x=>x.prompt_type===type&&x.category===category).map(x=>({text:x.prompt,id:x.id})) : [];
    const used = new Set(room?.used_prompts || []);
    const available = [...base,...extra].filter(x=>!used.has(x.text));
    if(!available.length){setError('No unused prompts remain in this category. Choose another category.');return;}
    const chosen = available[Math.floor(Math.random()*available.length)];
    await run(async()=>{await selectPrompt(roomId,{type,category,prompt:chosen.text,turnNumber:room.turn_number});await refresh();setScreen('game');},'Prompt selected.');
  };
  const next = async () => run(async()=>{await advanceTurn(roomId,room.turn_number);await refresh();},'Next turn.');
  const addCustom = async () => {
    const validationError = validateCustomPrompt(customText);
    if(validationError){setError(validationError);return;}
    const result = await run(async()=>{await addRoomPrompt(roomId,{type:customType,category:customCategory,prompt:customText.trim()});await refresh();},'Custom prompt added to this room.');
    if(result !== undefined){setCustomText('');setCustomOpen(false);}
  };

  const openAskAnything = () => {
    setReturnScreen(screen);
    setError('');
    setNotice('');
    setScreen('ask-anything');
  };
  const sendQuestion = async () => {
    const validationError = validateRoomQuestion(questionDraft);
    if (validationError) { setError(validationError); return; }
    if (!questionTarget) { setError('Choose a player to receive your question.'); return; }
    const result = await run(async () => {
      await askRoomQuestion(roomId, questionTarget, questionDraft.trim());
      await loadRoomQuestions();
      return true;
    }, 'Question sent privately to that player.');
    if (result) setQuestionDraft('');
  };
  const sendAnswer = async (questionId) => {
    const answerText = answerDrafts[questionId] || '';
    const validationError = validateRoomAnswer(answerText);
    if (validationError) { setError(validationError); return; }
    const result = await run(async () => {
      await answerRoomQuestion(questionId, answerText.trim());
      await loadRoomQuestions();
      return true;
    }, 'Reply delivered to the asker.');
    if (result) setAnswerDrafts(current => ({ ...current, [questionId]: '' }));
  };
  const leave = () => { if(roomId) leaveRoom(roomId).catch(()=>{}); localStorage.removeItem('afterhours-online-room'); setRoomId(null);setRoom(null);setPlayers([]);setCustom([]);setRoomQuestions([]);setRoomCode('');setScreen('entry');setError('');setNotice(''); };
  const playerOrder = useMemo(()=>players,[players]);
  const waitingQuestions = roomQuestions.filter(question => question.recipient_user_id === userId && !question.answer_text).length;

  if(!isSupabaseConfigured) return <section className="panel narrow"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Back</button><div className="step-label">ONLINE MULTIPLAYER</div><h2>One small setup step.</h2><p className="muted">The online game is implemented, but it needs your Supabase project credentials before it can create real rooms.</p><div className="safety-note"><ShieldCheck size={17}/><span>Create a <b>.env</b> file using the supplied <b>.env.example</b>. Do not put a service-role key in the frontend.</span></div></section>;

  return <section className="panel narrow online-live">
    <button className="back-link" onClick={roomId?leave:onBack}><ArrowLeft size={16}/> {roomId?'Leave room':'Back'}</button>
    <div className="step-label"><Globe2 size={13}/> ONLINE MULTIPLAYER <span>· PRIVATE ROOMS</span></div>
    {screen==='entry' && <>
      <h2>Play together,<br/><span>from anywhere.</span></h2><p className="muted">No account or password needed. A temporary guest identity is created on this device.</p>
      <label className="field-label">YOUR DISPLAY NAME</label><input value={name} maxLength={18} onChange={e=>setName(e.target.value)} placeholder="Enter your name"/>
      <label className="field-label">CHOOSE AN AVATAR</label><div className="avatar-options online-avatars">{avatars.map(a=><button key={a} className={avatar===a?'selected':''} onClick={()=>setAvatar(a)}>{a}</button>)}</div>
      <div className="setting-row"><div><b>Allow 18+ category</b><small>Room-level setting; each player must also opt in</small></div><button className={'switch '+(allowAdult?'on':'')} onClick={()=>setAllowAdult(!allowAdult)}><i/></button></div>
      <div className="setting-row"><div><b>Allow custom prompts</b><small>Players can add prompts to this room</small></div><button className={'switch '+(allowCustom?'on':'')} onClick={()=>setAllowCustom(!allowCustom)}><i/></button></div>
      <button className="primary-btn full" disabled={loading||!name.trim()} onClick={makeRoom}>{loading?<LoaderCircle className="spin" size={17}/>:<Plus size={17}/>} Create private room</button>
      <div className="join-box"><label>HAVE A ROOM CODE?</label><input value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8))} placeholder="8-CHARACTER CODE" maxLength={8}/><button className="secondary-btn full" disabled={loading||!name.trim()||code.length!==8} onClick={enterRoom}>Join room <ArrowRight size={16}/></button></div>
    </>}
    {screen==='lobby' && room && <>
      <h2>Waiting for<br/><span>your crew.</span></h2>
      <div className="room-code-box"><small>SHARE THIS ROOM CODE</small><strong>{room.code}</strong><button onClick={copy}><Copy size={16}/> Copy code</button></div>
      <div className="lobby-players">{playerOrder.map((p,i)=><div className="player-row" key={p.id}><span className="avatar">{p.avatar}</span><div className="player-info"><b>{p.display_name} {p.user_id===userId?'(You)':''}</b><small>{p.is_host?'Host':'Player '+(i+1)}</small></div><span className="ready-tag"><Check size={13}/>{p.is_ready?'Ready':'Not ready'}</span>{host&&!p.is_host&&<button className="remove-btn" aria-label={`Remove ${p.display_name}`} onClick={()=>run(async()=>{await removePlayer(roomId,p.id);await refresh();},`${p.display_name} removed.`)}><X size={15}/></button>}</div>)}</div>
      <p className="muted tiny-note"><Users size={14}/> {players.length}/10 players · {players.length<2?'Need at least 2 players to start.':'Everyone must be ready.'}</p>
      {host&&<div className="host-room-settings"><div className="step-label">HOST SETTINGS</div><div className="setting-row"><div><b>Allow 18+ category</b><small>Every player must opt in separately</small></div><button className={'switch '+(room.allow_adult?'on':'')} onClick={()=>run(async()=>{await updateRoomSettings(roomId,!room.allow_adult,room.allow_custom);await refresh();})}><i/></button></div><div className="setting-row"><div><b>Allow custom prompts</b><small>Players can add prompts to this room</small></div><button className={'switch '+(room.allow_custom?'on':'')} onClick={()=>run(async()=>{await updateRoomSettings(roomId,room.allow_adult,!room.allow_custom);await refresh();})}><i/></button></div></div>}
      <button className="primary-btn full" disabled={loading||me?.is_ready} onClick={doReady}>{me?.is_ready?'You are ready':'I am ready'} <Check size={16}/></button>
      {host&&<button className="secondary-btn full" disabled={loading||players.length<2||players.some(p=>!p.is_ready)} onClick={doStart}><RefreshCw size={16}/> Start game</button>}
      {host&&<button className="text-btn" disabled={loading} onClick={()=>run(async()=>{await endRoom(roomId);await refresh();setScreen('finished');},'Room ended.')}>End room</button>}
      {!host&&<p className="tiny-note">The host can start when everyone is ready.</p>}
      <button className="secondary-btn full qa-open-button" onClick={openAskAnything}><MessageCircle size={17}/> Ask Anything{waitingQuestions>0?` · ${waitingQuestions} waiting`:''}</button>
    </>}
    {screen==='finished' && <><h2>This room<br/><span>has ended.</span></h2><p className="muted">The host ended this session. You can return to the home screen.</p><button className="primary-btn full" onClick={leave}>Back to home <ArrowRight size={16}/></button></>}
    {screen==='game' && room && <>
      <div className="game-top"><div className="turn-chip">ROUND IN PROGRESS <span>· TURN {room.turn_number}</span></div><span className="ready-tag">{players.length} PLAYERS</span></div>
      {host&&<div className="host-room-settings"><div className="step-label">HOST SETTINGS</div><div className="setting-row"><div><b>Allow custom prompts</b><small>Turn off to stop new custom prompts</small></div><button className={'switch '+(room.allow_custom?'on':'')} onClick={()=>run(async()=>{await updateRoomSettings(roomId,room.allow_adult,!room.allow_custom);await refresh();})}><i/></button></div><div className="setting-row"><div><b>Allow 18+ category</b><small>All players still need to opt in</small></div><button className={'switch '+(room.allow_adult?'on':'')} onClick={()=>run(async()=>{await updateRoomSettings(roomId,!room.allow_adult,room.allow_custom);await refresh();})}><i/></button></div><button className="text-btn" disabled={loading} onClick={()=>run(async()=>{await endRoom(roomId);await refresh();setScreen('finished');},'Room ended.')}>End room</button></div>}
      <div className="current-player"><span className="avatar huge">{currentPlayer?.avatar||'🎮'}</span><div><small>{myTurn?'IT’S YOUR TURN':'CURRENT PLAYER'}</small><h2>{currentPlayer?.display_name||'Waiting...'}</h2></div></div>
      <button className="secondary-btn full qa-open-button" onClick={openAskAnything}><MessageCircle size={17}/> Ask Anything{waitingQuestions>0?` · ${waitingQuestions} waiting`:''}</button>
      {room.current_prompt ? <div className="challenge-card"><div className={'type-tag '+room.current_type}>{room.current_type==='truth'?'? TRUTH':'✦ DARE'}</div><div className="step-label">{room.current_category?.toUpperCase()}</div><h2>{room.current_prompt}</h2><div className="challenge-actions">{myTurn&&<button className="secondary-btn" onClick={next} disabled={loading}>Skip — no pressure</button>}{(myTurn||host)&&<button className="primary-btn" onClick={next} disabled={loading}>Done <ArrowRight size={16}/></button>}</div></div> : myTurn ? <>
        <p className="muted">Choose Truth or Dare. Your selection will appear on every connected device.</p>
        <div className="choice-grid"><button className="choice-card truth-card" onClick={()=>setScreen('truth-categories')}><span className="choice-symbol">?</span><b>TRUTH</b><small>Tell us something real.</small><ArrowRight size={17}/></button><button className="choice-card dare-card" onClick={()=>setScreen('dare-categories')}><span className="choice-symbol">✦</span><b>DARE</b><small>Take on the challenge.</small><ArrowRight size={17}/></button></div>
      </> : <div className="safety-note"><Users size={17}/><span>Waiting for <b>{currentPlayer?.display_name}</b> to choose Truth or Dare. The game updates automatically.</span></div>}
      <div className="adult-toggle"><div><b>My 18+ consent</b><small>Every player must opt in; this is not age verification</small></div><button className={'switch '+(me?.adult_opt_in?'on':'')} onClick={()=>run(async()=>{await setAdultConsent(roomId,!me?.adult_opt_in);await refresh();},!me?.adult_opt_in?'You opted in to the 18+ category.':'You opted out of the 18+ category.') }><i/></button></div>
      {room.allow_custom&&<button className="text-btn" onClick={()=>setCustomOpen(true)}><Plus size={15}/> Add a custom prompt</button>}
      <div className="turn-dots">{playerOrder.map(p=><i key={p.id} className={p.id===room.current_player_id?'active':''}/>)}</div>
    </>}
    {(screen==='truth-categories'||screen==='dare-categories') && <>
      <button className="back-link" onClick={()=>setScreen('game')}><ArrowLeft size={15}/> Back</button>
      <h2>{screen==='truth-categories'?'Get honest.':'Bring the energy.'}</h2><p className="muted">Choose a category to reveal one unused prompt.</p>
      <div className="category-list">{(screen==='truth-categories'?truthCategories:dareCategories).filter(c=>room.allow_adult||!c.includes('18+')).map((c,i)=><button className="category-row" key={c} onClick={()=>getPrompt(screen==='truth-categories'?'truth':'dare',c)}><span className="category-number">{String(i+1).padStart(2,'0')}</span><span><b>{c}</b><small>{screen==='truth-categories'?'Truth questions':'Dare challenges'}</small></span><ArrowRight size={17}/></button>)}</div>
    </>}
    {screen==='ask-anything' && room && <>
      <button className="back-link" onClick={()=>{setScreen(returnScreen);setError('');setNotice('');}}><ArrowLeft size={15}/> Back to room</button>
      <div className="step-label"><MessageCircle size={14}/> PRIVATE ROOM QUESTIONS</div>
      <h2>Ask Anything</h2>
      <p className="muted">Send a question to one player. Only you and that player can see it and its reply.</p>
      <div className="qa-compose">
        <label htmlFor="qa-recipient">SEND TO</label>
        <select id="qa-recipient" value={questionTarget} onChange={event=>setQuestionTarget(event.target.value)}>
          <option value="">Choose a player</option>
          {players.filter(player=>player.user_id!==userId).map(player=><option key={player.user_id} value={player.user_id}>{player.display_name}</option>)}
        </select>
        <label htmlFor="qa-question">YOUR QUESTION</label>
        <textarea id="qa-question" value={questionDraft} maxLength={300} onChange={event=>setQuestionDraft(event.target.value)} placeholder="Write a respectful question…"/>
        <div className="qa-compose-footer"><small>{questionDraft.length}/300</small><button className="primary-btn" disabled={loading||!questionTarget||!questionDraft.trim()} onClick={sendQuestion}><Send size={16}/> Send privately</button></div>
        {players.length<2&&<p className="tiny-note">Invite another player to the room before sending a question.</p>}
      </div>
      <div className="qa-list-heading"><h3>Your room questions</h3><span>{roomQuestions.length}</span></div>
      {roomQuestions.length===0
        ? <p className="muted qa-empty">No questions yet. Sent questions and replies will appear here.</p>
        : <div className="qa-list">{roomQuestions.map(question=>{
          const sentByMe=question.asker_user_id===userId;
          const otherPlayer=players.find(player=>player.user_id===(sentByMe?question.recipient_user_id:question.asker_user_id));
          return <article className="qa-card" key={question.id}>
            <div className="qa-card-meta"><b>{sentByMe?'You asked':'Question for you'}</b><span>{sentByMe?`To ${otherPlayer?.display_name||'a room player'}`:`From ${otherPlayer?.display_name||'a room player'}`}</span></div>
            <p className="qa-question-text">{question.question_text}</p>
            {question.answer_text
              ? <div className="qa-answer"><b>Reply</b><p>{question.answer_text}</p></div>
              : sentByMe
                ? <p className="qa-status">Waiting for their reply</p>
                : <div className="qa-answer-form"><label htmlFor={`answer-${question.id}`}>YOUR REPLY</label><textarea id={`answer-${question.id}`} value={answerDrafts[question.id]||''} maxLength={1000} onChange={event=>setAnswerDrafts(current=>({...current,[question.id]:event.target.value}))} placeholder="Write your reply…"/><div className="qa-compose-footer"><small>{(answerDrafts[question.id]||'').length}/1000</small><button className="secondary-btn" disabled={loading||!(answerDrafts[question.id]||'').trim()} onClick={()=>sendAnswer(question.id)}><Send size={15}/> Send reply</button></div></div>}
          </article>;
        })}</div>}
      <div className="safety-note"><ShieldCheck size={17}/><span>Keep it respectful. Don’t include contact details or private information. Either player may skip or leave the conversation.</span></div>
    </>}
    {error&&<div className="error-note"><X size={15}/>{error}</div>}{notice&&<div className="inline-note"><Check size={15}/>{notice}</div>}
    {loading&&<p className="tiny-note"><LoaderCircle className="spin" size={14}/> Working…</p>}
    {customOpen&&<div className="modal-backdrop" onClick={()=>setCustomOpen(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setCustomOpen(false)}><X/></button><div className="step-label">ROOM CUSTOM PROMPT</div><h2>Add a prompt</h2><p className="muted">Keep it respectful. Anyone can skip any prompt.</p><div className="segmented"><button className={customType==='truth'?'active':''} onClick={()=>{setCustomType('truth');setCustomCategory(truthCategories[0]);}}>Truth</button><button className={customType==='dare'?'active':''} onClick={()=>{setCustomType('dare');setCustomCategory(dareCategories[0]);}}>Dare</button></div><select value={customCategory} onChange={e=>setCustomCategory(e.target.value)}>{(customType==='truth'?truthCategories:dareCategories).filter(c=>room.allow_adult||!c.includes('18+')).map(c=><option key={c}>{c}</option>)}</select><textarea value={customText} onChange={e=>setCustomText(e.target.value)} maxLength={180} placeholder="Write a prompt…"/><div className="modal-bottom"><small>{customText.length}/180</small><button className="primary-btn" disabled={loading||customText.trim().length<5} onClick={addCustom}>Add prompt <Plus size={16}/></button></div></div></div>}
  </section>;
}
