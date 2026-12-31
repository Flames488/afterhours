import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, Check, Clock3, Copy, Globe2, ImagePlus, LoaderCircle, MessageCircle, Mic, Pencil, Plus, QrCode, RefreshCw, Send, Share2, ShieldCheck, Square, Trash2, Users, Wifi, WifiOff, X, PartyPopper, LogOut } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import prompts from './data/prompts.json';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { addRoomPrompt, advanceTurn, createRoom, deleteRoomChatMessage, editRoomChatMessage, endRoom, fetchRoom, fetchRoomChatMessages, fetchRoomChatReadReceipts, markRoomChatMessagesRead, joinRoom, removePlayer, selectPrompt, sendRoomChatMessage, sendRoomChatMediaMessage, setReady, setAdultConsent, startRoom, subscribeRoom, subscribeRoomChat, subscribe400Questions, updateRoomSettings, leaveRoom, getOrCreate400QuestionSession, restart400QuestionSession, select400Question, submit400Answer, submit400Reply, skip400Question, fetch400QuestionState } from './lib/onlineApi';
import { validateCustomPrompt } from './lib/gameEngine';
import { validateChatMessage } from './lib/localChat';
import questionBankSource from './data/questions400.json';
import { getRoomNumberedReplyForRecipient, validateNumberedAnswer, validateNumberedQuestionBank } from './lib/questions400';
import { getAutomaticQuestionRecipient, getNumberedQuestionNotification, getRoomBackScreen, getRoomScreenAfterRefresh } from './lib/onlineRoomState';
import { createRoomInviteUrl, normalizeRoomCode, readRoomInvite, validateDisplayName, validateRoomCode } from './lib/roomInput';
import { isRoomReaction, roomReactionEmojis } from './lib/roomReactions';
import { getRoomChatMediaExtension, validateRoomChatMedia } from './lib/roomChatMedia';
import { canEditRoomChatMessage } from './lib/roomChatMessage';
import { mergeRoomChatMessages, mergeRoomChatReadReceipts } from './lib/roomChatHistory';

const avatars = ['🦊','🐼','🐸','🐯','🐨','🐙','🦄','🐻','🐵','🐧','🐺','🐰'];
const truthCategories = Object.keys(prompts.truth);
const dareCategories = Object.keys(prompts.dare);

function friendlyError(error) {
  const message = typeof error?.message === 'string' ? error.message : '';
  if (/anonymous sign-ins are disabled/i.test(message)) {
    return 'Guest sign-in is disabled in this Supabase project. Enable Anonymous Sign-Ins in the Supabase Auth settings.';
  }
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return 'Could not reach Supabase. Check your internet connection and the VITE_SUPABASE_URL setting, then try again.';
  }
  return message || 'The request failed. Please try again.';
}

