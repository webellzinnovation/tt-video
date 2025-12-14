import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, AnalysisData, Player, Opponent } from '../types';
import { createChatSession } from '../services/geminiService';
import { Button } from './Button';
import { Chat } from '@google/genai';

interface ChatCoachProps {
  analysisContext: AnalysisData | null;
  playerContext?: Player | null;
  opponentContext?: Opponent | null;
  savedHistory?: ChatMessage[]; // Made optional for safety
  onSave?: (messages: ChatMessage[]) => void; // Made optional for safety
  onError?: (message: string) => void;
}

// --- Markdown Rendering Helpers ---

const formatInlineStyles = (text: string): React.ReactNode[] => {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index} className="font-bold text-gray-900">{part.slice(2, -2)}</strong>;
    }
    const subParts = part.split(/(\*.*?\*)/g);
     if (subParts.length > 1) {
         return (
             <span key={index}>
                 {subParts.map((sub, j) => {
                     if (sub.startsWith('*') && sub.endsWith('*') && sub.length > 2 && !sub.includes(' ')) {
                         return <em key={j} className="italic text-gray-600">{sub.slice(1, -1)}</em>;
                     }
                     return sub;
                 })}
             </span>
         );
     }
    return part;
  });
};

const FormattedMessage: React.FC<{ text: string; role: 'user' | 'model' }> = ({ text, role }) => {
  let cleanText = text.replace(/([^\n])\s+(\d+\.\s\*\*)/g, '$1\n\n$2');
  cleanText = cleanText.replace(/([^\n])\s+(\*\s)/g, '$1\n\n$2');

  const lines = cleanText.split('\n');
  const elements: React.ReactNode[] = [];
  
  let currentList: React.ReactNode[] = [];
  let isOrdered = false;

  const flushList = () => {
    if (currentList.length > 0) {
      const Tag = isOrdered ? 'ol' : 'ul';
      elements.push(
        <Tag key={`list-${elements.length}`} className={`mb-3 ml-4 ${isOrdered ? 'list-decimal' : 'list-disc'} space-y-1 ${role === 'user' ? 'text-gray-100' : 'text-gray-700'}`}>
          {currentList}
        </Tag>
      );
      currentList = [];
    }
  };

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (olMatch) {
       if (currentList.length > 0 && !isOrdered) flushList();
       isOrdered = true;
       currentList.push(<li key={i} className="pl-1 leading-relaxed">{formatInlineStyles(olMatch[2])}</li>);
       return;
    }

    const ulMatch = trimmed.match(/^[\*\-]\s+(.*)/);
    if (ulMatch) {
       if (currentList.length > 0 && isOrdered) flushList();
       isOrdered = false;
       currentList.push(<li key={i} className="pl-1 leading-relaxed">{formatInlineStyles(ulMatch[1])}</li>);
       return;
    }

    flushList();
    elements.push(
      <p key={i} className={`mb-3 last:mb-0 leading-relaxed ${role === 'user' ? 'text-gray-50' : 'text-gray-700'}`}>
        {formatInlineStyles(trimmed)}
      </p>
    );
  });

  flushList();

  return <div className="text-sm">{elements}</div>;
};

// --- Floating Bubble Component ---

