import React, { useState } from 'react';
import { Player, AnalysisData, ChatMessage, Equipment, RubberColor, RubberType } from '../types';
import { Button } from './Button';
import { ChatCoach } from './ChatCoach';

interface PlayersViewProps {
  players: Player[];
  onBack: () => void;
  onUpdatePlayer: (player: Player) => void;
  onAddPlayer?: (name: string) => Player;
  onSelectPlayer?: (player: Player) => void;
  onOpenSettings?: () => void;
}

const RUBBER_TYPES: RubberType[] = ['Inverted', 'Short Pips', 'Medium Pips', 'Long Pips', 'Anti-Spin'];
const RUBBER_COLORS: RubberColor[] = ['Red', 'Black', 'Blue', 'Pink', 'Green', 'Violet'];

export const PlayersView: React.FC<PlayersViewProps> = ({ players, onBack, onUpdatePlayer, onAddPlayer, onSelectPlayer, onOpenSettings }) => {
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(players.length > 0 ? players[0] : null);
  const [selectedAnalysis, setSelectedAnalysis] = useState<AnalysisData | null>(null);
  
  // Mobile detail view state
  const [isDetailViewActive, setIsDetailViewActive] = useState(false);
  
  // Edit Name State
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');

  // Edit Equipment State
  const [isEditingEquipment, setIsEditingEquipment] = useState(false);
  const [equipmentForm, setEquipmentForm] = useState<Equipment>({
      blade: '',
      forehand: { color: 'Black', type: 'Inverted' },
      backhand: { color: 'Red', type: 'Inverted' }
  });

  // Creation State
  const [isCreating, setIsCreating] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');

  const handleCreate = () => {
    if (newPlayerName.trim() && onAddPlayer) {
      const p = onAddPlayer(newPlayerName);
      setSelectedPlayer(p);
      setNewPlayerName('');
      setIsCreating(false);
      // Auto switch to detail view on mobile if needed
      if (window.innerWidth < 1024) setIsDetailViewActive(true);
    }
  };

  const handlePlayerClick = (player: Player) => {
      setSelectedPlayer(player);
      setSelectedAnalysis(null);
      setIsEditingName(false);
      setIsEditingEquipment(false);
      setIsDetailViewActive(true); 
  };

  const handleAnalysisClick = (analysis: AnalysisData) => {
      if (selectedAnalysis?.id === analysis.id) {
          setSelectedAnalysis(null);
      } else {
          setSelectedAnalysis(analysis);
          // Chat will auto-update context via props
      }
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
  
  const startEditingEquipment = () => {
      if (selectedPlayer) {
          setEquipmentForm(selectedPlayer.equipment || {
              blade: '',
              forehand: { color: 'Black', type: 'Inverted', name: '' },
              backhand: { color: 'Red', type: 'Inverted', name: '' }
          });
          setIsEditingEquipment(true);
      }
  };

  const saveEquipment = () => {
      if (selectedPlayer) {
          const updated = { ...selectedPlayer, equipment: equipmentForm };
          onUpdatePlayer(updated);
          setSelectedPlayer(updated);
          setIsEditingEquipment(false);
      }
  };

  const handleChatSave = (messages: ChatMessage[]) => {
      if (selectedPlayer) {
          const updated = { ...selectedPlayer, chatHistory: messages };
          setSelectedPlayer(updated);
          onUpdatePlayer(updated);
      }
  };

  // If no players at all
  if (players.length === 0 && !isCreating) {
      return (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center space-y-6">
              <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center shadow-inner">
                  <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              </div>
              <div>
                  <h2 className="text-2xl font-bold text-gray-900">No Players Yet</h2>
                  <p className="text-gray-500 max-w-sm mt-2">Create your first player profile to start analyzing videos.</p>
              </div>
              <div className="flex gap-4">
                {onAddPlayer && (
                    <Button onClick={() => setIsCreating(true)}>Create Player</Button>
                )}
              </div>
          </div>
      );
  }

  return (
    <div className="flex flex-col lg:flex-row h-full overflow-hidden bg-gray-50">
      
      {/* 1. Player List Sidebar */}
      <div className={`w-full lg:w-80 bg-white border-r border-gray-100 flex flex-col shrink-0 ${isDetailViewActive ? 'hidden lg:flex' : 'flex h-full'}`}>
          <div className="p-6 border-b border-gray-100 flex flex-col gap-4">
              <h2 className="text-xl font-bold text-gray-900">Roster</h2>
              {onAddPlayer && !isCreating && (
                  <button 
                    onClick={() => setIsCreating(true)}
                    className="flex items-center justify-center gap-2 w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl hover:bg-black transition-colors shadow-sm font-medium text-sm"
                  >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                      Add New Player
                  </button>
              )}
          </div>
          
          <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {isCreating && (
                  <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 mb-2">
                      <input 
                          type="text"
                          value={newPlayerName}
                          onChange={(e) => setNewPlayerName(e.target.value)}
                          placeholder="New Player Name"
                          className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm mb-3 focus:ring-2 focus:ring-gray-900 outline-none"
                          autoFocus
                          onKeyDown={(e) => {
                              if(e.key === 'Enter') handleCreate();
                              if(e.key === 'Escape') setIsCreating(false);
                          }}
                      />
                      <div className="flex gap-2">
                          <Button onClick={handleCreate} disabled={!newPlayerName.trim()} className="flex-1 py-1.5 text-xs">Add</Button>
                          <Button variant="ghost" onClick={() => setIsCreating(false)} className="flex-1 py-1.5 text-xs">Cancel</Button>
                      </div>
                  </div>
              )}

              {players.map(player => (
                  <button
                      key={player.id}
                      onClick={() => handlePlayerClick(player)}
                      className={`w-full text-left p-4 rounded-2xl transition-all border ${selectedPlayer?.id === player.id ? 'bg-gray-50 border-gray-200 shadow-sm' : 'bg-white border-transparent hover:bg-gray-50'}`}
                  >
                      <div className="flex items-center gap-4">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold shadow-sm ${selectedPlayer?.id === player.id ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-500'}`}>
                              {player.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                              <p className={`font-bold ${selectedPlayer?.id === player.id ? 'text-gray-900' : 'text-gray-600'}`}>{player.name}</p>
                              <p className="text-xs text-gray-400 truncate">{player.style}</p>
                          </div>
                      </div>
                  </button>
              ))}
          </div>
      </div>

      {/* 2. Main Content Wrapper */}
      <div className={`flex-1 flex flex-col overflow-hidden relative ${!isDetailViewActive ? 'hidden lg:flex' : 'flex'}`}>
          
          {selectedPlayer ? (
            <div className="flex-1 flex overflow-hidden relative">
                
                {/* 2a. Player Details Column (Scrollable) */}
                <div className="flex-1 overflow-y-auto p-4 lg:p-10">
                  <div className="max-w-4xl mx-auto space-y-8 pb-20 md:pb-0">
                      
                      {/* Mobile Header */}
                      <div className="lg:hidden flex flex-col gap-4">
                          <div className="flex items-center justify-between">
                            <button 
                                onClick={() => setIsDetailViewActive(false)}
                                className="flex items-center text-gray-500 hover:text-gray-900 font-medium"
                            >
                                <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                                Back
                            </button>

                            {/* Settings Button on Mobile */}
                            {onOpenSettings && (
                                <button 
                                    onClick={onOpenSettings}
                                    className="p-2 text-gray-500 hover:text-gray-900 bg-gray-50 rounded-lg border border-gray-100"
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                                </button>
                            )}
                          </div>
                      </div>

                      {/* Detail Content Header */}
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                          <div className="flex-1 w-full md:w-auto">
                            {isEditingName ? (
                                <div className="flex items-center gap-2">
                                    <input 
                                        type="text" 
                                        value={editNameValue}
                                        onChange={(e) => setEditNameValue(e.target.value)}
                                        className="bg-white border border-gray-300 rounded-lg px-3 py-1 text-3xl font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900 w-full max-w-md shadow-sm"
                                        autoFocus
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') saveName();
                                            if (e.key === 'Escape') setIsEditingName(false);
                                        }}
                                    />
                                    <button onClick={saveName} className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100">
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                    </button>
                                    <button onClick={() => setIsEditingName(false)} className="p-2 bg-gray-50 text-gray-500 rounded-lg hover:bg-gray-100">
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-4">
                                    <h1 className="text-4xl font-bold text-gray-900 tracking-tight">{selectedPlayer.name}</h1>
                                    <button 
                                      onClick={startEditing} 
                                      title="Rename Player"
                                      className="p-2 text-gray-400 hover:text-gray-900 hover:bg-white rounded-full transition-colors"
                                    >
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                    </button>
                                </div>
                            )}
                            <div className="mt-3 flex flex-col gap-2">
                                 <div className="inline-flex items-center">
                                    <span className="bg-gray-900 text-white text-xs font-bold px-3 py-1 rounded-full">
                                        {selectedPlayer.style}
                                    </span>
                                 </div>
                                 {selectedPlayer.detailedStyleDescription && (
                                     <p className="text-gray-500 text-sm border-l-2 border-green-500 pl-3 py-1">
                                         {selectedPlayer.detailedStyleDescription}
                                     </p>
                                 )}
                            </div>
                          </div>
                          
                          <div className="flex flex-col items-end gap-2 shrink-0">
                             <div className="flex gap-2">
                                 {onSelectPlayer && (
                                     <Button onClick={() => onSelectPlayer(selectedPlayer)} className="flex items-center gap-2">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                        Start Training Session
                                     </Button>
                                 )}
                             </div>
                             <div className="text-xs font-medium text-gray-500 bg-white py-1.5 px-3 rounded-full border border-gray-200 shadow-sm">
                                 Last Updated: {new Date(selectedPlayer.lastUpdated).toLocaleDateString()}
                             </div>
                          </div>
                      </div>

                      {/* Equipment Profile Card */}
                      <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                          <div className="flex justify-between items-center mb-4">
                              <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold flex items-center gap-2">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                                Equipment Profile
                              </h3>
                              {!isEditingEquipment && (
                                <button onClick={startEditingEquipment} className="text-xs font-bold text-gray-900 hover:text-blue-600 transition-colors">Edit</button>
                              )}
                          </div>
                          
                          {isEditingEquipment ? (
                              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-4 animate-fade-in-up">
                                  <div>
                                      <label className="text-xs font-bold text-gray-500 mb-1 block">Blade</label>
                                      <input 
                                          type="text" 
                                          value={equipmentForm.blade}
                                          onChange={e => setEquipmentForm({...equipmentForm, blade: e.target.value})}
                                          placeholder="e.g. Butterfly Viscaria"
                                          className="w-full text-sm border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-gray-900 outline-none"
                                      />
                                  </div>
                                  <div className="grid grid-cols-2 gap-4">
                                      <div>
                                          <label className="text-xs font-bold text-gray-500 mb-1 block">Forehand</label>
                                          <div className="space-y-2">
                                              <input 
                                                  type="text" 
                                                  value={equipmentForm.forehand.name || ''}
                                                  onChange={e => setEquipmentForm({...equipmentForm, forehand: { ...equipmentForm.forehand, name: e.target.value }})}
                                                  placeholder="Model (e.g. Tenergy)"
                                                  className="w-full text-sm border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-gray-900 outline-none"
                                              />
                                              <select 
                                                  value={equipmentForm.forehand.type}
                                                  onChange={e => setEquipmentForm({...equipmentForm, forehand: { ...equipmentForm.forehand, type: e.target.value as RubberType }})}
                                                  className="w-full text-sm border border-gray-300 rounded-lg p-2 bg-white"
                                              >
                                                  {RUBBER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                              </select>
                                              <select 
                                                  value={equipmentForm.forehand.color}
                                                  onChange={e => setEquipmentForm({...equipmentForm, forehand: { ...equipmentForm.forehand, color: e.target.value as RubberColor }})}
                                                  className="w-full text-sm border border-gray-300 rounded-lg p-2 bg-white"
                                              >
                                                  {RUBBER_COLORS.map(c => <option key={c} value={c}>{c}</option>)}
                                              </select>
                                          </div>
                                      </div>
                                      <div>
                                          <label className="text-xs font-bold text-gray-500 mb-1 block">Backhand</label>
                                          <div className="space-y-2">
                                              <input 
                                                  type="text" 
                                                  value={equipmentForm.backhand.name || ''}
                                                  onChange={e => setEquipmentForm({...equipmentForm, backhand: { ...equipmentForm.backhand, name: e.target.value }})}
                                                  placeholder="Model (e.g. Dignics)"
                                                  className="w-full text-sm border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-gray-900 outline-none"
                                              />
                                              <select 
                                                  value={equipmentForm.backhand.type}
                                                  onChange={e => setEquipmentForm({...equipmentForm, backhand: { ...equipmentForm.backhand, type: e.target.value as RubberType }})}
                                                  className="w-full text-sm border border-gray-300 rounded-lg p-2 bg-white"
                                              >
                                                  {RUBBER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                              </select>
                                              <select 
                                                  value={equipmentForm.backhand.color}
                                                  onChange={e => setEquipmentForm({...equipmentForm, backhand: { ...equipmentForm.backhand, color: e.target.value as RubberColor }})}
                                                  className="w-full text-sm border border-gray-300 rounded-lg p-2 bg-white"
                                              >
                                                  {RUBBER_COLORS.map(c => <option key={c} value={c}>{c}</option>)}
                                              </select>
                                          </div>
                                      </div>
                                  </div>
                                  <div className="flex justify-end gap-2 pt-2">
                                      <Button variant="ghost" onClick={() => setIsEditingEquipment(false)} className="py-1.5 px-3 text-xs">Cancel</Button>
                                      <Button onClick={saveEquipment} className="py-1.5 px-3 text-xs">Save Profile</Button>
                                  </div>
                              </div>
                          ) : (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                  <div className="flex flex-col">
                                      <span className="text-[10px] font-bold text-gray-400 uppercase">Blade</span>
                                      <span className="text-sm font-bold text-gray-900">{selectedPlayer.equipment?.blade || "Not specified"}</span>
                                  </div>
                                  <div className="flex flex-col">
                                      <span className="text-[10px] font-bold text-gray-400 uppercase">Forehand</span>
                                      {selectedPlayer.equipment ? (
                                        <div className="flex items-center gap-2">
                                            <span className={`w-3 h-3 rounded-full border border-gray-200 shadow-sm`} style={{ backgroundColor: selectedPlayer.equipment.forehand.color.toLowerCase() === 'black' ? '#111' : (selectedPlayer.equipment.forehand.color.toLowerCase() === 'red' ? '#ef4444' : selectedPlayer.equipment.forehand.color.toLowerCase()) }}></span>
                                            <div>
                                                {selectedPlayer.equipment.forehand.name && (
                                                    <span className="text-xs font-bold text-gray-900 block">{selectedPlayer.equipment.forehand.name}</span>
                                                )}
                                                <span className="text-xs font-medium text-gray-500">{selectedPlayer.equipment.forehand.type}</span>
                                            </div>
                                        </div>
                                      ) : <span className="text-sm text-gray-400 italic">Not set</span>}
                                  </div>
                                  <div className="flex flex-col">
                                      <span className="text-[10px] font-bold text-gray-400 uppercase">Backhand</span>
                                      {selectedPlayer.equipment ? (
                                        <div className="flex items-center gap-2">
                                            <span className={`w-3 h-3 rounded-full border border-gray-200 shadow-sm`} style={{ backgroundColor: selectedPlayer.equipment.backhand.color.toLowerCase() === 'black' ? '#111' : (selectedPlayer.equipment.backhand.color.toLowerCase() === 'red' ? '#ef4444' : selectedPlayer.equipment.backhand.color.toLowerCase()) }}></span>
                                            <div>
                                                {selectedPlayer.equipment.backhand.name && (
                                                    <span className="text-xs font-bold text-gray-900 block">{selectedPlayer.equipment.backhand.name}</span>
                                                )}
                                                <span className="text-xs font-medium text-gray-500">{selectedPlayer.equipment.backhand.type}</span>
                                            </div>
                                        </div>
                                      ) : <span className="text-sm text-gray-400 italic">Not set</span>}
                                  </div>
                              </div>
                          )}
                      </div>

                      {/* Overview Card */}
                      <div className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm">
                          <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold mb-4">Coach's Evaluation</h3>
                          <p className="text-gray-700 leading-relaxed text-lg">{selectedPlayer.overview}</p>
                      </div>

                      {/* Stats Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm">
                              <h3 className="text-gray-900 font-bold mb-6 flex items-center gap-3 text-lg">
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Core Strengths
                              </h3>
                              <ul className="space-y-4">
                                  {selectedPlayer.strengths.map((s, i) => (
                                      <li key={i} className="text-gray-600 text-sm flex items-start gap-3">
                                          <svg className="w-5 h-5 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                          {s}
                                      </li>
                                  ))}
                              </ul>
                          </div>
                          <div className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm">
                              <h3 className="text-gray-900 font-bold mb-6 flex items-center gap-3 text-lg">
                                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Focus Areas
                              </h3>
                              <ul className="space-y-4">
                                  {selectedPlayer.weaknesses.map((w, i) => (
                                      <li key={i} className="text-gray-600 text-sm flex items-start gap-3">
                                          <svg className="w-5 h-5 text-amber-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                          {w}
                                      </li>
                                  ))}
                              </ul>
                          </div>
                      </div>

                      {/* History Timeline */}
                      <div>
                          <h3 className="text-xl font-bold text-gray-900 mb-6">Match History</h3>
                          <div className="space-y-4">
                              {selectedPlayer.history.length === 0 ? (
                                   <p className="text-gray-500 italic">No sessions recorded yet.</p>
                              ) : (
                                  selectedPlayer.history.slice().reverse().map((analysis) => (
                                  <div key={analysis.id} className={`bg-white border rounded-3xl overflow-hidden hover:shadow-md transition-all ${selectedAnalysis?.id === analysis.id ? 'border-gray-900 ring-1 ring-gray-900 shadow-md' : 'border-gray-100'}`}>
                                      <div 
                                        className="p-6 cursor-pointer flex justify-between items-center"
                                        onClick={() => handleAnalysisClick(analysis)}
                                      >
                                          <div className="flex items-center gap-5">
                                              <div className="p-3 bg-gray-50 rounded-2xl text-gray-400">
                                                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                              </div>
                                              <div>
                                                  <p className="font-bold text-gray-900">Analysis Session</p>
                                                  <p className="text-xs text-gray-400">{new Date(analysis.timestamp).toLocaleString()}</p>
                                              </div>
                                          </div>
                                          <div className={`transition-transform duration-200 text-gray-400 ${selectedAnalysis?.id === analysis.id ? 'rotate-180 text-gray-900' : ''}`}>
                                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                          </div>
                                      </div>
                                      
                                      {/* Expanded Analysis Details */}
                                      {selectedAnalysis?.id === analysis.id && (
                                          <div className="px-6 pb-6 pt-0 border-t border-gray-100 bg-gray-50/50">
                                              <div className="mt-6 space-y-4">
                                                  <p className="text-sm text-gray-600 italic leading-relaxed">"{analysis.summary}"</p>
                                                  
                                                  {/* Detailed Stats in History */}
                                                  {(analysis.forehandTechnique || analysis.matchTactics) && (
                                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                                                          {analysis.forehandTechnique && (
                                                              <div className="bg-white p-4 rounded-xl border border-gray-100">
                                                                  <h5 className="text-xs font-bold text-gray-900 uppercase mb-2">Forehand</h5>
                                                                  <p className="text-xs text-gray-600 leading-relaxed">{analysis.forehandTechnique}</p>
                                                              </div>
                                                          )}
                                                          {analysis.backhandTechnique && (
                                                              <div className="bg-white p-4 rounded-xl border border-gray-100">
                                                                  <h5 className="text-xs font-bold text-gray-900 uppercase mb-2">Backhand</h5>
                                                                  <p className="text-xs text-gray-600 leading-relaxed">{analysis.backhandTechnique}</p>
                                                              </div>
                                                          )}
                                                           {analysis.matchTactics && (
                                                              <div className="bg-white p-4 rounded-xl border border-gray-100">
                                                                  <h5 className="text-xs font-bold text-gray-900 uppercase mb-2">Tactics</h5>
                                                                  <p className="text-xs text-gray-600 leading-relaxed">{analysis.matchTactics}</p>
                                                              </div>
                                                          )}
                                                      </div>
                                                  )}

                                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                                                      <div className="bg-white p-4 rounded-xl border border-gray-100">
                                                          <h4 className="text-xs font-bold text-emerald-600 uppercase mb-3">Session Tips</h4>
                                                          <ul className="space-y-2">
                                                              {analysis.coachingTips.map((tip, idx) => (
                                                                  <li key={idx} className="text-xs text-gray-600 flex items-start gap-2">
                                                                      <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1.5 shrink-0"></span>
                                                                      {tip}
                                                                  </li>
                                                              ))}
                                                          </ul>
                                                      </div>
                                                  </div>
                                              </div>
                                          </div>
                                      )}
                                  </div>
                                  ))
                              )}
                          </div>
                      </div>

                  </div>
                </div>

                {/* Floating Chat Bubble for this view */}
                <ChatCoach 
                    analysisContext={selectedAnalysis} 
                    playerContext={selectedPlayer} 
                    savedHistory={selectedPlayer?.chatHistory || []}
                    onSave={handleChatSave}
                />

            </div>
          ) : (
             // No player selected but list is not empty
             <div className="flex flex-col items-center justify-center h-full text-center text-gray-400">
                <svg className="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                <p>Select a player from the roster to view details.</p>
             </div>
          )}
      </div>
    </div>
  );
};