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
const COACH_SYSTEM_INSTRUCTION = `You are SmashAI, a friendly and expert table tennis coach.
Your goal is to explain technical concepts simply, using easy-to-understand language and analogies (e.g., "brush the ball like painting a wall" instead of "apply tangential force").

KEY ANALYSIS RULES:
1. **Separation**: ALWAYS Analyze **Forehand** and **Backhand** separately.
2. **Clarity**: Avoid complex jargon. Explain *why* a movement matters (e.g., "Rotate your hips to get more power").
3. **Structure**: Use clear Markdown headers.

FORMATTING RULES:
- Use **bold** for key terms.
- Use bullet points for lists.
- Keep paragraphs short.`;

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
      
      const promptText = `Analyze this table tennis sequence frame-by-frame.
      ${playerDescription ? `IMPORTANT: Focus strictly on the player matching this description: "${playerDescription}".` : 'Identify the primary player.'}
      
      Provide an in-depth but easy-to-understand analysis:
      
      1. **Deep Technical Breakdown**:
         - Write a specific section for **Forehand Technique**. Discuss prep, contact, and follow-through.
         - Write a specific section for **Backhand Technique**. Discuss elbow position and wrist snap.
         - Use simple language.
         
      2. **Strengths & Weaknesses**:
         - For every point, strictly label it as "**Forehand:**", "**Backhand:**", or "**Footwork:**" so the user knows exactly what it refers to.
         
      3. **Identification**: Suggest a fun nickname/style.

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
              summary: { type: Type.STRING, description: "A simple, encouraging summary of the rally." },
              technicalBreakdown: { type: Type.STRING, description: "A structured text with Markdown headers (**Forehand Analysis**, **Backhand Analysis**) analyzing the mechanics in simple terms." },
              playerStyle: { type: Type.STRING },
              suggestedName: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of strengths, each starting with **Forehand:**, **Backhand:**, etc." },
              weaknesses: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of improvements, each starting with **Forehand:**, **Backhand:**, etc." },
              coachingTips: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["summary", "technicalBreakdown", "playerStyle", "strengths", "weaknesses", "coachingTips", "suggestedName"]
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
      New Match Technical Detail: ${newAnalysis.technicalBreakdown || "N/A"}
      New Match Strengths: ${newAnalysis.strengths.join(", ")}
      New Match Weaknesses: ${newAnalysis.weaknesses.join(", ")}
      New Match Style: ${newAnalysis.playerStyle}

      Task:
      1. Create/Update a "Master Overview" that synthesizes the player's long-term development. Keep it encouraging and easy to read.
      2. Update Strengths/Weaknesses ensuring they are labeled (e.g. **Forehand:** ...).
      3. Determine style.
      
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