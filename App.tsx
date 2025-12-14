import React, { useState, useRef, useEffect } from 'react';
import { analyzeVideoFrames, analyzeOpponentFrames, synthesizePlayerProfile, synthesizeOpponentProfile } from './services/geminiService';
import { AnalysisData, AppState, Player, Opponent, ViewMode, ChatMessage, DetailLevel } from './types';
import { ChatCoach } from './components/ChatCoach';
import { Button } from './components/Button';
import { PlayersView } from './components/PlayersView';
import { OpponentsView } from './components/OpponentsView';
import { SettingsModal } from './components/SettingsModal';
import { Notification } from './components/Notification';

// Helper to extract frames from a video file
const extractFrames = async (videoFile: File, numFrames: number = 10): Promise<string[]> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const frames: string[] = [];
    const url = URL.createObjectURL(videoFile);

    if (!context) return reject(new Error('Canvas context not found'));

    // 1. Setup event handlers BEFORE setting src to avoid race conditions
    video.onloadedmetadata = async () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const duration = video.duration;
      const interval = duration / (numFrames + 1);

      try {
        for (let i = 1; i <= numFrames; i++) {
          video.currentTime = interval * i;
          
          // Wrap seek in a promise with a safety timeout
          await new Promise<void>((res) => {
             let resolved = false;
             
             const onSeek = () => {
                if (resolved) return;
                resolved = true;
                video.removeEventListener('seeked', onSeek);
                
                const maxDim = 640;
                let w = video.videoWidth;
                let h = video.videoHeight;
                if (w > maxDim || h > maxDim) {
                    const ratio = w / h;
                    if (w > h) { w = maxDim; h = maxDim / ratio; }
                    else { h = maxDim; w = maxDim * ratio; }
                }
                
                canvas.width = w;
                canvas.height = h;
                context.drawImage(video, 0, 0, w, h);
                frames.push(canvas.toDataURL('image/jpeg', 0.7)); 
                res();
             };
             
             video.addEventListener('seeked', onSeek);
             
             // Safety timeout in case seek hangs (prevents infinite loading)
             setTimeout(() => {
                 if (!resolved) {
                     console.warn("Frame extraction seek timeout - skipping frame wait");
                     onSeek(); // Try to capture anyway
                 }
             }, 1500);
          });
        }
        URL.revokeObjectURL(url);
        resolve(frames);
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    
    video.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(new Error("Video loading error"));
    };

    // 2. Configure video properties
    video.muted = true;
    video.playsInline = true;
    
    // 3. Set source last
    video.src = url;
  });
};

// Component for rendering a detail card
const DetailCard: React.FC<{ title: string; content: string; icon: React.ReactNode; colorClass: string; isScout?: boolean }> = ({ title, content, icon, colorClass, isScout = false }) => (
    <div className={`p-5 rounded-2xl border transition-shadow ${isScout ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-100 shadow-sm hover:shadow-md'}`}>
        <h4 className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${colorClass}`}>
            {icon}
            {title}
        </h4>
        <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
            {content.replace(/\*\*/g, '')}
        </div>
    </div>
);

// Component for Scouting Grid
const ScoutAttribute: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
    <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm flex flex-col items-center text-center">
        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</span>
        <span className={`text-sm font-bold ${color}`}>{value}</span>
    </div>
);

const Sidebar: React.FC<{
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  onAddPlayer: () => void;
  onSettings: () => void;
}> = ({ viewMode, setViewMode, onAddPlayer, onSettings }) => {
  return (
    <div className="hidden md:flex w-20 lg:w-64 bg-white border-r border-gray-200 flex-col justify-between shrink-0 h-screen sticky top-0 z-20">
        <div className="h-20 flex items-center justify-center lg:justify-start lg:px-6 border-b border-gray-100">
             <div className="w-10 h-10 bg-gray-900 rounded-xl flex items-center justify-center text-white font-bold text-xl shrink-0">S</div>
             <span className="ml-3 font-bold text-xl text-gray-900 hidden lg:block">SmashAI</span>
        </div>
        <nav className="flex-1 py-6 flex flex-col gap-2 px-2 lg:px-4">
             <button 
                onClick={() => setViewMode(ViewMode.ANALYSIS)}
                className={`p-3 rounded-xl flex items-center gap-3 transition-colors ${viewMode === ViewMode.ANALYSIS ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'}`}
             >
                 <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                 <span className="font-medium hidden lg:block">Analysis</span>
             </button>
             <button 
                onClick={() => setViewMode(ViewMode.PLAYERS)}
                className={`p-3 rounded-xl flex items-center gap-3 transition-colors ${viewMode === ViewMode.PLAYERS ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'}`}
             >
                 <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                 <span className="font-medium hidden lg:block">My Players</span>
             </button>
             <button 
                onClick={() => setViewMode(ViewMode.OPPONENTS)}
                className={`p-3 rounded-xl flex items-center gap-3 transition-colors ${viewMode === ViewMode.OPPONENTS ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'}`}
             >
                 <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                 <span className="font-medium hidden lg:block">Opponents</span>
             </button>
        </nav>
        <div className="p-4 border-t border-gray-100 flex flex-col gap-2">
             <button 
                onClick={onAddPlayer}
                className="w-full bg-gray-900 hover:bg-black text-white p-3 rounded-xl flex items-center justify-center lg:justify-start gap-3 transition-colors shadow-lg shadow-gray-200"
                title="Add Player"
             >
                 <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                 <span className="font-bold text-sm hidden lg:block">Add Player</span>
             </button>
             <button 
                onClick={onSettings}
                className="w-full text-gray-500 hover:bg-gray-50 hover:text-gray-900 p-3 rounded-xl flex items-center justify-center lg:justify-start gap-3 transition-colors"
                title="Settings"
             >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                <span className="font-medium hidden lg:block">Settings</span>
             </button>
        </div>
    </div>
  );
};

