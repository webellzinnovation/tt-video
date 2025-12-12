import React from 'react';
import { Button } from './Button';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  // Safe check for process.env availability
  let hasApiKey = false;
  try {
     if (typeof process !== 'undefined' && process.env && process.env.API_KEY && process.env.API_KEY !== 'MISSING_API_KEY_PLACEHOLDER') {
         hasApiKey = true;
     }
  } catch(e) {}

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
          <div className={`p-4 rounded-xl border flex items-center justify-between ${hasApiKey ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
             <div className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${hasApiKey ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}></div>
                <span className="font-medium">API Key Status</span>
             </div>
             <span className="text-xs font-bold uppercase tracking-wider">{hasApiKey ? 'Connected' : 'Missing'}</span>
          </div>

          <div className="text-xs text-gray-500 leading-relaxed">
             This application uses the Gemini API. The API Key is loaded from the environment variables (<code>process.env.API_KEY</code>). 
             <br/><br/>
             If the status is <strong>Missing</strong>, please ensure your Vercel/Deployment configuration includes the <code>API_KEY</code> environment variable.
          </div>
        </div>

        <div className="mt-8 flex justify-end gap-3 pt-6 border-t border-gray-100">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
};