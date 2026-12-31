import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, Users, Globe2, Smartphone, Plus, X, Copy, Check, Sparkles, Settings, ShieldCheck, Volume2, VolumeX, RotateCcw, Crown, Heart, Flame, MessageCircle, Clock3, ChevronDown, PartyPopper, Shuffle, Play, LockKeyhole, Zap, LogOut, Send, Bell, CheckCheck, LoaderCircle } from 'lucide-react';
import './style.css';
import './accessibility.css';
import PwaControls from './PwaControls';
import promptLibrary from './data/prompts.json';
import { nextPlayerIndex, pickUnusedPrompt, validateCustomPrompt } from './lib/gameEngine';
import { getLocalConversation, validateChatMessage } from './lib/localChat';
import { readRoomInvite } from './lib/roomInput';
import questionBankSource from './data/questions400.json';
import { acceptLocalNumberedHandoff, chooseLocalNumberedQuestion, createLocalNumberedSession, getLocalNumberedReplyForNextAsker, submitLocalNumberedAnswer, submitLocalNumberedReply, validateNumberedAnswer, validateNumberedQuestionBank } from './lib/questions400';

const avatars = ['🦊','🐼','🐸','🐯','🐨','🐙','🦄','🐻','🐵','🐧','🐺','🐰'];
const colors = ['#a78bfa','#fb7185','#38bdf8','#fbbf24','#34d399','#f472b6','#818cf8','#fb923c'];
const truthBank = promptLibrary.truth;
const dareBank = promptLibrary.dare;
const categories = Object.keys(truthBank);
const dareCategories = Object.keys(dareBank);
const makeDefaultPlayers = () => [{name:'Alex',avatar:'🦊'},{name:'Jordan',avatar:'🐼'}];
const OnlineGame = lazy(() => import('./OnlineGame'));

