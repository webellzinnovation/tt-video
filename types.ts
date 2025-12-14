export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export type RubberType = 'Inverted' | 'Short Pips' | 'Medium Pips' | 'Long Pips' | 'Anti-Spin' | 'Unknown';
export type RubberColor = 'Red' | 'Black' | 'Pink' | 'Violet' | 'Green' | 'Blue' | 'Unknown';

export interface Equipment {
  blade: string;
  forehand: {
    name?: string; // Optional specific model name (e.g. "Tenergy 05")
    color: RubberColor;
    type: RubberType;
  };
  backhand: {
    name?: string; // Optional specific model name
    color: RubberColor;
    type: RubberType;
  };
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
  // Scouting Grid
  scoutingAttributes?: {
    forehand: string;
    backhand: string;
    serve: string;
    receive: string;
    footwork: string;
    strongZone: string;
    weakZone: string;
  };
}

export interface Player {
  id: string;
  name: string;
  style: string;
  detailedStyleDescription: string; // Nuanced description of the style
  overview: string; // Long-term AI summary of the player
  strengths: string[]; // Aggregated strengths
  weaknesses: string[]; // Aggregated weaknesses
  equipment?: Equipment; // Equipment profile
  chatHistory: ChatMessage[]; // Saved chat history for this player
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
  equipment?: Equipment; // Equipment profile
  // Persistent Scouting Grid
  scoutingAttributes?: {
    forehand: string;
    backhand: string;
    serve: string;
    receive: string;
    footwork: string;
    strongZone: string;
    weakZone: string;
  };
  chatHistory: ChatMessage[]; // Saved chat history for this opponent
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

export type DetailLevel = 'basic' | 'detailed' | 'expert';