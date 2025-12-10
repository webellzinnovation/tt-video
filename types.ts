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
  technicalBreakdown?: string; // Detailed biomechanical analysis
  strengths: string[];
  weaknesses: string[];
  coachingTips: string[];
  playerStyle: string;
  suggestedName: string;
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

export enum AppState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  ANALYZED = 'ANALYZED',
  ERROR = 'ERROR'
}

export enum ViewMode {
  ANALYSIS = 'ANALYSIS',
  PLAYERS = 'PLAYERS'
}