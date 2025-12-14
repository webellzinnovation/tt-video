import { GoogleGenAI, Type, Content } from "@google/genai";
import { AnalysisData, Player, Opponent, ChatMessage, DetailLevel } from "../types";

// Initialize client strictly with environment variable as per guidelines.
// CRITICAL FIX: Use a placeholder string if process.env.API_KEY is undefined.
// Passing 'undefined' to the GoogleGenAI constructor throws an error immediately, causing the app to crash (White Screen) on Vercel if env vars are missing.
const getApiKey = () => {
  // 1. Check Environment Variable first (Preferred)
  try {
    if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
      return process.env.API_KEY;
    }
  } catch (e) {
    // Ignore error if process is not defined
  }

  // 2. Check Local Storage (Fallback for users who enter key in Settings)
  try {
    const localKey = localStorage.getItem('custom_gemini_api_key');
    if (localKey) return localKey;
  } catch (e) {}

  return 'MISSING_API_KEY_PLACEHOLDER'; 
};

const apiKey = getApiKey();
const ai = new GoogleGenAI({ apiKey: apiKey });

// Helper to check if key is valid before making calls
const validateApiKey = () => {
  if (!apiKey || apiKey === 'MISSING_API_KEY_PLACEHOLDER') {
    throw new Error("API Key is missing. Please check your application settings.");
  }
};

// System instruction for the coach persona
const COACH_SYSTEM_INSTRUCTION = `You are SmashAI, a world-class expert table tennis coach with deep knowledge of biomechanics and professional technique (Chinese and European styles). 
Your analysis must be rigorous, specific, and technical. Do not give generic advice.
Focus on:
1. Biomechanics: Kinetic chain, weight transfer, joint angles (wrist, elbow, shoulder), and contact points.
2. Footwork: Split-step timing, center of gravity, recovery paths, and micro-adjustments.
3. Tactics: Placement intentions, spin variation, and opening strategies.

FORMATTING RULES:
- Use clear Markdown formatting.
- Use **bold** for key concepts.
- Provide actionable corrections.`;

// System instruction for the SCOUT persona
const SCOUT_SYSTEM_INSTRUCTION = `You are a Tactical Scout for a professional table tennis team. Your job is to dismantle the opponent's game.
DO NOT act like a coach trying to improve them. You are finding cracks in their armor.
Your analysis must be RUTHLESS, PRECISE, and STRATEGIC.

Focus on:
1. **Critical Failure Points**: Where does their technique break down under pressure?
2. **Predictable Habits**: Where do they instinctively return the ball? What serve do they use on game point?
3. **Exploitation Strategies**: Exactly what shot sequence will win the point against them?

Output Style:
- Use bullet points for rapid readability.
- Be direct: "Weakness: Slow pivot" instead of "They seem to have a slow pivot".
- Focus on "If X, then Y" scenarios.`;

