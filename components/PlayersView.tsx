import React, { useState } from 'react';
import { Player, AnalysisData } from '../types';
import { Button } from './Button';

interface PlayersViewProps {
  players: Player[];
  onBack: () => void;
  onUpdatePlayer: (player: Player) => void;
}

export const PlayersView: React.FC<PlayersViewProps> = ({ players, onBack, onUpdatePlayer }) => {
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(players.length > 0 ? players[0] : null);
  const [selectedAnalysis, setSelectedAnalysis] = useState<AnalysisData | null>(null);
  
  // Mobile detail view state
  const [isDetailViewActive, setIsDetailViewActive] = useState(false);
  
  // Edit Name State
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');

  if (players.length === 0) {
      return (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center space-y-4">
              <div className="w-20 h-20 bg-slate-800 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-10 h-10 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              </div>
              <h2 className="text-2xl font-bold text-white">No Players Yet</h2>
              <p className="text-slate-400 max-w-md">Analyze a video first, then save the results to create a player profile. Your players' history and evolution will appear here.</p>
              <Button onClick={onBack}>Go to Analysis</Button>
          </div>
      );
  }

  const handlePlayerClick = (player: Player) => {
      setSelectedPlayer(player);
      setSelectedAnalysis(null);
      setIsEditingName(false);
      setIsDetailViewActive(true); // Switch to detail view on mobile
  };

  const startEditing = () => {
      if (selectedPlayer) {
          setEditNameValue(selectedPlayer.name);
          setIsEditingName(true);
      }
  };

  const saveName = () => {
      if (selectedPlayer && editNameValue.trim()) {
          const updated = { ...selectedPlayer, name: editNameValue.trim() };
          onUpdatePlayer(updated);
          setSelectedPlayer(updated);
          setIsEditingName(false);
      }
  };

  return (
    <div className="flex flex-col lg:flex-row h-full overflow-hidden bg-slate-950">
      {/* Player List Sidebar (Hidden on mobile if detail active) */}
      <div className={`w-full lg:w-72 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 ${isDetailViewActive ? 'hidden lg:flex' : 'flex h-full'}`}>
          <div className="p-4 border-b border-slate-800">
              <h2 className="text-lg font-bold text-white">Roster</h2>
          </div>
          <div className="overflow-y-auto flex-1 p-2 space-y-2">
              {players.map(player => (
                  <button
                      key={player.id}
                      onClick={() => handlePlayerClick(player)}
                      className={`w-full text-left p-3 rounded-lg transition-all border ${selectedPlayer?.id === player.id ? 'bg-slate-800 border-lime-500/50 shadow-lg shadow-lime-900/10' : 'bg-transparent border-transparent hover:bg-slate-800/50 hover:border-slate-700'}`}
                  >
                      <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${selectedPlayer?.id === player.id ? 'bg-lime-500 text-slate-900' : 'bg-slate-700 text-slate-300'}`}>
                              {player.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                              <p className={`font-medium ${selectedPlayer?.id === player.id ? 'text-white' : 'text-slate-300'}`}>{player.name}</p>
                              <p className="text-xs text-slate-500 truncate">{player.style}</p>
                          </div>
                      </div>
                  </button>
              ))}
          </div>
      </div>

      {/* Main Content (Hidden on mobile if list active) */}
      <div className={`flex-1 overflow-y-auto p-4 lg:p-8 ${!isDetailViewActive ? 'hidden lg:block' : 'block'}`}>
          {selectedPlayer && (
              <div className="max-w-5xl mx-auto space-y-8">
                  
                  {/* Back Button for Mobile */}
                  <button 
                    onClick={() => setIsDetailViewActive(false)}
                    className="lg:hidden flex items-center text-slate-400 hover:text-white mb-2"
                  >
                      <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                      Back to Roster
                  </button>

                  {/* Header */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="flex-1 w-full md:w-auto">
                        {isEditingName ? (
                            <div className="flex items-center gap-2">
                                <input 
                                    type="text" 
                                    value={editNameValue}
                                    onChange={(e) => setEditNameValue(e.target.value)}
                                    className="bg-slate-800 border border-slate-700 rounded px-3 py-1 text-2xl font-bold text-white focus:outline-none focus:border-lime-500 w-full max-w-md"
                                    autoFocus
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') saveName();
                                        if (e.key === 'Escape') setIsEditingName(false);
                                    }}
                                />
                                <button onClick={saveName} className="p-2 bg-lime-500/10 text-lime-500 rounded hover:bg-lime-500/20">
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                </button>
                                <button onClick={() => setIsEditingName(false)} className="p-2 bg-slate-700/50 text-slate-400 rounded hover:bg-slate-700">
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-3">
                                <h1 className="text-3xl font-bold text-white">{selectedPlayer.name}</h1>
                                <button 
                                  onClick={startEditing} 
                                  title="Rename Player"
                                  className="p-2 text-slate-500 hover:text-lime-400 hover:bg-slate-800 rounded-full transition-colors"
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                </button>
                            </div>
                        )}
                        <div className="mt-2 flex flex-col gap-1">
                             <div className="inline-flex items-center">
                                <span className="bg-lime-500/10 text-lime-400 text-sm font-bold px-2 py-0.5 rounded border border-lime-500/20">
                                    {selectedPlayer.style}
                                </span>
                             </div>
                             {selectedPlayer.detailedStyleDescription && (
                                 <p className="text-slate-400 text-sm italic border-l-2 border-slate-700 pl-3 py-1">
                                     "{selectedPlayer.detailedStyleDescription}"
                                 </p>
                             )}
                        </div>
                      </div>
                      <div className="text-sm text-slate-400 bg-slate-900 py-1 px-3 rounded-full border border-slate-800 shrink-0">
                          Last Updated: {new Date(selectedPlayer.lastUpdated).toLocaleDateString()}
                      </div>
                  </div>

                  {/* Overview Card */}
                  <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl">
                      <h3 className="text-sm uppercase tracking-wider text-slate-500 font-bold mb-3">Coach's Evaluation</h3>
                      <p className="text-slate-200 leading-relaxed text-lg">{selectedPlayer.overview}</p>
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="bg-slate-900/50 p-6 rounded-xl border border-slate-800">
                          <h3 className="text-lime-400 font-bold mb-4 flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-lime-500"></span> Core Strengths
                          </h3>
                          <ul className="space-y-3">
                              {selectedPlayer.strengths.map((s, i) => (
                                  <li key={i} className="text-slate-300 text-sm flex items-start gap-2">
                                      <svg className="w-4 h-4 text-lime-500/50 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                      {s}
                                  </li>
                              ))}
                          </ul>
                      </div>
                      <div className="bg-slate-900/50 p-6 rounded-xl border border-slate-800">
                          <h3 className="text-orange-400 font-bold mb-4 flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-orange-500"></span> Focus Areas
                          </h3>
                          <ul className="space-y-3">
                              {selectedPlayer.weaknesses.map((w, i) => (
                                  <li key={i} className="text-slate-300 text-sm flex items-start gap-2">
                                      <svg className="w-4 h-4 text-orange-500/50 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                      {w}
                                  </li>
                              ))}
                          </ul>
                      </div>
                  </div>

                  {/* History Timeline */}
                  <div>
                      <h3 className="text-xl font-bold text-white mb-4">Match History</h3>
                      <div className="space-y-4">
                          {selectedPlayer.history.slice().reverse().map((analysis) => (
                              <div key={analysis.id} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden hover:border-slate-700 transition-colors">
                                  <div 
                                    className="p-4 cursor-pointer flex justify-between items-center"
                                    onClick={() => setSelectedAnalysis(selectedAnalysis?.id === analysis.id ? null : analysis)}
                                  >
                                      <div className="flex items-center gap-4">
                                          <div className="p-2 bg-slate-800 rounded-lg text-slate-400">
                                              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                          </div>
                                          <div>
                                              <p className="font-medium text-slate-200">Analysis Session</p>
                                              <p className="text-xs text-slate-500">{new Date(analysis.timestamp).toLocaleString()}</p>
                                          </div>
                                      </div>
                                      <div className={`transition-transform duration-200 ${selectedAnalysis?.id === analysis.id ? 'rotate-180' : ''}`}>
                                          <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                      </div>
                                  </div>
                                  
                                  {/* Expanded Analysis Details */}
                                  {selectedAnalysis?.id === analysis.id && (
                                      <div className="px-4 pb-4 pt-0 border-t border-slate-800/50 bg-slate-900/50">
                                          <div className="mt-4 space-y-4">
                                              <p className="text-sm text-slate-300 italic">"{analysis.summary}"</p>
                                               {/* Deeper Tech Breakdown in History */}
                                               {analysis.technicalBreakdown && (
                                                   <div className="text-sm text-slate-300 border-l-2 border-blue-500 pl-3 py-1">
                                                       <p className="font-bold text-blue-400 text-xs uppercase mb-1">Tech Breakdown</p>
                                                       {analysis.technicalBreakdown}
                                                   </div>
                                               )}
                                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                  <div>
                                                      <h4 className="text-xs font-bold text-lime-500 uppercase mb-2">Session Tips</h4>
                                                      <ul className="list-disc list-inside text-xs text-slate-400 space-y-1">
                                                          {analysis.coachingTips.map((tip, idx) => (
                                                              <li key={idx}>{tip}</li>
                                                          ))}
                                                      </ul>
                                                  </div>
                                              </div>
                                          </div>
                                      </div>
                                  )}
                              </div>
                          ))}
                      </div>
                  </div>

              </div>
          )}
      </div>
    </div>
  );
};