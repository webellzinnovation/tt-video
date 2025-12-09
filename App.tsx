import React, { useState, useRef, useEffect } from 'react';
import { analyzeVideoFrames, synthesizePlayerProfile } from './services/geminiService';
import { AnalysisData, AppState, Player, ViewMode } from './types';
import { ChatCoach } from './components/ChatCoach';
import { Button } from './components/Button';
import { PlayersView } from './components/PlayersView';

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
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.ANALYSIS);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  
  // Player State
  const [players, setPlayers] = useState<Player[]>(() => {
    const saved = localStorage.getItem('smashai_players');
    return saved ? JSON.parse(saved) : [];
  });
  const [isSavingPlayer, setIsSavingPlayer] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  
  // Session Player Context (Pre-selection)
  const [sessionPlayerId, setSessionPlayerId] = useState<string>('');
  const [sessionNewPlayerName, setSessionNewPlayerName] = useState<string>('');

  // Camera & Recording State
  const [isCameraMode, setIsCameraMode] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem('smashai_players', JSON.stringify(players));
  }, [players]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setAppState(AppState.IDLE); // Reset if new file
      setAnalysis(null);
      setShowSaveDialog(false);
    }
  };

  const startAnalysis = async () => {
    if (!videoFile) return;

    setAppState(AppState.ANALYZING);
    try {
      const frames = await extractFrames(videoFile, 8); // Extract 8 keyframes
      const result = await analyzeVideoFrames(frames);
      setAnalysis(result);
      setAppState(AppState.ANALYZED);
    } catch (error) {
      console.error(error);
      setAppState(AppState.ERROR);
    }
  };

  const handleSaveToPlayer = async (existingPlayerId?: string, customName?: string) => {
      if (!analysis) return;
      setIsSavingPlayer(true);

      try {
          let updatedPlayer: Player;
          let existingPlayer = existingPlayerId ? players.find(p => p.id === existingPlayerId) || null : null;
          
          // Use AI to synthesize old profile + new analysis
          const synthesis = await synthesizePlayerProfile(existingPlayer, analysis);

          if (existingPlayer) {
              updatedPlayer = {
                  ...existingPlayer,
                  ...synthesis,
                  history: [...existingPlayer.history, analysis],
                  lastUpdated: Date.now()
              };
          } else {
              updatedPlayer = {
                  id: crypto.randomUUID(),
                  name: customName || synthesis.name || analysis.suggestedName || "New Player",
                  ...synthesis,
                  history: [analysis],
                  lastUpdated: Date.now()
              };
          }

          setPlayers(prev => {
              const others = prev.filter(p => p.id !== updatedPlayer.id);
              return [...others, updatedPlayer];
          });
          
          setShowSaveDialog(false);
          setViewMode(ViewMode.PLAYERS); // Go to players view to see result
      } catch (e) {
          console.error("Failed to save player", e);
          alert("Failed to update player profile. Please try again.");
      } finally {
          setIsSavingPlayer(false);
      }
  };

  const handleSaveButtonClick = () => {
      // Logic: If pre-selected session player exists, use it. Otherwise open dialog.
      if (sessionPlayerId === 'NEW' && sessionNewPlayerName.trim()) {
          handleSaveToPlayer(undefined, sessionNewPlayerName.trim());
      } else if (sessionPlayerId && sessionPlayerId !== 'NEW') {
          handleSaveToPlayer(sessionPlayerId);
      } else {
          setShowSaveDialog(true);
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
               <aside className="w-full md:w-20 lg:w-64 bg-slate-900 border-r border-slate-800 flex flex-col items-center lg:items-start p-4 shrink-0 z-20">
                    <div className="flex items-center gap-3 mb-8 cursor-pointer" onClick={() => setViewMode(ViewMode.ANALYSIS)}>
                        <div className="w-10 h-10 bg-gradient-to-br from-lime-400 to-green-600 rounded-lg flex items-center justify-center shadow-lg shadow-lime-900/20">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                            <circle cx="12" cy="12" r="3"/>
                        </svg>
                        </div>
                        <span className="hidden lg:block text-xl font-bold tracking-tight text-white">SmashAI</span>
                    </div>
                    <nav className="flex flex-col gap-4 w-full">
                        <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex items-center gap-3 p-3 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            <span className="hidden lg:block font-medium">Video Analysis</span>
                        </button>
                        <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 text-lime-400 shadow-md">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span className="hidden lg:block font-medium">Players & History</span>
                        </button>
                    </nav>
               </aside>
               <main className="flex-1 flex flex-col h-screen overflow-hidden">
                   <PlayersView 
                        players={players} 
                        onBack={() => setViewMode(ViewMode.ANALYSIS)} 
                        onUpdatePlayer={handleUpdatePlayer}
                   />
               </main>
          </div>
      );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row overflow-hidden font-sans">
      
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-20 lg:w-64 bg-slate-900 border-r border-slate-800 flex flex-col items-center lg:items-start p-4 shrink-0 z-20">
        <div className="flex items-center gap-3 mb-8 cursor-pointer" onClick={() => setViewMode(ViewMode.ANALYSIS)}>
            <div className="w-10 h-10 bg-gradient-to-br from-lime-400 to-green-600 rounded-lg flex items-center justify-center shadow-lg shadow-lime-900/20">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </div>
            <span className="hidden lg:block text-xl font-bold tracking-tight text-white">SmashAI</span>
        </div>

        <nav className="flex flex-col gap-4 w-full">
            <button onClick={() => setViewMode(ViewMode.ANALYSIS)} className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 text-lime-400 shadow-md">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                <span className="hidden lg:block font-medium">Video Analysis</span>
            </button>
             <button onClick={() => setViewMode(ViewMode.PLAYERS)} className="flex items-center gap-3 p-3 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <span className="hidden lg:block font-medium">Players & History</span>
            </button>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        
        {/* Save Dialog Overlay */}
        {showSaveDialog && analysis && (
            <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-slate-900 border border-slate-700 p-6 rounded-2xl max-w-md w-full shadow-2xl">
                    <h3 className="text-xl font-bold text-white mb-4">Save Analysis to Player</h3>
                    <p className="text-slate-400 mb-6 text-sm">Update an existing player's stats or create a new profile based on this session.</p>
                    
                    <div className="space-y-3">
                        <button 
                            onClick={() => handleSaveToPlayer()}
                            disabled={isSavingPlayer}
                            className="w-full flex items-center justify-between p-4 bg-lime-500/10 border border-lime-500/30 hover:bg-lime-500/20 text-lime-400 rounded-xl transition-colors font-medium"
                        >
                            <span>Create New: "{analysis.suggestedName}"</span>
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        </button>
                        
                        {players.length > 0 && (
                            <>
                                <div className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-4 mb-2">Or update existing</div>
                                <div className="max-h-48 overflow-y-auto space-y-2">
                                    {players.map(p => (
                                        <button 
                                            key={p.id}
                                            onClick={() => handleSaveToPlayer(p.id)}
                                            disabled={isSavingPlayer}
                                            className="w-full flex items-center justify-between p-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors text-sm"
                                        >
                                            <span>{p.name}</span>
                                            <span className="text-xs text-slate-500">{p.style}</span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                    
                    <div className="mt-6 flex justify-end">
                        <Button variant="ghost" onClick={() => setShowSaveDialog(false)} disabled={isSavingPlayer}>Cancel</Button>
                    </div>
                </div>
            </div>
        )}

        <header className="md:hidden h-16 bg-slate-900 border-b border-slate-800 flex items-center px-4 justify-between shrink-0">
          <span className="text-xl font-bold text-white">SmashAI</span>
        </header>

        {/* Content Grid */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8">
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-full min-h-[600px]">
                
                {/* Left Column: Video & Analysis */}
                <div className="xl:col-span-2 flex flex-col gap-6">
                    
                    {/* Video Player Card */}
                    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-2xl relative min-h-[400px] flex flex-col">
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
                                {/* Player Identification Dropdown */}
                                <div className="w-full max-w-2xl mx-auto mb-2 animate-fade-in">
                                    <label className="block text-sm font-medium text-slate-400 mb-2">
                                        Who is training today? <span className="text-slate-600">(Optional)</span>
                                    </label>
                                    <div className="flex flex-col sm:flex-row gap-4">
                                        <div className="relative flex-1">
                                            <select
                                                value={sessionPlayerId}
                                                onChange={(e) => {
                                                    setSessionPlayerId(e.target.value);
                                                    if(e.target.value !== 'NEW') setSessionNewPlayerName('');
                                                }}
                                                className="w-full appearance-none bg-slate-800 border border-slate-700 text-white py-3 px-4 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-lime-500 focus:border-transparent cursor-pointer"
                                            >
                                                <option value="">Select Existing Player...</option>
                                                {players.map(p => (
                                                    <option key={p.id} value={p.id}>{p.name}</option>
                                                ))}
                                                <option value="NEW" className="text-lime-400 font-bold">+ Add New Player</option>
                                            </select>
                                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400">
                                                <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/></svg>
                                            </div>
                                        </div>
                                        
                                        {sessionPlayerId === 'NEW' && (
                                            <div className="flex-1 animate-fade-in-left">
                                                <input
                                                    type="text"
                                                    value={sessionNewPlayerName}
                                                    onChange={(e) => setSessionNewPlayerName(e.target.value)}
                                                    placeholder="Enter player name..."
                                                    className="w-full bg-slate-800 border border-slate-700 text-white py-3 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-lime-500 focus:border-transparent"
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-col lg:flex-row items-stretch gap-6 h-full">
                                    <div 
                                    onClick={() => fileInputRef.current?.click()}
                                    className="flex-1 border-2 border-dashed border-slate-700 rounded-xl bg-slate-800/30 hover:bg-slate-800/80 hover:border-lime-500/50 transition-all cursor-pointer flex flex-col items-center justify-center p-8 group"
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
                                    className="flex-1 border-2 border-dashed border-slate-700 rounded-xl bg-slate-800/30 hover:bg-slate-800/80 hover:border-lime-500/50 transition-all cursor-pointer flex flex-col items-center justify-center p-8 group"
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
                                   <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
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
                           </div>
                         )}
                         
                         <div className="p-4 bg-slate-900 flex justify-between items-center border-t border-slate-800">
                             <div>
                                <h2 className="font-semibold text-white">
                                    {videoFile ? videoFile.name : (isCameraMode ? 'Camera Active' : 'Select Source')}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    {videoFile ? `${(videoFile.size / 1024 / 1024).toFixed(2)} MB` : (isCameraMode ? 'Ready to record' : 'Upload or Record')}
                                </p>
                             </div>
                             <div className="flex gap-2">
                                 {analysis && appState === AppState.ANALYZED && (
                                     <Button onClick={handleSaveButtonClick} className="text-xs">
                                         {sessionPlayerId ? 'Save to Player' : 'Save to Player...'}
                                     </Button>
                                 )}
                                 {videoFile && (
                                     <button onClick={() => { setVideoFile(null); setAnalysis(null); setAppState(AppState.IDLE); }} className="text-xs text-red-400 hover:text-red-300 px-3">
                                         Remove
                                     </button>
                                 )}
                             </div>
                         </div>
                    </div>

                    {/* Analysis Results */}
                    {analysis && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in-up">
                            <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
                                <h3 className="text-lime-400 font-bold mb-3 flex items-center gap-2">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                    Strengths
                                </h3>
                                <ul className="space-y-2">
                                    {analysis.strengths.map((s, i) => (
                                        <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-lime-500 shrink-0"></span>
                                            {s}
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
                                            {w}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            <div className="md:col-span-2 bg-gradient-to-r from-slate-800 to-slate-900 p-6 rounded-xl border border-slate-700 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-lime-500/5 rounded-full blur-3xl -mr-16 -mt-16"></div>
                                <h3 className="text-white font-bold mb-3 text-lg">Coach's Summary</h3>
                                <p className="text-slate-300 leading-relaxed mb-4">{analysis.summary}</p>
                                <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700/50 flex justify-between items-center">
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
                <div className="xl:col-span-1 h-full min-h-[500px]">
                    <ChatCoach analysisContext={analysis} />
                </div>

            </div>
        </div>
      </main>
    </div>
  );
};

export default App;