// Helper for exponential backoff
async function retryOperation<T>(operation: () => Promise<T>, retries = 3, initialDelay = 2000): Promise<T> {
  let lastError: any;
  
  for (let i = 0; i < retries; i++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      // Check for 429 (Too Many Requests) or 503 (Service Unavailable)
      if (error.status === 429 || error.code === 429 || error.message?.includes('429') || error.status === 503) {
        const delay = initialDelay * Math.pow(2, i);
        console.warn(`API Rate Limit/Error (Attempt ${i + 1}/${retries}). Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error; // Throw other errors immediately
    }
  }
  throw lastError;
}

export const analyzeVideoFrames = async (base64Frames: string[], playerDescription?: string, detailLevel: DetailLevel = 'detailed'): Promise<AnalysisData> => {
  validateApiKey(); // Ensure we don't waste a call if key is missing
  return retryOperation(async () => {
    try {
      const model = "gemini-2.5-flash"; // Optimized for free tier and video analysis
      
      let levelInstruction = "";
      switch (detailLevel) {
        case 'basic':
            levelInstruction = "Provide a simplified, high-level summary suitable for a beginner. Focus only on the 2-3 most critical issues to fix. Avoid complex biomechanical jargon. Keep the analysis concise.";
            break;
        case 'expert':
            levelInstruction = "Provide an ELITE-LEVEL technical analysis suitable for a professional coach or national team player. Focus on subtle biomechanics (kinetic chain, micro-adjustments), advanced footwork patterns, and complex tactical implications. Be extremely rigorous and technical.";
            break;
        case 'detailed':
        default:
            levelInstruction = "Analyze with technical depth suitable for a competitive club player. Cover mechanics, footwork, and tactics comprehensively.";
            break;
      }

      const promptText = `Analyze this table tennis sequence. Level: ${detailLevel.toUpperCase()}.
      ${levelInstruction}
      
      ${playerDescription ? `IMPORTANT: Focus strictly on the player matching this description: "${playerDescription}".` : 'Identify the primary player (closest or most visible).'}
      Suggest a nickname for the player based on their visual appearance or style.
      
      Provide detailed breakdowns for:
      - Forehand Technique (loop/drive mechanics, arm slot, rotation)
      - Backhand Technique (punch/block/loop mechanics, wrist usage)
      - Footwork (split step, movement patterns, balance)
      - Service & Return (spin quality, readiness)
      - Match Tactics (shot placement, decision making)
      - Stance & Posture (ready position, center of gravity)

      Return the response in JSON format.`;

      // Prepare the parts: A prompt followed by the image frames
      const parts: any[] = [
        { text: promptText }
      ];

      // Add images
      base64Frames.forEach(frame => {
        // frame is data:image/jpeg;base64,.....
        const base64Data = frame.split(',')[1];
        parts.push({
          inlineData: {
            mimeType: 'image/jpeg',
            data: base64Data
          }
        });
      });

      const response = await ai.models.generateContent({
        model: model,
        contents: { parts },
        config: {
          systemInstruction: COACH_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              playerStyle: { type: Type.STRING },
              suggestedName: { type: Type.STRING, description: "A nickname based on visual appearance or playing style" },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
              coachingTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              forehandTechnique: { type: Type.STRING, description: "Detailed biomechanical analysis of forehand strokes" },
              backhandTechnique: { type: Type.STRING, description: "Detailed biomechanical analysis of backhand strokes" },
              footwork: { type: Type.STRING, description: "Analysis of movement, split-step, and balance" },
              serviceReturn: { type: Type.STRING, description: "Analysis of service motion and return readiness" },
              matchTactics: { type: Type.STRING, description: "Analysis of placement, shot selection, and strategy" },
              stancePosturing: { type: Type.STRING, description: "Analysis of ready position and body posture" }
            },
            required: [
                "summary", "playerStyle", "strengths", "weaknesses", "coachingTips", "suggestedName",
                "forehandTechnique", "backhandTechnique", "footwork", "serviceReturn", "matchTactics", "stancePosturing"
            ]
          }
        }
      });

      if (response.text) {
        const result = JSON.parse(response.text);
        // Add local metadata
        return {
            ...result,
            id: crypto.randomUUID(),
            timestamp: Date.now()
        } as AnalysisData;
      }
      throw new Error("No text response from model");

    } catch (error) {
      console.error("Analysis failed:", error);
      throw error;
    }
  });
};

export const analyzeOpponentFrames = async (base64Frames: string[], opponentDescription?: string, detailLevel: DetailLevel = 'detailed'): Promise<AnalysisData> => {
    validateApiKey();
    return retryOperation(async () => {
      const model = "gemini-2.5-flash";
      
      let levelInstruction = "";
      switch (detailLevel) {
        case 'basic':
            levelInstruction = "Provide a simple overview of the opponent. Identify their main style and one clear weakness to target. Keep the analysis simple and easy to remember.";
            break;
        case 'expert':
            levelInstruction = "Provide a PRO-LEVEL scouting report. Look for subtle tells in their service motion, specific return patterns under pressure, and complex tactical sequences to exploit them. Assume high-level play.";
            break;
        case 'detailed':
        default:
            levelInstruction = "Provide a competitive scouting report. Identify threats, weaknesses, and tactical patterns.";
            break;
      }

      const promptText = `Analyze this opponent for a COMPETITIVE SCOUTING REPORT. Level: ${detailLevel.toUpperCase()}.
      ${levelInstruction}
      
      ${opponentDescription ? `Focus on the opponent: "${opponentDescription}".` : 'Identify the opponent (usually the far player or the one being analyzed).'}
      
      OBJECTIVE: Find the quickest path to victory against this player.
      
      Fill the 'scoutingAttributes' accurately:
      - Forehand: Is it Flat, Topspin, or Loop? Is it Strong or Weak?
      - Backhand: Is it Flat, Topspin, or Loop? Is it Strong or Weak?
      - Serve: Is it Loose or Heavy spin? Short or Long?
      - Receive: Do they push heavy or flick?
      - Footwork: Fast or Slow?
      - Strong Zone: Where are they comfortable?
      - Weak Zone: Where should we target?
      
      Also provide detailed analysis for strengths and weaknesses.
      `;

      const parts: any[] = [{ text: promptText }];
      base64Frames.forEach(frame => {
        parts.push({
          inlineData: { mimeType: 'image/jpeg', data: frame.split(',')[1] }
        });
      });

      const response = await ai.models.generateContent({
        model: model,
        contents: { parts },
        config: {
          systemInstruction: SCOUT_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          // We reuse the AnalysisData schema for compatibility, but the content will be scouting-focused
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: "Scouting Summary: Threat level and winning strategy" },
              playerStyle: { type: Type.STRING, description: "Opponent Style (e.g. 2-Wing Looper)" },
              suggestedName: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Weapons to avoid (Deep analysis)" },
              weaknesses: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Exploitable gaps (Deep analysis)" },
              coachingTips: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Step-by-step Gameplan" },
              forehandTechnique: { type: Type.STRING, description: "Forehand Side Analysis: Threats & Gaps" },
              backhandTechnique: { type: Type.STRING, description: "Backhand Side Analysis: Threats & Gaps" },
              footwork: { type: Type.STRING, description: "Movement Exploits" },
              serviceReturn: { type: Type.STRING, description: "Serve patterns and return tendencies" },
              matchTactics: { type: Type.STRING, description: "Their habits and patterns" },
              stancePosturing: { type: Type.STRING },
              scoutingAttributes: {
                type: Type.OBJECT,
                properties: {
                  forehand: { type: Type.STRING, description: "e.g. 'Strong Topspin Loop'" },
                  backhand: { type: Type.STRING, description: "e.g. 'Weak Flat Block'" },
                  serve: { type: Type.STRING, description: "e.g. 'Heavy Underspin Short'" },
                  receive: { type: Type.STRING, description: "e.g. 'Passive Push'" },
                  footwork: { type: Type.STRING, description: "e.g. 'Slow Pivot'" },
                  strongZone: { type: Type.STRING, description: "e.g. 'Middle-Forehand'" },
                  weakZone: { type: Type.STRING, description: "e.g. 'Deep Backhand'" }
                },
                required: ["forehand", "backhand", "serve", "receive", "footwork", "strongZone", "weakZone"]
              }
            },
            required: ["summary", "playerStyle", "strengths", "weaknesses", "coachingTips", "serviceReturn", "matchTactics", "scoutingAttributes"]
          }
        }
      });

      if (response.text) {
        const result = JSON.parse(response.text);
        return {
            ...result,
            id: crypto.randomUUID(),
            timestamp: Date.now()
        } as AnalysisData;
      }
      throw new Error("No text response from model");
    });
};

export const synthesizePlayerProfile = async (currentProfile: Player | null, newAnalysis: AnalysisData): Promise<Omit<Player, 'id' | 'history' | 'lastUpdated'>> => {
    validateApiKey();
    return retryOperation(async () => {
      const model = "gemini-2.5-flash"; // Optimized for speed and cost
      
      const fhName = currentProfile?.equipment?.forehand.name ? `${currentProfile.equipment.forehand.name} ` : '';
      const bhName = currentProfile?.equipment?.backhand.name ? `${currentProfile.equipment.backhand.name} ` : '';

      const equipmentInfo = currentProfile?.equipment
        ? `Known Equipment: Blade: ${currentProfile.equipment.blade || 'Unknown'}, 
           FH: ${fhName}[${currentProfile.equipment.forehand.type}] (${currentProfile.equipment.forehand.color}), 
           BH: ${bhName}[${currentProfile.equipment.backhand.type}] (${currentProfile.equipment.backhand.color}).`
        : "Equipment: Not specified yet.";

      const prompt = `
      You are updating a table tennis player's master coaching profile.
      
      ${equipmentInfo}
      
      Current Profile Overview: ${currentProfile ? currentProfile.overview : "New Player"}
      Current Strengths: ${currentProfile ? currentProfile.strengths.join(", ") : "None"}
      Current Weaknesses: ${currentProfile ? currentProfile.weaknesses.join(", ") : "None"}
      
      New Match Analysis:
      Summary: ${newAnalysis.summary}
      Forehand: ${newAnalysis.forehandTechnique}
      Backhand: ${newAnalysis.backhandTechnique}
      Footwork: ${newAnalysis.footwork}
      Tactics: ${newAnalysis.matchTactics}

      Task:
      1. Create/Update a "Master Overview" that synthesizes the player's long-term development. Mention if they are improving or if new issues are appearing.
      2. Create a refined list of "Aggregated Strengths" (max 5) and "Aggregated Weaknesses" (max 5) based on the combined evidence.
      3. Determine the player's overall "Style" (short label, e.g., "Offensive Looper", "Modern Defender"). 
         IMPORTANT: If the equipment indicates Pips (Short/Long) or Anti-spin, incorporate that into the style determination (e.g. "Short Pips Hitter" or "Long Pips Chopper").
      4. Provide a "detailedStyleDescription" (1-2 sentences) explaining the nuances of their playing style, grip, or tendencies, specifically referencing how their equipment supports (or limits) this style.
      
      Return JSON.
      `;

      const response = await ai.models.generateContent({
          model: model,
          contents: { parts: [{ text: prompt }] },
          config: {
              systemInstruction: COACH_SYSTEM_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                      name: { type: Type.STRING },
                      style: { type: Type.STRING },
                      detailedStyleDescription: { type: Type.STRING },
                      overview: { type: Type.STRING },
                      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                      weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } }
                  },
                  required: ["style", "detailedStyleDescription", "overview", "strengths", "weaknesses"]
              }
          }
      });

      if (response.text) {
          const result = JSON.parse(response.text);
          // Preserve equipment in the result
          if (currentProfile?.equipment) {
             (result as any).equipment = currentProfile.equipment;
          }
          return result;
      }
      throw new Error("Failed to synthesize profile");
    });
};

export const synthesizeOpponentProfile = async (currentProfile: Opponent | null, newAnalysis: AnalysisData): Promise<Omit<Opponent, 'id' | 'history' | 'lastUpdated'>> => {
    validateApiKey();
    return retryOperation(async () => {
      const model = "gemini-2.5-flash";
      
      const fhName = currentProfile?.equipment?.forehand.name ? `${currentProfile.equipment.forehand.name} ` : '';
      const bhName = currentProfile?.equipment?.backhand.name ? `${currentProfile.equipment.backhand.name} ` : '';

      const equipmentInfo = currentProfile?.equipment
        ? `Known Opponent Equipment: Blade: ${currentProfile.equipment.blade || 'Unknown'}, 
           FH: ${fhName}[${currentProfile.equipment.forehand.type}] (${currentProfile.equipment.forehand.color}), 
           BH: ${bhName}[${currentProfile.equipment.backhand.type}] (${currentProfile.equipment.backhand.color}).`
        : "Opponent Equipment: Not specified yet.";

      const prompt = `
      You are updating a SCOUTING DOSSIER for a tournament opponent.
      
      ${equipmentInfo}

      Current Report: ${currentProfile ? currentProfile.scoutingReport : "New Opponent"}
      Known Weapons: ${currentProfile ? currentProfile.keyStrengths.join(", ") : "None"}
      Known Weaknesses: ${currentProfile ? currentProfile.exploitableWeaknesses.join(", ") : "None"}
      Current Matrix: ${currentProfile?.scoutingAttributes ? JSON.stringify(currentProfile.scoutingAttributes) : "None"}
      
      New Scout Data:
      Summary: ${newAnalysis.summary}
      Gameplan Tips: ${newAnalysis.coachingTips.join(", ")}
      Serve/Return Analysis: ${newAnalysis.serviceReturn}
      Tactics: ${newAnalysis.matchTactics}
      Weapons Observed: ${newAnalysis.strengths.join(", ")}
      Weaknesses Observed: ${newAnalysis.weaknesses.join(", ")}
      New Matrix Data: ${newAnalysis.scoutingAttributes ? JSON.stringify(newAnalysis.scoutingAttributes) : "None"}

      Task:
      1. Create a "Scouting Report" summary (Dossier style). Focus on Threat Level and Winning Strategy.
         IMPORTANT: If their equipment is unusual (Long Pips, Anti-spin, Short Pips), you MUST explain the specific tactics to defeat that equipment (e.g. "Play no-spin to the long pips").
      2. Refine "Key Strengths" (The most dangerous shots).
      3. Refine "Exploitable Weaknesses" (The specific gaps to target).
      4. Update Style info based on observation and equipment.
      5. Update/Refine the "Tactical Matrix" (scoutingAttributes) based on the most recent and accurate data.
      
      Return JSON.
      `;

      const response = await ai.models.generateContent({
          model: model,
          contents: { parts: [{ text: prompt }] },
          config: {
              systemInstruction: SCOUT_SYSTEM_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                      name: { type: Type.STRING },
                      style: { type: Type.STRING },
                      detailedStyleDescription: { type: Type.STRING },
                      scoutingReport: { type: Type.STRING },
                      keyStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                      exploitableWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                      scoutingAttributes: {
                        type: Type.OBJECT,
                        properties: {
                          forehand: { type: Type.STRING },
                          backhand: { type: Type.STRING },
                          serve: { type: Type.STRING },
                          receive: { type: Type.STRING },
                          footwork: { type: Type.STRING },
                          strongZone: { type: Type.STRING },
                          weakZone: { type: Type.STRING }
                        },
                        required: ["forehand", "backhand", "serve", "receive", "footwork", "strongZone", "weakZone"]
                      }
                  },
                  required: ["style", "detailedStyleDescription", "scoutingReport", "keyStrengths", "exploitableWeaknesses", "scoutingAttributes"]
              }
          }
      });

      if (response.text) {
          const result = JSON.parse(response.text);
          // Preserve equipment in the result
          if (currentProfile?.equipment) {
             (result as any).equipment = currentProfile.equipment;
          }
          return result;
      }
      throw new Error("Failed to synthesize opponent profile");
    });
};

export const createChatSession = (history: ChatMessage[] = [], contextSystemInstruction?: string) => {
  // Do NOT validateApiKey() here. This runs synchronously on app load.
  // We want to allow the UI to load even if the key is missing, so users can see the error in the chat or settings.
  
  // Convert ChatMessage[] to Gemini Content[]
  const geminiHistory: Content[] = history.map(msg => ({
    role: msg.role,
    parts: [{ text: msg.text }]
  }));

  const finalSystemInstruction = contextSystemInstruction 
    ? `${COACH_SYSTEM_INSTRUCTION}\n\n=== CURRENT CONTEXT DATA ===\n${contextSystemInstruction}\n===========================`
    : COACH_SYSTEM_INSTRUCTION;

  return ai.chats.create({
    model: 'gemini-2.5-flash', // Fast and responsive chat
    history: geminiHistory,
    config: {
      systemInstruction: finalSystemInstruction,
    }
  });
};