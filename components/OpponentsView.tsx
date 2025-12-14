import React, { useState, useRef } from 'react';
import { Opponent, AnalysisData, Equipment, RubberColor, RubberType, ChatMessage } from '../types';
import { Button } from './Button';
import { ChatCoach } from './ChatCoach';

interface OpponentsViewProps {
  opponents: Opponent[];
  onBack: () => void;
  onUpdateOpponent: (opponent: Opponent) => void;
  onAddOpponent: (name: string) => Opponent;
  onUploadVideo: (file: File, opponent: Opponent) => void;
  onRecordVideo: (opponent: Opponent) => void;
  onOpenSettings?: () => void;
}

const RUBBER_TYPES: RubberType[] = ['Inverted', 'Short Pips', 'Medium Pips', 'Long Pips', 'Anti-Spin'];
const RUBBER_COLORS: RubberColor[] = ['Red', 'Black', 'Blue', 'Pink', 'Green', 'Violet'];

// Local Component for Scouting Grid
const ScoutAttribute: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
    <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm flex flex-col items-center text-center">
        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</span>
        <span className={`text-sm font-bold ${color}`}>{value}</span>
    </div>
);

export const OpponentsView: React.FC<OpponentsViewProps> = ({ opponents, onBack, onUpdateOpponent, onAddOpponent, onUploadVideo, onRecordVideo, onOpenSettings }) => {
  const [selectedOpponent, setSelectedOpponent] = useState<Opponent | null>(opponents.length > 0 ? opponents[0] : null);
  
  // File Input Ref
  const fileInputRef = useRef<HTMLInputElement>(null);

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
  const [newOpponentName, setNewOpponentName] = useState('');

  const handleCreate = () => {
    if (newOpponentName.trim()) {
      const p = onAddOpponent(newOpponentName);
      setSelectedOpponent(p);
      setNewOpponentName('');
      setIsCreating(false);
      if (window.innerWidth < 1024) setIsDetailViewActive(true);
    }
  };

  const handleOpponentClick = (opponent: Opponent) => {
      setSelectedOpponent(opponent);
      setIsEditingName(false);
      setIsEditingEquipment(false);
      setIsDetailViewActive(true); 
  };

  const startEditing = () => {
      if (selectedOpponent) {
          setEditNameValue(selectedOpponent.name);
          setIsEditingName(true);
      }
  };

  const saveName = () => {
      if (selectedOpponent && editNameValue.trim()) {
          const updated = { ...selectedOpponent, name: editNameValue.trim() };
          onUpdateOpponent(updated);
          setSelectedOpponent(updated);
          setIsEditingName(false);
      }
  };

  const startEditingEquipment = () => {
      if (selectedOpponent) {
          setEquipmentForm(selectedOpponent.equipment || {
              blade: '',
              forehand: { color: 'Black', type: 'Inverted', name: '' },
              backhand: { color: 'Red', type: 'Inverted', name: '' }
          });
          setIsEditingEquipment(true);
      }
  };

  const saveEquipment = () => {
      if (selectedOpponent) {
          const updated = { ...selectedOpponent, equipment: equipmentForm };
          onUpdateOpponent(updated);
          setSelectedOpponent(updated);
          setIsEditingEquipment(false);
      }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0] && selectedOpponent) {
          onUploadVideo(e.target.files[0], selectedOpponent);
          // Reset value to allow selecting same file again if needed
          e.target.value = '';
      }
  };

  const handleChatSave = (messages: ChatMessage[]) => {
      if (selectedOpponent) {
          const updated = { ...selectedOpponent, chatHistory: messages };
          setSelectedOpponent(updated);
          onUpdateOpponent(updated);
      }
  };

  if (opponents.length === 0 && !isCreating) {
      return (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center space-y-6">
              <div className="w-24 h-24 bg-red-50 rounded-full flex items-center justify-center shadow-inner">
                  <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              </div>
              <div>
                  <h2 className="text-2xl font-bold text-gray-900">No Opponents Scouted</h2>
                  <p className="text-gray-500 max-w-sm mt-2">Add a tournament opponent to start scouting their weaknesses.</p>
              </div>
              <Button onClick={() => setIsCreating(true)} className="bg-red-600 hover:bg-red-700 shadow-red-200">Add Opponent</Button>
          </div>
      );
  }

  return (
    <div className="flex flex-col lg:flex-row h-full overflow-hidden bg-gray-50">
      
      {/* 1. Opponent List Sidebar */}
      <div className={`w-full lg:w-80 bg-white border-r border-gray-100 flex flex-col shrink-0 ${isDetailViewActive ? 'hidden lg:flex' : 'flex h-full'}`}>
          <div className="p-6 border-b border-gray-100 flex flex-col gap-4">
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                 <span className="w-2 h-2 rounded-full bg-red-600"></span>
                 Scout Roster
              </h2>
              {!isCreating && (
                  <button 
                    onClick={() => setIsCreating(true)}
                    className="flex items-center justify-center gap-2 w-full py-2.5 px-4 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors shadow-sm font-medium text-sm"
                  >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                      Add Opponent
                  </button>
              )}
          </div>
          
          <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {isCreating && (
                  <div className="bg-red-50 p-4 rounded-2xl border border-red-200 mb-2">
                      <input 
                          type="text"
                          value={newOpponentName}
                          onChange={(e) => setNewOpponentName(e.target.value)}
                          placeholder="Opponent Name"
                          className="w-full bg-white border border-red-200 rounded-lg px-3 py-2 text-sm mb-3 focus:ring-2 focus:ring-red-500 outline-none"
                          autoFocus
                          onKeyDown={(e) => {
                              if(e.key === 'Enter') handleCreate();
                              if(e.key === 'Escape') setIsCreating(false);
                          }}
                      />
                      <div className="flex gap-2">
                          <Button onClick={handleCreate} disabled={!newOpponentName.trim()} className="flex-1 py-1.5 text-xs bg-red-600 hover:bg-red-700 shadow-none">Add</Button>
                          <Button variant="ghost" onClick={() => setIsCreating(false)} className="flex-1 py-1.5 text-xs">Cancel</Button>
                      </div>
                  </div>
              )}

              {opponents.map(opp => (
                  <button
                      key={opp.id}
                      onClick={() => handleOpponentClick(opp)}
                      className={`w-full text-left p-4 rounded-2xl transition-all border ${selectedOpponent?.id === opp.id ? 'bg-red-50 border-red-200 shadow-sm' : 'bg-white border-transparent hover:bg-gray-50'}`}
                  >
                      <div className="flex items-center gap-4">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold shadow-sm ${selectedOpponent?.id === opp.id ? 'bg-red-600 text-white' : 'bg-white border border-gray-200 text-gray-500'}`}>
                              {opp.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                              <p className={`font-bold ${selectedOpponent?.id === opp.id ? 'text-gray-900' : 'text-gray-600'}`}>{opp.name}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className={`w-1.5 h-1.5 rounded-full ${selectedOpponent?.id === opp.id ? 'bg-red-400' : 'bg-gray-300'}`}></span>
                                <p className="text-xs text-gray-400 truncate">{opp.style}</p>
                              </div>
                          </div>
                      </div>
                  </button>
              ))}
          </div>
      </div>

      {/* 2. Main Content Wrapper */}
      <div className={`flex-1 flex flex-col overflow-hidden relative ${!isDetailViewActive ? 'hidden lg:flex' : 'flex'}`}>
          {selectedOpponent ? (
            <div className="flex-1 flex overflow-hidden relative">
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
                             {onOpenSettings && (
                                <button onClick={onOpenSettings} className="p-2 text-gray-500 hover:text-gray-900 bg-gray-50 rounded-lg border border-gray-100">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                                </button>
                            )}
                          </div>
                      </div>

                      {/* Header */}
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                          <div className="flex-1 w-full md:w-auto">
                            <div className="text-xs font-bold text-red-500 uppercase tracking-widest mb-2">Target Profile</div>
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
                                    <button onClick={saveName} className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100">Save</button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-4">
                                    <h1 className="text-5xl font-bold text-gray-900 tracking-tight">{selectedOpponent.name}</h1>
                                    <button onClick={startEditing} className="text-gray-300 hover:text-gray-900 transition-colors">
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                    </button>
                                </div>
                            )}
                             <div className="mt-4 flex items-center gap-3">
                                 <span className="bg-gray-100 text-gray-700 text-xs font-bold px-3 py-1.5 rounded-lg uppercase tracking-wider">
                                     {selectedOpponent.style}
                                 </span>
                                 <span className="text-gray-400 text-xs font-mono">
                                    UPDATED: {new Date(selectedOpponent.lastUpdated).toLocaleDateString().toUpperCase()}
                                 </span>
                            </div>
                          </div>
                          
                          <div className="flex flex-col items-end gap-2 shrink-0">
                               <div className="flex gap-2">
                                   <input 
                                        type="file" 
                                        ref={fileInputRef} 
                                        className="hidden" 
                                        accept="video/*" 
                                        onChange={handleFileChange} 
                                   />
                                   <Button 
                                        variant="secondary"
                                        onClick={() => fileInputRef.current?.click()} 
                                        className="flex items-center gap-2 bg-white text-gray-700 hover:bg-gray-50 border-gray-200"
                                   >
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                                        Upload
                                   </Button>
                                   <Button 
                                        onClick={() => onRecordVideo(selectedOpponent)} 
                                        className="flex items-center gap-2 bg-red-600 hover:bg-red-700 shadow-lg shadow-red-200 text-white"
                                   >
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                        Scout
                                   </Button>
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
                                      <span className="text-sm font-bold text-gray-900">{selectedOpponent.equipment?.blade || "Not specified"}</span>
                                  </div>
                                  <div className="flex flex-col">
                                      <span className="text-[10px] font-bold text-gray-400 uppercase">Forehand</span>
                                      {selectedOpponent.equipment ? (
                                        <div className="flex items-center gap-2">
                                            <span className={`w-3 h-3 rounded-full border border-gray-200 shadow-sm`} style={{ backgroundColor: selectedOpponent.equipment.forehand.color.toLowerCase() === 'black' ? '#111' : (selectedOpponent.equipment.forehand.color.toLowerCase() === 'red' ? '#ef4444' : selectedOpponent.equipment.forehand.color.toLowerCase()) }}></span>
                                            <div>
                                                {selectedOpponent.equipment.forehand.name && (
                                                    <span className="text-xs font-bold text-gray-900 block">{selectedOpponent.equipment.forehand.name}</span>
                                                )}
                                                <span className="text-xs font-medium text-gray-500">{selectedOpponent.equipment.forehand.type}</span>
                                            </div>
                                        </div>
                                      ) : <span className="text-sm text-gray-400 italic">Not set</span>}
                                  </div>
                                  <div className="flex flex-col">
                                      <span className="text-[10px] font-bold text-gray-400 uppercase">Backhand</span>
                                      {selectedOpponent.equipment ? (
                                        <div className="flex items-center gap-2">
                                            <span className={`w-3 h-3 rounded-full border border-gray-200 shadow-sm`} style={{ backgroundColor: selectedOpponent.equipment.backhand.color.toLowerCase() === 'black' ? '#111' : (selectedOpponent.equipment.backhand.color.toLowerCase() === 'red' ? '#ef4444' : selectedOpponent.equipment.backhand.color.toLowerCase()) }}></span>
                                            <div>
                                                {selectedOpponent.equipment.backhand.name && (
                                                    <span className="text-xs font-bold text-gray-900 block">{selectedOpponent.equipment.backhand.name}</span>
                                                )}
                                                <span className="text-xs font-medium text-gray-500">{selectedOpponent.equipment.backhand.type}</span>
                                            </div>
                                        </div>
                                      ) : <span className="text-sm text-gray-400 italic">Not set</span>}
                                  </div>
                              </div>
                          )}
                      </div>

                      {/* Scouting Grid (Tactical Matrix) - Persistent Display */}
                      {selectedOpponent.scoutingAttributes && (
                          <div className="mb-2">
                              <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4">Tactical Matrix</h4>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                  <ScoutAttribute label="Forehand" value={selectedOpponent.scoutingAttributes.forehand} color="text-gray-900" />
                                  <ScoutAttribute label="Backhand" value={selectedOpponent.scoutingAttributes.backhand} color="text-gray-900" />
                                  <ScoutAttribute label="Serve" value={selectedOpponent.scoutingAttributes.serve} color="text-gray-900" />
                                  <ScoutAttribute label="Receive" value={selectedOpponent.scoutingAttributes.receive} color="text-gray-900" />
                                  <ScoutAttribute label="Footwork" value={selectedOpponent.scoutingAttributes.footwork} color="text-gray-900" />
                                  <ScoutAttribute label="Best Zone" value={selectedOpponent.scoutingAttributes.strongZone} color="text-red-600" />
                                  <ScoutAttribute label="Target Zone" value={selectedOpponent.scoutingAttributes.weakZone} color="text-green-600" />
                              </div>
                          </div>
                      )}

                      {/* Scouting Report (Dossier Style) */}
                      <div className="bg-white rounded-[2rem] border border-gray-200 shadow-sm overflow-hidden">
                          <div className="bg-gray-50 border-b border-gray-200 px-8 py-4 flex items-center gap-3">
                              <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
                              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest">Tactical Dossier</h3>
                          </div>
                          <div className="p-8">
                              <p className="text-gray-800 leading-loose text-lg font-medium">{selectedOpponent.scoutingReport}</p>
                          </div>
                      </div>

                      {/* Strengths & Weaknesses (Split Grid) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          {/* Threats */}
                          <div className="bg-white rounded-[2rem] border border-gray-200 shadow-sm overflow-hidden">
                              <div className="px-6 py-4 bg-red-50 border-b border-red-100">
                                  <h3 className="text-red-800 font-bold flex items-center gap-2">
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                      THREAT PROFILE (AVOID)
                                  </h3>
                              </div>
                              <div className="p-6">
                                  <ul className="space-y-4">
                                      {selectedOpponent.keyStrengths.map((s, i) => (
                                          <li key={i} className="flex gap-3">
                                              <span className="text-red-500 font-bold mt-0.5">•</span>
                                              <span className="text-gray-700 leading-relaxed font-medium">{s}</span>
                                          </li>
                                      ))}
                                      {selectedOpponent.keyStrengths.length === 0 && <li className="text-gray-400 italic">No threats identified yet.</li>}
                                  </ul>
                              </div>
                          </div>

                          {/* Weaknesses */}
                          <div className="bg-white rounded-[2rem] border border-gray-200 shadow-sm overflow-hidden">
                              <div className="px-6 py-4 bg-green-50 border-b border-green-100">
                                  <h3 className="text-green-800 font-bold flex items-center gap-2">
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                      EXPLOITATION PLAN (ATTACK)
                                  </h3>
                              </div>
                              <div className="p-6">
                                  <ul className="space-y-4">
                                      {selectedOpponent.exploitableWeaknesses.map((w, i) => (
                                          <li key={i} className="flex gap-3">
                                              <span className="text-green-500 font-bold mt-0.5">✓</span>
                                              <span className="text-gray-700 leading-relaxed font-medium">{w}</span>
                                          </li>
                                      ))}
                                      {selectedOpponent.exploitableWeaknesses.length === 0 && <li className="text-gray-400 italic">No weaknesses identified yet.</li>}
                                  </ul>
                              </div>
                          </div>
                      </div>

                      {/* Match Logs */}
                      <div className="pt-8 border-t border-gray-200">
                          <h3 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-6">Intelligence Log</h3>
                          <div className="space-y-4">
                              {selectedOpponent.history.length === 0 ? (
                                   <div className="p-8 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-300 text-gray-400">
                                       No matches analyzed. Upload footage to generate intelligence.
                                   </div>
                              ) : (
                                  selectedOpponent.history.slice().reverse().map((analysis) => (
                                      <div key={analysis.id} className="bg-white border border-gray-200 rounded-2xl p-6 hover:border-red-300 transition-colors group">
                                          <div className="flex justify-between items-start mb-3">
                                              <div className="flex items-center gap-3">
                                                  <div className="bg-red-100 text-red-600 p-2 rounded-lg">
                                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                                                  </div>
                                                  <span className="font-bold text-gray-900">Video Analysis</span>
                                              </div>
                                              <span className="text-xs font-mono text-gray-400">{new Date(analysis.timestamp).toLocaleDateString()}</span>
                                          </div>
                                          <p className="text-gray-600 mb-4 pl-12">"{analysis.summary}"</p>
                                          <div className="pl-12">
                                              <div className="flex flex-wrap gap-2">
                                                  {analysis.coachingTips.slice(0, 3).map((tip, i) => (
                                                      <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded border border-gray-200">{tip}</span>
                                                  ))}
                                              </div>
                                          </div>
                                      </div>
                                  ))
                              )}
                          </div>
                      </div>
                  </div>
                </div>
                
                {/* Scouting Chat Bubble */}
                <ChatCoach 
                    analysisContext={null}
                    opponentContext={selectedOpponent}
                    savedHistory={selectedOpponent?.chatHistory || []}
                    onSave={handleChatSave}
                />
            </div>
          ) : (
             <div className="flex flex-col items-center justify-center h-full text-center text-gray-400">
                <p>Select an opponent to view scouting report.</p>
             </div>
          )}
      </div>
    </div>
  );
};