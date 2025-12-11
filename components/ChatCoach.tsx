import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, AnalysisData } from '../types';
import { createChatSession } from '../services/geminiService';
import { Button } from './Button';
import { Chat } from '@google/genai';

interface ChatCoachProps {
  analysisContext: AnalysisData | null;
}

// --- Markdown Rendering Helpers ---

const formatInlineStyles = (text: string): React.ReactNode[] => {
  // Split by bold (**...**)
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      // Bold text: Darker gray/black for emphasis in light mode
      return <strong key={index} className="font-bold text-gray-900">{part.slice(2, -2)}</strong>;
    }
    // Simple italic (*...*)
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

// --- Component ---

export const ChatCoach: React.FC<ChatCoachProps> = ({ analysisContext }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: "Hi! I'm your SmashAI Coach. Upload a video for a detailed breakdown, or ask me anything about table tennis strategy, equipment, or technique right now!",
      timestamp: Date.now()
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatSessionRef = useRef<Chat | null>(null);
  const hasInitializedContext = useRef(false);

  useEffect(() => {
    chatSessionRef.current = createChatSession();
  }, []);

  useEffect(() => {
    if (analysisContext && chatSessionRef.current && !hasInitializedContext.current) {
      const contextMessage = `I have just analyzed a video. Here is the summary: ${JSON.stringify(analysisContext)}. 
      Please use this context for our conversation if I ask about the video.`;
      
      chatSessionRef.current.sendMessage({ message: contextMessage }).then(() => {
         setMessages(prev => [...prev, {
             id: Date.now().toString(),
             role: 'model',
             text: "I've analyzed your video! What specifically would you like to work on based on what I saw?",
             timestamp: Date.now()
         }]);
      });
      hasInitializedContext.current = true;
    }
  }, [analysisContext]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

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
    } catch (error) {
      console.error("Chat error", error);
      setMessages(prev => [...prev, {
        id: Date.now().toString() + 'err',
        role: 'model',
        text: "Sorry, I dropped the ball on that one. Network error.",
        timestamp: Date.now()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden">
      <div className="p-4 bg-white border-b border-gray-100 flex items-center gap-3">
        <div className="p-2 bg-gray-900 rounded-full text-white">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" clipRule="evenodd" />
            </svg>
        </div>
        <div>
          <h3 className="text-gray-900 font-bold">Coach AI</h3>
          <p className="text-xs text-gray-500">Gemini Powered</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] px-5 py-3 rounded-2xl leading-relaxed shadow-sm ${
                msg.role === 'user'
                  ? 'bg-gray-900 text-white rounded-br-sm'
                  : 'bg-gray-100 text-gray-800 rounded-bl-sm'
              }`}
            >
              <FormattedMessage text={msg.text} role={msg.role} />
            </div>
          </div>
        ))}
        {isLoading && (
            <div className="flex justify-start">
                 <div className="bg-gray-100 px-5 py-4 rounded-2xl rounded-bl-none flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></span>
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce delay-75"></span>
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce delay-150"></span>
                 </div>
            </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="p-4 bg-white border-t border-gray-100">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 placeholder-gray-400 rounded-xl focus:ring-2 focus:ring-gray-900 focus:border-transparent p-3 outline-none transition-all"
          />
          <Button type="submit" disabled={!input.trim() || isLoading} className="rounded-xl px-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
            </svg>
          </Button>
        </div>
      </form>
    </div>
  );
};