const MobileNav: React.FC<{
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
}> = ({ viewMode, setViewMode }) => {
  return (
    <div className="md:hidden h-16 bg-white border-t border-gray-200 flex items-center justify-around fixed bottom-0 left-0 right-0 z-40 pb-safe shadow-lg">
         <button 
            onClick={() => setViewMode(ViewMode.ANALYSIS)}
            className={`flex flex-col items-center gap-1 p-2 ${viewMode === ViewMode.ANALYSIS ? 'text-gray-900' : 'text-gray-400'}`}
         >
             <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
             <span className="text-[10px] font-bold">Analyze</span>
         </button>
         <button 
            onClick={() => setViewMode(ViewMode.PLAYERS)}
            className={`flex flex-col items-center gap-1 p-2 ${viewMode === ViewMode.PLAYERS ? 'text-gray-900' : 'text-gray-400'}`}
         >
             <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
             <span className="text-[10px] font-bold">Players</span>
         </button>
         <button 
            onClick={() => setViewMode(ViewMode.OPPONENTS)}
            className={`flex flex-col items-center gap-1 p-2 ${viewMode === ViewMode.OPPONENTS ? 'text-gray-900' : 'text-gray-400'}`}
         >
             <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
             <span className="text-[10px] font-bold">Scout</span>
         </button>
    </div>
  );
};

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.ANALYSIS);
  const [notification, setNotification] = useState<{message: string, type: 'error' | 'success'} | null>(null);

  const showNotification = (message: string, type: 'error' | 'success' = 'error') => {
      setNotification({ message, type });
  };
  
  // Analysis Config State
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [targetPlayerDesc, setTargetPlayerDesc] = useState('');
  // Determines if we are coaching a player or scouting an opponent
  const [analysisTargetType, setAnalysisTargetType] = useState<'player' | 'opponent'>('player');
  // New state for analysis detail level
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('detailed');

  const [isVideoExpanded, setIsVideoExpanded] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  
  // --- PLAYER STATE ---
  const [players, setPlayers] = useState<Player[]>(() => {
    try {
      const saved = localStorage.getItem('smashai_players');
      return saved ? JSON.parse(saved) : [];
    } catch (error) { return []; }
  });
  const [activePlayerId, setActivePlayerId] = useState<string | null>(() => {
     const saved = localStorage.getItem('smashai_players');
     if (saved) {
         const parsed = JSON.parse(saved);
         return parsed.length > 0 ? parsed[0].id : null;
     }
     return null;
  });
  const [isCreatingPlayer, setIsCreatingPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  
  // --- OPPONENT STATE ---
  const [opponents, setOpponents] = useState<Opponent[]>(() => {
    try {
      const saved = localStorage.getItem('smashai_opponents');
      return saved ? JSON.parse(saved) : [];
    } catch (error) { return []; }
  });
  const [activeOpponentId, setActiveOpponentId] = useState<string | null>(null);

  // --- GENERAL CHAT STATE ---
  const [generalChatHistory, setGeneralChatHistory] = useState<ChatMessage[]>(() => {
      try {
          const saved = localStorage.getItem('smashai_general_chat');
          return saved ? JSON.parse(saved) : [];
      } catch (e) { return []; }
  });

  const [isSavingData, setIsSavingData] = useState(false);

  // Derived Actives
  const activePlayer = players.find(p => p.id === activePlayerId);
  const activeOpponent = opponents.find(p => p.id === activeOpponentId);

  // Camera State
  const [isCameraMode, setIsCameraMode] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persistence Effects
  useEffect(() => {
    localStorage.setItem('smashai_players', JSON.stringify(players));
  }, [players]);

  useEffect(() => {
    localStorage.setItem('smashai_opponents', JSON.stringify(opponents));
  }, [opponents]);

  useEffect(() => {
    localStorage.setItem('smashai_general_chat', JSON.stringify(generalChatHistory));
  }, [generalChatHistory]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setAppState(AppState.IDLE);
      setAnalysis(null);
      setTargetPlayerDesc('');
    }
  };

  const startAnalysis = async () => {
    if (!videoFile) return;

    setAppState(AppState.ANALYZING);

    try {
      const frames = await extractFrames(videoFile, 30);
      
      let result;
      if (analysisTargetType === 'opponent') {
         result = await analyzeOpponentFrames(frames, targetPlayerDesc, detailLevel);
      } else {
         result = await analyzeVideoFrames(frames, targetPlayerDesc, detailLevel);
      }

      setAnalysis(result);
      setAppState(AppState.ANALYZED);
      showNotification("Analysis completed successfully!", "success");
    } catch (error: any) {
      console.error(error);
      setAppState(AppState.ERROR);
      if (error.status === 429 || error.message?.includes('429')) {
         showNotification("API quota exceeded. Please try again later.");
      } else {
         showNotification("Analysis failed. " + (error.message || "Please ensure your API key is valid."));
      }
    }
  };

  // --- PLAYER ACTIONS ---
  const createPlayer = () => {
      if (!newPlayerName.trim()) return;
      const newPlayer: Player = {
          id: crypto.randomUUID(),
          name: newPlayerName.trim(),
          style: 'New Player',
          detailedStyleDescription: 'Profile created.',
          overview: 'New player profile created.',
          strengths: [],
          weaknesses: [],
          history: [],
          chatHistory: [],
          lastUpdated: Date.now()
      };
      setPlayers(prev => [...prev, newPlayer]);
      setActivePlayerId(newPlayer.id);
      setIsCreatingPlayer(false);
      setNewPlayerName('');
  };

  const handleAddPlayer = (name: string) => {
    const newPlayer: Player = {
        id: crypto.randomUUID(),
        name: name.trim(),
        style: 'New Player',
        detailedStyleDescription: 'Profile created.',
        overview: 'New player profile created.',
        strengths: [],
        weaknesses: [],
        history: [],
        chatHistory: [],
        lastUpdated: Date.now()
    };
    setPlayers(prev => [...prev, newPlayer]);
    setActivePlayerId(newPlayer.id);
    return newPlayer;
  };

  const handleUpdatePlayer = (updatedPlayer: Player) => {
      setPlayers(prev => prev.map(p => p.id === updatedPlayer.id ? updatedPlayer : p));
  };

  // --- OPPONENT ACTIONS ---
  const handleAddOpponent = (name: string) => {
      const newOpp = {
          id: crypto.randomUUID(),
          name: name.trim(),
          style: 'Unknown Style',
          detailedStyleDescription: 'Scouting profile started.',
          scoutingReport: 'New opponent. Analysis needed.',
          keyStrengths: [],
          exploitableWeaknesses: [],
          history: [],
          chatHistory: [],
          lastUpdated: Date.now()
      };
      setOpponents(prev => [...prev, newOpp]);
      setActiveOpponentId(newOpp.id);
      return newOpp;
  };

  const handleUpdateOpponent = (updated: Opponent) => {
      setOpponents(prev => prev.map(p => p.id === updated.id ? updated : p));
  };

  // --- CHAT PERSISTENCE ---
  const getActiveChatHistory = () => {
      if (analysisTargetType === 'player' && activePlayer) {
          return activePlayer.chatHistory || [];
      } else if (analysisTargetType === 'opponent' && activeOpponent) {
          return activeOpponent.chatHistory || [];
      }
      return generalChatHistory;
  };

  const handleSaveChat = (messages: ChatMessage[]) => {
      if (analysisTargetType === 'player' && activePlayer) {
          setPlayers(prev => prev.map(p => p.id === activePlayer.id ? { ...p, chatHistory: messages } : p));
      } else if (analysisTargetType === 'opponent' && activeOpponent) {
          setOpponents(prev => prev.map(o => o.id === activeOpponent.id ? { ...o, chatHistory: messages } : o));
      } else {
          setGeneralChatHistory(messages);
      }
  };

  // --- SAVING LOGIC ---
  const handleSaveResult = async () => {
      if (!analysis) return;
      setIsSavingData(true);

      try {
          if (analysisTargetType === 'player' && activePlayerId) {
             const existing = players.find(p => p.id === activePlayerId);
             if (!existing) return;
             
             const synthesis = await synthesizePlayerProfile(existing, analysis);
             const updated = {
                 ...existing,
                 ...synthesis,
                 history: [...existing.history, analysis],
                 lastUpdated: Date.now()
             };
             setPlayers(prev => {
                 const others = prev.filter(p => p.id !== updated.id);
                 return [...others, updated];
             });
             setViewMode(ViewMode.PLAYERS);

          } else if (analysisTargetType === 'opponent' && activeOpponentId) {
             const existing = opponents.find(p => p.id === activeOpponentId);
             if (!existing) return;

             const synthesis = await synthesizeOpponentProfile(existing, analysis);
             const updated = {
                 ...existing,
                 ...synthesis,
                 history: [...existing.history, analysis],
                 lastUpdated: Date.now()
             };
             setOpponents(prev => {
                 const others = prev.filter(p => p.id !== updated.id);
                 return [...others, updated];
             });
             setViewMode(ViewMode.OPPONENTS);
          }
          showNotification("Profile updated successfully!", "success");

      } catch (e: any) {
          console.error("Failed to save", e);
          if (e.status === 429 || e.message?.includes('429')) {
             showNotification("Failed to save: Quota exceeded. Try again later.");
          } else {
             showNotification("Failed to update profile. Please try again.");
          }
      } finally {
          setIsSavingData(false);
      }
  };

  // --- NAVIGATION HANDLERS ---
  const handleSelectPlayerForTraining = (player: Player) => {
      setActivePlayerId(player.id);
      setAnalysisTargetType('player');
      setViewMode(ViewMode.ANALYSIS);
  };

  const handleSelectOpponentForAnalysis = (opponent: Opponent) => {
      setActiveOpponentId(opponent.id);
      setAnalysisTargetType('opponent');
      setViewMode(ViewMode.ANALYSIS);
  };
  
  // Handlers for Opponents View Actions
  const handleOpponentUpload = (file: File, opponent: Opponent) => {
    setActiveOpponentId(opponent.id);
    setAnalysisTargetType('opponent');
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    setAppState(AppState.IDLE);
    setAnalysis(null);
    setTargetPlayerDesc('');
    setViewMode(ViewMode.ANALYSIS);
  };

  // Camera Functions (shared)
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { height: { ideal: 480 }, facingMode: 'environment' }, 
        audio: true 
      });
      streamRef.current = stream;
      setIsCameraMode(true);
    } catch (err: any) {
      console.error(err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
         showNotification("Camera access denied. Please allow permissions.");
      } else {
         showNotification("Could not access camera: " + err.message);
      }
      setIsCameraMode(false);
    }
  };

  const handleOpponentRecord = (opponent: Opponent) => {
    setActiveOpponentId(opponent.id);
    setAnalysisTargetType('opponent');
    setViewMode(ViewMode.ANALYSIS);
    startCamera();
  };

  useEffect(() => {
    if (isCameraMode && liveVideoRef.current && streamRef.current) {
      liveVideoRef.current.srcObject = streamRef.current;
    }
  }, [isCameraMode]);

  const stopCamera = () => {
     if (streamRef.current) {
       streamRef.current.getTracks().forEach(track => track.stop());
       streamRef.current = null;
     }
     setIsCameraMode(false);
     setIsRecording(false);
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    videoChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const mediaRecorder = new MediaRecorder(streamRef.current, { mimeType });
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) videoChunksRef.current.push(event.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(videoChunksRef.current, { type: 'video/webm' });
      const file = new File([blob], "recorded_match.webm", { type: 'video/webm' });
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setAppState(AppState.IDLE);
      setAnalysis(null);
      setTargetPlayerDesc('');
      stopCamera(); 
    };
    mediaRecorder.start();
    setIsRecording(true);
    mediaRecorderRef.current = mediaRecorder;
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    };
  }, []);

  // --- RENDERING ---

  if (viewMode === ViewMode.PLAYERS) {
      return (
          <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col md:flex-row overflow-hidden font-sans relative">
              {notification && <Notification message={notification.message} type={notification.type} onClose={() => setNotification(null)} />}
              {/* Sidebar */}
              <Sidebar 
                viewMode={viewMode} 
                setViewMode={setViewMode} 
                onAddPlayer={() => setIsCreatingPlayer(true)} 
                onSettings={() => setIsSettingsOpen(true)}
              />
              <main className="flex-1 flex flex-col h-screen overflow-hidden relative pb-16 md:pb-0 bg-gray-50">
                <PlayersView 
                    players={players} 
                    onBack={() => setViewMode(ViewMode.ANALYSIS)} 
                    onUpdatePlayer={handleUpdatePlayer}
                    onAddPlayer={handleAddPlayer}
                    onSelectPlayer={handleSelectPlayerForTraining}
                    onOpenSettings={() => setIsSettingsOpen(true)}
                />
              </main>
              <MobileNav viewMode={viewMode} setViewMode={setViewMode} />
              <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
          </div>
      );
  }

  if (viewMode === ViewMode.OPPONENTS) {
      return (
          <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col md:flex-row overflow-hidden font-sans relative">
              {notification && <Notification message={notification.message} type={notification.type} onClose={() => setNotification(null)} />}
              <Sidebar 
                viewMode={viewMode} 
                setViewMode={setViewMode} 
                onAddPlayer={() => setIsCreatingPlayer(true)} 
                onSettings={() => setIsSettingsOpen(true)}
              />
              <main className="flex-1 flex flex-col h-screen overflow-hidden relative pb-16 md:pb-0 bg-gray-50">
                 <OpponentsView 
                    opponents={opponents}
                    onBack={() => setViewMode(ViewMode.ANALYSIS)}
                    onUpdateOpponent={handleUpdateOpponent}
                    onAddOpponent={handleAddOpponent}
                    onSelectOpponentForAnalysis={handleSelectOpponentForAnalysis}
                    onUploadVideo={handleOpponentUpload}
                    onRecordVideo={handleOpponentRecord}
                    onOpenSettings={() => setIsSettingsOpen(true)}
                 />
              </main>
              <MobileNav viewMode={viewMode} setViewMode={setViewMode} />
              <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
          </div>
      );
  }

  // DEFAULT VIEW: ANALYSIS / TRAINING
  return (
          <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col md:flex-row overflow-hidden font-sans relative">
               {notification && <Notification message={notification.message} type={notification.type} onClose={() => setNotification(null)} />}
               
               {/* Add Player Modal */}
               {isCreatingPlayer && (
                   <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/60 backdrop-blur-sm p-4">
                       <div className="bg-white rounded-[2rem] p-8 w-full max-w-sm shadow-2xl animate-fade-in-up">
                           <h2 className="text-2xl font-bold text-gray-900 mb-4">Add Player</h2>
                           <input 
                               type="text" 
                               value={newPlayerName}
                               onChange={(e) => setNewPlayerName(e.target.value)}
                               placeholder="Player Name"
                               className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:ring-2 focus:ring-gray-900 outline-none mb-6"
                               autoFocus
                           />
                           <div className="flex gap-3">
                               <Button onClick={createPlayer} disabled={!newPlayerName.trim()} className="flex-1">Create</Button>
                               <Button variant="ghost" onClick={() => setIsCreatingPlayer(false)} className="flex-1">Cancel</Button>
                           </div>
                       </div>
                   </div>
               )}

               <Sidebar 
                viewMode={viewMode} 
                setViewMode={setViewMode} 
                onAddPlayer={() => setIsCreatingPlayer(true)} 
                onSettings={() => setIsSettingsOpen(true)}
               />

              {/* Main Content Area */}
              <main className="flex-1 flex flex-col h-screen overflow-hidden relative pb-16 md:pb-0 bg-gray-50">

                {/* Mobile Header */}
                <header className="md:hidden h-16 bg-white border-b border-gray-200 flex items-center px-4 justify-between shrink-0 sticky top-0 z-30 shadow-sm">
                  <div className="flex flex-col">
                      <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">
                        {analysisTargetType === 'player' ? 'Training Session' : 'Scouting Mission'}
                      </span>
                      <div className="flex items-center gap-2">
                          {analysisTargetType === 'player' ? (
                              activePlayer ? (
                                 <>
                                    <span className="font-bold text-gray-900 truncate max-w-[140px] text-lg leading-tight">{activePlayer.name}</span>
                                    <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-md active:bg-blue-100">CHANGE</button>
                                 </>
                              ) : <span className="text-gray-400 text-sm italic">Select Player</span>
                          ) : (
                              activeOpponent ? (
                                 <>
                                    <span className="font-bold text-red-700 truncate max-w-[140px] text-lg leading-tight">{activeOpponent.name}</span>
                                    <button onClick={() => setViewMode(ViewMode.OPPONENTS)} className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded-md active:bg-red-100">CHANGE</button>
                                 </>
                              ) : <span className="text-gray-400 text-sm italic">Select Opponent</span>
                          )}
                      </div>
                  </div>
                  <div className="flex items-center gap-2">
                     <button onClick={() => setIsSettingsOpen(true)} className="p-2 text-gray-400 hover:text-gray-900 bg-gray-50 rounded-lg border border-gray-100">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                     </button>
                  </div>
                </header>

                <div className="flex-1 overflow-y-auto p-4 lg:p-10">
                    <div className="flex flex-col h-full">

                        <div className="grid grid-cols-1 gap-8 h-full min-h-[500px]">
                            {/* Video & Analysis (Full Width) */}
                            <div className="flex flex-col gap-6">
                                
                                <div className="hidden md:flex items-center justify-between">
                                     <div className="flex items-center gap-3">
                                         <h2 className="text-3xl font-bold text-gray-900 tracking-tight">
                                             {analysisTargetType === 'player' ? 'Training' : 'Scouting'}
                                         </h2>
                                         <span className="text-gray-300 text-3xl">/</span>
                                         {analysisTargetType === 'player' ? (
                                             activePlayer ? (
                                                 <div className="flex items-center gap-2">
                                                     <span className="text-3xl font-bold text-gray-900">{activePlayer.name}</span>
                                                     <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="text-sm text-gray-400 hover:text-gray-900 underline">Change</button>
                                                 </div>
                                             ) : (
                                                <span className="text-gray-400 italic">No Player Selected</span>
                                             )
                                         ) : (
                                             activeOpponent ? (
                                                 <div className="flex items-center gap-2">
                                                     <span className="text-3xl font-bold text-red-600">{activeOpponent.name}</span>
                                                     <button onClick={() => setViewMode(ViewMode.OPPONENTS)} className="text-sm text-gray-400 hover:text-gray-900 underline">Change</button>
                                                 </div>
                                             ) : (
                                                 <span className="text-gray-400 italic">No Opponent Selected</span>
                                             )
                                         )}
                                     </div>
                                </div>

                                {/* Video Player Card */}
                                <div className={`bg-white rounded-[2rem] border ${analysisTargetType === 'opponent' ? 'border-red-100' : 'border-gray-100'} overflow-hidden shadow-sm relative flex flex-col shrink-0 transition-all duration-300 ${isVideoExpanded ? 'fixed inset-0 z-50 rounded-none h-screen bg-black' : 'min-h-[350px] max-w-lg mx-auto w-full'}`}>
                                     {!videoFile ? (
                                       isCameraMode ? (
                                         <div className="relative flex-1 bg-black">
                                           <video ref={liveVideoRef} autoPlay muted playsInline className="w-full h-full object-contain" />
                                           <div className="absolute top-4 right-4 z-10"><Button variant="secondary" onClick={stopCamera} disabled={isRecording}>Cancel</Button></div>
                                           <div className="absolute bottom-6 inset-x-0 flex justify-center items-center gap-4">
                                              <button onClick={isRecording ? stopRecording : startRecording} className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center hover:scale-105 transition-transform shadow-lg">
                                                   <div className={`rounded-full ${isRecording ? 'w-8 h-8 bg-red-600 animate-pulse rounded-sm' : 'w-12 h-12 bg-red-600'}`}></div>
                                              </button>
                                           </div>
                                         </div>
                                       ) : (
                                         <div className="flex-1 flex flex-col p-8 gap-6 justify-center bg-gray-50">
                                            <div className="flex flex-col lg:flex-row items-stretch gap-6 h-full">
                                                <div onClick={() => fileInputRef.current?.click()} className="flex-1 border-2 border-dashed border-gray-300 rounded-[2rem] bg-white hover:border-gray-900 transition-all cursor-pointer flex flex-col items-center justify-center p-8 group shadow-sm min-h-[160px]">
                                                    <input type="file" accept="video/*" className="hidden" ref={fileInputRef} onChange={handleFileSelect} />
                                                    <div className="p-4 rounded-full bg-gray-50 group-hover:bg-gray-100 transition-colors mb-4"><svg className="w-8 h-8 text-gray-400 group-hover:text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg></div>
                                                    <h3 className="text-xl font-bold text-gray-900">Upload File</h3>
                                                    <p className="text-sm text-gray-500 text-center mt-2">MP4, WebM, MOV</p>
                                                </div>
                                                <div onClick={startCamera} className="flex-1 border-2 border-dashed border-gray-300 rounded-[2rem] bg-white hover:border-gray-900 transition-all cursor-pointer flex flex-col items-center justify-center p-8 group shadow-sm min-h-[160px]">
                                                    <div className="p-4 rounded-full bg-gray-50 group-hover:bg-gray-100 transition-colors mb-4"><svg className="w-8 h-8 text-gray-400 group-hover:text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg></div>
                                                    <h3 className="text-xl font-bold text-gray-900">Record Video</h3>
                                                    <p className="text-sm text-gray-500 text-center mt-2">Use camera (480p)</p>
                                                </div>
                                            </div>
                                         </div>
                                       )
                                     ) : (
                                       <div className="relative flex-1 bg-black">
                                           <video src={videoUrl || ''} className="w-full h-full object-contain" controls />
                                           <button onClick={() => setIsVideoExpanded(!isVideoExpanded)} className="absolute top-4 right-4 z-20 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={isVideoExpanded ? "M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" : "M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"} /></svg></button>

                                           {appState === AppState.IDLE && !isVideoExpanded && (
                                               <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-4 z-10">
                                                    <div className="w-full max-w-sm bg-white p-6 rounded-2xl shadow-2xl">
                                                        <label className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-2 block text-center">
                                                            {analysisTargetType === 'opponent' ? 'Identify Opponent' : 'Identify Target Player'}
                                                        </label>
                                                        <input type="text" value={targetPlayerDesc} onChange={(e) => setTargetPlayerDesc(e.target.value)} placeholder="e.g. Red shirt..." className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 text-center focus:ring-2 focus:ring-gray-900 placeholder-gray-400 outline-none text-sm" onClick={(e) => e.stopPropagation()} />
                                                        
                                                        {/* Detail Level Selector */}
                                                        <div className="grid grid-cols-3 gap-1 bg-gray-100 p-1 rounded-xl mt-4">
                                                            {(['basic', 'detailed', 'expert'] as DetailLevel[]).map((level) => (
                                                                <button
                                                                    key={level}
                                                                    onClick={() => setDetailLevel(level)}
                                                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                                                                        detailLevel === level 
                                                                        ? (analysisTargetType === 'opponent' ? 'bg-red-600 text-white shadow-md' : 'bg-gray-900 text-white shadow-md') 
                                                                        : 'text-gray-400 hover:text-gray-900 hover:bg-white'
                                                                    }`}
                                                                >
                                                                    {level}
                                                                </button>
                                                            ))}
                                                        </div>

                                                        <Button onClick={startAnalysis} className={`w-full mt-4 text-sm py-3 rounded-xl shadow-lg font-bold ${analysisTargetType === 'opponent' ? 'bg-red-600 hover:bg-red-700' : ''}`}>
                                                            {analysisTargetType === 'opponent' ? 'Start Scouting' : 'Analyze Rally'}
                                                        </Button>
                                                    </div>
                                               </div>
                                           )}
                                           {appState === AppState.ANALYZING && (
                                               <div className="absolute inset-0 bg-white/90 backdrop-blur-md flex flex-col items-center justify-center">
                                                   <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mb-4"></div>
                                                   <p className="text-gray-900 font-bold animate-pulse text-lg">Analyzing ({detailLevel})...</p>
                                               </div>
                                           )}
                                       </div>
                                     )}
                                     
                                     <div className={`p-4 bg-white flex justify-between items-center border-t border-gray-100 ${isVideoExpanded ? 'hidden' : 'block'}`}>
                                         <div className="overflow-hidden">
                                            <h2 className="font-bold text-gray-900 truncate">{videoFile ? videoFile.name : 'Select Source'}</h2>
                                         </div>
                                         <div className="flex gap-2 shrink-0">
                                             {analysis && appState === AppState.ANALYZED && (
                                                 <Button onClick={handleSaveResult} disabled={isSavingData} className={`text-xs px-4 py-2 rounded-lg ${analysisTargetType === 'opponent' ? 'bg-red-600 hover:bg-red-700' : ''}`}>
                                                     {isSavingData ? 'Saving...' : `Save to ${analysisTargetType === 'opponent' ? 'Scouting Report' : 'Profile'}`}
                                                 </Button>
                                             )}
                                             {videoFile && <button onClick={() => { setVideoFile(null); setAnalysis(null); setAppState(AppState.IDLE); setTargetPlayerDesc(''); }} className="text-xs text-red-500 hover:text-red-700 px-3 font-medium">Remove</button>}
                                         </div>
                                     </div>
                                </div>

                                {/* Analysis Results */}
                                {analysis && !isVideoExpanded && (
                                    <div className="animate-fade-in-up space-y-6">
                                        <div className={`p-8 rounded-[2rem] border shadow-sm relative overflow-hidden ${analysisTargetType === 'opponent' ? 'bg-red-50 border-red-100' : 'bg-white border-gray-100'}`}>
                                            <h3 className={`font-bold mb-3 text-xl ${analysisTargetType === 'opponent' ? 'text-red-800' : 'text-gray-900'}`}>
                                              {analysisTargetType === 'opponent' ? 'Mission Brief / Scouting Summary' : "Coach's Summary"}
                                            </h3>
                                            <p className="text-gray-700 leading-relaxed mb-6">{analysis.summary}</p>
                                            
                                            {/* NEW SCOUTING ATTRIBUTES GRID */}
                                            {analysisTargetType === 'opponent' && analysis.scoutingAttributes && (
                                                <div className="mb-8">
                                                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4">Tactical Matrix</h4>
                                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                                        <ScoutAttribute label="Forehand" value={analysis.scoutingAttributes.forehand} color="text-gray-900" />
                                                        <ScoutAttribute label="Backhand" value={analysis.scoutingAttributes.backhand} color="text-gray-900" />
                                                        <ScoutAttribute label="Serve" value={analysis.scoutingAttributes.serve} color="text-gray-900" />
                                                        <ScoutAttribute label="Receive" value={analysis.scoutingAttributes.receive} color="text-gray-900" />
                                                        <ScoutAttribute label="Footwork" value={analysis.scoutingAttributes.footwork} color="text-gray-900" />
                                                        <ScoutAttribute label="Best Zone" value={analysis.scoutingAttributes.strongZone} color="text-red-600" />
                                                        <ScoutAttribute label="Target Zone" value={analysis.scoutingAttributes.weakZone} color="text-green-600" />
                                                    </div>
                                                </div>
                                            )}

                                            {analysisTargetType === 'opponent' && (
                                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                                                <div className="bg-white p-4 rounded-xl border border-red-100">
                                                  <h4 className="text-sm font-bold text-red-600 mb-2 uppercase">Identified Threats</h4>
                                                  <ul className="space-y-1">
                                                    {analysis.strengths.slice(0, 3).map((s, i) => <li key={i} className="text-sm text-gray-700 flex gap-2"><span className="text-red-400">•</span>{s}</li>)}
                                                  </ul>
                                                </div>
                                                <div className="bg-white p-4 rounded-xl border border-green-100">
                                                  <h4 className="text-sm font-bold text-green-600 mb-2 uppercase">Exploitable Gaps</h4>
                                                  <ul className="space-y-1">
                                                    {analysis.weaknesses.slice(0, 3).map((w, i) => <li key={i} className="text-sm text-gray-700 flex gap-2"><span className="text-green-400">•</span>{w}</li>)}
                                                  </ul>
                                                </div>
                                              </div>
                                            )}
                                        </div>

                                        <div>
                                            <h3 className="text-lg font-bold text-gray-900 mb-4 px-2">
                                              {analysisTargetType === 'opponent' ? 'Tactical Intel' : 'Technical Deep Dive'}
                                            </h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {analysisTargetType === 'opponent' ? (
                                                  <>
                                                    <DetailCard isScout title="Forehand Exploits" content={analysis.forehandTechnique} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>} colorClass="text-red-600" />
                                                    <DetailCard isScout title="Backhand Exploits" content={analysis.backhandTechnique} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>} colorClass="text-red-600" />
                                                    <DetailCard isScout title="Tactical Tendencies" content={analysis.matchTactics} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 7m0 13V7" /></svg>} colorClass="text-blue-600" />
                                                    <DetailCard isScout title="Service & Return" content={analysis.serviceReturn} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>} colorClass="text-purple-600" />
                                                  </>
                                                ) : (
                                                  <>
                                                    <DetailCard title="Forehand Mechanics" content={analysis.forehandTechnique} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>} colorClass="text-red-500" />
                                                    <DetailCard title="Backhand Mechanics" content={analysis.backhandTechnique} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>} colorClass="text-blue-500" />
                                                    <DetailCard title="Service & Return" content={analysis.serviceReturn} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>} colorClass="text-purple-500" />
                                                    <DetailCard title="Tactical Analysis" content={analysis.matchTactics} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 7m0 13V7" /></svg>} colorClass="text-green-500" />
                                                  </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                <ChatCoach 
                    analysisContext={analysis} 
                    playerContext={analysisTargetType === 'player' ? activePlayer : null} 
                    opponentContext={analysisTargetType === 'opponent' ? activeOpponent : null}
                    savedHistory={getActiveChatHistory()}
                    onSave={handleSaveChat}
                    onError={(msg) => showNotification(msg, 'error')}
                />
                <MobileNav viewMode={viewMode} setViewMode={setViewMode} />
                <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
              </main>
          </div>
  );
};

export default App;