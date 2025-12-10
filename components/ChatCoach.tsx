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
      return <strong key={index} className="font-bold text-lime-400">{part.slice(2, -2)}</strong>;
    }
    // Simple italic (*...*)
    const subParts = part.split(/(\*.*?\*)/g);
     if (subParts.length > 1) {
         return (
             <span key={index}>
                 {subParts.map((sub, j) => {
                     // Ensure it's not just a bullet point marker
                     if (sub.startsWith('*') && sub.endsWith('*') && sub.length > 2 && !sub.includes(' ')) {
                         return <em key={j} className="italic text-slate-300">{sub.slice(1, -1)}</em>;
                     }
                     return sub;
                 })}
             </span>
         );
     }
    return part;
  });
};

const FormattedMessage: React.FC<{ text: string }> = ({ text }) => {
  // Pre-process: Ensure numbered lists starting inline get a newline (e.g. "Text. 1. **")
  let cleanText = text.replace(/([^\n])\s+(\d+\.\s\*\*)/g, '$1\n\n$2');
  // Pre-process: Ensure bullet points starting inline get a newline
  cleanText = cleanText.replace(/([^\n])\s+(\*\s)/g, '$1\n\n$2');

  const lines = cleanText.split('\n');
  const elements: React.ReactNode[] = [];
  
  let currentList: React.ReactNode[] = [];
  let isOrdered = false;

  const flushList = () => {
    if (currentList.length > 0) {
      const Tag = isOrdered ? 'ol' : 'ul';
      elements.push(
        <Tag key={`list-${elements.length}`} className={`mb-3 ml-4 ${isOrdered ? 'list-decimal' : 'list-disc'} space-y-1 text-slate-200`}>
          {currentList}
        </Tag>
      );
      currentList = [];
    }
  };

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Check for Ordered List (1. item)
    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (olMatch) {
       if (currentList.length > 0 && !isOrdered) flushList();
       isOrdered = true;
       currentList.push(<li key={i} className="pl-1 leading-relaxed">{formatInlineStyles(olMatch[2])}</li>);
       return;
    }

    // Check for Unordered List (* item or - item)
    const ulMatch = trimmed.match(/^[\*\-]\s+(.*)/);
    if (ulMatch) {
       if (currentList.length > 0 && isOrdered) flushList();
       isOrdered = false;
       currentList.push(<li key={i} className="pl-1 leading-relaxed">{formatInlineStyles(ulMatch[1])}</li>);
       return;
    }

    // Regular Paragraph
    flushList();
    elements.push(<p key={i} className="mb-3 last:mb-0 leading-relaxed text-slate-100">{formatInlineStyles(trimmed)}</p>);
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

  // Initialize chat session
  useEffect(() => {
    chatSessionRef.current = createChatSession();
  }, []);

  // Feed analysis context to the chat when it becomes available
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
    <div className="flex flex-col h-full bg-slate-800 rounded-xl border border-slate-700 shadow-xl overflow-hidden">
      <div className="p-4 bg-slate-900 border-b border-slate-700 flex items-center gap-2">
        <div className="p-2 bg-lime-500 rounded-full">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-slate-900" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" clipRule="evenodd" />
            </svg>
        </div>
        <div>
          <h3 className="text-lime-400 font-bold">Coach AI</h3>
          <p className="text-xs text-slate-400">Powered by Gemini</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] px-4 py-3 rounded-2xl leading-relaxed shadow-md ${
                msg.role === 'user'
                  ? 'bg-lime-600 text-white rounded-br-none'
                  : 'bg-slate-700 text-slate-100 rounded-bl-none'
              }`}
            >
              <FormattedMessage text={msg.text} />
            </div>
          </div>
        ))}
        {isLoading && (
            <div className="flex justify-start">
                 <div className="bg-slate-700 px-4 py-3 rounded-2xl rounded-bl-none flex items-center gap-1">
                    <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></span>
                    <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-75"></span>
                    <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-150"></span>
                 </div>
            </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="p-4 bg-slate-900 border-t border-slate-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your technique..."
            className="flex-1 bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-500 rounded-lg focus:ring-lime-500 focus:border-lime-500 p-2.5"
          />
          <Button type="submit" disabled={!input.trim() || isLoading}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
            </svg>
          </Button>
        </div>
      </form>
    </div>
  );
};