import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisData, Player } from "../types";

// Dynamic API Key Management
const getEffectiveKey = () => {
  try {
    return localStorage.getItem('smashai_api_key') || process.env.API_KEY || 'dummy-key';
  } catch (e) {
    return process.env.API_KEY || 'dummy-key';
  }
};

// Initialize client (this reference will be updated if key changes)
let ai = new GoogleGenAI({ apiKey: getEffectiveKey() });

export const updateApiKey = (key: string) => {
  try {
    if (key.trim()) {
      localStorage.setItem('smashai_api_key', key.trim());
    } else {
      localStorage.removeItem('smashai_api_key');
    }
    // Re-initialize client with new key
    ai = new GoogleGenAI({ apiKey: getEffectiveKey() });
  } catch (e) {
    console.error("Failed to save API key", e);
  }
};

export const getStoredApiKey = () => {
  try {
     return localStorage.getItem('smashai_api_key') || '';
  } catch (e) {
     return '';
  }
};

// System instruction for the coach persona
const COACH_SYSTEM_INSTRUCTION = `You are SmashAI, a world-class expert table tennis coach. 
Your tone is encouraging, technical, and analytical. 
You specialize in biomechanics, spin reading, footwork, and match strategy.
When analyzing videos or chatting, focus on:
1. Stroke mechanics (loop, drive, push, chop, block).
2. Footwork patterns and balance.
3. Tactical choices (placement, speed vs spin).
4. Mental game.

FORMATTING RULES:
- Use clear Markdown formatting.
- Use **bold** for key concepts or emphasis.
- Use bullet points (*) or numbered lists (1.) for steps and advice.
- ALWAYS ensure separate points are on new lines. Do not bundle multiple steps into one paragraph.
- Keep paragraphs short and readable.`;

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

export const analyzeVideoFrames = async (base64Frames: string[], playerDescription?: string): Promise<AnalysisData> => {
  return retryOperation(async () => {
    try {
      const model = "gemini-2.5-flash"; // Optimized for free tier and video analysis
      
      const promptText = `Analyze this table tennis sequence. Break down the technique of the focus player.
      ${playerDescription ? `IMPORTANT: Focus strictly on the player matching this description: "${playerDescription}".` : 'Identify the primary player (closest or most visible).'}
      Suggest a nickname for the player based on their visual appearance or style (e.g. "Red Shirt Looper" or "Forehand Dominator").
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
            },
            required: ["summary", "playerStyle", "strengths", "weaknesses", "coachingTips", "suggestedName"]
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

export const synthesizePlayerProfile = async (currentProfile: Player | null, newAnalysis: AnalysisData): Promise<Omit<Player, 'id' | 'history' | 'lastUpdated'>> => {
    return retryOperation(async () => {
      const model = "gemini-2.5-flash"; // Optimized for speed and cost
      
      const prompt = `
      You are updating a table tennis player's master coaching profile.
      
      Current Profile Overview: ${currentProfile ? currentProfile.overview : "New Player"}
      Current Strengths: ${currentProfile ? currentProfile.strengths.join(", ") : "None"}
      Current Weaknesses: ${currentProfile ? currentProfile.weaknesses.join(", ") : "None"}
      
      New Match Analysis Summary: ${newAnalysis.summary}
      New Match Strengths: ${newAnalysis.strengths.join(", ")}
      New Match Weaknesses: ${newAnalysis.weaknesses.join(", ")}
      New Match Style: ${newAnalysis.playerStyle}

      Task:
      1. Create/Update a "Master Overview" that synthesizes the player's long-term development. Mention if they are improving or if new issues are appearing.
      2. Create a refined list of "Aggregated Strengths" (max 5) and "Aggregated Weaknesses" (max 5) based on the combined evidence.
      3. Determine the player's overall "Style" (short label, e.g., "Offensive Looper").
      4. Provide a "detailedStyleDescription" (1-2 sentences) explaining the nuances of their playing style, grip, or tendencies.
      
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
          return JSON.parse(response.text);
      }
      throw new Error("Failed to synthesize profile");
    });
};

export const createChatSession = () => {
  return ai.chats.create({
    model: 'gemini-2.5-flash', // Fast and responsive chat
    config: {
      systemInstruction: COACH_SYSTEM_INSTRUCTION,
    }
  });
};