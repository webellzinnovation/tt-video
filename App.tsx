import React, { useState, useRef, useEffect } from 'react';
import { analyzeVideoFrames, synthesizePlayerProfile } from './services/geminiService';
import { AnalysisData, AppState, Player, ViewMode } from './types';
import { ChatCoach } from './components/ChatCoach';
import { Button } from './components/Button';
import { PlayersView } from './components/PlayersView';
import { SettingsModal } from './components/SettingsModal';

// Helper to extract frames from a video file
const extractFrames = async (videoFile: File, numFrames: number = 10): Promise<string[]> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const frames: string[] = [];
    const url = URL.createObjectURL(videoFile);

    if (!context) return reject(new Error('Canvas context not found'));

    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    video.onloadedmetadata = async () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const duration = video.duration;
      const interval = duration / (numFrames + 1);

      try {
        for (let i = 1; i <= numFrames; i++) {
          video.currentTime = interval * i;
          await new Promise<void>((res) => {
             const onSeek = () => {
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
          });
        }
        URL.revokeObjectURL(url);
        resolve(frames);
      } catch (e) {
        reject(e);
      }
    };
    
    video.onerror = (e) => reject(new Error("Video loading error"));
  });
};

// Component for rendering a detail card
const DetailCard: React.FC<{ title: string; content: string; icon: React.ReactNode; colorClass: string }> = ({ title, content, icon, colorClass }) => (
    <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
        <h4 className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${colorClass}`}>
            {icon}
            {title}
        </h4>
        <div className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
            {content.replace(/\*\*/g, '')}
        </div>
    </div>
);

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.ANALYSIS);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [targetPlayerDesc, setTargetPlayerDesc] = useState('');
  const [activeMobileTab, setActiveMobileTab] = useState<'video' | 'chat'>('video');
  const [isVideoExpanded, setIsVideoExpanded] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  
  // Player State
  const [players, setPlayers] = useState<Player[]>(() => {
    try {
      const saved = localStorage.getItem('smashai_players');
      return saved ? JSON.parse(saved) : [];
    } catch (error) {
      console.error("Failed to parse player data from localStorage", error);
      return [];
    }
  });
  const [isSavingPlayer, setIsSavingPlayer] = useState(false);
  
  // Active Player Context
  const [activePlayerId, setActivePlayerId] = useState<string | null>(() => {
     // Try to restore last active player or default to first
     const saved = localStorage.getItem('smashai_players');
     if (saved) {
         const parsed = JSON.parse(saved);
         return parsed.length > 0 ? parsed[0].id : null;
     }
     return null;
  });
  
  // Quick Create Player State
  const [isCreatingPlayer, setIsCreatingPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');

  // Derived Active Player
  const activePlayer = players.find(p => p.id === activePlayerId);

  // Camera & Recording State
  const [isCameraMode, setIsCameraMode] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persistence Effect
  useEffect(() => {
    try {
      localStorage.setItem('smashai_players', JSON.stringify(players));
    } catch (error) {
      console.error("Failed to save player data to localStorage", error);
    }
  }, [players]);

  // Safety check for invalid player ID
  useEffect(() => {
    if (activePlayerId && !players.find(p => p.id === activePlayerId)) {
        if (players.length > 0) {
            setActivePlayerId(players[0].id);
        } else {
            setActivePlayerId(null);
        }
    }
  }, [activePlayerId, players]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setAppState(AppState.IDLE); // Reset if new file
      setErrorMessage(null);
      setAnalysis(null);
      setTargetPlayerDesc(''); // Reset description
    }
  };

  const startAnalysis = async () => {
    if (!videoFile) return;

    setAppState(AppState.ANALYZING);
    setErrorMessage(null);
    setActiveMobileTab('video'); // Ensure we see the analysis

    try {
      // Increased frame count to 30 for better movement analysis with Gemini 2.5 Flash
      const frames = await extractFrames(videoFile, 30);
      const result = await analyzeVideoFrames(frames, targetPlayerDesc);
      setAnalysis(result);
      setAppState(AppState.ANALYZED);
    } catch (error: any) {
      console.error(error);
      setAppState(AppState.ERROR);
      if (error.status === 429 || error.message?.includes('429')) {
         setErrorMessage("API usage limit exceeded. Please try again in a moment.");
      } else {
         setErrorMessage("Analysis failed. Please ensure your API key is valid and try again.");
      }
    }
  };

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
          lastUpdated: Date.now()
      };
      setPlayers(prev => [...prev, newPlayer]);
      setActivePlayerId(newPlayer.id);
      setIsCreatingPlayer(false);
      setNewPlayerName('');
  };

  // Dedicated handler for adding from PlayersView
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
        lastUpdated: Date.now()
    };
    setPlayers(prev => [...prev, newPlayer]);
    setActivePlayerId(newPlayer.id); // Auto-select newly created player
    return newPlayer;
  };

  const handleSaveToActivePlayer = async () => {
      if (!analysis || !activePlayerId) return;
      setIsSavingPlayer(true);
      setErrorMessage(null);

      try {
          const existingPlayer = players.find(p => p.id === activePlayerId);
          if (!existingPlayer) return;

          // Use AI to synthesize old profile + new analysis
          const synthesis = await synthesizePlayerProfile(existingPlayer, analysis);

          const updatedPlayer = {
              ...existingPlayer,
              ...synthesis,
              history: [...existingPlayer.history, analysis],
              lastUpdated: Date.now()
          };

          setPlayers(prev => {
              const others = prev.filter(p => p.id !== updatedPlayer.id);
              return [...others, updatedPlayer];
          });
          
          // Switch to players view to show success
          setViewMode(ViewMode.PLAYERS);
      } catch (e: any) {
          console.error("Failed to save player", e);
          if (e.status === 429 || e.message?.includes('429')) {
              alert("Usage limit exceeded while saving. Please wait a moment and try again.");
          } else {
              alert("Failed to update player profile. Please try again.");
          }
      } finally {
          setIsSavingPlayer(false);
      }
  };

  const handleUpdatePlayer = (updatedPlayer: Player) => {
      setPlayers(prev => prev.map(p => p.id === updatedPlayer.id ? updatedPlayer : p));
  };

  const handleSelectPlayerForTraining = (player: Player) => {
      setActivePlayerId(player.id);
      setViewMode(ViewMode.ANALYSIS);
  };

  // Camera Functions
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          height: { ideal: 480 }, 
          facingMode: 'environment' 
        }, 
        audio: true 
      });
      streamRef.current = stream;
      setIsCameraMode(true);
      setActiveMobileTab('video');
    } catch (err) {
      console.error("Error accessing camera:", err);
      alert("Could not access camera. Please ensure permissions are granted.");
      setIsCameraMode(false);
    }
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
    
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') 
        ? 'video/webm;codecs=vp9' 
        : 'video/webm';

    const mediaRecorder = new MediaRecorder(streamRef.current, { mimeType });
    
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        videoChunksRef.current.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(videoChunksRef.current, { type: 'video/webm' });
      const file = new File([blob], "recorded_match.webm", { type: 'video/webm' });
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setAppState(AppState.IDLE);
      setAnalysis(null);
      setTargetPlayerDesc(''); // Reset description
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
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  if (viewMode === ViewMode.PLAYERS) {
      return (
          <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col md:flex-row overflow-hidden font-sans relative">
               {/* Sidebar - Desktop Only */}
               <aside className="hidden md:flex w-20 lg:w-72 bg-white border-r border-gray-100 flex-col items-center lg:items-start p-6 shrink-0 z-20 h-screen shadow-sm">
                    <div className="flex items-center gap-3 mb-12 cursor-pointer" onClick={() => setViewMode(ViewMode.ANALYSIS)}>
                        <div className="w-10 h-10 bg-gray-900 rounded-xl flex items-center justify-center shadow-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8-8 8z"/>
                                <circle cx="12" cy="12" r="3"/>
                            </svg>
                        </div>
                        <span className="hidden lg:block text-2xl font-bold tracking-tight text-gray-900">SmashAI</span>
                    </div>
                    <nav className="flex flex-col gap-2 w-full flex-1">
                        <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex items-center gap-3 p-3.5 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            <span className="hidden lg:block font-medium">Training</span>
                        </button>
                        <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex items-center gap-3 p-3.5 rounded-xl bg-gray-900 text-white shadow-md">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span className="hidden lg:block font-medium">Roster & Stats</span>
                        </button>
                    </nav>
                    
                     {/* Settings Button */}
                    <button 
                        onClick={() => setIsSettingsOpen(true)}
                        className="mt-auto flex items-center justify-center gap-2 w-full p-3.5 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors font-medium mb-2"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        <span className="hidden lg:block">Settings</span>
                    </button>

                    {/* Desktop Add Player Button */}
                    <button 
                        onClick={() => setIsCreatingPlayer(true)}
                        className="flex items-center justify-center gap-2 w-full p-3.5 rounded-xl border-2 border-dashed border-gray-200 text-gray-500 hover:border-gray-900 hover:text-gray-900 transition-colors font-medium"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        <span className="hidden lg:block">Add Player</span>
                    </button>
                </aside>

              {/* Main Content Area */}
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

             {/* Mobile Bottom Nav */}
             <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around items-center p-2 z-50">
                <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className={`flex flex-col items-center p-2 ${viewMode === ViewMode.ANALYSIS ? 'text-gray-400 hover:text-gray-900' : 'text-gray-400'}`}>
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                    <span className="text-[10px] mt-1 font-medium">Training</span>
                </button>
                <button onClick={() => setViewMode(ViewMode.PLAYERS)} className={`flex flex-col items-center p-2 ${viewMode === ViewMode.PLAYERS ? 'text-gray-900' : 'text-gray-900'}`}>
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <span className="text-[10px] mt-1 font-medium">Players</span>
                </button>
            </div>
            
            {/* Settings Modal - Moved to root level */}
            <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
          </div>
      );
  }

  // DEFAULT VIEW: ANALYSIS / TRAINING
  return (
          <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col md:flex-row overflow-hidden font-sans relative">
               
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

               {/* Sidebar - Desktop Only */}
               <aside className="hidden md:flex w-20 lg:w-72 bg-white border-r border-gray-100 flex-col items-center lg:items-start p-6 shrink-0 z-20 h-screen shadow-sm">
                    <div className="flex items-center gap-3 mb-12 cursor-pointer" onClick={() => setViewMode(ViewMode.ANALYSIS)}>
                        <div className="w-10 h-10 bg-gray-900 rounded-xl flex items-center justify-center shadow-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8-8 8z"/>
                                <circle cx="12" cy="12" r="3"/>
                            </svg>
                        </div>
                        <span className="hidden lg:block text-2xl font-bold tracking-tight text-gray-900">SmashAI</span>
                    </div>
                    <nav className="flex flex-col gap-2 w-full flex-1">
                        <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex items-center gap-3 p-3.5 rounded-xl bg-gray-900 text-white shadow-md">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            <span className="hidden lg:block font-medium">Training</span>
                        </button>
                        <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex items-center gap-3 p-3.5 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span className="hidden lg:block font-medium">Roster & Stats</span>
                        </button>
                    </nav>
                    
                    {/* Settings Button */}
                    <button 
                        onClick={() => setIsSettingsOpen(true)}
                        className="mt-auto flex items-center justify-center gap-2 w-full p-3.5 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors font-medium mb-2"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        <span className="hidden lg:block">Settings</span>
                    </button>

                    {/* Desktop Add Player Button */}
                    <button 
                        onClick={() => setIsCreatingPlayer(true)}
                        className="flex items-center justify-center gap-2 w-full p-3.5 rounded-xl border-2 border-dashed border-gray-200 text-gray-500 hover:border-gray-900 hover:text-gray-900 transition-colors font-medium"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        <span className="hidden lg:block">Add Player</span>
                    </button>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative pb-16 md:pb-0 bg-gray-50">

        {/* Mobile Header */}
        <header className="md:hidden h-16 bg-white border-b border-gray-200 flex items-center px-4 justify-between shrink-0">
          <span className="text-xl font-bold text-gray-900">SmashAI</span>
          <div className="flex items-center gap-2">
             {/* Settings Button Mobile */}
             <button 
                onClick={() => setIsSettingsOpen(true)}
                className="p-2 text-gray-500 hover:text-gray-900 bg-gray-50 rounded-lg border border-gray-100"
             >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
             </button>

             <div className="flex items-center bg-gray-50 rounded-lg p-1 border border-gray-100">
                <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="px-2 text-xs font-bold text-gray-900 max-w-[100px] truncate">
                    {activePlayer?.name || 'Select Player'}
                </button>
                <div className="w-px h-4 bg-gray-300 mx-1"></div>
                <button 
                  onClick={() => setIsCreatingPlayer(true)}
                  className="px-2 text-gray-500 hover:text-gray-900"
                  title="Add Player"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                </button>
             </div>
          </div>
        </header>

        {/* Content Grid */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-10">
            <div className="flex flex-col h-full">
                
                {/* Mobile Tabs for Analysis View */}
                <div className="md:hidden flex gap-2 mb-4 bg-white border border-gray-200 p-1 rounded-xl shrink-0">
                    <button 
                        onClick={() => setActiveMobileTab('video')}
                        className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${activeMobileTab === 'video' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                    >
                        Video & Stats
                    </button>
                    <button 
                         onClick={() => setActiveMobileTab('chat')}
                         className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${activeMobileTab === 'chat' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                    >
                        AI Coach Chat
                    </button>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 h-full min-h-[500px]">
                    {/* Left Column: Video & Analysis */}
                    <div className={`xl:col-span-2 flex flex-col gap-6 ${activeMobileTab === 'chat' ? 'hidden md:flex' : 'flex'}`}>
                        
                        {/* Header for Session (Desktop Only) */}
                        <div className="hidden md:flex items-center justify-between">
                             <div className="flex items-center gap-3">
                                 <h2 className="text-3xl font-bold text-gray-900 tracking-tight">Training</h2>
                                 <span className="text-gray-300 text-3xl">/</span>
                                 {activePlayer ? (
                                     <div className="flex items-center gap-2">
                                         <span className="text-3xl font-bold text-gray-900">{activePlayer.name}</span>
                                         <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="text-sm text-gray-400 hover:text-gray-900 underline">Change</button>
                                     </div>
                                 ) : (
                                     <button onClick={() => setIsCreatingPlayer(true)} className="flex items-center gap-2 text-emerald-600 font-bold hover:text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg transition-colors">
                                         <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                                         Add Player
                                     </button>
                                 )}
                             </div>
                             {analysis && (
                                 <div className="text-sm font-medium text-gray-600 bg-white px-4 py-1.5 rounded-full border border-gray-200 shadow-sm flex items-center gap-2">
                                     <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                                     AI Analysis Ready
                                 </div>
                             )}
                        </div>

                        {/* Video Player Card - Increased height for modal visibility */}
                        <div className={`bg-white rounded-[2rem] border border-gray-100 overflow-hidden shadow-sm relative flex flex-col shrink-0 transition-all duration-300 ${isVideoExpanded ? 'fixed inset-0 z-50 rounded-none h-screen bg-black' : 'min-h-[350px] max-w-lg mx-auto w-full'}`}>
                             {/* Video/Recording State */}
                             {!videoFile ? (
                               isCameraMode ? (
                                 <div className="relative flex-1 bg-black">
                                   <video 
                                     ref={liveVideoRef}
                                     autoPlay 
                                     muted 
                                     playsInline 
                                     className="w-full h-full object-contain" 
                                   />
                                   <div className="absolute top-4 right-4 z-10">
                                      <Button variant="secondary" onClick={stopCamera} disabled={isRecording}>
                                         Cancel
                                      </Button>
                                   </div>
                                   <div className="absolute bottom-6 inset-x-0 flex justify-center items-center gap-4">
                                      {!isRecording ? (
                                        <button 
                                          onClick={startRecording}
                                          className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center hover:scale-105 transition-transform shadow-lg"
                                        >
                                           <div className="w-12 h-12 bg-red-600 rounded-full"></div>
                                        </button>
                                      ) : (
                                        <button 
                                          onClick={stopRecording}
                                          className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center hover:scale-105 transition-transform shadow-lg"
                                        >
                                           <div className="w-8 h-8 bg-red-600 rounded-sm animate-pulse"></div>
                                        </button>
                                      )}
                                   </div>
                                 </div>
                               ) : (
                                 <div className="flex-1 flex flex-col p-8 gap-6 justify-center bg-gray-50">
                                    <div className="flex flex-col lg:flex-row items-stretch gap-6 h-full">
                                        <div 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="flex-1 border-2 border-dashed border-gray-300 rounded-[2rem] bg-white hover:border-gray-900 transition-all cursor-pointer flex flex-col items-center justify-center p-8 group shadow-sm min-h-[160px]"
                                        >
                                            <input 
                                                type="file" 
                                                accept="video/*" 
                                                className="hidden" 
                                                ref={fileInputRef}
                                                onChange={handleFileSelect}
                                            />
                                            <div className="p-4 rounded-full bg-gray-50 group-hover:bg-gray-100 transition-colors mb-4">
                                                <svg className="w-8 h-8 text-gray-400 group-hover:text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                                            </div>
                                            <h3 className="text-xl font-bold text-gray-900">Upload File</h3>
                                            <p className="text-sm text-gray-500 text-center mt-2">MP4, WebM, MOV</p>
                                        </div>

                                        <div 
                                        onClick={startCamera}
                                        className="flex-1 border-2 border-dashed border-gray-300 rounded-[2rem] bg-white hover:border-gray-900 transition-all cursor-pointer flex flex-col items-center justify-center p-8 group shadow-sm min-h-[160px]"
                                        >
                                            <div className="p-4 rounded-full bg-gray-50 group-hover:bg-gray-100 transition-colors mb-4">
                                                <svg className="w-8 h-8 text-gray-400 group-hover:text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                            </div>
                                            <h3 className="text-xl font-bold text-gray-900">Record Video</h3>
                                            <p className="text-sm text-gray-500 text-center mt-2">Use camera (480p)</p>
                                        </div>
                                    </div>
                                 </div>
                               )
                             ) : (
                               <div className="relative flex-1 bg-black">
                                   <video 
                                     src={videoUrl || ''} 
                                     className="w-full h-full object-contain" 
                                     controls 
                                   />
                                   
                                   {/* Expand Button */}
                                   <button 
                                      onClick={() => setIsVideoExpanded(!isVideoExpanded)}
                                      className="absolute top-4 right-4 z-20 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
                                      title={isVideoExpanded ? "Minimize" : "Enlarge"}
                                   >
                                      {isVideoExpanded ? (
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                      ) : (
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" /></svg>
                                      )}
                                   </button>

                                   {appState === AppState.IDLE && !isVideoExpanded && (
                                       <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-4 z-10">
                                            <div className="w-full max-w-sm bg-white p-6 rounded-2xl shadow-2xl">
                                                <label className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-2 block text-center">
                                                    Identify Target Player
                                                </label>
                                                <input 
                                                    type="text" 
                                                    value={targetPlayerDesc}
                                                    onChange={(e) => setTargetPlayerDesc(e.target.value)}
                                                    placeholder="e.g. Red shirt, Near side..."
                                                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 text-center focus:ring-2 focus:ring-gray-900 placeholder-gray-400 outline-none text-sm"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                                <Button onClick={startAnalysis} className="w-full mt-4 text-sm py-3 rounded-xl shadow-lg font-bold">
                                                    Analyze Rally
                                                </Button>
                                            </div>
                                       </div>
                                   )}
                                   {appState === AppState.ANALYZING && (
                                       <div className="absolute inset-0 bg-white/90 backdrop-blur-md flex flex-col items-center justify-center">
                                           <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mb-4"></div>
                                           <p className="text-gray-900 font-bold animate-pulse text-lg">Analyzing Technique...</p>
                                           <p className="text-gray-500 text-sm mt-2">Extracting key frames</p>
                                       </div>
                                   )}
                                   {appState === AppState.ERROR && (
                                       <div className="absolute inset-0 bg-white/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
                                           <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mb-4">
                                               <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                           </div>
                                           <h3 className="text-xl font-bold text-gray-900 mb-2">Analysis Failed</h3>
                                           <p className="text-gray-500 mb-6 max-w-sm">{errorMessage || "Something went wrong"}</p>
                                           <Button onClick={() => setAppState(AppState.IDLE)}>Try Again</Button>
                                       </div>
                                   )}
                               </div>
                             )}
                             
                             <div className={`p-4 bg-white flex justify-between items-center border-t border-gray-100 ${isVideoExpanded ? 'hidden' : 'block'}`}>
                                 <div className="overflow-hidden">
                                    <h2 className="font-bold text-gray-900 truncate">
                                        {videoFile ? videoFile.name : (isCameraMode ? 'Camera Active' : 'Select Source')}
                                    </h2>
                                    <p className="text-xs text-gray-500">
                                        {videoFile ? `${(videoFile.size / 1024 / 1024).toFixed(2)} MB` : (isCameraMode ? 'Ready to record' : 'Upload or Record')}
                                    </p>
                                 </div>
                                 <div className="flex gap-2 shrink-0">
                                     {analysis && appState === AppState.ANALYZED && (
                                         <Button onClick={handleSaveToActivePlayer} disabled={isSavingPlayer} className="text-xs px-4 py-2 rounded-lg">
                                             {isSavingPlayer ? 'Saving...' : `Save Stats`}
                                         </Button>
                                     )}
                                     {videoFile && (
                                         <button onClick={() => { setVideoFile(null); setAnalysis(null); setAppState(AppState.IDLE); setTargetPlayerDesc(''); }} className="text-xs text-red-500 hover:text-red-700 px-3 font-medium">
                                             Remove
                                         </button>
                                     )}
                                 </div>
                             </div>
                        </div>

                        {/* Analysis Results */}
                        {analysis && !isVideoExpanded && (
                            <div className="animate-fade-in-up space-y-6">
                                {/* Coach Summary */}
                                <div className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm relative overflow-hidden">
                                    <h3 className="text-gray-900 font-bold mb-3 text-xl">Coach's Summary</h3>
                                    <p className="text-gray-600 leading-relaxed mb-6">{analysis.summary}</p>
                                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex justify-between items-center">
                                        <div>
                                            <p className="text-xs text-gray-400 uppercase tracking-wider font-bold mb-1">Style</p>
                                            <p className="text-gray-900 font-bold">{analysis.playerStyle}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs text-gray-400 uppercase tracking-wider font-bold mb-1">Nickname</p>
                                            <p className="text-emerald-600 font-bold italic">"{analysis.suggestedName}"</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Detailed Technical Breakdown Grid */}
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 mb-4 px-2">Technical Deep Dive</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {analysis.forehandTechnique && (
                                            <DetailCard 
                                                title="Forehand Mechanics" 
                                                content={analysis.forehandTechnique} 
                                                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}
                                                colorClass="text-red-500"
                                            />
                                        )}
                                        {analysis.backhandTechnique && (
                                            <DetailCard 
                                                title="Backhand Mechanics" 
                                                content={analysis.backhandTechnique} 
                                                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
                                                colorClass="text-blue-500"
                                            />
                                        )}
                                        {analysis.footwork && (
                                            <DetailCard 
                                                title="Footwork & Balance" 
                                                content={analysis.footwork} 
                                                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>}
                                                colorClass="text-amber-500"
                                            />
                                        )}
                                        {analysis.serviceReturn && (
                                            <DetailCard 
                                                title="Service & Return" 
                                                content={analysis.serviceReturn} 
                                                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>}
                                                colorClass="text-purple-500"
                                            />
                                        )}
                                        {analysis.matchTactics && (
                                            <DetailCard 
                                                title="Match Tactics" 
                                                content={analysis.matchTactics} 
                                                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 7m0 13V7" /></svg>}
                                                colorClass="text-green-500"
                                            />
                                        )}
                                         {analysis.stancePosturing && (
                                            <DetailCard 
                                                title="Stance & Posture" 
                                                content={analysis.stancePosturing} 
                                                icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>}
                                                colorClass="text-teal-500"
                                            />
                                        )}
                                    </div>
                                </div>

                                {/* Traditional Strengths/Weaknesses */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                                        <h3 className="text-gray-900 font-bold mb-4 flex items-center gap-2 text-lg">
                                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Key Strengths
                                        </h3>
                                        <ul className="space-y-3">
                                            {analysis.strengths.map((s, i) => (
                                                <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
                                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-100 shrink-0"></span>
                                                    {s}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                                        <h3 className="text-gray-900 font-bold mb-4 flex items-center gap-2 text-lg">
                                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Fix Priorities
                                        </h3>
                                        <ul className="space-y-3">
                                            {analysis.weaknesses.map((w, i) => (
                                                <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
                                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-100 shrink-0"></span>
                                                    {w}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right Column: Chat */}
                    <div className={`xl:col-span-1 h-full min-h-[500px] ${activeMobileTab === 'video' ? 'hidden md:block' : 'block'}`}>
                        <ChatCoach analysisContext={analysis} />
                    </div>

                </div>
            </div>
        </div>

        {/* Mobile Bottom Nav */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around items-center p-2 z-50">
            <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className={`flex flex-col items-center p-2 ${viewMode === ViewMode.ANALYSIS ? 'text-gray-900' : 'text-gray-400'}`}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                <span className="text-[10px] mt-1 font-medium">Training</span>
            </button>
            <button onClick={() => setViewMode(ViewMode.PLAYERS)} className={`flex flex-col items-center p-2 ${viewMode === ViewMode.PLAYERS ? 'text-gray-900' : 'text-gray-400'}`}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <span className="text-[10px] mt-1 font-medium">Players</span>
            </button>
        </div>

        {/* Settings Modal - Moved to root level */}
        <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      </main>
    </div>
  );
};

export default App;