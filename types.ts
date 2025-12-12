export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface AnalysisData {
  id: string;
  timestamp: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  coachingTips: string[];
  playerStyle: string;
  suggestedName: string;
  // New Detailed Technical Fields
  forehandTechnique: string;
  backhandTechnique: string;
  footwork: string;
  serviceReturn: string;
  matchTactics: string;
  stancePosturing: string;
}

export interface Player {
  id: string;
  name: string;
  style: string;
  detailedStyleDescription: string; // Nuanced description of the style
  overview: string; // Long-term AI summary of the player
  strengths: string[]; // Aggregated strengths
  weaknesses: string[]; // Aggregated weaknesses
  history: AnalysisData[]; // List of all past analyses
  lastUpdated: number;
}

export interface Opponent {
  id: string;
  name: string;
  style: string;
  detailedStyleDescription: string;
  scoutingReport: string; // "How to beat this player"
  keyStrengths: string[]; // Things to watch out for
  exploitableWeaknesses: string[]; // Things to attack
  history: AnalysisData[]; // Matches analyzed against them
  lastUpdated: number;
}

export enum AppState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  ANALYZED = 'ANALYZED',
  ERROR = 'ERROR'
}

export enum ViewMode {
  ANALYSIS = 'ANALYSIS',
  PLAYERS = 'PLAYERS',
  OPPONENTS = 'OPPONENTS'
}