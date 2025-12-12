import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, AnalysisData, Player } from '../types';
import { createChatSession } from '../services/geminiService';
import { Button } from './Button';
import { Chat } from '@google/genai';

interface ChatCoachProps {
  analysisContext: AnalysisData | null;
  playerContext?: Player | null;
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

export const ChatCoach: React.FC<ChatCoachProps> = ({ analysisContext, playerContext }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: "Hi! I'm your SmashAI Coach. Ask me about technique, strategy, or specific matches!",
      timestamp: Date.now()
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatSessionRef = useRef<Chat | null>(null);
  const isFirstLoad = useRef(true);
  const lastContextId = useRef<string | null>(null);

  // Initialize Chat
  useEffect(() => {
    if (!chatSessionRef.current) {
        chatSessionRef.current = createChatSession();
    }
  }, []);

  // Context Switching Logic
  useEffect(() => {
    const updateContext = async () => {
        if (!chatSessionRef.current) return;

        // Determine current context ID
        const currentId = analysisContext ? analysisContext.id : (playerContext ? playerContext.id : 'none');
        
        // If context changed
        if (lastContextId.current !== currentId) {
            let contextMessage = '';
            let uiNotification = '';
            
            if (analysisContext) {
                 contextMessage = `System: User is now focusing on a specific match analysis. 
                 Data: ${JSON.stringify(analysisContext)}. 
                 Answer questions specifically about this match's technique and tactics.`;
                 uiNotification = `I'm analyzing the match from ${new Date(analysisContext.timestamp).toLocaleDateString()}. What should we focus on?`;
            } else if (playerContext) {
                 const { history, ...profile } = playerContext;
                 contextMessage = `System: User is viewing player profile: ${playerContext.name}. 
                 Profile Data: ${JSON.stringify(profile)}. 
                 Match History Count: ${history.length}. 
                 Answer questions about this player's overall style, strengths, and development.`;
                 uiNotification = `I'm ready to discuss ${playerContext.name}'s progress. Ask me anything!`;
            }

            if (contextMessage) {
                try {
                    await chatSessionRef.current.sendMessage({ message: contextMessage });
                    lastContextId.current = currentId;
                    
                    if (!isFirstLoad.current) {
                         setMessages(prev => [...prev, {
                             id: Date.now().toString(),
                             role: 'model',
                             text: uiNotification,
                             timestamp: Date.now()
                         }]);
                         // Auto-open if specific analysis is loaded
                         if (analysisContext) setIsOpen(true);
                    }
                } catch (e) {
                    console.error("Failed to update chat context", e);
                }
            }
        }
        isFirstLoad.current = false;
    };
    
    updateContext();
  }, [analysisContext, playerContext]);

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

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await chatSessionRef.current.sendMessage({ message: userMsg.text });
      const text = response.text || "I'm having trouble connecting to the server. Try again?";
      
      setMessages(prev => [...prev, {
        id: Date.now().toString() + 'bot',
        role: 'model',
        text: text,
        timestamp: Date.now()
      }]);
    } catch (error: any) {
      console.error("Chat error", error);
      let errorMessage = "Sorry, I dropped the ball on that one. Network error.";
      if (error.message?.includes('API key') || error.message?.includes('400') || error.toString().includes('API key')) {
          errorMessage = "Connection failed. Please check if your API Key is missing in Settings.";
      }

      setMessages(prev => [...prev, {
        id: Date.now().toString() + 'err',
        role: 'model',
        text: errorMessage,
        timestamp: Date.now()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-4 pointer-events-none">
      
      {/* Chat Window */}
      <div 
        className={`pointer-events-auto w-[90vw] md:w-[380px] bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden transition-all duration-300 origin-bottom-right transform ${isOpen ? 'scale-100 opacity-100 translate-y-0' : 'scale-95 opacity-0 translate-y-4 pointer-events-none'}`}
        style={{ height: 'min(600px, 75vh)', display: isOpen ? 'flex' : 'none' }} // Use display none to prevent interactivity when closed, keeping dom for state
      >
        <div className="flex flex-col h-full w-full">
            {/* Header */}
            <div className="p-4 bg-gray-900 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" clipRule="evenodd" />
                        </svg>
                    </div>
                    <div>
                        <h3 className="text-white font-bold text-sm">Coach AI</h3>
                        <p className="text-xs text-gray-400 truncate max-w-[200px]">
                            {analysisContext ? 'Analyzing Match' : (playerContext ? `Chatting about ${playerContext.name}` : 'General Coach')}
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
                    placeholder="Ask a question..."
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