export const ChatCoach: React.FC<ChatCoachProps> = ({ 
    analysisContext, 
    playerContext, 
    opponentContext, 
    savedHistory = [], 
    onSave,
    onError
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatSessionRef = useRef<Chat | null>(null);
  
  // Track context ID to detect switches
  const contextId = playerContext ? `player-${playerContext.id}` : (opponentContext ? `opponent-${opponentContext.id}` : 'general');
  const lastContextId = useRef<string>(contextId);
  
  // Track data timestamp to detect content updates
  const lastDataTimestamp = useRef<number>(playerContext?.lastUpdated || opponentContext?.lastUpdated || 0);

  // Helper to generate the data-rich context prompt for the system instruction
  const getContextSystemPrompt = () => {
      // Format Equipment string
      const getEquipmentString = (entity: Player | Opponent) => {
          if (!entity.equipment) return "EQUIPMENT: Not specified.";
          const eq = entity.equipment;
          return `
          EQUIPMENT PROFILE:
          - Blade: ${eq.blade || 'Unknown'}
          - Forehand: ${eq.forehand.name || 'Unknown model'} (${eq.forehand.type}, ${eq.forehand.color})
          - Backhand: ${eq.backhand.name || 'Unknown model'} (${eq.backhand.type}, ${eq.backhand.color})
          `;
      };

      if (playerContext) {
          // Serialize last 5 analysis sessions for history
          const historySummary = playerContext.history.slice(-5).map(h => 
              `- ${new Date(h.timestamp).toLocaleDateString()}: ${h.summary}. Focus Tips: ${h.coachingTips.join(', ')}`
          ).join('\n');
          
          return `You are currently coaching a specific player: "${playerContext.name}".
          
          PLAYER PROFILE:
          - Style: ${playerContext.style}
          - Description: ${playerContext.detailedStyleDescription}
          - Coach's Overview: ${playerContext.overview}
          - Strengths: ${playerContext.strengths.join(', ')}
          - Weaknesses: ${playerContext.weaknesses.join(', ')}
          ${getEquipmentString(playerContext)}
          
          RECENT TRAINING HISTORY (Use this to track progress):
          ${historySummary || "No previous training sessions recorded."}
          
          INSTRUCTIONS:
          - Always refer to "${playerContext.name}" by name.
          - Use the history to see if they are improving on past weaknesses.
          - Consider how their equipment (rubbers/blade) influences their technique and shots.
          - If the user asks about "last session", refer to the most recent entry in the history above.`;
      } 
      
      if (opponentContext) {
          const historySummary = opponentContext.history.slice(-5).map(h => 
              `- ${new Date(h.timestamp).toLocaleDateString()}: ${h.summary}. Tactics: ${h.matchTactics}`
          ).join('\n');

          const matrix = opponentContext.scoutingAttributes ? JSON.stringify(opponentContext.scoutingAttributes) : "N/A";

          return `You are acting as a SCOUT analyzing an opponent named: "${opponentContext.name}".
          
          OPPONENT DOSSIER:
          - Style: ${opponentContext.style}
          - Assessment: ${opponentContext.scoutingReport}
          - Threat Profile: ${opponentContext.keyStrengths.join(', ')}
          - Exploitation Plan: ${opponentContext.exploitableWeaknesses.join(', ')}
          ${getEquipmentString(opponentContext)}
          
          TACTICAL MATRIX (Technical Weaknesses):
          ${matrix}
          
          MATCH HISTORY:
          ${historySummary || "No previous matches analyzed."}
          
          INSTRUCTIONS:
          - Be ruthless. Focus on how to beat ${opponentContext.name}.
          - Refer to specific tactical matrix data (e.g. "Attack their weak ${opponentContext.scoutingAttributes?.weakZone || 'zone'}").
          - If they use special equipment (Pips/Anti), suggest tactics specifically for that rubber type.`;
      }

      return "You are in General Coaching Mode. The user has not selected a specific player or opponent profile yet. Answer general table tennis questions.";
  };

  // Initialize/Switch Chat Session based on Context
  useEffect(() => {
    // Determine if we need to completely reset the chat session
    const isSwitching = lastContextId.current !== contextId;
    
    // Check if underlying data has changed
    const currentDataTimestamp = playerContext?.lastUpdated || opponentContext?.lastUpdated || 0;
    const dataChanged = lastDataTimestamp.current !== currentDataTimestamp;
    
    if (isSwitching || !chatSessionRef.current || dataChanged) {
        // Initialize with saved history
        const initialMessages = savedHistory.length > 0 ? savedHistory : [
            {
              id: 'welcome-' + Date.now(),
              role: 'model' as const,
              text: playerContext 
                ? `Hi! I'm Coach AI. I've loaded ${playerContext.name}'s profile and match history. How can I help with their training today?`
                : (opponentContext 
                    ? `Scouting Report loaded for ${opponentContext.name}. What tactical details do you need?`
                    : "Hi! I'm your SmashAI Coach. Ask me about technique, strategy, or specific matches!"),
              timestamp: Date.now()
            }
        ];
        
        setMessages(initialMessages);
        
        const systemPrompt = getContextSystemPrompt();
        chatSessionRef.current = createChatSession(initialMessages, systemPrompt);
        
        lastContextId.current = contextId;
        lastDataTimestamp.current = currentDataTimestamp;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextId, playerContext?.lastUpdated, opponentContext?.lastUpdated]); 

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) scrollToBottom();
  }, [messages, isOpen]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || !chatSessionRef.current || isLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: Date.now()
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    if (onSave) onSave(newMessages); // Persist immediately
    
    setInput('');
    setIsLoading(true);

    try {
      // If there is a specific analysis context selected, we prepend it to the message invisibly
      let messageToSend = userMsg.text;
      if (analysisContext) {
          messageToSend = `[CONTEXT: User is looking at a specific analysis from ${new Date(analysisContext.timestamp).toLocaleDateString()}. 
          Summary: ${analysisContext.summary}. 
          Technical Details: ${analysisContext.forehandTechnique} | ${analysisContext.backhandTechnique}. 
          Tactics: ${analysisContext.matchTactics}] \n\n User Question: ${userMsg.text}`;
      }

      // Retry Logic for Chat
      const sendWithRetry = async (text: string, retries = 3, delay = 1000): Promise<any> => {
        try {
            return await chatSessionRef.current!.sendMessage({ message: text });
        } catch (err: any) {
            if (retries > 0 && (err.status === 429 || err.message?.includes('429') || err.status === 503)) {
                console.warn(`Rate limit hit. Retrying in ${delay}ms...`);
                await new Promise(res => setTimeout(res, delay));
                return sendWithRetry(text, retries - 1, delay * 2);
            }
            throw err;
        }
      };

      const response = await sendWithRetry(messageToSend);
      const text = response.text || "I'm having trouble connecting to the server. Try again?";
      
      const botMsg: ChatMessage = {
        id: Date.now().toString() + 'bot',
        role: 'model',
        text: text,
        timestamp: Date.now()
      };
      
      const updatedMessages = [...newMessages, botMsg];
      setMessages(updatedMessages);
      if (onSave) onSave(updatedMessages);

    } catch (error: any) {
      console.error("Chat error", error);
      let errorMessage = "Sorry, I dropped the ball on that one. Network error.";
      
      if (error.status === 429 || error.message?.includes('429')) {
          errorMessage = "I'm analyzing too much data at once! (Rate Limit Exceeded). Please wait 30 seconds and try again.";
          if (onError) onError("Chat Rate Limit Exceeded. Please wait.");
      } else if (error.message?.includes('API key')) {
          errorMessage = "Connection failed. Please check if your API Key is missing in Settings.";
          if (onError) onError("API Key Missing or Invalid.");
      } else {
          if (onError) onError("Chat Error: " + error.message);
      }

      const errorMsg: ChatMessage = {
        id: Date.now().toString() + 'err',
        role: 'model',
        text: errorMessage,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-[60] flex flex-col items-end gap-4 pointer-events-none">
      
      {/* Chat Window */}
      <div 
        className={`pointer-events-auto w-[90vw] md:w-[380px] bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden transition-all duration-300 origin-bottom-right transform ${isOpen ? 'scale-100 opacity-100 translate-y-0' : 'scale-95 opacity-0 translate-y-4 pointer-events-none'}`}
        style={{ height: 'min(600px, 75vh)', display: isOpen ? 'flex' : 'none' }} 
      >
        <div className="flex flex-col h-full w-full">
            {/* Header */}
            <div className={`p-4 flex items-center justify-between shrink-0 ${opponentContext ? 'bg-red-900' : 'bg-gray-900'}`}>
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" clipRule="evenodd" />
                        </svg>
                    </div>
                    <div>
                        <h3 className="text-white font-bold text-sm">{opponentContext ? 'Scout AI' : 'Coach AI'}</h3>
                        <p className="text-xs text-gray-400 truncate max-w-[200px]">
                            {playerContext ? playerContext.name : (opponentContext ? opponentContext.name : 'General Assistant')}
                        </p>
                    </div>
                </div>
                <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white transition-colors p-1">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
                {messages.map((msg) => (
                <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                    <div
                    className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm ${
                        msg.role === 'user'
                        ? 'bg-gray-900 text-white rounded-br-sm'
                        : 'bg-white text-gray-800 rounded-bl-sm border border-gray-100'
                    }`}
                    >
                    <FormattedMessage text={msg.text} role={msg.role} />
                    </div>
                </div>
                ))}
                {isLoading && (
                    <div className="flex justify-start">
                        <div className="bg-white border border-gray-100 px-4 py-3 rounded-2xl rounded-bl-none flex items-center gap-1.5 shadow-sm">
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></span>
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce delay-75"></span>
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce delay-150"></span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <form onSubmit={handleSend} className="p-3 bg-white border-t border-gray-100 shrink-0">
                <div className="flex gap-2">
                <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={analysisContext ? "Ask about this analysis..." : "Ask a question..."}
                    className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 placeholder-gray-400 rounded-xl focus:ring-2 focus:ring-gray-900 focus:border-transparent px-4 py-2.5 text-sm outline-none transition-all"
                />
                <Button type="submit" disabled={!input.trim() || isLoading} className="rounded-xl px-3 bg-gray-900 hover:bg-black text-white shadow-none">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                    </svg>
                </Button>
                </div>
            </form>
        </div>
      </div>

      {/* Bubble Trigger */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className={`pointer-events-auto w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 ${isOpen ? 'bg-gray-700 rotate-90' : 'bg-gray-900 hover:bg-black rotate-0'}`}
      >
        {isOpen ? (
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        ) : (
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
        )}
      </button>
    </div>
  );
};