function App(){
 const [page,setPage]=useState('home'); const [mode,setMode]=useState('local'); const [players,setPlayers]=useState(makeDefaultPlayers); const [draft,setDraft]=useState(''); const [avatar,setAvatar]=useState('🐸'); const [current,setCurrent]=useState(0); const [kind,setKind]=useState(''); const [category,setCategory]=useState(''); const [prompt,setPrompt]=useState(''); const [used,setUsed]=useState([]); const [custom,setCustom]=useState([]); const [customOn,setCustomOn]=useState(true); const [adultOn,setAdultOn]=useState(false); const [showPrompt,setShowPrompt]=useState(false); const [roomCode,setRoomCode]=useState('NOVA-82'); const [joinCode,setJoinCode]=useState(''); const [roomReady,setRoomReady]=useState(false); const [muted,setMuted]=useState(true); const [timerOn,setTimerOn]=useState(false); const [seconds,setSeconds]=useState(30); const [customType,setCustomType]=useState('truth'); const [customText,setCustomText]=useState(''); const [showCustom,setShowCustom]=useState(false); const [history,setHistory]=useState([]); const [toast,setToast]=useState('');
 const [customCategory,setCustomCategory]=useState('Getting to Know You');
 const [localChatMessages,setLocalChatMessages]=useState([]);
 const [chatDraft,setChatDraft]=useState('');
 const [chatViewer,setChatViewer]=useState(null);
 const [chatPartner,setChatPartner]=useState(null);
 const [pendingChatRecipient,setPendingChatRecipient]=useState(null);
 const [pendingChatSender,setPendingChatSender]=useState(null);
 const [showConfirm,setShowConfirm]=useState(false);
 const [confirmAction,setConfirmAction]=useState('exit');
 const [hydrated,setHydrated]=useState(false);
 const [numberedSession,setNumberedSession]=useState(()=>createLocalNumberedSession(2));
 const [numberedAnswerDraft,setNumberedAnswerDraft]=useState('');
 const [numberedReplyDraft,setNumberedReplyDraft]=useState('');
 const [numberedAnswerer,setNumberedAnswerer]=useState('');
 const [questionSearch,setQuestionSearch]=useState('');
 const [questionPage,setQuestionPage]=useState(0);
 const [selectedNumberedQuestion,setSelectedNumberedQuestion]=useState(null);
 const [truthAnswerDraft,setTruthAnswerDraft]=useState('');
 const [truthAnswerSent,setTruthAnswerSent]=useState(false);
 const [onlineSettingsOpen,setOnlineSettingsOpen]=useState(false);
 const [notifications,setNotifications]=useState([]);
 const [notificationsOpen,setNotificationsOpen]=useState(false);
 const [openOnlineChatRequest,setOpenOnlineChatRequest]=useState(false);
 const notificationCenterRef=useRef(null);
 useEffect(()=>{
  try{
   const savedOnline=JSON.parse(localStorage.getItem('afterhours-online-room')||'null');
   if(savedOnline?.roomId){
    setMode('online');
    setPage('online');
   }
   const saved=JSON.parse(localStorage.getItem('afterhours-pass-play')||'null');
   if(saved && Array.isArray(saved.players) && saved.players.length>=2){
    setPlayers(saved.players); setMode(saved.mode||'local'); setCurrent(Number.isInteger(saved.current)?saved.current:0);
    setKind(saved.kind||''); setCategory(saved.category||''); setPrompt(saved.prompt||'');
    setUsed(Array.isArray(saved.used)?saved.used:[]); setCustom(Array.isArray(saved.custom)?saved.custom:[]);
    setLocalChatMessages(Array.isArray(saved.localChatMessages)?saved.localChatMessages:[]);
    setCustomOn(saved.customOn!==false); setAdultOn(saved.adultOn===true); setMuted(saved.muted!==false);
    setTimerOn(saved.timerOn===true); setSeconds(saved.seconds||30); setHistory(Array.isArray(saved.history)?saved.history:[]);
    setChatViewer(Number.isInteger(saved.chatViewer)?saved.chatViewer:null);
    setChatPartner(Number.isInteger(saved.chatPartner)?saved.chatPartner:null);
    setPendingChatRecipient(Number.isInteger(saved.pendingChatRecipient)?saved.pendingChatRecipient:null);
    setPendingChatSender(Number.isInteger(saved.pendingChatSender)?saved.pendingChatSender:null);
    if(saved.numberedSession && typeof saved.numberedSession==='object') setNumberedSession(saved.numberedSession);
    if(Number.isInteger(saved.selectedNumberedQuestion)&&saved.selectedNumberedQuestion>=1&&saved.selectedNumberedQuestion<=400) setSelectedNumberedQuestion(saved.selectedNumberedQuestion);
    if(saved.page && ['handoff','game','categories','challenge','local-chat-handoff','numbered-400'].includes(saved.page)) setPage(saved.page);
   }
  }catch{}
  if(readRoomInvite(window.location.search)){
   setMode('online');
   setPage('online');
  }
  setHydrated(true);
 },[]);
 useEffect(()=>{
  if(!hydrated)return;
  try{
   if(['home','setup','avatars'].includes(page)){localStorage.removeItem('afterhours-pass-play');return;}
   const savedPage=page.startsWith('local-chat-')&&page!=='local-chat-handoff'?'handoff':page;
   localStorage.setItem('afterhours-pass-play',JSON.stringify({page:savedPage,mode,players,current,kind,category,prompt,used,custom,customOn,adultOn,muted,timerOn,seconds,history,localChatMessages,chatViewer,chatPartner,pendingChatRecipient,pendingChatSender,numberedSession,selectedNumberedQuestion}));
  }catch(error){console.error('Could not persist Pass & Play state:',error);setToast('This browser could not save the game for recovery.');}
 },[hydrated,page,mode,players,current,kind,category,prompt,used,custom,customOn,adultOn,muted,timerOn,seconds,history,localChatMessages,chatViewer,chatPartner,pendingChatRecipient,pendingChatSender,numberedSession,selectedNumberedQuestion]);
 useEffect(()=>{
  if(!notificationsOpen)return undefined;
  const handlePointerDown=event=>{if(!notificationCenterRef.current?.contains(event.target))setNotificationsOpen(false);};
  const handleKeyDown=event=>{if(event.key==='Escape')setNotificationsOpen(false);};
  document.addEventListener('pointerdown',handlePointerDown);
  document.addEventListener('keydown',handleKeyDown);
  return ()=>{document.removeEventListener('pointerdown',handlePointerDown);document.removeEventListener('keydown',handleKeyDown);};
 },[notificationsOpen]);
 useEffect(()=>{
  if(page==='numbered-400'&&numberedSession.phase==='selecting'&&!numberedSession.handoff)setCurrent(numberedSession.nextAskerIndex);
 },[page,numberedSession.phase,numberedSession.handoff,numberedSession.nextAskerIndex]);
 const notify=(s)=>{setToast(s);setTimeout(()=>setToast(''),2200)};
 const addAppNotification=useCallback(({title,message,target='room'})=>{
  setNotifications(current=>[{id:`${Date.now()}-${Math.random().toString(36).slice(2)}`,title,message,target,createdAt:new Date().toISOString(),read:false},...current].slice(0,30));
 },[]);
 const consumeOpenOnlineChatRequest=useCallback(()=>setOpenOnlineChatRequest(false),[]);
 const clearOnlineNotifications=useCallback(()=>{setNotifications([]);setOpenOnlineChatRequest(false);},[]);
 const markAllNotificationsRead=()=>setNotifications(current=>current.map(item=>({...item,read:true})));
 const openNotification=notification=>{
  setNotifications(current=>current.map(item=>item.id===notification.id?{...item,read:true}:item));
  setNotificationsOpen(false);
  setMode('online');
  setPage('online');
  setOpenOnlineChatRequest(notification.target==='chat');
 };
 const playLocalNotification=()=>{if(muted)return;try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;const context=new Ctx();const oscillator=context.createOscillator();const gain=context.createGain();oscillator.frequency.value=660;gain.gain.setValueAtTime(.035,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.18);oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+.18);}catch{}};
 const addPlayer=()=>{if(!draft.trim())return;if(players.length>=10){notify('Maximum 10 players');return;}setPlayers([...players,{name:draft.trim(),avatar:avatars[players.length%avatars.length]}]);setDraft('');};
 const removePlayer=(i)=>{if(players.length<=2){notify('At least 2 players are required');return;}setPlayers(players.filter((_,n)=>n!==i));};
 const startGame=()=>{if(players.length<2){notify('Add at least 2 players');return;}setCurrent(0);setUsed([]);setHistory([]);setLocalChatMessages([]);setChatViewer(null);setChatPartner(null);setPendingChatRecipient(null);setPendingChatSender(null);setNumberedSession(createLocalNumberedSession(players.length));setSelectedNumberedQuestion(null);setNumberedAnswerer('');setPage('handoff');};
 const nextTurn=()=>{setCurrent(nextPlayerIndex(current,players.length));setShowPrompt(false);setKind('');setPrompt('');setCategory('');setTruthAnswerDraft('');setTruthAnswerSent(false);setPage(mode==='local'?'handoff':'game');};
 const chooseType=(t)=>{setKind(t);setPage('categories');};
 const getPrompt=(t,c)=>{const bank=t==='truth'?truthBank[c]:dareBank[c];const pool=customOn?custom.filter(x=>x.type===t&&x.category===c).map(x=>x.text):[];const p=pickUnusedPrompt({bank:bank||[],custom:pool,used});if(!p){notify('No prompts in this category yet');return;}setUsed([...used,p]);setPrompt(p);setCategory(c);setShowPrompt(true);setTruthAnswerDraft('');setTruthAnswerSent(false);setHistory([...history,{player:players[current].name,type:t,prompt:p}]);setPage('challenge');};
 const addCustom=()=>{const error=validateCustomPrompt(customText);if(error){notify(error);return;}const text=customText.trim();const duplicate=custom.some(prompt=>prompt.type===customType&&prompt.category===customCategory&&prompt.text.toLowerCase()===text.toLowerCase());if(duplicate){notify('That custom prompt has already been added');return;}setCustom([...custom,{type:customType,category:customCategory,text}]);setCustomText('');setShowCustom(false);notify('Custom prompt added');};
 const copyCode=()=>{navigator.clipboard?.writeText(roomCode);notify('Room code copied');};
 const activeCategories=kind==='truth'?categories:dareCategories;
 const eligible=(c)=>adultOn||!c.includes('18+');
 const unreadNotificationCount=notifications.filter(item=>!item.read).length;
 const openLocalChat=(viewer=current)=>{setChatViewer(viewer);setChatPartner(null);setChatDraft('');setPage('local-chat-select');};
 const chooseLocalChatPartner=(index)=>{const viewer=Number.isInteger(chatViewer)?chatViewer:current;setChatViewer(viewer);setChatPartner(index);setChatDraft('');setPage('local-chat-compose');};
 const openLocalConversation=(index)=>{
  const viewer=Number.isInteger(chatViewer)?chatViewer:current;
  setPendingChatSender(index);setPendingChatRecipient(viewer);setPage('local-chat-handoff');
 };
 const sendLocalChatMessage=(event)=>{
  event.preventDefault();
  const validationError=validateChatMessage(chatDraft);
  if(validationError){notify(validationError);return;}
  if(!Number.isInteger(chatViewer)||!Number.isInteger(chatPartner)||chatViewer===chatPartner){notify('Choose another player before sending.');return;}
  setLocalChatMessages(messages=>[...messages,{id:`${Date.now()}-${Math.random().toString(36).slice(2)}`,from:chatViewer,to:chatPartner,text:chatDraft.trim(),createdAt:new Date().toISOString()}]);
  setPendingChatSender(chatViewer);
  setPendingChatRecipient(chatPartner);
  setChatDraft('');
  setPage('local-chat-handoff');
 };
 const receiveLocalChat=()=>{
  if(!Number.isInteger(pendingChatRecipient)||!Number.isInteger(pendingChatSender))return;
  setChatViewer(pendingChatRecipient);
  setChatPartner(pendingChatSender);
  playLocalNotification();
  setPage('local-chat-thread');
 };
 const numberedBank=useMemo(()=>validateNumberedQuestionBank(questionBankSource),[]);
 const openNumberedQuestions=(event)=>{
  event?.preventDefault?.();
  event?.stopPropagation?.();
  setQuestionSearch('');
  setNumberedAnswerDraft('');
  setNumberedReplyDraft('');
  setNumberedAnswerer('');
  if(!numberedBank.valid){notify(numberedBank.error);}
  setPage('numbered-400');
 };
 const stageNumberedQuestion=(questionNumber)=>{
  setSelectedNumberedQuestion(questionNumber);
 };
 const sendNumberedQuestion=()=>{
  if(!selectedNumberedQuestion){notify('Select a question first');return;}
  if(!numberedAnswerer){notify('Choose the player who will answer');return;}
  try{
   const answerer=Number(numberedAnswerer);
   const next=chooseLocalNumberedQuestion(numberedSession,selectedNumberedQuestion,answerer,players.length);
   setNumberedSession(next);
   setSelectedNumberedQuestion(null);
   setNumberedAnswerDraft('');
   setNumberedAnswerer('');
   notify(`Question ${selectedNumberedQuestion} sent`);
  }catch(error){notify(error.message||'Could not send that question');}
 };
 const submitNumberedAnswer=()=>{
  try{setNumberedSession(submitLocalNumberedAnswer(numberedSession,numberedAnswerDraft));setNumberedAnswerDraft('');}
  catch(error){notify(error.message||'Could not send the answer');}
 };
 const submitNumberedReply=()=>{
  try{const nextSession=submitLocalNumberedReply(numberedSession,numberedReplyDraft);setNumberedSession(nextSession);if(nextSession.phase==='complete')setCurrent(nextSession.nextAskerIndex);setNumberedReplyDraft('');}
  catch(error){notify(error.message||'Could not send the reply');}
 };
 const submitTruthAnswer=()=>{
  const text=truthAnswerDraft.trim();
  if(!text){notify('Write an answer before submitting');return;}
  setHistory(items=>items.map((item,index)=>index===items.length-1?{...item,answer:text}:item));
  setTruthAnswerSent(true);notify('Answer sent');
 };
 const acceptNumberedHandoff=()=>{
  const recipientIndex=numberedSession.handoff==='answerer'?numberedSession.answererIndex:numberedSession.handoff==='asker'?numberedSession.askerIndex:numberedSession.nextAskerIndex;
  if(Number.isInteger(recipientIndex))setCurrent(recipientIndex);
  setNumberedSession(session=>acceptLocalNumberedHandoff(session));
 };
 const skipLocalNumberedQuestion=()=>{
  setNumberedSession(session=>({
   ...session,
   phase:'selecting',
   nextAskerIndex:session.answererIndex,
   questionNumber:null,
   askerIndex:null,
   answererIndex:null,
   answer:'',
   reply:'',
   handoff:'next',
  }));
  setNumberedAnswerDraft('');
  setNumberedReplyDraft('');
  notify('Question skipped. The next player is ready.');
 };
 const requestConfirm=(action)=>{setConfirmAction(action);setShowConfirm(true);};
 const exitLocalGame=()=>{
  try{localStorage.removeItem('afterhours-pass-play');}catch(error){console.error('Could not clear the saved Pass & Play session:',error);}
  setShowConfirm(false);setPage('home');setPlayers(makeDefaultPlayers());setDraft('');setCurrent(0);setKind('');setCategory('');setPrompt('');setUsed([]);setCustom([]);setHistory([]);setLocalChatMessages([]);setChatViewer(null);setChatPartner(null);setPendingChatRecipient(null);setPendingChatSender(null);setShowPrompt(false);setShowCustom(false);setNumberedSession(createLocalNumberedSession(2));setNumberedAnswerDraft('');setNumberedReplyDraft('');setSelectedNumberedQuestion(null);setNumberedAnswerer('');
 };
 const restartLocalGame=()=>{
  setShowConfirm(false);setCurrent(0);setKind('');setCategory('');setPrompt('');setUsed([]);setHistory([]);setLocalChatMessages([]);setChatViewer(null);setChatPartner(null);setPendingChatRecipient(null);setPendingChatSender(null);setShowPrompt(false);setShowCustom(false);setNumberedSession(createLocalNumberedSession(players.length));setNumberedAnswerDraft('');setNumberedReplyDraft('');setSelectedNumberedQuestion(null);setNumberedAnswerer('');setPage('handoff');
 };
 return <div className="app-shell">
 <div className="ambient a1"/><div className="ambient a2"/>
 <header className="topbar">
  <button className="brand" onClick={()=>mode==='local'&&['handoff','game','categories','challenge','settings','local-chat-select','local-chat-compose','local-chat-handoff','local-chat-thread','numbered-400'].includes(page)?requestConfirm('exit'):setPage('home')}><span className="brand-mark"><Flame size={19}/></span><span>after<span className="brand-accent">hours</span></span></button>
  <div className="top-actions">
   <span className="online-pill"><i/> PARTY MODE</span><PwaControls/>
   {mode==='local'&&['handoff','game','categories','challenge','settings','local-chat-select','local-chat-compose','local-chat-handoff','local-chat-thread','numbered-400'].includes(page)&&<button className="exit-game-btn" type="button" onClick={()=>requestConfirm('exit')} aria-label="Exit Pass & Play"><LogOut size={16}/><span>Exit game</span></button>}
   <div className="notification-center" ref={notificationCenterRef}>
    <button className="icon-btn notification-trigger" type="button" aria-label={`Notifications${unreadNotificationCount?`, ${unreadNotificationCount} unread`:''}`} aria-expanded={notificationsOpen} aria-haspopup="dialog" aria-controls="notification-popover" onClick={()=>setNotificationsOpen(open=>!open)}>
     <Bell size={16}/><ChevronDown className="notification-chevron" size={11}/>{unreadNotificationCount>0&&<span className="notification-badge">{unreadNotificationCount>9?'9+':unreadNotificationCount}</span>}
    </button>
    {notificationsOpen&&<section id="notification-popover" className="notification-popover" role="dialog" aria-labelledby="notification-popover-title">
     <div className="notification-popover-head">
      <div className="notification-popover-title"><span className="notification-heading-icon"><Bell size={17}/></span><span><b id="notification-popover-title">Notifications</b><small>{unreadNotificationCount?`${unreadNotificationCount} unread`:'You’re all caught up'}</small></span></div>
      <div className="notification-popover-actions"><button type="button" onClick={markAllNotificationsRead} disabled={!unreadNotificationCount}><CheckCheck size={14}/> Mark all read</button><button className="notification-close" type="button" onClick={()=>setNotificationsOpen(false)} aria-label="Close notifications"><X size={15}/></button></div>
     </div>
     {notifications.length===0?<div className="notification-empty"><Bell size={22}/><b>No notifications yet</b><small>Messages and room updates will appear here.</small></div>:<div className="notification-items" aria-live="polite">
      {notifications.map(item=><button type="button" className={`notification-item ${item.read?'':'unread'}`} key={item.id} onClick={()=>openNotification(item)}>
       <span className="notification-item-icon">{item.target==='chat'?<MessageCircle size={16}/>:<Bell size={16}/>}</span>
       <span className="notification-item-copy"><b>{item.title}</b><small>{item.message}</small><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</time></span>
       {!item.read&&<i aria-label="Unread"/>}
      </button>)}
     </div>}
    </section>}
   </div>
   <button className="icon-btn" onClick={()=>mode==='online'&&page==='online'?setOnlineSettingsOpen(true):setPage('settings')} aria-label="Settings"><Settings size={18}/></button>
  </div>
 </header>
 <main className="main">
 {page==='numbered-400'&&getLocalNumberedReplyForNextAsker(numberedSession)&&<div className="numbered-message" role="status"><span>Reply from {players[numberedSession.history.at(-1).askerIndex]?.name||'the original asker'}</span><p>{numberedSession.history.at(-1).reply}</p></div>}
 {page==='home'&&<section className="hero"><div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> TRUTH OR DARE</div><h1>Truth or<br/><span>dare?</span></h1><p className="lead">Take turns choosing a truth or dare. Play in person or online.</p><div className="hero-buttons"><button className="primary-btn" onClick={()=>{setMode('local');setPage('setup')}}><Smartphone size={18}/> Pass & Play <ArrowRight size={17}/></button><button className="secondary-btn" onClick={()=>{setMode('online');setPage('online')}}><Globe2 size={18}/> Play Online</button></div><div className="hero-meta"><span><Users size={15}/> 2–10 players</span><span><ShieldCheck size={15}/> Skip anything</span></div></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="glow-disc"><div className="bottle">🍾</div></div><div className="floating-card card-truth"><span className="mini-icon truth-icon">?</span><div><b>TRUTH</b><small>Tell the truth.</small></div></div><div className="floating-card card-dare"><span className="mini-icon dare-icon">✦</span><div><b>DARE</b><small>Take a dare.</small></div></div><div className="spark s1">✦</div><div className="spark s2">✧</div><div className="spark s3">✦</div></div><div className="feature-strip"><div><span className="feature-icon"><Users size={17}/></span><b>2–10 players</b><small>Pass & Play or online</small></div><div><span className="feature-icon"><Zap size={17}/></span><b>No account required</b><small>Guest rooms for online games</small></div><div><span className="feature-icon"><LockKeyhole size={17}/></span><b>Private rooms</b><small>Join with a room code</small></div></div></section>}
 {page==='setup'&&<section className="panel narrow"><button className="back-link" onClick={()=>setPage('home')}><ArrowLeft size={16}/> Back</button><div className="step-label">PASS & PLAY <span>· 01 / 02</span></div><h2>Who's in the room?</h2><p className="muted">Add everyone playing. You can have 2 to 10 players.</p><div className="player-list">{players.map((p,i)=><div className="player-row" key={i}><span className="avatar" style={{background:colors[i%colors.length]+'22'}}>{p.avatar}</span><div className="player-info"><b>{p.name}</b><small>Player {i+1}</small></div><button className="remove-btn" onClick={()=>removePlayer(i)} aria-label="Remove player"><X size={16}/></button></div>)}</div><div className="add-player"><input value={draft} maxLength={18} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addPlayer()} placeholder="Enter a player name..."/><button className="add-btn" onClick={addPlayer}><Plus size={17}/> Add</button></div><div className="inline-note"><ShieldCheck size={16}/> Names stay on this device in Pass & Play.</div><button className="primary-btn full" onClick={()=>setPage('avatars')}>Choose avatars <ArrowRight size={17}/></button></section>}
 {page==='avatars'&&<section className="panel narrow"><button className="back-link" onClick={()=>setPage('setup')}><ArrowLeft size={16}/> Back</button><div className="step-label">PASS & PLAY <span>· 02 / 02</span></div><h2>Make it yours.</h2><p className="muted">Choose an avatar for each player.</p><div className="avatar-editor">{players.map((p,i)=><div className="avatar-edit-row" key={i}><div><span className="avatar big" style={{background:colors[i%colors.length]+'22'}}>{p.avatar}</span><b>{p.name}</b></div><div className="avatar-options">{avatars.slice(0,8).map(a=><button key={a} className={p.avatar===a?'selected':''} onClick={()=>setPlayers(players.map((x,n)=>n===i?{...x,avatar:a}:x))}>{a}</button>)}</div></div>)}</div><button className="primary-btn full" onClick={startGame}>Let's play <Play size={17}/></button></section>}
 {page==='handoff'&&<section className="handoff"><div className="handoff-orb">{players[current]?.avatar}</div><div className="step-label">PASS THE PHONE</div><h2>Hand it over to<br/><span>{players[current]?.name}</span></h2><p className="muted">Make sure only {players[current]?.name} can see the screen.</p><button className="primary-btn" onClick={()=>setPage('game')}>I'm ready <ArrowRight size={17}/></button><div className="turn-dots">{players.map((p,i)=><i key={i} className={i===current?'active':''}/>)}</div></section>}
 {page==='game'&&<section className="game-panel"><div className="game-top"><div className="turn-chip">ROUND IN PROGRESS <span>· {history.length+1}</span></div><button className="quiet-btn" onClick={()=>setPage('settings')} aria-label="Game settings"><Settings size={16}/></button></div><div className="current-player"><span className="avatar huge" style={{background:colors[current%colors.length]+'25'}}>{players[current]?.avatar}</span><div><small>IT'S YOUR TURN</small><h2>{players[current]?.name}</h2></div></div><div className="game-feature-actions"><button className="secondary-btn" type="button" onClick={openLocalChat}><MessageCircle size={17}/> Chat</button><button className="secondary-btn" type="button" onClick={(event)=>openNumberedQuestions(event)}>400 Questions</button></div><div className="choice-heading">What will it be?</div><div className="choice-grid"><button className="choice-card truth-card" onClick={()=>chooseType('truth')}><span className="choice-symbol">?</span><b>TRUTH</b><small>Tell us something real.</small><ArrowRight size={17}/></button><button className="choice-card dare-card" onClick={()=>chooseType('dare')}><span className="choice-symbol">✦</span><b>DARE</b><small>Take on the challenge.</small><ArrowRight size={17}/></button></div><div className="game-footer"><button className="text-btn" onClick={()=>setShowCustom(true)}><Plus size={15}/> Add a custom prompt</button><span>{current+1} of {players.length} players</span></div></section>}
 {page==='categories'&&<section className="panel medium"><button className="back-link" onClick={()=>setPage('game')}><ArrowLeft size={16}/> Back</button><div className="step-label">CHOOSE YOUR CATEGORY</div><h2>{kind==='truth'?'Truth questions':'Dare challenges'}</h2><p className="muted">Choose a category.</p><div className="category-list">{activeCategories.filter(eligible).map((c,i)=><button key={c} className="category-row" onClick={()=>getPrompt(kind,c)}><span className="category-number">0{i+1}</span><span><b>{c}</b><small>{kind==='truth'?'Truth prompts':'Dare challenges'}</small></span><ArrowRight size={17}/></button>)}</div><div className="adult-toggle"><div><b>18+ content</b><small>Allow adult-themed prompts</small></div><button className={'switch '+(adultOn?'on':'')} onClick={()=>setAdultOn(!adultOn)} aria-label="Toggle adult content"><i/></button></div></section>}
 {page==='challenge'&&<section className="challenge-wrap"><div className="challenge-head"><button className="back-link" onClick={()=>setPage('game')}><ArrowLeft size={16}/> Back</button><div className={'type-tag '+kind}>{kind==='truth'?'? TRUTH':'✦ DARE'}</div><button className="quiet-btn" onClick={()=>setMuted(!muted)}>{muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button></div><div className="challenge-card"><div className="challenge-deco">{kind==='truth'?'?':'✦'}</div><div className="step-label">{category?.toUpperCase()}</div><div className="challenge-player">{players[current]?.avatar} <span>{players[current]?.name}</span></div><h2>{prompt}</h2><div className="challenge-answer-section"><label htmlFor="truth-answer">Your answer</label><textarea id="truth-answer" value={truthAnswerDraft} maxLength={1000} onChange={e=>setTruthAnswerDraft(e.target.value)} placeholder="Write your answer here…" disabled={truthAnswerSent}/><button className="primary-btn full" type="button" disabled={!truthAnswerDraft.trim()||truthAnswerSent} onClick={submitTruthAnswer}>{truthAnswerSent?<><Check size={16}/> Answer sent</>:<><Send size={16}/> Submit answer</>}</button></div><div className="challenge-actions"><button className="secondary-btn" onClick={()=>{setShowPrompt(false);getPrompt(kind,category)}}><Shuffle size={16}/> Another one</button><button className="primary-btn" onClick={nextTurn}>Done <ArrowRight size={17}/></button></div><button className="skip-btn" onClick={()=>{notify('No pressure. Turn skipped.');nextTurn()}}>Skip this one — no pressure</button></div><div className="challenge-progress">{players.map((p,i)=><i key={i} className={i===current?'active':''}/>)}</div></section>}
 {page==='local-chat-select'&&<section className="panel narrow"><button className="back-link" onClick={()=>setPage('game')}><ArrowLeft size={16}/> Back to game</button><div className="step-label"><MessageCircle size={14}/> PASS & PLAY CHAT</div><h2>Who should receive it?</h2><p className="muted">You are {players[chatViewer]?.name||players[current]?.name}. Choose a player, write a message, then pass the phone privately.</p><div className="local-chat-players">{players.map((player,index)=>index!==chatViewer&&index!==current&&<div className="local-chat-player-row" key={index}><button className="local-chat-player" type="button" onClick={()=>chooseLocalChatPartner(index)}><span className="avatar">{player.avatar}</span><span>Message {player.name}</span><ArrowRight size={17}/></button>{getLocalConversation(localChatMessages,Number.isInteger(chatViewer)?chatViewer:current,index).length>0&&<button className="text-btn" type="button" onClick={()=>openLocalConversation(index)}>Open chat</button>}</div>)}</div></section>}
 {page==='local-chat-compose'&&<section className="panel narrow"><button className="back-link" onClick={()=>setPage('local-chat-select')}><ArrowLeft size={16}/> Choose a different player</button><div className="step-label">PRIVATE MESSAGE</div><h2>To {players[chatPartner]?.name}</h2><p className="muted">Your message will stay hidden until {players[chatPartner]?.name} accepts the phone.</p><form className="chat-compose local-chat-compose" onSubmit={sendLocalChatMessage}><label className="sr-only" htmlFor="local-chat-input">Write a message</label><textarea id="local-chat-input" value={chatDraft} maxLength={1000} onChange={event=>setChatDraft(event.target.value)} placeholder="Write a message…"/><div className="chat-compose-footer"><small>{chatDraft.length}/1000</small><button className="primary-btn" type="submit" disabled={!chatDraft.trim()}><Send size={16}/> Send and pass phone</button></div></form></section>}
 {page==='local-chat-handoff'&&<section className="handoff chat-handoff"><div className="handoff-orb">{players[pendingChatRecipient]?.avatar||'💬'}</div><div className="step-label">PRIVATE CHAT HANDOFF</div><h2>Pass the phone to<br/><span>{players[pendingChatRecipient]?.name||'the recipient'}</span></h2><p className="muted">The message is hidden. Only {players[pendingChatRecipient]?.name||'the intended player'} should continue.</p><button className="primary-btn" type="button" onClick={receiveLocalChat}>I'm {players[pendingChatRecipient]?.name||'the recipient'} — show chat <ArrowRight size={17}/></button><button className="text-btn chat-return-btn" type="button" onClick={()=>setPage('game')}>Return to game without opening</button></section>}
 {page==='local-chat-thread'&&<section className="panel narrow local-chat-thread"><button className="back-link" onClick={()=>setPage('game')}><ArrowLeft size={16}/> Back to game</button><div className="chat-heading"><div><div className="step-label"><MessageCircle size={14}/> PASS & PLAY CHAT</div><h2>{players[chatPartner]?.name}</h2></div></div><p className="muted">You are {players[chatViewer]?.name}. Send a reply to pass the phone back privately.</p><div className="chat-message-list" role="log" aria-live="polite">{getLocalConversation(localChatMessages,chatViewer,chatPartner).map(message=><article className={`chat-message ${message.from===chatViewer?'sent':'received'}`} key={message.id}><span className="chat-sender">{players[message.from]?.name}</span><p>{message.text}</p><time dateTime={message.createdAt}><Clock3 size={12}/>{new Date(message.createdAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</time></article>)}</div><form className="chat-compose local-chat-compose" onSubmit={sendLocalChatMessage}><label className="sr-only" htmlFor="local-chat-reply">Write a reply</label><textarea id="local-chat-reply" value={chatDraft} maxLength={1000} onChange={event=>setChatDraft(event.target.value)} placeholder="Write a reply…"/><div className="chat-compose-footer"><small>{chatDraft.length}/1000</small><button className="primary-btn" type="submit" disabled={!chatDraft.trim()}><Send size={16}/> Reply and pass phone</button></div></form><button className="text-btn" type="button" onClick={()=>openLocalChat(chatViewer)}>Start another conversation</button></section>}
 {page==='numbered-400'&&<section className="panel medium numbered-session"><button className="back-link" onClick={()=>setPage('game')}><ArrowLeft size={16}/> Back to game</button><div className="numbered-heading"><div><div className="step-label">400 QUESTIONS</div><h2>Ask. Answer. Reply.</h2></div>{numberedBank.valid&&<button className="text-btn" type="button" onClick={()=>{setNumberedSession(createLocalNumberedSession(players.length));setNumberedAnswerDraft('');setNumberedReplyDraft('');setNumberedAnswerer('');setSelectedNumberedQuestion(null);notify('400 Questions restarted');}}><RotateCcw size={15}/> Restart</button>}</div>{!numberedBank.valid?<div className="qa-empty-state" role="status"><ShieldCheck size={22}/><h3>Collection not loaded</h3><p>{numberedBank.error}</p><small>No replacement or fabricated questions are used.</small></div>:numberedSession.phase==='complete'?<div className="qa-complete-state"><PartyPopper size={28}/><h3>All 400 questions used</h3><p>This session is complete.</p><button className="primary-btn" type="button" onClick={()=>{setNumberedSession(createLocalNumberedSession(players.length));setSelectedNumberedQuestion(null)}}><RotateCcw size={16}/> Restart session</button></div>:numberedSession.handoff?<section className="handoff numbered-handoff"><div className="handoff-orb">{numberedSession.handoff==='answerer'?players[numberedSession.answererIndex]?.avatar:numberedSession.handoff==='asker'?players[numberedSession.askerIndex]?.avatar:players[numberedSession.nextAskerIndex]?.avatar}</div><div className="step-label">{numberedSession.handoff==='answerer'?'PRIVATE ANSWER':'PRIVATE HANDOFF'}</div><h2>Pass the phone to<br/><span>{numberedSession.handoff==='answerer'?players[numberedSession.answererIndex]?.name:numberedSession.handoff==='asker'?players[numberedSession.askerIndex]?.name:players[numberedSession.nextAskerIndex]?.name}</span></h2>{numberedSession.handoff==='answerer'&&<p className="muted">Question {numberedSession.questionNumber}: {numberedBank.questions[numberedSession.questionNumber-1]?.text}</p>}<button className="primary-btn" type="button" onClick={acceptNumberedHandoff}>I'm ready <ArrowRight size={17}/></button></section>:numberedSession.phase==='answering'?<div className="numbered-answer-form"><div className="numbered-question"><span>QUESTION {numberedSession.questionNumber}</span><h3>{numberedBank.questions[numberedSession.questionNumber-1]?.text}</h3></div>{numberedSession.answererIndex===current?<><label htmlFor="numbered-answer">Your answer</label><textarea id="numbered-answer" value={numberedAnswerDraft} maxLength={1000} onChange={event=>setNumberedAnswerDraft(event.target.value)} placeholder="Answer honestly…"/><div className="chat-compose-footer"><small>{numberedAnswerDraft.length}/1000</small><div className="answer-actions"><button className="secondary-btn" type="button" onClick={skipLocalNumberedQuestion}>Skip</button><button className="primary-btn" type="button" disabled={!numberedAnswerDraft.trim()} onClick={submitNumberedAnswer}>Done <Check size={16}/></button></div></div></>:<p className="qa-turn-state">Pass the phone to {players[numberedSession.answererIndex]?.name} to answer.</p>}</div>:numberedSession.phase==='replying'?<div className="numbered-answer-form"><div className="numbered-message"><span>Answer from {players[numberedSession.answererIndex]?.name}</span><p>{numberedSession.answer}</p></div>{numberedSession.askerIndex===current?<><label htmlFor="numbered-reply">Reply</label><textarea id="numbered-reply" value={numberedReplyDraft} maxLength={1000} onChange={event=>setNumberedReplyDraft(event.target.value)} placeholder="Respond…"/><div className="chat-compose-footer"><small>{numberedReplyDraft.length}/1000</small><div className="answer-actions"><button className="secondary-btn" type="button" onClick={skipLocalNumberedQuestion}>Skip</button><button className="primary-btn" type="button" disabled={!numberedReplyDraft.trim()} onClick={submitNumberedReply}>Done <Check size={16}/></button></div></div></>:<p className="qa-turn-state">Pass the phone to {players[numberedSession.askerIndex]?.name} to read and reply.</p>}</div>:<><p className="muted">{numberedSession.nextAskerIndex===current?'It is your turn to choose a question and a player.':`It is ${players[numberedSession.nextAskerIndex]?.name}'s turn to choose.`}</p>{numberedSession.nextAskerIndex===current&&<><label className="field-label" htmlFor="numbered-answerer">PLAYER TO ANSWER</label><select id="numbered-answerer" value={numberedAnswerer} onChange={event=>setNumberedAnswerer(event.target.value)}><option value="">Choose a player</option>{players.map((player,index)=>index!==current&&<option value={index} key={index}>{player.name}</option>)}</select>{selectedNumberedQuestion&&<div className="selected-question-confirmation"><div><span>QUESTION {selectedNumberedQuestion}</span><h3>{numberedBank.questions[selectedNumberedQuestion-1]?.text}</h3></div><div className="selected-question-actions"><button className="secondary-btn" type="button" onClick={()=>setSelectedNumberedQuestion(null)}>Cancel</button><button className="primary-btn" type="button" disabled={!numberedAnswerer} onClick={sendNumberedQuestion}>Send question</button></div></div>}<div className="question-directory-search"><label className="field-label" htmlFor="question-directory-search">SEARCH QUESTIONS</label><input id="question-directory-search" value={questionSearch} onChange={e=>{setQuestionSearch(e.target.value);setQuestionPage(0)}} placeholder="Search or enter 1–400"/></div><div className="numbered-grid">{numberedBank.questions.filter(question=>question.text.toLowerCase().includes(questionSearch.toLowerCase())||String(question.number).includes(questionSearch)).map(question=><button type="button" key={question.number} className={`numbered-question-btn ${numberedSession.usedQuestionNumbers.includes(question.number)?'used':''}`} disabled={numberedSession.usedQuestionNumbers.includes(question.number)} onClick={()=>stageNumberedQuestion(question.number)}><span>{question.number}</span><small>{numberedSession.usedQuestionNumbers.includes(question.number)?'Used':question.text}</small></button>)}</div></>}</>}</section>}
 {(page==='online'||page==='create-room'||page==='lobby')&&<Suspense fallback={<section className="panel online-loading" role="status"><LoaderCircle className="online-loading-spinner" size={24}/><span>Loading online play…</span></section>}><OnlineGame onBack={()=>setPage('home')} settingsRequested={onlineSettingsOpen} onSettingsClose={()=>setOnlineSettingsOpen(false)} onNotification={addAppNotification} onRoomExited={clearOnlineNotifications} openChatRequest={openOnlineChatRequest} onChatRequestHandled={consumeOpenOnlineChatRequest}/></Suspense>}
 {page==='settings'&&<section className="panel narrow"><button className="back-link" onClick={()=>setPage(mode==='local'?'game':'home')}><ArrowLeft size={16}/> Back to game</button><div className="step-label">GAME SETTINGS</div><h2>Settings</h2><div className="setting-row"><div><b>Adult content (18+)</b><small>Show 18+ categories</small></div><button type="button" className={'switch '+(adultOn?'on':'')} onClick={()=>setAdultOn(!adultOn)}><i/></button></div><div className="setting-row"><div><b>Custom prompts</b><small>Allow player-added prompts</small></div><button type="button" className={'switch '+(customOn?'on':'')} onClick={()=>setCustomOn(!customOn)}><i/></button></div><div className="setting-row"><div><b>Mute sounds</b><small>Sound is {muted?'off':'on'}</small></div><button type="button" className={'switch '+(!muted?'on':'')} onClick={()=>setMuted(!muted)}><i/></button></div><div className="setting-row"><div><b>Optional turn timer</b><small>Timer does not force a response</small></div><button type="button" className={'switch '+(timerOn?'on':'')} onClick={()=>setTimerOn(!timerOn)}><i/></button></div>{timerOn&&<div className="timer-select"><label>TURN TIMER</label><select value={seconds} onChange={e=>setSeconds(Number(e.target.value))}><option value="15">15 seconds</option><option value="30">30 seconds</option><option value="45">45 seconds</option><option value="60">60 seconds</option></select></div>}{mode==='local'&&<div className="settings-game-actions"><button className="secondary-btn full" type="button" onClick={()=>requestConfirm('restart')}><RotateCcw size={16}/> Restart Pass & Play</button><button className="text-btn" type="button" onClick={()=>requestConfirm('exit')}><LogOut size={15}/> Exit Pass & Play</button></div>}<div className="safety-note"><ShieldCheck size={17}/><span><b>Play respectfully.</b> Anyone can skip any prompt. No one should be pressured into sharing, touching, or doing anything uncomfortable.</span></div></section>}
 </main>
 {showCustom&&<div className="modal-backdrop" onClick={()=>setShowCustom(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowCustom(false)}><X/></button><div className="step-label">MAKE IT PERSONAL</div><h2>Add a prompt</h2><p className="muted">Keep it fun, respectful, and optional.</p><div className="segmented"><button className={customType==='truth'?'active':''} onClick={()=>{setCustomType('truth');setCustomCategory('Getting to Know You')}}>Truth</button><button className={customType==='dare'?'active':''} onClick={()=>{setCustomType('dare');setCustomCategory('Bold & Awkward')}}>Dare</button></div><label className="field-label" htmlFor="custom-category">CATEGORY</label><select id="custom-category" value={customCategory} onChange={e=>setCustomCategory(e.target.value)}>{(customType==='truth'?categories:dareCategories).filter(eligible).map(item=><option key={item} value={item}>{item}</option>)}</select><textarea value={customText} onChange={e=>setCustomText(e.target.value)} maxLength={180} placeholder={customType==='truth'?'Write a truth question...':'Write a dare challenge...'}/><div className="modal-bottom"><small>{customText.length}/180 characters</small><button className="primary-btn" disabled={customText.trim().length<5} onClick={addCustom}>Add prompt <Plus size={16}/></button></div></div></div>}
 {showConfirm&&<div className="modal-backdrop" onClick={()=>setShowConfirm(false)}><section className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={event=>event.stopPropagation()}><button className="modal-close" type="button" onClick={()=>setShowConfirm(false)} aria-label="Close"><X/></button><div className="step-label">{confirmAction==='exit'?'END THIS SESSION':'START OVER'}</div><h2 id="confirm-title">{confirmAction==='exit'?'Exit Pass & Play?':'Restart Pass & Play?'}</h2><p className="muted">{confirmAction==='exit'?'This ends the local session and clears its saved game and chat from this device.':'This keeps the players and settings, but clears turns, prompts, and local chat.'}</p><div className="modal-bottom confirm-actions"><button className="secondary-btn" type="button" onClick={()=>setShowConfirm(false)}>Keep playing</button><button className="primary-btn" type="button" onClick={confirmAction==='exit'?exitLocalGame:restartLocalGame}>{confirmAction==='exit'?<><LogOut size={16}/> Exit game</>:<><RotateCcw size={16}/> Restart game</>}</button></div></section></div>}
 {toast&&<div className="toast"><Check size={15}/>{toast}</div>}
 <footer className="footer"><span>AFTERHOURS <i>•</i> MAKE THE MOMENT</span><span>Play fair. Play kind. <Heart size={12}/></span></footer></div>
}

createRoot(document.getElementById('root')).render(<App/>);
