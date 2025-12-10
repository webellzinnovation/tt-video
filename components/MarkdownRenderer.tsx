import React from 'react';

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

export const MarkdownRenderer: React.FC<{ text: string, className?: string }> = ({ text, className = "" }) => {
  if (!text) return null;

  // Pre-process: Ensure numbered lists starting inline get a newline (e.g. "Text. 1. **")
  let cleanText = text.replace(/([^\n])\s+(\d+\.\s\*\*)/g, '$1\n\n$2');
  // Pre-process: Ensure bullet points starting inline get a newline
  cleanText = cleanText.replace(/([^\n])\s+(\*\s)/g, '$1\n\n$2');

  // Handle double newlines as distinct paragraphs
  const lines = cleanText.split('\n');
  const elements: React.ReactNode[] = [];
  
  let currentList: React.ReactNode[] = [];
  let isOrdered = false;

  const flushList = () => {
    if (currentList.length > 0) {
      const Tag = isOrdered ? 'ol' : 'ul';
      elements.push(
        <Tag key={`list-${elements.length}`} className={`mb-3 ml-4 ${isOrdered ? 'list-decimal' : 'list-disc'} space-y-1 text-slate-300`}>
          {currentList}
        </Tag>
      );
      currentList = [];
    }
  };

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
        flushList();
        return; // Skip empty lines but flush list
    }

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
    elements.push(<p key={i} className="mb-3 last:mb-0 leading-relaxed text-slate-200">{formatInlineStyles(trimmed)}</p>);
  });

  flushList();

  return <div className={`text-sm ${className}`}>{elements}</div>;
};