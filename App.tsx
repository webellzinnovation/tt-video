import React, { useState, useRef, useEffect } from 'react';
import { analyzeVideoFrames, synthesizePlayerProfile } from './services/geminiService';
import { AnalysisData, AppState, Player, ViewMode } from './types';
import { ChatCoach } from './components/ChatCoach';
import { Button } from './components/Button';
import { PlayersView } from './components/PlayersView';
import { SettingsModal } from './components/SettingsModal';
import { MarkdownRenderer } from './components/MarkdownRenderer';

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

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.ANALYSIS);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [targetPlayerDesc, setTargetPlayerDesc] = useState('');
  const [activeMobileTab, setActiveMobileTab] = useState<'video' | 'chat'>('video');
  
  // Player State with robust persistence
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
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [isCreatingPlayer, setIsCreatingPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');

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
          detailedStyleDescription: 'Profile created. Awaiting match analysis for style details.',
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
          <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row overflow-hidden font-sans">
               <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
               {/* Sidebar - Desktop Only */}
               <aside className="hidden md:flex w-20 lg:w-64 bg-slate-900 border-r border-slate-800 flex-col items-center lg:items-start p-4 shrink-0 z-20 h-screen">
                    <div className="flex items-center gap-3 mb-8 cursor-pointer" onClick={() => setViewMode(ViewMode.ANALYSIS)}>
                        <div className="w-10 h-10 bg-gradient-to-br from-lime-400 to-green-600 rounded-lg flex items-center justify-center shadow-lg shadow-lime-900/20">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                            <circle cx="12" cy="12" r="3"/>
                        </svg>
                        </div>
                        <span className="hidden lg:block text-xl font-bold tracking-tight text-white">SmashAI</span>
                    </div>
                    <nav className="flex flex-col gap-4 w-full flex-1">
                        <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex items-center gap-3 p-3 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            <span className="hidden lg:block font-medium">Video Analysis</span>
                        </button>
                        <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 text-lime-400 shadow-md">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span className="hidden lg:block font-medium">Players & History</span>
                        </button>
                    </nav>
                    <button onClick={() => setIsSettingsOpen(true)} className="flex items-center gap-3 p-3 rounded-lg text-slate-500 hover:bg-slate-800 hover:text-white transition-colors w-full mt-auto">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        <span className="hidden lg:block font-medium">Settings</span>
                    </button>
               </aside>

               <main className="flex-1 flex flex-col h-screen overflow-hidden pb-16 md:pb-0">
                   <PlayersView 
                        players={players} 
                        onBack={() => setViewMode(ViewMode.ANALYSIS)} 
                        onUpdatePlayer={handleUpdatePlayer}
                   />
               </main>

                {/* Mobile Bottom Nav */}
                <div className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex justify-around items-center p-2 z-50">
                    <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex flex-col items-center p-2 text-slate-500 hover:text-white">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        <span className="text-[10px] mt-1">Analysis</span>
                    </button>
                    <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex flex-col items-center p-2 text-lime-400">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        <span className="text-[10px] mt-1">Players</span>
                    </button>
                    <button onClick={() => setIsSettingsOpen(true)} className="flex flex-col items-center p-2 text-slate-500 hover:text-white">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        <span className="text-[10px] mt-1">Settings</span>
                    </button>
                </div>
          </div>
      );
  }

  // --- PLAYER SELECTION SCREEN ---
  // If no active player is selected and we are in Analysis mode, show the selection grid.
  if (viewMode === ViewMode.ANALYSIS && !activePlayerId) {
      return (
          <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 pb-20 md:pb-6 relative overflow-hidden font-sans">
              <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
              
              {/* Background Ambient Effects */}
              <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-lime-500/5 rounded-full blur-3xl pointer-events-none"></div>
              <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/5 rounded-full blur-3xl pointer-events-none"></div>

              {/* Desktop Settings Button */}
              <button 
                onClick={() => setIsSettingsOpen(true)}
                className="absolute top-6 right-6 p-2 text-slate-500 hover:text-white transition-colors md:block hidden"
                title="Settings"
              >
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              </button>

              <div className="w-full max-w-5xl z-10 animate-fade-in-up">
                  <div className="text-center mb-12">
                      <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-lime-400 to-green-600 rounded-2xl shadow-2xl shadow-lime-900/40 mb-6 transform rotate-3">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                            <circle cx="12" cy="12" r="3"/>
                        </svg>
                      </div>
                      <h1 className="text-4xl md:text-5xl font-bold text-white mb-3 tracking-tight">Who is training today?</h1>
                      <p className="text-slate-400 text-lg">Select a player profile to begin analysis</p>
                  </div>

                  {isCreatingPlayer ? (
                      <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-xl max-w-md mx-auto">
                          <h2 className="text-xl font-bold text-white mb-4">New Athlete Profile</h2>
                          <input
                            type="text"
                            placeholder="Player Name"
                            value={newPlayerName}
                            onChange={(e) => setNewPlayerName(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-4 py-3 mb-6 focus:ring-2 focus:ring-lime-500 outline-none"
                            autoFocus
                            onKeyDown={(e) => e.key === 'Enter' && createPlayer()}
                          />
                          <div className="flex gap-3">
                              <Button onClick={createPlayer} disabled={!newPlayerName.trim()} className="flex-1">Create & Start</Button>
                              <Button variant="ghost" onClick={() => setIsCreatingPlayer(false)} className="flex-1">Cancel</Button>
                          </div>
                      </div>
                  ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 px-4">
                          {/* New Player Button */}
                          <button 
                            onClick={() => setIsCreatingPlayer(true)}
                            className="aspect-square bg-slate-900/50 border-2 border-dashed border-slate-700 rounded-2xl flex flex-col items-center justify-center gap-3 hover:bg-slate-800 hover:border-lime-500/50 hover:text-lime-400 transition-all group"
                          >
                              <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center group-hover:bg-lime-500/20 transition-colors">
                                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                              </div>
                              <span className="font-semibold text-slate-400 group-hover:text-lime-400">New Player</span>
                          </button>

                          {/* Existing Players */}
                          {players.map(player => (
                              <button
                                key={player.id}
                                onClick={() => setActivePlayerId(player.id)}
                                className="aspect-square bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center gap-2 hover:bg-slate-800 hover:border-lime-500 hover:scale-105 hover:shadow-xl transition-all relative overflow-hidden group p-4"
                              >
                                  <div className="w-16 h-16 rounded-full bg-slate-800 border-2 border-slate-700 flex items-center justify-center text-xl font-bold text-slate-300 group-hover:border-lime-500 group-hover:text-lime-400 transition-colors mb-2">
                                      {player.name.substring(0, 2).toUpperCase()}
                                  </div>
                                  <div className="text-center w-full">
                                      <span className="block font-bold text-white truncate text-sm">{player.name}</span>
                                      <span className="block text-[10px] text-slate-500 truncate mt-1">{player.style}</span>
                                  </div>
                              </button>
                          ))}
                      </div>
                  )}
                  
                  {players.length > 0 && (
                      <div className="mt-12 text-center">
                           <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="text-slate-500 hover:text-white text-sm font-medium flex items-center justify-center gap-2 mx-auto">
                               View All Rosters & History 
                               <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
                           </button>
                      </div>
                  )}
              </div>
              
              {/* Mobile Bottom Nav */}
              <div className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex justify-around items-center p-2 z-50">
                  <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex flex-col items-center p-2 text-lime-400">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                      <span className="text-[10px] mt-1">Analysis</span>
                  </button>
                  <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex flex-col items-center p-2 text-slate-500 hover:text-white">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      <span className="text-[10px] mt-1">Players</span>
                  </button>
                  <button onClick={() => setIsSettingsOpen(true)} className="flex flex-col items-center p-2 text-slate-500 hover:text-white">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                      <span className="text-[10px] mt-1">Settings</span>
                  </button>
              </div>
          </div>
      );
  }

  // --- MAIN APP (VIDEO ANALYSIS) ---
  const activePlayer = players.find(p => p.id === activePlayerId);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row overflow-hidden font-sans">
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      {/* Sidebar Navigation - Desktop Only */}
      <aside className="hidden md:flex w-20 lg:w-64 bg-slate-900 border-r border-slate-800 flex-col items-center lg:items-start p-4 shrink-0 z-20">
        <div className="flex items-center gap-3 mb-8 cursor-pointer" onClick={() => setViewMode(ViewMode.ANALYSIS)}>
            <div className="w-10 h-10 bg-gradient-to-br from-lime-400 to-green-600 rounded-lg flex items-center justify-center shadow-lg shadow-lime-900/20">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </div>
            <span className="hidden lg:block text-xl font-bold tracking-tight text-white">SmashAI</span>
        </div>

        <div className="w-full mb-6 pb-6 border-b border-slate-800">
            <div className="flex flex-col gap-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Current Session</span>
                <div className="flex items-center gap-2 px-2 py-1.5 rounded bg-slate-800/50 border border-slate-700">
                    <div className="w-6 h-6 rounded-full bg-lime-500 text-slate-900 flex items-center justify-center text-xs font-bold">
                        {activePlayer?.name.substring(0, 2).toUpperCase()}
                    </div>
                    <span className="text-sm font-semibold truncate hidden lg:block">{activePlayer?.name}</span>
                </div>
                <button 
                    onClick={() => { setActivePlayerId(null); setAnalysis(null); setVideoFile(null); setAppState(AppState.IDLE); }}
                    className="text-xs text-lime-400 hover:text-white text-left px-2"
                >
                    Change Player
                </button>
            </div>
        </div>

        <nav className="flex flex-col gap-4 w-full flex-1">
            <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 text-lime-400 shadow-md">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                <span className="hidden lg:block font-medium">Video Analysis</span>
            </button>
             <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex items-center gap-3 p-3 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <span className="hidden lg:block font-medium">Players & History</span>
            </button>
        </nav>
        <button onClick={() => setIsSettingsOpen(true)} className="flex items-center gap-3 p-3 rounded-lg text-slate-500 hover:bg-slate-800 hover:text-white transition-colors w-full mt-auto">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            <span className="hidden lg:block font-medium">Settings</span>
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative pb-16 md:pb-0">

        {/* Mobile Header */}
        <header className="md:hidden h-16 bg-slate-900 border-b border-slate-800 flex items-center px-4 justify-between shrink-0">
          <span className="text-xl font-bold text-white">SmashAI</span>
          <div className="flex items-center gap-3">
             <span className="text-xs text-lime-400 font-bold border border-lime-500/20 bg-lime-500/10 px-2 py-1 rounded">{activePlayer?.name}</span>
             <button onClick={() => setActivePlayerId(null)} className="text-xs text-slate-400 hover:text-white">Change</button>
          </div>
        </header>

        {/* Content Grid */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8">
            <div className="flex flex-col h-full">
                
                {/* Mobile Tabs for Analysis View */}
                <div className="md:hidden flex gap-2 mb-4 bg-slate-900/50 p-1 rounded-lg shrink-0">
                    <button 
                        onClick={() => setActiveMobileTab('video')}
                        className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${activeMobileTab === 'video' ? 'bg-lime-500 text-slate-900' : 'text-slate-400 hover:text-white'}`}
                    >
                        Video & Stats
                    </button>
                    <button 
                         onClick={() => setActiveMobileTab('chat')}
                         className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${activeMobileTab === 'chat' ? 'bg-lime-500 text-slate-900' : 'text-slate-400 hover:text-white'}`}
                    >
                        AI Coach Chat
                    </button>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-full min-h-[500px]">
                    {/* Left Column: Video & Analysis */}
                    <div className={`xl:col-span-2 flex flex-col gap-6 ${activeMobileTab === 'chat' ? 'hidden md:flex' : 'flex'}`}>
                        
                        {/* Header for Session (Desktop Only) */}
                        <div className="hidden md:flex items-center justify-between">
                             <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                                 <span className="text-lime-400">Training:</span> {activePlayer?.name}
                             </h2>
                             {analysis && (
                                 <div className="text-sm text-slate-400 bg-slate-900 px-3 py-1 rounded-full border border-slate-800">
                                     AI Analysis Ready
                                 </div>
                             )}
                        </div>

                        {/* Video Player Card */}
                        <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-2xl relative min-h-[300px] md:min-h-[400px] flex flex-col shrink-0">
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
                                          className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center hover:scale-105 transition-transform"
                                        >
                                           <div className="w-12 h-12 bg-red-600 rounded-full"></div>
                                        </button>
                                      ) : (
                                        <button 
                                          onClick={stopRecording}
                                          className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center hover:scale-105 transition-transform"
                                        >
                                           <div className="w-8 h-8 bg-red-600 rounded-sm animate-pulse"></div>
                                        </button>
                                      )}
                                   </div>
                                   {isRecording && (
                                       <div className="absolute top-4 left-4 bg-red-600/90 text-white px-3 py-1 rounded-full text-xs font-bold animate-pulse">
                                           REC
                                       </div>
                                   )}
                                 </div>
                               ) : (
                                 <div className="flex-1 flex flex-col p-6 gap-6 justify-center">
                                    <div className="flex flex-col lg:flex-row items-stretch gap-6 h-full">
                                        <div 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="flex-1 border-2 border-dashed border-slate-700 rounded-xl bg-slate-800/30 hover:bg-slate-800/80 hover:border-lime-500/50 transition-all cursor-pointer flex flex-col items-center justify-center p-6 md:p-8 group"
                                        >
                                            <input 
                                                type="file" 
                                                accept="video/*" 
                                                className="hidden" 
                                                ref={fileInputRef}
                                                onChange={handleFileSelect}
                                            />
                                            <div className="p-4 rounded-full bg-slate-800 group-hover:bg-lime-500/10 transition-colors mb-4">
                                                <svg className="w-8 h-8 text-slate-400 group-hover:text-lime-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                                            </div>
                                            <h3 className="text-lg font-semibold text-white">Upload File</h3>
                                            <p className="text-sm text-slate-500 text-center mt-2">MP4, WebM, MOV</p>
                                        </div>

                                        <div 
                                        onClick={startCamera}
                                        className="flex-1 border-2 border-dashed border-slate-700 rounded-xl bg-slate-800/30 hover:bg-slate-800/80 hover:border-lime-500/50 transition-all cursor-pointer flex flex-col items-center justify-center p-6 md:p-8 group"
                                        >
                                            <div className="p-4 rounded-full bg-slate-800 group-hover:bg-lime-500/10 transition-colors mb-4">
                                                <svg className="w-8 h-8 text-slate-400 group-hover:text-lime-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                            </div>
                                            <h3 className="text-lg font-semibold text-white">Record Video</h3>
                                            <p className="text-sm text-slate-500 text-center mt-2">Use camera (480p)</p>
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
                                   {appState === AppState.IDLE && (
                                       <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center p-6 gap-4">
                                            <div className="w-full max-w-xs">
                                                <label className="text-xs text-slate-300 font-semibold uppercase tracking-wider mb-2 block text-center">
                                                    Which player to analyze?
                                                </label>
                                                <input 
                                                    type="text" 
                                                    value={targetPlayerDesc}
                                                    onChange={(e) => setTargetPlayerDesc(e.target.value)}
                                                    placeholder="e.g. Red shirt, Near side..."
                                                    className="w-full bg-slate-800/80 border border-slate-600 rounded-lg px-4 py-2 text-white text-center focus:ring-2 focus:ring-lime-500 placeholder-slate-500"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </div>
                                           <Button onClick={startAnalysis} className="text-lg px-8 py-3 shadow-xl shadow-lime-900/40">
                                                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                                Analyze Rally
                                           </Button>
                                       </div>
                                   )}
                                   {appState === AppState.ANALYZING && (
                                       <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center">
                                           <div className="w-16 h-16 border-4 border-lime-500/30 border-t-lime-500 rounded-full animate-spin mb-4"></div>
                                           <p className="text-lime-400 font-semibold animate-pulse">Extracting Frames & Analyzing...</p>
                                       </div>
                                   )}
                                   {appState === AppState.ERROR && (
                                       <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                                           <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-4">
                                               <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                           </div>
                                           <h3 className="text-xl font-bold text-white mb-2">Analysis Failed</h3>
                                           <p className="text-slate-400 mb-6 max-w-sm">{errorMessage || "Something went wrong"}</p>
                                           <Button onClick={() => setAppState(AppState.IDLE)}>Try Again</Button>
                                       </div>
                                   )}
                               </div>
                             )}
                             
                             <div className="p-4 bg-slate-900 flex justify-between items-center border-t border-slate-800">
                                 <div className="overflow-hidden">
                                    <h2 className="font-semibold text-white truncate">
                                        {videoFile ? videoFile.name : (isCameraMode ? 'Camera Active' : 'Select Source')}
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        {videoFile ? `${(videoFile.size / 1024 / 1024).toFixed(2)} MB` : (isCameraMode ? 'Ready to record' : 'Upload or Record')}
                                    </p>
                                 </div>
                                 <div className="flex gap-2 shrink-0">
                                     {analysis && appState === AppState.ANALYZED && (
                                         <Button onClick={handleSaveToActivePlayer} disabled={isSavingPlayer} className="text-xs">
                                             {isSavingPlayer ? 'Saving...' : `Save Stats`}
                                         </Button>
                                     )}
                                     {videoFile && (
                                         <button onClick={() => { setVideoFile(null); setAnalysis(null); setAppState(AppState.IDLE); setTargetPlayerDesc(''); }} className="text-xs text-red-400 hover:text-red-300 px-3">
                                             Remove
                                         </button>
                                     )}
                                 </div>
                             </div>
                        </div>

                        {/* Analysis Results */}
                        {analysis && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in-up">
                                {analysis.technicalBreakdown && (
                                    <div className="md:col-span-2 bg-slate-800 p-6 rounded-xl border border-slate-700">
                                        <h3 className="text-blue-400 font-bold mb-3 flex items-center gap-2">
                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                                            Deep Technical Breakdown
                                        </h3>
                                        {/* Use MarkdownRenderer for clean formatting */}
                                        <MarkdownRenderer text={analysis.technicalBreakdown} />
                                    </div>
                                )}
                                <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
                                    <h3 className="text-lime-400 font-bold mb-3 flex items-center gap-2">
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                        Strengths
                                    </h3>
                                    <ul className="space-y-2">
                                        {analysis.strengths.map((s, i) => (
                                            <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-lime-500 shrink-0"></span>
                                                <MarkdownRenderer text={s} className="inline" />
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
                                    <h3 className="text-orange-400 font-bold mb-3 flex items-center gap-2">
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                        Areas for Improvement
                                    </h3>
                                    <ul className="space-y-2">
                                        {analysis.weaknesses.map((w, i) => (
                                            <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0"></span>
                                                <MarkdownRenderer text={w} className="inline" />
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="md:col-span-2 bg-gradient-to-r from-slate-800 to-slate-900 p-6 rounded-xl border border-slate-700 relative overflow-hidden">
                                    <div className="absolute top-0 right-0 w-32 h-32 bg-lime-500/5 rounded-full blur-3xl -mr-16 -mt-16"></div>
                                    <h3 className="text-white font-bold mb-3 text-lg">Coach's Summary</h3>
                                    <MarkdownRenderer text={analysis.summary} />
                                    <div className="mt-4 bg-slate-900/50 p-4 rounded-lg border border-slate-700/50 flex justify-between items-center">
                                        <div>
                                            <p className="text-xs text-slate-500 uppercase tracking-wider font-bold mb-1">Key Style</p>
                                            <p className="text-lime-400 font-medium">{analysis.playerStyle}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs text-slate-500 uppercase tracking-wider font-bold mb-1">Coach's Nickname</p>
                                            <p className="text-white font-medium italic">"{analysis.suggestedName}"</p>
                                        </div>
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
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex justify-around items-center p-2 z-50">
            <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className={`flex flex-col items-center p-2 ${viewMode === ViewMode.ANALYSIS ? 'text-lime-400' : 'text-slate-500'}`}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                <span className="text-[10px] mt-1">Analysis</span>
            </button>
            <button onClick={() => setViewMode(ViewMode.PLAYERS)} className={`flex flex-col items-center p-2 ${viewMode === ViewMode.PLAYERS ? 'text-lime-400' : 'text-slate-500'}`}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <span className="text-[10px] mt-1">Players</span>
            </button>
            <button onClick={() => setIsSettingsOpen(true)} className="flex flex-col items-center p-2 text-slate-500 hover:text-white">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                <span className="text-[10px] mt-1">Settings</span>
            </button>
        </div>
      </main>
    </div>
  );
};

export default App;