export default function OnlineGame({ onBack, settingsRequested = false, onSettingsClose = () => {}, onNotification = () => {}, onRoomExited = () => {}, openChatRequest = false, onChatRequestHandled = () => {} }) {
  const [screen,setScreen] = useState('entry');
  const [name,setName] = useState('');
  const [avatar,setAvatar] = useState('🦊');
  const [code,setCode] = useState('');
  const [inviteQrOpen,setInviteQrOpen] = useState(false);
  const [allowAdult,setAllowAdult] = useState(true);
  const [allowCustom,setAllowCustom] = useState(true);
  const [roomId,setRoomId] = useState(null);
  const [roomCode,setRoomCode] = useState('');
  const [room,setRoom] = useState(null);
  const [players,setPlayers] = useState([]);
  const playersRef = useRef(players);
  playersRef.current = players;
  const activeRoomIdRef = useRef(roomId);
  activeRoomIdRef.current = roomId;
  const [custom,setCustom] = useState([]);
  const [userId,setUserId] = useState(null);
  const [loading,setLoading] = useState(false);
  const [loadingAction,setLoadingAction] = useState('');
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [customOpen,setCustomOpen] = useState(false);
  const [customType,setCustomType] = useState('truth');
  const [customCategory,setCustomCategory] = useState('Getting to Know You');
  const [customText,setCustomText] = useState('');
  const [roomMessages,setRoomMessages] = useState([]);
  const [hasOlderRoomMessages,setHasOlderRoomMessages] = useState(false);
  const [loadingOlderMessages,setLoadingOlderMessages] = useState(false);
  const [roomReactions,setRoomReactions] = useState([]);
  const [chatReadReceipts,setChatReadReceipts] = useState([]);
  const [typingUserIds,setTypingUserIds] = useState([]);
  const [onlineChatUserIds,setOnlineChatUserIds] = useState([]);
  const [captureNotice,setCaptureNotice] = useState(null);
  const [unreadRoomMessages,setUnreadRoomMessages] = useState(0);
  const [chatDraft,setChatDraft] = useState('');
  const [editingMessageId,setEditingMessageId] = useState(null);
  const [editDraft,setEditDraft] = useState('');
  const [deleteConfirmMessageId,setDeleteConfirmMessageId] = useState(null);
  const [chatEditTime,setChatEditTime] = useState(Date.now());
  const [pendingChatMedia,setPendingChatMedia] = useState(null);
  const [chatMediaUploading,setChatMediaUploading] = useState(false);
  const [voiceRecording,setVoiceRecording] = useState(false);
  const [voiceRecordingSeconds,setVoiceRecordingSeconds] = useState(0);
  const [chatConnection,setChatConnection] = useState('connecting');
  const [roomLoading,setRoomLoading] = useState(false);
  const [questionSession,setQuestionSession] = useState(null);
  const [questionMessages,setQuestionMessages] = useState([]);
  const [questionAnswer,setQuestionAnswer] = useState('');
  const [questionReply,setQuestionReply] = useState('');
  const [questionAnswerer,setQuestionAnswerer] = useState('');
  const [promptAnswerDraft,setPromptAnswerDraft] = useState('');
  const [promptAnswerSent,setPromptAnswerSent] = useState(false);
  const [leaveConfirm,setLeaveConfirm] = useState(false);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [questionSearch,setQuestionSearch] = useState('');
  const [selectedQuestionNumber,setSelectedQuestionNumber] = useState(null);
  const [notificationMuted,setNotificationMuted] = useState(false);
  const seenRoomMessageIds = useRef(new Set());
  const hasLoadedOlderChatPageRef = useRef(false);
  const chatRealtimeRef = useRef(null);
  const typingTimerRef = useRef(null);
  const reactionTimersRef = useRef(new Map());
  const typingActiveRef = useRef(false);
  const sendChatInFlight = useRef(false);
  const sendQuestionInFlight = useRef(false);
  const submitAnswerInFlight = useRef(false);
  const submitReplyInFlight = useRef(false);
  const chatNotificationsInitialized = useRef(false);
  const lastQuestionNotificationKey = useRef('');
  const chatInputRef = useRef(null);
  const chatImageInputRef = useRef(null);
  const chatCameraInputRef = useRef(null);
  const pendingChatMediaUrlRef = useRef(null);
  const voiceRecorderRef = useRef(null);
  const voiceRecordingChunksRef = useRef([]);
  const voiceRecordingSecondsRef = useRef(0);
  const voiceRecordingTimerRef = useRef(null);
  const discardVoiceRecordingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearInterval(voiceRecordingTimerRef.current);
      voiceRecorderRef.current?.stream?.getTracks().forEach(track => track.stop());
      voiceRecorderRef.current = null;
      if (pendingChatMediaUrlRef.current) URL.revokeObjectURL(pendingChatMediaUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (settingsRequested) setSettingsOpen(true);
  }, [settingsRequested]);

  useEffect(() => {
    if (screen !== 'chat' || !chatInputRef.current) return;
    const input = chatInputRef.current;
    input.style.height = 'auto';
    const maxHeight = Number.parseFloat(window.getComputedStyle(input).maxHeight);
    input.style.height = `${Math.min(input.scrollHeight, Number.isFinite(maxHeight) ? maxHeight : input.scrollHeight)}px`;
  }, [chatDraft, screen]);

  const closeSettings = () => {
    setSettingsOpen(false);
    onSettingsClose();
  };

  const me = players.find(p => p.user_id === userId);
  const nextChatEditExpiry = roomMessages.reduce((earliest, message) => {
    if (message.sender_user_id !== userId || message.message_type !== 'text') return earliest;
    const expiry = new Date(message.created_at).getTime() + 15 * 60 * 1000;
    return expiry > Date.now() && (earliest === null || expiry < earliest) ? expiry : earliest;
  }, null);
  const host = room?.host_user_id === userId;
  const automaticQuestionRecipientId = getAutomaticQuestionRecipient(players, userId);
  const selectedQuestionRecipientId = automaticQuestionRecipientId || questionAnswerer;
  const currentPlayer = players.find(p => p.id === room?.current_player_id);
  const myTurn = currentPlayer?.user_id === userId;
  useEffect(() => {
    if (!nextChatEditExpiry) return undefined;
    const timer = window.setTimeout(() => setChatEditTime(Date.now()), nextChatEditExpiry - Date.now());
    return () => window.clearTimeout(timer);
  }, [nextChatEditExpiry]);

  const showRoomReaction = useCallback(({ emoji, user_id }) => {
    if (!isRoomReaction(emoji)) return null;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setRoomReactions(current => [...current.slice(-19), { id, emoji, user_id, receivedAt: Date.now() }]);
    const timer = window.setTimeout(() => {
      setRoomReactions(current => current.filter(reaction => reaction.id !== id));
      reactionTimersRef.current.delete(id);
    }, 3500);
    reactionTimersRef.current.set(id, timer);
    return id;
  }, []);
  const clearRoomReactions = useCallback(() => {
    reactionTimersRef.current.forEach(timer => window.clearTimeout(timer));
    reactionTimersRef.current.clear();
    setRoomReactions([]);
  }, []);
  useEffect(() => () => {
    reactionTimersRef.current.forEach(timer => window.clearTimeout(timer));
    reactionTimersRef.current.clear();
  }, []);
  const playNotificationSound = () => {
    if (notificationMuted) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 660;
      gain.gain.setValueAtTime(0.035, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.18);
    } catch {}
  };

  const refresh = useCallback(async () => {
    if (!roomId || !supabase) return;
    const result = await fetchRoom(roomId);
    setRoom(result.room); setPlayers(result.players); setCustom(result.custom);
  }, [roomId]);
  const loadRoomMessages = useCallback(async () => {
    if (!roomId) return;
    const requestedRoomId = roomId;
    const result = await fetchRoomChatMessages(roomId);
    if (activeRoomIdRef.current !== requestedRoomId) return;
    setRoomMessages(current => mergeRoomChatMessages(current, result.messages));
    if (!hasLoadedOlderChatPageRef.current) {
      setHasOlderRoomMessages(result.hasMore);
    }
  }, [roomId]);

  useEffect(() => {
    const invite = readRoomInvite(window.location.search);
    if (invite) {
      setCode(invite.code);
      if (invite.error) setError(`This room invite is invalid. ${invite.error}`);
      else setNotice('Room invite loaded. Enter your name to join.');
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('join');
      window.history.replaceState(window.history.state, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      return;
    }
    try { const saved = JSON.parse(localStorage.getItem('afterhours-online-room') || 'null'); if(saved?.roomId){setRoomId(saved.roomId);setRoomCode(saved.roomCode || '');} } catch {}
  }, []);

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    let loaded = false;
    const load = async () => {
      if (!loaded && active) setRoomLoading(true);
      try {
        const result = await fetchRoom(roomId);
        if (active) {
          setRoom(result.room);
          setPlayers(result.players);
          setCustom(result.custom);
          setError('');
          setScreen(current => getRoomScreenAfterRefresh(current, result.room.status));
        }
        loaded = true;
      } catch (error) {
        if (active) {
          setError(friendlyError(error));
          if (/expired/i.test(error.message || '')) {
            setScreen('finished');
            localStorage.removeItem('afterhours-online-room');
          }
        }
      } finally {
        if (!loaded && active) setRoomLoading(false);
      }
      if (loaded && active) setRoomLoading(false);
    };
    load();
    const unsubscribe = subscribeRoom(roomId, () => load());
    const poll = window.setInterval(load, 7000);
    return () => { active=false; unsubscribe(); window.clearInterval(poll); };
  }, [roomId]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({data})=>setUserId(data.user?.id || null));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,session)=>setUserId(session?.user?.id || null));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    let requestPending = false;
    const updateStatus = status => {
      if (!active) return;
      if (status !== 'SUBSCRIBED') setOnlineChatUserIds([]);
      if (!navigator.onLine) setChatConnection('offline');
      else if (status === 'SUBSCRIBED') setChatConnection('connected');
      else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setChatConnection('reconnecting');
      }
      else setChatConnection('connecting');
    };
    const notifyIncomingMessage = message => {
      const sender = playersRef.current.find(player => player.user_id === message.sender_user_id)?.display_name || 'A player';
      onNotification({
        title: `${sender} sent a message`,
        message: message.message_text.slice(0, 140),
        target: 'chat',
      });
    };
    const load = async () => {
      if (requestPending) return;
      requestPending = true;
      try {
        const result = await fetchRoomChatMessages(roomId);
        const receipts = await fetchRoomChatReadReceipts(roomId, result.messages.map(message => message.id));
        if (active) {
          const incoming = result.messages.filter(message =>
            message.sender_user_id !== userId && !seenRoomMessageIds.current.has(message.id)
          );
          if (!chatNotificationsInitialized.current) {
            if (userId) {
              result.messages.forEach(message => seenRoomMessageIds.current.add(message.id));
              const unread = result.messages.filter(message =>
                message.sender_user_id !== userId
                && !receipts.some(receipt => receipt.message_id === message.id && receipt.reader_user_id === userId)
              );
              setUnreadRoomMessages(unread.length);
              unread.forEach(notifyIncomingMessage);
              chatNotificationsInitialized.current = true;
            }
          } else if (incoming.length > 0) {
            incoming.forEach(message => seenRoomMessageIds.current.add(message.id));
            incoming.forEach(notifyIncomingMessage);
            if (screen !== 'chat') {
              setUnreadRoomMessages(count => count + incoming.length);
              setNotice(incoming.length === 1 ? 'New room message' : `${incoming.length} new room messages`);
              playNotificationSound();
            }
          }
          setRoomMessages(current => mergeRoomChatMessages(current, result.messages));
          setChatReadReceipts(current => mergeRoomChatReadReceipts(current, receipts));
          if (!hasLoadedOlderChatPageRef.current) {
            setHasOlderRoomMessages(result.hasMore);
          }
          if (screen === 'chat') {
            await markRoomChatMessagesRead(
              roomId,
              result.messages.filter(message => message.sender_user_id !== userId).map(message => message.id)
            );
          }
          if (navigator.onLine && chatConnection === 'offline') setChatConnection('reconnecting');
        }
      } catch (error) {
        if (active) setError(friendlyError(error));
      } finally {
        requestPending = false;
      }
    };
    const onlineHandler = () => { setChatConnection('reconnecting'); load(); };
    const offlineHandler = () => {
      setChatConnection('offline');
      setOnlineChatUserIds([]);
    };
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
    load();
    const chatRealtime = subscribeRoomChat(roomId, {
      onChange: payload => {
        if (payload?.eventType === 'UPDATE' && payload.new?.room_id === roomId) {
          setRoomMessages(current => mergeRoomChatMessages(current, [payload.new]));
        }
        load();
      },
      onStatus: updateStatus,
      onTyping: setTypingUserIds,
      onPresence: setOnlineChatUserIds,
      onReaction: showRoomReaction,
      onCapture: alert => {
        setCaptureNotice(alert);
        setNotice('A player may have used a screenshot or recording shortcut.');
        onNotification({
          title: 'Capture shortcut alert',
          message: `${playersRef.current.find(player => player.user_id === alert?.user_id)?.display_name || 'A player'} may have used a screenshot or recording shortcut.`,
          target: 'chat',
        });
      },
      userId,
    });
    chatRealtimeRef.current = chatRealtime;
    if (typingActiveRef.current) chatRealtime.setTyping(true);
    const poll = window.setInterval(load, 7000);
    return () => {
      active = false;
      window.removeEventListener('online', onlineHandler);
      window.removeEventListener('offline', offlineHandler);
      chatRealtime.unsubscribe();
      if (chatRealtimeRef.current === chatRealtime) chatRealtimeRef.current = null;
      window.clearTimeout(typingTimerRef.current);
      typingActiveRef.current = false;
      setTypingUserIds([]);
      setOnlineChatUserIds([]);
      window.clearInterval(poll);
    };
  }, [roomId, screen, userId, notificationMuted, onNotification, showRoomReaction]);

  useEffect(() => {
    if (screen !== 'chat') return undefined;
    const handleCaptureShortcut = event => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      const screenshot = event.key === 'PrintScreen'
        || ((event.metaKey || event.ctrlKey) && event.shiftKey && ['3', '4'].includes(key));
      const recording = (event.metaKey && event.altKey && key === 'r')
        || (event.metaKey && event.shiftKey && key === '5');
      if (!screenshot && !recording) return;
      const kind = recording ? 'recording shortcut' : 'screenshot shortcut';
      setCaptureNotice({ user_id: userId, kind, local: true });
      onNotification({ title: 'Capture alert', message: `This device detected a ${kind}; alerts are best-effort.`, target: 'chat' });
      chatRealtimeRef.current?.notifyCapture(kind);
    };
    window.addEventListener('keydown', handleCaptureShortcut);
    return () => window.removeEventListener('keydown', handleCaptureShortcut);
  }, [screen, userId, onNotification]);

  useEffect(() => {
    if (!roomId || room?.status !== 'playing') return;
    let active = true;
    let requestPending = false;
    const load = async () => {
      if (requestPending) return;
      requestPending = true;
      try {
        const result = await fetch400QuestionState(roomId);
        if (active) {
          setError(current => current.includes('confirmation could not be loaded. Do not resend;') ? '' : current);
          const notification = getNumberedQuestionNotification(result.session, result.messages, userId);
          if (notification && notification.key !== lastQuestionNotificationKey.current) {
            lastQuestionNotificationKey.current = notification.key;
            setNotice(notification.text);
            onNotification({ title: 'Room update', message: notification.text, target: 'room' });
            playNotificationSound();
            setScreen('400');
          }
          setQuestionSession(result.session);
          setQuestionMessages(result.messages);
        }
      } catch (loadError) {
        if (active) setError(friendlyError(loadError));
      } finally {
        requestPending = false;
      }
    };
    load();
    const unsubscribe = subscribe400Questions(roomId, load);
    const poll = window.setInterval(load, 5000);
    return () => { active = false; unsubscribe(); window.clearInterval(poll); };
  }, [roomId, room?.status, userId, notificationMuted, onNotification]);

  const run = async (fn, success, action = '') => {
    setLoading(true); setError(''); setNotice('');
    setLoadingAction(action);
    try { const result = await fn(); if(success) setNotice(success); return result; }
    catch(e){ setError(friendlyError(e)); }
    finally { setLoading(false); setLoadingAction(''); }
  };

  const enterConnectedRoom = (id, codeValue) => {
    try {
      localStorage.setItem('afterhours-online-room', JSON.stringify({ roomId: id, roomCode: codeValue }));
    } catch (error) {
      console.error('Could not persist online room recovery state:', error);
      setError('You joined the room, but this browser cannot save reconnect details. Keep this tab open.');
    }
    setRoom(null);
    setPlayers([]);
    setCustom([]);
    setRoomMessages([]);
    hasLoadedOlderChatPageRef.current = false;
    setHasOlderRoomMessages(false);
    setLoadingOlderMessages(false);
    setEditingMessageId(null);
    setEditDraft('');
    setDeleteConfirmMessageId(null);
    clearRoomReactions();
    setChatReadReceipts([]);
    setTypingUserIds([]);
    setCaptureNotice(null);
    setQuestionSession(null);
    setQuestionMessages([]);
    setQuestionAnswer('');
    setQuestionReply('');
    setQuestionAnswerer('');
    setSelectedQuestionNumber(null);
    setUnreadRoomMessages(0);
    seenRoomMessageIds.current.clear();
    chatNotificationsInitialized.current = false;
    lastQuestionNotificationKey.current = '';
    setRoomCode(codeValue);
    setRoomLoading(true);
    setRoomId(id);
    setScreen('lobby');
  };

  const makeRoom = async () => {
    const nameError = validateDisplayName(name);
    if (nameError) { setError(nameError); return; }
    const result = await run(() => createRoom({ name: name.trim(), avatar, allowAdult, allowCustom }), 'Room created. Share the code with your players.', 'create');
    if (result === undefined) return;
    const created = Array.isArray(result) ? result[0] : result;
    if (!created || typeof created.room_id !== 'string' || typeof created.room_code !== 'string') {
      setError('Supabase did not return a room code. No lobby was opened; retry or check the room-creation RPC migration.');
      return;
    }
    enterConnectedRoom(created.room_id, created.room_code);
  };
  const enterRoom = async () => {
    const nameError = validateDisplayName(name);
    if (nameError) { setError(nameError); return; }
    const codeError = validateRoomCode(code);
    if (codeError) { setError(codeError); return; }
    const result = await run(() => joinRoom({ code: normalizeRoomCode(code), name: name.trim(), avatar }), 'You joined the room.', 'join');
    if (result === undefined) return;
    const roomIdResult = typeof result === 'string'
      ? result
      : Array.isArray(result) && typeof result[0] === 'string'
        ? result[0]
        : result && typeof result === 'object' && typeof result.join_game_room === 'string'
          ? result.join_game_room
          : null;
    if (!roomIdResult) {
      setError('Supabase accepted the join request but returned no room ID. Retry or check the join-room RPC response.');
      return;
    }
    enterConnectedRoom(roomIdResult, normalizeRoomCode(code));
  };
  const doReady = async () => run(async()=>{await setReady(roomId,!me?.is_ready);await refresh();}, me?.is_ready?'You are marked as not ready.':'You are ready.');
  const doStart = async () => run(async()=>{
    await startRoom(roomId);
    const result = await fetchRoom(roomId);
    if (result.room.status !== 'playing') throw new Error('The room did not enter gameplay. Refresh the lobby and try again.');
    setRoom(result.room);
    setPlayers(result.players);
    setCustom(result.custom);
    setScreen('game');
  },'Game started.','start');
  const copy = async () => { try { await navigator.clipboard.writeText(roomCode); setNotice('Room code copied.'); } catch { setNotice(`Share this code: ${roomCode}`); } };
  const shareRoomInvite = async () => {
    try {
      const inviteUrl = createRoomInviteUrl(window.location.href, room?.code || roomCode);
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'Join my Afterhours room',
            text: 'Join my Truth or Dare room.',
            url: inviteUrl,
          });
          setNotice('Room invite shared.');
          return;
        } catch (shareError) {
          if (shareError?.name === 'AbortError') return;
        }
      }
      if (!navigator.clipboard?.writeText) throw new Error('Link sharing is unavailable in this browser.');
      await navigator.clipboard.writeText(inviteUrl);
      setNotice('Invite link copied. Send it to your players to join.');
    } catch (shareError) {
      setError(friendlyError(shareError));
    }
  };
  const roomInviteUrl = room ? createRoomInviteUrl(window.location.href, room.code) : '';

  const getPrompt = async (type,category) => {
    if(!myTurn){setError('It is not your turn yet.');return;}
    if(category.includes('18+') && (!room?.allow_adult || players.some(p=>!p.adult_opt_in))){setError('Every player must agree before using 18+ prompts. Enable your own consent first.');return;}
    const base = (prompts[type][category] || []).map((text,i)=>({text,id:`${type}:${category}:${i}`}));
    const extra = room?.allow_custom ? custom.filter(x=>x.prompt_type===type&&x.category===category).map(x=>({text:x.prompt,id:x.id})) : [];
    const used = new Set(room?.used_prompts || []);
    const available = [...base,...extra].filter(x=>!used.has(x.text));
    if(!available.length){setError('No unused prompts remain in this category. Choose another category.');return;}
    const chosen = available[Math.floor(Math.random()*available.length)];
    setPromptAnswerDraft('');
    setPromptAnswerSent(false);
    await run(async()=>{await selectPrompt(roomId,{type,category,prompt:chosen.text,turnNumber:room.turn_number});await refresh();setScreen('game');},'Prompt selected.');
  };
  const next = async () => run(async()=>{setPromptAnswerDraft('');setPromptAnswerSent(false);await advanceTurn(roomId,room.turn_number);await refresh();},'Next turn.');
  const addCustom = async () => {
    const validationError = validateCustomPrompt(customText);
    if(validationError){setError(validationError);return;}
    const result = await run(async()=>{await addRoomPrompt(roomId,{type:customType,category:customCategory,prompt:customText.trim()});await refresh();},'Custom prompt added to this room.');
    if(result !== undefined){setCustomText('');setCustomOpen(false);}
  };

  const numberedBank = validateNumberedQuestionBank(questionBankSource);

  const open400Questions = async event => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    if (room?.status !== 'playing') {
      setError('Start the game before opening 400 Questions.');
      return;
    }
    setQuestionSearch('');
    try {
      const saved = JSON.parse(localStorage.getItem('afterhours-numbered-selection') || 'null');
      if (saved?.roomId === roomId && Number.isInteger(saved.questionNumber)) {
        setSelectedQuestionNumber(saved.questionNumber);
        if (typeof saved.answererUserId === 'string') setQuestionAnswerer(saved.answererUserId);
      }
    } catch {}
    setError('');
    setNotice('');
    setScreen('400');
    if (!numberedBank.valid) {
      setError(numberedBank.error);
      return;
    }
    await run(async () => {
      await getOrCreate400QuestionSession(roomId);
      const result = await fetch400QuestionState(roomId);
      setQuestionSession(result.session);
      setQuestionMessages(result.messages);
    }, '400 Questions session ready.');
  };
  const restart400 = async () => run(async () => {
    await restart400QuestionSession(roomId);
    setQuestionAnswer('');
    setQuestionReply('');
    setQuestionAnswerer('');
    setSelectedQuestionNumber(null);
    try { localStorage.removeItem('afterhours-numbered-selection'); } catch {}
    const result = await fetch400QuestionState(roomId);
    setQuestionSession(result.session);
    setQuestionMessages(result.messages);
  }, '400 Questions session restarted.');
  const stageNumberedQuestion = questionNumber => {
    setSelectedQuestionNumber(questionNumber);
    try {
      localStorage.setItem('afterhours-numbered-selection', JSON.stringify({ roomId, questionNumber, answererUserId: selectedQuestionRecipientId || '' }));
    } catch {}
  };
  const sendSelectedNumberedQuestion = async () => {
    if (!selectedQuestionNumber) {
      setError('Select a question first.');
      return;
    }
    if (!selectedQuestionRecipientId) {
      setError('Choose the player who will answer.');
      return;
    }
    if (sendQuestionInFlight.current) return;
    sendQuestionInFlight.current = true;
    const questionNumber = selectedQuestionNumber;
    let questionWasSent = false;
    try {
      const result = await run(async () => {
        await select400Question(roomId, questionNumber, selectedQuestionRecipientId);
        questionWasSent = true;
        setSelectedQuestionNumber(null);
        try { localStorage.removeItem('afterhours-numbered-selection'); } catch {}
        const result = await fetch400QuestionState(roomId);
        setQuestionSession(result.session);
        setQuestionMessages(result.messages);
        return true;
      }, `Question ${questionNumber} sent.`, 'send-question');
      if (questionWasSent && result === undefined) {
        setNotice(`Question ${questionNumber} sent.`);
        setError(`Question ${questionNumber} was sent, but confirmation could not be loaded. Do not resend; reopen 400 Questions to verify its status.`);
      }
    } finally {
      sendQuestionInFlight.current = false;
    }
  };
  const submitNumberedAnswer = async event => {
    event.preventDefault();
    const answerError = validateNumberedAnswer(questionAnswer);
    if (answerError) { setError(answerError); return; }
    if (submitAnswerInFlight.current) return;
    submitAnswerInFlight.current = true;
    try {
      await run(async () => {
        await submit400Answer(roomId, questionAnswer.trim());
        setQuestionAnswer('');
        const result = await fetch400QuestionState(roomId);
        setQuestionSession(result.session);
        setQuestionMessages(result.messages);
      }, 'Answer sent to the original asker.');
    } finally {
      submitAnswerInFlight.current = false;
    }
  };
  const submitNumberedReply = async event => {
    event.preventDefault();
    const replyText = questionReply.trim();
    if (replyText) {
      const replyError = validateNumberedAnswer(replyText);
      if (replyError) { setError(replyError); return; }
    }
    if (submitReplyInFlight.current) return;
    submitReplyInFlight.current = true;
    try {
      await run(async () => {
        if (replyText) await submit400Reply(roomId, replyText);
        else await skip400Question(roomId);
        setQuestionReply('');
        const result = await fetch400QuestionState(roomId);
        setQuestionSession(result.session);
        setQuestionMessages(result.messages);
      }, replyText ? 'Reply sent. The next turn is ready.' : 'Question completed. The next turn is ready.');
    } finally {
      submitReplyInFlight.current = false;
    }
  };
  const skipNumberedQuestion = async () => {
    await run(async () => {
      await skip400Question(roomId);
      setQuestionAnswer('');
      setQuestionReply('');
      const result = await fetch400QuestionState(roomId);
      setQuestionSession(result.session);
      setQuestionMessages(result.messages);
    }, 'Question skipped. The next player is ready.');
  };

  const openChat = useCallback(() => {
    setUnreadRoomMessages(0);
    window.clearTimeout(typingTimerRef.current);
    typingActiveRef.current = false;
    setError('');
    setNotice('');
    setChatDraft('');
    setChatConnection(navigator.onLine ? 'connecting' : 'offline');
    setScreen('chat');
  }, []);
  const sendRoomReaction = async emoji => {
    if (!isRoomReaction(emoji)) return;
    const id = showRoomReaction({ emoji, user_id: userId });
    try {
      if (!chatRealtimeRef.current) throw new Error('Live reactions are reconnecting. Try again shortly.');
      await chatRealtimeRef.current.sendReaction(emoji);
    } catch (reactionError) {
      if (id) setRoomReactions(current => current.filter(reaction => reaction.id !== id));
      setError(friendlyError(reactionError));
    }
  };
  useEffect(() => {
    if (!openChatRequest) return;
    openChat();
    onChatRequestHandled();
  }, [openChatRequest, openChat, onChatRequestHandled]);
  const updateChatDraft = value => {
    setChatDraft(value);
    const typing = Boolean(value.trim());
    if (!typing) {
      window.clearTimeout(typingTimerRef.current);
      if (typingActiveRef.current) chatRealtimeRef.current?.setTyping(false);
      typingActiveRef.current = false;
      return;
    }
    if (!typingActiveRef.current) chatRealtimeRef.current?.setTyping(true);
    typingActiveRef.current = true;
    window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      chatRealtimeRef.current?.setTyping(false);
      typingActiveRef.current = false;
    }, 1400);
  };
  const sendChat = async event => {
    event.preventDefault();
    if (chatMediaUploading || voiceRecording) return;
    const validationError = validateChatMessage(chatDraft);
    if (validationError) { setError(validationError); return; }
    if (sendChatInFlight.current) return;
    sendChatInFlight.current = true;
    try {
    const sent = await run(() => sendRoomChatMessage(roomId, chatDraft.trim()), 'Message sent.');
    if (sent) {
      updateChatDraft('');
      loadRoomMessages().catch(error => setError(`Message sent, but the chat history could not refresh: ${friendlyError(error)}`));
    }
    } finally {
      sendChatInFlight.current = false;
    }
  };
  const startEditingMessage = message => {
    if (!canEditRoomChatMessage(message, userId)) return;
    setEditingMessageId(message.id);
    setEditDraft(message.message_text);
    setError('');
    setNotice('');
  };
  const cancelEditingMessage = () => {
    setEditingMessageId(null);
    setEditDraft('');
  };
  const saveEditedMessage = async (event, message) => {
    event.preventDefault();
    const validationError = validateChatMessage(editDraft);
    if (validationError) { setError(validationError); return; }
    const updatedAt = await run(
      () => editRoomChatMessage(message.id, editDraft.trim()),
      'Message updated.',
      'edit-message',
    );
    if (updatedAt) {
      setRoomMessages(current => current.map(item => item.id === message.id
        ? { ...item, message_text: editDraft.trim(), edited_at: updatedAt }
        : item));
      cancelEditingMessage();
    }
  };
  const loadOlderRoomMessages = async () => {
    if (!roomId || loadingOlderMessages || !hasOlderRoomMessages || roomMessages.length === 0) return;
    const requestedRoomId = roomId;
    hasLoadedOlderChatPageRef.current = true;
    setLoadingOlderMessages(true);
    try {
      const result = await fetchRoomChatMessages(requestedRoomId, { before: roomMessages[0].created_at });
      if (activeRoomIdRef.current !== requestedRoomId) return;
      const receipts = await fetchRoomChatReadReceipts(requestedRoomId, result.messages.map(message => message.id));
      if (activeRoomIdRef.current !== requestedRoomId) return;
      result.messages.forEach(message => seenRoomMessageIds.current.add(message.id));
      setRoomMessages(current => mergeRoomChatMessages(current, result.messages));
      setChatReadReceipts(current => mergeRoomChatReadReceipts(current, receipts));
      setHasOlderRoomMessages(result.hasMore);
      const unread = result.messages.filter(message =>
        message.sender_user_id !== userId
        && !receipts.some(receipt => receipt.message_id === message.id && receipt.reader_user_id === userId)
      );
      if (userId) {
        await markRoomChatMessagesRead(
          requestedRoomId,
          result.messages.filter(message => message.sender_user_id !== userId).map(message => message.id)
        );
      }
      if (activeRoomIdRef.current !== requestedRoomId) return;
      setUnreadRoomMessages(count => Math.max(0, count - unread.length));
      if (unread.length > 0 && userId) {
        const readAt = new Date().toISOString();
        setChatReadReceipts(current => mergeRoomChatReadReceipts(current, unread.map(message => ({
          message_id: message.id,
          reader_user_id: userId,
          read_at: readAt,
        }))));
      }
    } catch (loadError) {
      if (activeRoomIdRef.current === requestedRoomId) setError(friendlyError(loadError));
    } finally {
      if (activeRoomIdRef.current === requestedRoomId) setLoadingOlderMessages(false);
    }
  };
  const deleteChatMessage = async message => {
    const result = await run(() => deleteRoomChatMessage(message.id), undefined, 'delete-message');
    if (!result) return;
    setRoomMessages(current => current.map(item => item.id === message.id
      ? {
        ...item,
        message_text: 'This message was deleted.',
        message_type: 'text',
        media_path: null,
        media_mime_type: null,
        media_url: null,
        edited_at: null,
        deleted_at: new Date().toISOString(),
      }
      : item));
    setEditingMessageId(null);
    setEditDraft('');
    setDeleteConfirmMessageId(null);
    setNotice(result.mediaCleanupFailed
      ? 'Message deleted for everyone, but its attachment could not be removed from storage.'
      : 'Message deleted for everyone.');
  };
  const clearPendingChatMedia = () => {
    if (pendingChatMediaUrlRef.current) URL.revokeObjectURL(pendingChatMediaUrlRef.current);
    pendingChatMediaUrlRef.current = null;
    setPendingChatMedia(null);
  };
  const queueChatMedia = (file, type, source = 'attachment') => {
    const validationError = validateRoomChatMedia(file, type);
    if (validationError) { setError(validationError); return; }
    clearPendingChatMedia();
    const previewUrl = URL.createObjectURL(file);
    pendingChatMediaUrlRef.current = previewUrl;
    setPendingChatMedia({ file, type, source, previewUrl });
    setError('');
  };
  const sendChatMedia = async (file, type) => {
    const validationError = validateRoomChatMedia(file, type);
    if (validationError) { setError(validationError); return; }
    if (chatMediaUploading) return;
    setChatMediaUploading(true);
    setError('');
    setNotice('');
    try {
      await sendRoomChatMediaMessage(roomId, type, file);
      updateChatDraft('');
      clearPendingChatMedia();
      try {
        await loadRoomMessages();
      } catch (refreshError) {
        setError(`Attachment sent, but the chat history could not refresh: ${friendlyError(refreshError)}`);
        return;
      }
      setNotice(type === 'image' ? 'Photo sent.' : 'Voice note sent.');
    } catch (mediaError) {
      setError(friendlyError(mediaError));
    } finally {
      if (mountedRef.current) setChatMediaUploading(false);
    }
  };
  const handleChatImageSelection = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) queueChatMedia(file, 'image', event.currentTarget === chatCameraInputRef.current ? 'camera' : 'attachment');
  };
  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice notes are not supported by this browser.');
      return;
    }
    const formats = ['audio/webm', 'audio/ogg', 'audio/mp4'];
    const canCheckMimeTypes = typeof MediaRecorder.isTypeSupported === 'function';
    const mimeType = canCheckMimeTypes ? formats.find(type => MediaRecorder.isTypeSupported(type)) : '';
    if (canCheckMimeTypes && !mimeType) {
      setError('This browser does not support a compatible voice-note format.');
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      voiceRecordingChunksRef.current = [];
      recorder.ondataavailable = event => {
        if (event.data.size > 0) voiceRecordingChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        window.clearInterval(voiceRecordingTimerRef.current);
        stream.getTracks().forEach(track => track.stop());
        voiceRecorderRef.current = null;
        if (mountedRef.current) {
          setVoiceRecording(false);
          setError('Voice recording failed. Check microphone permission and try again.');
        }
      };
      recorder.onstop = () => {
        window.clearInterval(voiceRecordingTimerRef.current);
        stream.getTracks().forEach(track => track.stop());
        voiceRecorderRef.current = null;
        if (!mountedRef.current) return;
        setVoiceRecording(false);
        if (discardVoiceRecordingRef.current) {
          discardVoiceRecordingRef.current = false;
          voiceRecordingChunksRef.current = [];
          return;
        }
        const type = (recorder.mimeType || mimeType || '').split(';')[0].trim().toLowerCase();
        const extension = getRoomChatMediaExtension(type);
        if (!extension) {
          setError('This browser produced an unsupported voice-note format.');
          return;
        }
        const file = new File(voiceRecordingChunksRef.current, `voice-note.${extension}`, { type });
        voiceRecordingChunksRef.current = [];
        if (file.size > 0) queueChatMedia(file, 'audio');
        else setError('The voice note was empty. Record it again.');
      };
      recorder.start();
      voiceRecorderRef.current = recorder;
      discardVoiceRecordingRef.current = false;
      setVoiceRecording(true);
      voiceRecordingSecondsRef.current = 0;
      setVoiceRecordingSeconds(0);
      window.clearInterval(voiceRecordingTimerRef.current);
      voiceRecordingTimerRef.current = window.setInterval(() => {
        voiceRecordingSecondsRef.current += 1;
        setVoiceRecordingSeconds(voiceRecordingSecondsRef.current);
        if (voiceRecordingSecondsRef.current >= 60) stopVoiceRecording();
      }, 1000);
      setError('');
    } catch (recordingError) {
      stream?.getTracks().forEach(track => track.stop());
      setError(recordingError?.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow microphone access to record a voice note.'
        : friendlyError(recordingError));
    }
  };
  const stopVoiceRecording = () => {
    window.clearInterval(voiceRecordingTimerRef.current);
    if (voiceRecorderRef.current?.state === 'recording') voiceRecorderRef.current.stop();
  };
  const handleRoomEntrySubmit = event => {
    event.preventDefault();
  };
  const backToRoom = () => setScreen(getRoomBackScreen(room?.status));
  const exitRoom = async () => {
    if (roomId) {
      const exited = await run(async () => {
        await leaveRoom(roomId);
        return true;
      }, undefined, 'exit');
      if (!exited) return;
    }
    clearPendingChatMedia();
    if (voiceRecorderRef.current?.state === 'recording') {
      discardVoiceRecordingRef.current = true;
      stopVoiceRecording();
    }
    try {
      localStorage.removeItem('afterhours-online-room');
    } catch (storageError) {
      console.error('Could not clear saved room recovery state:', storageError);
      setError('The room was exited, but saved reconnect details could not be cleared.');
      return;
    }
    setRoomId(null);
    onRoomExited();
    setRoom(null);
    setPlayers([]);
    setCustom([]);
    setRoomMessages([]);
    hasLoadedOlderChatPageRef.current = false;
    setHasOlderRoomMessages(false);
    setLoadingOlderMessages(false);
    setEditingMessageId(null);
    setEditDraft('');
    setDeleteConfirmMessageId(null);
    clearRoomReactions();
    setChatReadReceipts([]);
    setTypingUserIds([]);
    setCaptureNotice(null);
    setQuestionSession(null);
    setQuestionMessages([]);
    setQuestionAnswer('');
    setQuestionReply('');
    setQuestionAnswerer('');
    setSelectedQuestionNumber(null);
    setUnreadRoomMessages(0);
    seenRoomMessageIds.current.clear();
    chatNotificationsInitialized.current = false;
    lastQuestionNotificationKey.current = '';
    setRoomCode('');
    setScreen('entry');
    setError('');
    setNotice('');
  };
  const playerOrder = useMemo(()=>players,[players]);
  const replyForMe = getRoomNumberedReplyForRecipient(questionSession, questionMessages, userId);

  if(!isSupabaseConfigured) return <section className="panel narrow"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Back</button><div className="step-label">ONLINE MULTIPLAYER</div><h2>One small setup step.</h2><p className="muted">The online game is implemented, but it needs your Supabase project credentials before it can create real rooms.</p><div className="safety-note"><ShieldCheck size={17}/><span>Create a <b>.env</b> file using the supplied <b>.env.example</b>. Do not put a service-role key in the frontend.</span></div></section>;

  const codeError = code ? validateRoomCode(code) : '';
  const connectionLabel = chatConnection === 'connected'
    ? 'Connected'
    : chatConnection === 'offline' || !navigator.onLine
      ? 'Offline — reconnecting when online'
      : chatConnection === 'reconnecting'
        ? 'Reconnecting…'
        : 'Connecting…';
  const recentRoomReactions = roomReactions.filter(reaction => Date.now() - reaction.receivedAt < 3500);
  const reactionCounts = roomReactionEmojis.reduce((counts, emoji) => {
    counts[emoji] = recentRoomReactions.filter(reaction => reaction.emoji === emoji).length;
    return counts;
  }, {});

  return <section className={`panel narrow online-live ${screen==='chat'?'chat-room-panel':''}`}>
    <button className="back-link" onClick={()=>roomId?backToRoom():onBack()}><ArrowLeft size={16}/> Back</button>
    <div className="online-heading-row"><div className="step-label"><Globe2 size={13}/> ONLINE MULTIPLAYER <span>· PRIVATE ROOMS</span></div>{roomId&&screen!=='finished'&&<div className="online-heading-actions"><button className="text-btn" type="button" onClick={()=>setNotificationMuted(value=>!value)} aria-pressed={notificationMuted}>{notificationMuted?'Sound off':'Sound on'}</button><button className="text-btn leave-game-btn" type="button" onClick={()=>setLeaveConfirm(true)}><LogOut size={14}/> Exit room</button></div>}</div>
    {error&&<div className="error-note" role="alert"><X size={15}/>{error}</div>}
    {notice&&<div className="inline-note" role="status"><Check size={15}/>{notice}</div>}
    {screen==='entry' && <>
      <h2>Online rooms</h2><p className="muted">Create a private room and invite players with a link or code. No account is needed.</p>
      <form className="room-entry-form" onSubmit={handleRoomEntrySubmit}>
      <label className="field-label" htmlFor="online-player-name">YOUR DISPLAY NAME</label><input id="online-player-name" value={name} maxLength={18} onChange={e=>setName(e.target.value)} placeholder="Enter your name" autoComplete="nickname" required/>
      <label className="field-label">CHOOSE AN AVATAR</label><div className="avatar-options online-avatars">{avatars.map(a=><button type="button" key={a} className={avatar===a?'selected':''} onClick={()=>setAvatar(a)} aria-label={`Choose ${a} avatar`}>{a}</button>)}</div>
      <div className="setting-row"><div><b>18+ prompts</b><small>Each player must opt in separately</small></div><button type="button" className={'switch '+(allowAdult?'on':'')} onClick={()=>setAllowAdult(!allowAdult)} aria-label="Toggle 18+ prompts" aria-pressed={allowAdult}><i/></button></div>
      <div className="setting-row"><div><b>Custom prompts</b><small>Allow players to add prompts</small></div><button type="button" className={'switch '+(allowCustom?'on':'')} onClick={()=>setAllowCustom(!allowCustom)} aria-label="Toggle custom prompts" aria-pressed={allowCustom}><i/></button></div>
      <button className="primary-btn full" type="button" onClick={makeRoom} disabled={loading}>{loadingAction==='create'?<><LoaderCircle className="spin" size={17}/> Creating room…</>:<><Plus size={17}/> Create private room</>}</button>
      <div className="join-box"><label htmlFor="online-room-code">HAVE A ROOM CODE?</label><input id="online-room-code" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[\s-]/g,'').slice(0,8))} placeholder="8-CHARACTER CODE" maxLength={8} autoComplete="off" aria-describedby="room-code-help"/><small className="room-code-help" id="room-code-help">{code&&codeError?codeError:'Codes use 8 characters; 0, 1, I and O are not used.'}</small><button className="secondary-btn full" type="button" onClick={enterRoom} disabled={loading}>{loadingAction==='join'?<><LoaderCircle className="spin" size={17}/> Joining room…</>:<>Join room <ArrowRight size={16}/></>}</button></div>
      </form>
    </>}
    {roomId&&!room&&<div className="room-pending" role="status">
      {roomLoading?<p><LoaderCircle className="spin" size={17}/> Connecting to your room…</p>:<><p>Your room exists, but the lobby could not load.</p><button className="secondary-btn" type="button" disabled={loading} onClick={()=>run(refresh,'Room connection restored.')}>Retry connection</button></>}
    </div>}
    {screen==='lobby' && room && <>
      <h2>Room lobby</h2>
      <div className="room-code-box"><small>SHARE THIS ROOM CODE</small><strong>{room.code}</strong><button onClick={copy}><Copy size={16}/> Copy code</button></div>
      <button className="secondary-btn full room-invite-btn" type="button" onClick={()=>setInviteQrOpen(open=>!open)} aria-expanded={inviteQrOpen}><QrCode size={17}/>{inviteQrOpen?'Hide QR invite':'Show QR invite'}</button>
      {inviteQrOpen&&<div className="room-qr-card">
        <div className="room-qr-code"><QRCodeSVG value={roomInviteUrl} size={208} level="M" marginSize={3} title="Scan to open the room invitation"/></div>
        <div><b>Join by scanning</b><p>Have each player scan this with their phone camera. The invite opens this room with the code filled in; they just choose a name and join.</p></div>
      </div>}
      <div className="lobby-players">{playerOrder.map((p,i)=><div className="player-row" key={p.id}><span className="avatar">{p.avatar}</span><div className="player-info"><b>{p.display_name} {p.user_id===userId?'(You)':''}</b><small>{p.is_host?'Host':'Player '+(i+1)}</small></div><span className="ready-tag"><Check size={13}/>{p.is_ready?'Ready':'Not ready'}</span>{host&&!p.is_host&&<button className="remove-btn" aria-label={`Remove ${p.display_name}`} onClick={()=>run(async()=>{await removePlayer(roomId,p.id);await refresh();},`${p.display_name} removed.`)}><X size={15}/></button>}</div>)}</div>
      <p className="muted tiny-note"><Users size={14}/> {players.length}/10 players · {players.length<2?'Need at least 2 players to start.':'Everyone must be ready.'}</p>
      <button className="primary-btn full" disabled={loading||me?.is_ready} onClick={doReady}>{me?.is_ready?'You are ready':'I am ready'} <Check size={16}/></button>
      {host&&<button className="secondary-btn full" disabled={loading||players.length<2||players.some(p=>!p.is_ready)} onClick={doStart}>{loadingAction==='start'?<><LoaderCircle className="spin" size={16}/> Starting…</>:<><RefreshCw size={16}/> Start game</>}</button>}
      {host&&<button className="secondary-btn full end-room-btn" disabled={loading} onClick={()=>run(async()=>{await endRoom(roomId);await refresh();setScreen('finished');},'Room ended.')}>End room</button>}
      {!host&&<p className="tiny-note">The host can start when everyone is ready.</p>}
      <button className="secondary-btn full room-invite-btn" type="button" onClick={shareRoomInvite}><Share2 size={17}/> Share invite link</button>
      <button className="secondary-btn full qa-open-button" onClick={openChat}><MessageCircle size={17}/> Open room chat{unreadRoomMessages>0&&<span className="ready-tag" aria-label={`${unreadRoomMessages} unread messages`}>{unreadRoomMessages} new</span>}</button>
      <p className="tiny-note">400 Questions unlocks after the host starts gameplay.</p>
    </>}
    {screen==='finished' && <><h2>This room<br/><span>has ended.</span></h2><p className="muted">The host ended this session. You can return to the home screen.</p><button className="primary-btn full" onClick={exitRoom}>Exit room <ArrowRight size={16}/></button></>}
    {screen==='game' && room && <>
      <div className="game-top"><div className="turn-chip">ROUND IN PROGRESS <span>· TURN {room.turn_number}</span></div><span className="ready-tag">{players.length} PLAYERS</span></div>
      <div className="current-player"><span className="avatar huge">{currentPlayer?.avatar||'🎮'}</span><div><small>{myTurn?'IT’S YOUR TURN':'CURRENT PLAYER'}</small><h2>{currentPlayer?.display_name||'Waiting...'}</h2></div></div>
      <button className="secondary-btn full qa-open-button" onClick={openChat}><MessageCircle size={17}/> Open room chat{unreadRoomMessages>0&&<span className="ready-tag" aria-label={`${unreadRoomMessages} unread messages`}>{unreadRoomMessages} new</span>}</button>
      <button className="secondary-btn full" onClick={(event)=>open400Questions(event)}>400 Questions <ArrowRight size={16}/></button>
      {room.current_prompt ? (
        <div className="challenge-card">
          <div className={'type-tag '+room.current_type}>{room.current_type==='truth'?'? TRUTH':'✦ DARE'}</div>
          <div className="step-label">{room.current_category?.toUpperCase()}</div>
          <h2>{room.current_prompt}</h2>
        <div className="room-reaction-tools">
          <span>React to this turn</span>
          <div className="room-reaction-buttons" role="group" aria-label="Quick reactions">
            {roomReactionEmojis.map(emoji=>{
              const count = reactionCounts[emoji];
              return <button type="button" key={emoji} title={`React with ${emoji}`} aria-label={'React with '+emoji+(count?`, ${count} recent`:'')} disabled={chatConnection!=='connected'} onClick={()=>sendRoomReaction(emoji)}>{emoji}{count>0&&<small>{count}</small>}</button>;
            })}
          </div>
          {recentRoomReactions.length>0&&<div className="room-reaction-burst" aria-live="polite">{recentRoomReactions.slice(-4).map(reaction=><span className="room-reaction-pop" key={reaction.id}>{reaction.emoji}<small>{players.find(player=>player.user_id===reaction.user_id)?.display_name||'You'}</small></span>)}</div>}
        </div>
        {myTurn&&<div className="challenge-answer-section">
          <label htmlFor="online-truth-answer">Your answer</label>
          <textarea id="online-truth-answer" value={promptAnswerDraft} maxLength={1000} onChange={e=>setPromptAnswerDraft(e.target.value)} placeholder="Write your answer here..." disabled={promptAnswerSent}/>
          <button className="primary-btn full" type="button" disabled={!promptAnswerDraft.trim()||promptAnswerSent} onClick={()=>{setPromptAnswerSent(true);setNotice('Answer submitted for this prompt.');}}>{promptAnswerSent?<><Check size={16}/> Answer sent</>:<><Send size={16}/> Submit answer</>}</button>
        </div>}
        <div className="challenge-actions">
          {myTurn&&<button className="secondary-btn" onClick={next} disabled={loading}>Skip - no pressure</button>}
          {(myTurn||host)&&<button className="primary-btn" onClick={next} disabled={loading}>Done <ArrowRight size={16}/></button>}
        </div>
        {host&&<button className="secondary-btn full end-room-btn" disabled={loading} onClick={()=>run(async()=>{await endRoom(roomId);await refresh();setScreen('finished');},'Room ended.')}>End room</button>}
        </div>
      ) : myTurn ? (
        <>
        <p className="muted">Choose Truth or Dare. The prompt will appear on every connected device.</p>
        <div className="choice-grid"><button className="choice-card truth-card" onClick={()=>setScreen('truth-categories')}><span className="choice-symbol">?</span><b>TRUTH</b><small>Tell us something real.</small><ArrowRight size={17}/></button><button className="choice-card dare-card" onClick={()=>setScreen('dare-categories')}><span className="choice-symbol">✦</span><b>DARE</b><small>Take on the challenge.</small><ArrowRight size={17}/></button></div>
        {host&&<button className="secondary-btn full end-room-btn" disabled={loading} onClick={()=>run(async()=>{await endRoom(roomId);await refresh();setScreen('finished');},'Room ended.')}>End room</button>}
        </>
      ) : (
        <div className="safety-note"><Users size={17}/><span>Waiting for <b>{currentPlayer?.display_name}</b> to choose Truth or Dare. The game updates automatically.</span></div>
      )}
      {host&&!room.current_prompt&&!myTurn&&<button className="secondary-btn full end-room-btn" disabled={loading} onClick={()=>run(async()=>{await endRoom(roomId);await refresh();setScreen('finished');},'Room ended.')}>End room</button>}
      <div className="adult-toggle"><div><b>My 18+ consent</b><small>Every player must opt in; this is not age verification</small></div><button className={'switch '+(me?.adult_opt_in?'on':'')} onClick={()=>run(async()=>{await setAdultConsent(roomId,!me?.adult_opt_in);await refresh();},!me?.adult_opt_in?'You opted in to the 18+ category.':'You opted out of the 18+ category.') }><i/></button></div>
      {room.allow_custom&&<button className="text-btn" onClick={()=>setCustomOpen(true)}><Plus size={15}/> Add a custom prompt</button>}
      <div className="turn-dots">{playerOrder.map(p=><i key={p.id} className={p.id===room.current_player_id?'active':''}/>)}</div>
    </>}
    {(screen==='truth-categories'||screen==='dare-categories') && <>
      <button className="back-link" onClick={()=>setScreen('game')}><ArrowLeft size={15}/> Back</button>
      <h2>{screen==='truth-categories'?'Truth categories':'Dare categories'}</h2><p className="muted">Choose a category.</p>
      <div className="category-list">{(screen==='truth-categories'?truthCategories:dareCategories).filter(c=>room.allow_adult||!c.includes('18+')).map((c,i)=><button className="category-row" key={c} onClick={()=>getPrompt(screen==='truth-categories'?'truth':'dare',c)}><span className="category-number">{String(i+1).padStart(2,'0')}</span><span><b>{c}</b><small>{screen==='truth-categories'?'Truth questions':'Dare challenges'}</small></span><ArrowRight size={17}/></button>)}</div>
    </>}
    {screen==='400' && replyForMe && <div className="numbered-message" role="status"><span>Reply from {players.find(player=>player.user_id===replyForMe.sender_user_id)?.display_name||'the original asker'}</span><p>{replyForMe.message_text}</p></div>}
    {screen==='400' && <>
      <button className="back-link" onClick={backToRoom}><ArrowLeft size={15}/> Back to room</button>
      <div className="numbered-heading"><div><div className="step-label">400 QUESTIONS</div><h2>Ask. Answer. Reply.</h2></div>{host&&numberedBank.valid&&<button className="text-btn" type="button" onClick={restart400} disabled={loading}><RefreshCw size={15}/> Restart</button>}</div>
      {!numberedBank.valid ? (
        <div className="qa-empty-state" role="status">
          <ShieldCheck size={22}/>
          <h3>Collection not loaded</h3>
          <p>{numberedBank.error}</p>
          <small>No replacement or fabricated questions are used.</small>
        </div>
      ) : questionSession?.state==='completed' ? (
        <div className="qa-complete-state"><PartyPopper size={28}/><h3>All 400 questions used</h3><p>This session is complete.</p>{host&&<button className="primary-btn" onClick={restart400}>Restart 400 Questions</button>}</div>
      ) : questionSession?.state==='answering' ? (
        questionSession.answerer_user_id===userId ? (
          <form className="numbered-answer-form" onSubmit={submitNumberedAnswer}>
            <div className="numbered-question"><span>QUESTION {questionSession.current_question_number}</span><h3>{numberedBank.questions[questionSession.current_question_number-1]?.text}</h3></div>
            <label htmlFor="numbered-answer">Your answer</label><textarea id="numbered-answer" value={questionAnswer} maxLength={1000} onChange={event=>setQuestionAnswer(event.target.value)} placeholder="Answer honestly…"/>
            <div className="chat-compose-footer"><small>{questionAnswer.length}/1000</small><div className="answer-actions"><button className="secondary-btn" type="button" onClick={skipNumberedQuestion} disabled={loading}>Skip</button><button className="primary-btn" type="submit" disabled={loading||!questionAnswer.trim()}>Done <Check size={16}/></button></div></div>
          </form>
        ) : (
          <div className="qa-turn-state"><span>QUESTION {questionSession.current_question_number}</span><h3>{numberedBank.questions[questionSession.current_question_number-1]?.text}</h3><p>Waiting for {players.find(p=>p.user_id===questionSession.answerer_user_id)?.display_name||'the selected player'} to answer.</p></div>
        )
      ) : questionSession?.state==='replying' ? (
        questionSession.asker_user_id===userId ? (
          <div>
            <div className="numbered-message"><span>Answer received</span><p>{questionMessages.filter(m=>m.question_number===questionSession.current_question_number&&m.message_kind==='answer').at(-1)?.message_text||'Loading answer…'}</p></div>
            <form className="numbered-answer-form" onSubmit={submitNumberedReply}><label htmlFor="numbered-reply">Reply (optional)</label><textarea id="numbered-reply" value={questionReply} maxLength={1000} onChange={event=>setQuestionReply(event.target.value)} placeholder="Respond or tap Done to finish…"/><div className="chat-compose-footer"><small>{questionReply.length}/1000</small><div className="answer-actions"><button className="secondary-btn" type="button" onClick={skipNumberedQuestion} disabled={loading}>Skip</button><button className="primary-btn" type="submit" disabled={loading}>Done <Check size={16}/></button></div></div></form>
          </div>
        ) : (
          <div className="qa-turn-state"><span>QUESTION {questionSession.current_question_number}</span><h3>{numberedBank.questions[questionSession.current_question_number-1]?.text}</h3><p>Waiting for the original asker to read the answer and reply.</p></div>
        )
      ) : (
        <>
          {questionSession?.state==='selecting'&&(questionSession.used_question_numbers||[]).length===0&&<p className="tiny-note">The host asks first; turns then pass to the next player.</p>}
          <p className="muted">{questionSession?.next_user_id===userId?'It is your turn to choose a question and a player.':'Waiting for the current asker to choose.'}</p>
          {questionSession?.next_user_id===userId&&<>
            <label className="field-label" htmlFor={automaticQuestionRecipientId ? undefined : 'question-answerer'}>PLAYER TO ANSWER</label>
            {automaticQuestionRecipientId ? (
              <div className="question-recipient-note">
                <span className="avatar">{players.find(player=>player.user_id===automaticQuestionRecipientId)?.avatar||'🎮'}</span>
                <strong>{players.find(player=>player.user_id===automaticQuestionRecipientId)?.display_name||'The other player'}</strong>
                <small>Only other player in this room</small>
              </div>
            ) : (
              <select id="question-answerer" value={questionAnswerer} onChange={event=>{setQuestionAnswerer(event.target.value);try{const saved=JSON.parse(localStorage.getItem("afterhours-numbered-selection")||"null");if(saved?.roomId===roomId&&selectedQuestionNumber)localStorage.setItem("afterhours-numbered-selection",JSON.stringify({...saved,answererUserId:event.target.value}))}catch{}}}>
                <option value="">Choose a player</option>{players.filter(p=>p.user_id!==userId).map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}
              </select>
            )}
            {selectedQuestionNumber&&<div className="selected-question-confirmation"><div><span>QUESTION {selectedQuestionNumber}</span><h3>{numberedBank.questions[selectedQuestionNumber-1]?.text}</h3></div><div className="selected-question-actions"><button className="secondary-btn" type="button" onClick={()=>{setSelectedQuestionNumber(null);try{localStorage.removeItem("afterhours-numbered-selection")}catch{}}} disabled={loading}>Cancel</button><button className="primary-btn" type="button" onClick={sendSelectedNumberedQuestion} disabled={loading||!selectedQuestionRecipientId}>{loadingAction==='send-question'?<><LoaderCircle className="spin" size={16}/> Sending…</>: 'Send question'}</button></div></div>}
            <div className="question-directory-search"><label className="field-label" htmlFor="online-question-directory-search">SEARCH QUESTIONS</label><input id="online-question-directory-search" value={questionSearch} onChange={e=>setQuestionSearch(e.target.value)} placeholder="Search or enter 1–400"/></div><div className="numbered-grid">{numberedBank.questions.filter(question=>question.text.toLowerCase().includes(questionSearch.toLowerCase())||String(question.number).includes(questionSearch)).map(question=><button type="button" key={question.number} className={`numbered-question-btn ${(questionSession?.used_question_numbers||[]).includes(question.number)?'used':''}`} disabled={(questionSession?.used_question_numbers||[]).includes(question.number)} onClick={()=>stageNumberedQuestion(question.number)}><span>{question.number}</span><small>{(questionSession?.used_question_numbers||[]).includes(question.number)?'Used':question.text}</small></button>)}</div>
          </>}
        </>
      )}
    </>}
    {screen==='chat' && room && <>
      <div className="chat-topbar">
        <button className="chat-back" onClick={backToRoom} aria-label="Back to room"><ArrowLeft size={18}/></button>
        <div className="chat-room-identity">
          <div className="chat-room-avatar"><MessageCircle size={19}/></div>
          <div><b>Room chat</b><small>{players.length} players · #{roomCode}</small></div>
        </div>
        <div className={`chat-connection ${chatConnection}`} role="status" aria-label={connectionLabel}>
          <i/><span>{chatConnection==='connected'?'Live':chatConnection==='offline'?'Offline':'Connecting'}</span>
        </div>
      </div>
      <div className="chat-member-strip" aria-label={`${onlineChatUserIds.length} online now, ${players.length} players in room`}>
        {players.slice(0, 7).map(player=>{
          const online = onlineChatUserIds.includes(player.user_id);
          return <span className={`chat-member-avatar ${online?'online':''}`} key={player.user_id} title={`${player.display_name} · ${online?'online':'offline'}`} aria-label={`${player.display_name} is ${online?'online':'offline'}`}>{player.avatar||'🎮'}</span>;
        })}
        {players.length>7&&<small>+{players.length-7}</small>}
        <span className="chat-members-label">{onlineChatUserIds.length} online · {players.length} in room</span>
      </div>
      <div className="chat-message-list" role="log" aria-live="polite" aria-relevant="additions text">
        {hasOlderRoomMessages&&<button className="chat-load-older" type="button" onClick={loadOlderRoomMessages} disabled={loadingOlderMessages}>{loadingOlderMessages?<><LoaderCircle className="spin" size={14}/> Loading earlier messages…</>:<>Load earlier messages</>}</button>}
        {roomMessages.length===0
          ? <div className="chat-empty"><span>✦</span><b>Your room, your conversation</b><small>Say hi and get the game started.</small></div>
          : roomMessages.map(message=>{
            const sentByMe=message.sender_user_id===userId;
            const player=players.find(item=>item.user_id===message.sender_user_id);
            const sender=player?.display_name||'Room player';
            const timestamp=new Date(message.created_at);
            const seenBy=chatReadReceipts.filter(receipt=>receipt.message_id===message.id&&receipt.reader_user_id!==userId);
            const seenNames=seenBy.map(receipt=>players.find(item=>item.user_id===receipt.reader_user_id)?.display_name).filter(Boolean);
            return <article className={`chat-message-row ${sentByMe?'mine':'theirs'}`} key={message.id}>
              {!sentByMe&&<span className="chat-message-avatar">{player?.avatar||'🎮'}</span>}
              <div className={`chat-message ${sentByMe?'sent':'received'}`}>
                {!sentByMe&&<span className="chat-sender">{sender}</span>}
                {message.deleted_at
                  ? <p className="chat-deleted-copy">This message was deleted.</p>
                  : message.message_type==='image'
                  ? message.media_url
                    ? <a className="chat-image-link" href={message.media_url} target="_blank" rel="noreferrer"><img className="chat-image" src={message.media_url} alt={`${sender} sent a photo`} loading="lazy"/></a>
                    : <p>Photo unavailable</p>
                  : message.message_type==='audio'
                    ? message.media_url
                      ? <audio className="chat-audio" controls preload="metadata" src={message.media_url}>Your browser cannot play this voice note.</audio>
                      : <p>Voice note unavailable</p>
                    : editingMessageId===message.id
                      ? <form className="chat-edit-form" onSubmit={event=>saveEditedMessage(event,message)}>
                        <label className="sr-only" htmlFor={`edit-room-message-${message.id}`}>Edit your message</label>
                        <textarea id={`edit-room-message-${message.id}`} value={editDraft} maxLength={1000} autoFocus onChange={event=>setEditDraft(event.target.value)} />
                        <div className="chat-edit-actions">
                          <small>{editDraft.length}/1000</small>
                          <button className="secondary-btn" type="button" onClick={cancelEditingMessage} disabled={loadingAction==='edit-message'}>Cancel</button>
                          <button className="primary-btn" type="submit" disabled={loadingAction==='edit-message'||!editDraft.trim()}>{loadingAction==='edit-message'?<LoaderCircle className="spin" size={14}/>:<Check size={14}/>} Save</button>
                        </div>
                      </form>
                      : <p>{message.message_text}</p>}
                <div className="chat-message-meta">
                  <time dateTime={message.created_at}>{Number.isNaN(timestamp.getTime())?'Just now':timestamp.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</time>
                  {!message.deleted_at&&message.edited_at&&<small className="chat-edited-label">Edited</small>}
                  {sentByMe&&!message.deleted_at&&editingMessageId!==message.id&&canEditRoomChatMessage(message,userId,chatEditTime)&&<button className="chat-edit-btn" type="button" onClick={()=>startEditingMessage(message)} aria-label="Edit message" title="Edit message"><Pencil size={12}/></button>}
                  {sentByMe&&!message.deleted_at&&<button className="chat-edit-btn chat-delete-btn" type="button" onClick={()=>{setDeleteConfirmMessageId(message.id);setEditingMessageId(null);setEditDraft('');}} aria-label="Delete message" title="Delete message"><Trash2 size={12}/></button>}
                  {sentByMe&&seenBy.length>0&&<span className="chat-read-receipt" title={`Seen by ${seenNames.join(', ')||'a room player'}`}><Check size={12}/><Check size={12}/><small>{seenNames.length===1?`Seen by ${seenNames[0]}`:seenNames.length>1?`Seen by ${seenNames.length}`:'Seen'}</small></span>}
                </div>
                {sentByMe&&deleteConfirmMessageId===message.id&&!message.deleted_at&&<div className="chat-delete-confirm" role="group" aria-label="Confirm message deletion">
                  <span>Delete for everyone? The room will see that this message was deleted.</span>
                  <button className="secondary-btn" type="button" onClick={()=>setDeleteConfirmMessageId(null)} disabled={loadingAction==='delete-message'}>Cancel</button>
                  <button className="chat-delete-confirm-btn" type="button" onClick={()=>deleteChatMessage(message)} disabled={loadingAction==='delete-message'}>{loadingAction==='delete-message'?<LoaderCircle className="spin" size={13}/>:<Trash2 size={13}/>} Delete</button>
                </div>}
              </div>
            </article>;
          })}
        {typingUserIds.length>0&&<div className="chat-typing" role="status"><span className="typing-dots"><i/><i/><i/></span><span>{typingUserIds.map(id=>players.find(player=>player.user_id===id)?.display_name||'Someone').join(', ')} {typingUserIds.length===1?'is':'are'} typing…</span></div>}
      </div>
      {captureNotice&&<div className="chat-capture-notice" role="status">{captureNotice.local?'This device used a ':`${players.find(player=>player.user_id===captureNotice.user_id)?.display_name||'A player'} may have used a `}{captureNotice.kind}. Alerts are best-effort.</div>}
      {pendingChatMedia&&<section className="chat-media-preview" aria-label="Attachment preview">
        <div className="chat-media-preview-heading"><b>{pendingChatMedia.source==='camera'?'Preview your snap':`Preview ${pendingChatMedia.type==='image'?'photo':'voice note'}`}</b><button className="chat-media-btn" type="button" onClick={clearPendingChatMedia} disabled={chatMediaUploading} aria-label="Cancel attachment"><X size={16}/></button></div>
        {pendingChatMedia.type==='image'
          ? <img className="chat-media-preview-image" src={pendingChatMedia.previewUrl} alt="Photo ready to send"/>
          : <audio className="chat-audio" controls preload="metadata" src={pendingChatMedia.previewUrl}>Your browser cannot play this voice note.</audio>}
        <div className="chat-media-preview-actions"><button className="secondary-btn" type="button" onClick={clearPendingChatMedia} disabled={chatMediaUploading}>Cancel</button><button className="primary-btn" type="button" onClick={()=>sendChatMedia(pendingChatMedia.file,pendingChatMedia.type)} disabled={chatMediaUploading}>{chatMediaUploading?<><LoaderCircle className="spin" size={15}/> Uploading…</>:<>Send {pendingChatMedia.type==='image'?'photo':'voice note'} <Send size={15}/></>}</button></div>
      </section>}
      <form className="chat-compose" onSubmit={sendChat}>
        <label className="sr-only" htmlFor="room-chat-input">Write a message</label>
        <textarea ref={chatInputRef} id="room-chat-input" value={chatDraft} maxLength={1000} onChange={event=>updateChatDraft(event.target.value)} placeholder="Message the room…" aria-describedby="chat-message-limit" disabled={Boolean(pendingChatMedia)||chatMediaUploading}/>
        <input ref={chatImageInputRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleChatImageSelection} aria-label="Choose a photo"/>
        <input ref={chatCameraInputRef} className="sr-only" type="file" accept="image/*" capture="environment" onChange={handleChatImageSelection} aria-label="Take a snap"/>
        <div className="chat-compose-footer chat-media-footer">
          <small id="chat-message-limit">{voiceRecording?`Recording ${voiceRecordingSeconds}s / 60s`:chatMediaUploading?'Uploading attachment…':`${chatDraft.length}/1000`}</small>
          <div className="chat-media-actions">
            <button className="chat-media-btn" type="button" onClick={()=>chatImageInputRef.current?.click()} disabled={Boolean(pendingChatMedia)||chatMediaUploading||voiceRecording} aria-label="Choose photo" title="Choose photo"><ImagePlus size={18}/></button>
            <button className="chat-media-btn" type="button" onClick={()=>chatCameraInputRef.current?.click()} disabled={Boolean(pendingChatMedia)||chatMediaUploading||voiceRecording} aria-label="Take a snap" title="Take a snap"><Camera size={18}/></button>
            <button className={`chat-media-btn ${voiceRecording?'recording':''}`} type="button" onClick={voiceRecording?stopVoiceRecording:startVoiceRecording} disabled={Boolean(pendingChatMedia)||chatMediaUploading} aria-label={voiceRecording?'Stop recording':'Record voice note'} title={voiceRecording?'Stop recording':'Record voice note'}>{voiceRecording?<Square size={16}/>:<Mic size={18}/>}</button>
            <button className="primary-btn" type="submit" disabled={loading||Boolean(pendingChatMedia)||chatMediaUploading||voiceRecording||!chatDraft.trim()} aria-label="Send message">{loading?<LoaderCircle className="spin" size={17}/>:<Send size={17}/>}</button>
          </div>
        </div>
      </form>
      <p className="chat-privacy-note"><ShieldCheck size={14}/> Room-only chat. Screenshot and recording alerts are best-effort; your device may not expose capture activity to this app.</p>
    </>}
    {loading&&<p className="tiny-note"><LoaderCircle className="spin" size={14}/> Working…</p>}
    {settingsOpen&&<div className="modal-backdrop" onClick={closeSettings}><section className="modal online-settings-modal" role="dialog" aria-modal="true" aria-labelledby="online-settings-title" onClick={event=>event.stopPropagation()}><button className="modal-close" type="button" onClick={closeSettings} aria-label="Close settings"><X/></button><div className="step-label">ROOM SETTINGS</div><h2 id="online-settings-title">Settings</h2>{host&&room&&screen!=='finished'&&<><div className="setting-row"><div><b>18+ prompts</b><small>Each player must opt in separately</small></div><button type="button" className={'switch '+(room.allow_adult?'on':'')} disabled={loading} aria-label="Toggle 18+ prompts" aria-pressed={room.allow_adult} onClick={()=>run(async()=>{await updateRoomSettings(roomId,!room.allow_adult,room.allow_custom);await refresh();})}><i/></button></div><div className="setting-row"><div><b>Custom prompts</b><small>Allow players to add prompts</small></div><button type="button" className={'switch '+(room.allow_custom?'on':'')} disabled={loading} aria-label="Toggle custom prompts" aria-pressed={room.allow_custom} onClick={()=>run(async()=>{await updateRoomSettings(roomId,room.allow_adult,!room.allow_custom);await refresh();})}><i/></button></div></> }<div className="setting-row"><div><b>Notification sounds</b><small>Sound is {notificationMuted?'off':'on'}</small></div><button type="button" className={'switch '+(!notificationMuted?'on':'')} aria-label="Toggle notification sounds" aria-pressed={!notificationMuted} onClick={()=>setNotificationMuted(value=>!value)}><i/></button></div><div className="modal-bottom"><button className="primary-btn" type="button" onClick={closeSettings}>Done</button></div></section></div>}
    {customOpen&&<div className="modal-backdrop" onClick={()=>setCustomOpen(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setCustomOpen(false)}><X/></button><div className="step-label">ROOM CUSTOM PROMPT</div><h2>Add a prompt</h2><p className="muted">Keep it respectful. Anyone can skip any prompt.</p><div className="segmented"><button className={customType==='truth'?'active':''} onClick={()=>{setCustomType('truth');setCustomCategory(truthCategories[0]);}}>Truth</button><button className={customType==='dare'?'active':''} onClick={()=>{setCustomType('dare');setCustomCategory(dareCategories[0]);}}>Dare</button></div><select value={customCategory} onChange={e=>setCustomCategory(e.target.value)}>{(customType==='truth'?truthCategories:dareCategories).filter(c=>room.allow_adult||!c.includes('18+')).map(c=><option key={c}>{c}</option>)}</select><textarea value={customText} onChange={e=>setCustomText(e.target.value)} maxLength={180} placeholder="Write a prompt…"/><div className="modal-bottom"><small>{customText.length}/180</small><button className="primary-btn" disabled={loading||customText.trim().length<5} onClick={addCustom}>Add prompt <Plus size={16}/></button></div></div></div>}
    {leaveConfirm&&<div className="modal-backdrop" onClick={()=>setLeaveConfirm(false)}><section className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="exit-room-title" onClick={event=>event.stopPropagation()}><button className="modal-close" type="button" onClick={()=>setLeaveConfirm(false)} aria-label="Close"><X/></button><div className="step-label">EXIT ROOM</div><h2 id="exit-room-title">{host?'End and exit this room?':'Exit this room?'}</h2><p className="muted">{host?'As host, exiting ends the room for everyone.':room?'You will leave the room; the game can continue for the other players.':'If you are host, exiting will end the room for everyone; otherwise the other players can continue.'}</p><div className="modal-bottom confirm-actions"><button className="secondary-btn" type="button" onClick={()=>setLeaveConfirm(false)}>Stay in room</button><button className="primary-btn" type="button" disabled={loading} onClick={()=>{setLeaveConfirm(false);exitRoom();}}><LogOut size={16}/> Exit room</button></div></section></div>}
  </section>;
}
