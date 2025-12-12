import React, { useState, useEffect } from 'react';
import { Button } from './Button';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [inputKey, setInputKey] = useState('');
  
  // Safe check for process.env availability
  let hasEnvKey = false;
  try {
     if (typeof process !== 'undefined' && process.env && process.env.API_KEY && process.env.API_KEY !== 'MISSING_API_KEY_PLACEHOLDER') {
         hasEnvKey = true;
     }
  } catch(e) {}

  // Check local storage for custom key
  const [hasCustomKey, setHasCustomKey] = useState(false);

  useEffect(() => {
    const local = localStorage.getItem('custom_gemini_api_key');
    if (local) {
        setHasCustomKey(true);
        setInputKey(local);
    }
  }, [isOpen]);

  const handleSave = () => {
      if (inputKey.trim()) {
          localStorage.setItem('custom_gemini_api_key', inputKey.trim());
          setHasCustomKey(true);
          // Reload to apply the new key to the singleton service instance
          window.location.reload(); 
      } else {
          localStorage.removeItem('custom_gemini_api_key');
          setHasCustomKey(false);
          window.location.reload();
      }
      onClose();
  };

  if (!isOpen) return null;

  const isConnected = hasEnvKey || hasCustomKey;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-[2rem] p-8 w-full max-w-md shadow-2xl relative animate-fade-in-up border border-gray-100">
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 text-gray-400 hover:text-gray-900 transition-colors"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
        
        <h2 className="text-2xl font-bold text-gray-900 mb-2 flex items-center gap-2">
          Settings
        </h2>
        <p className="text-gray-500 mb-8">Application configuration.</p>

        <div className="space-y-6">
          <div className={`p-4 rounded-xl border flex items-center justify-between ${isConnected ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
             <div className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}></div>
                <span className="font-medium">API Key Status</span>
             </div>
             <span className="text-xs font-bold uppercase tracking-wider">{isConnected ? 'Connected' : 'Missing'}</span>
          </div>

          <div className="space-y-2">
              <label className="text-sm font-bold text-gray-900">Manual API Key</label>
              <p className="text-xs text-gray-500">
                  If the application is not configured via environment variables, you can enter your Gemini API Key here.
                  It will be stored locally in your browser.
              </p>
              <input 
                  type="password" 
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:ring-2 focus:ring-gray-900 outline-none text-sm font-mono"
              />
          </div>
        </div>

        <div className="mt-8 flex justify-end gap-3 pt-6 border-t border-gray-100">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave}>Save & Reload</Button>
        </div>
      </div>
    </div>
  );
};