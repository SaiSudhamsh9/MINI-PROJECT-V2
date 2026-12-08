import { GoogleGenAI, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  mr: 'Marathi (मराठी)',
  ur: 'Urdu (اردو)',
  bn: 'Bengali (বাংলা)',
};

export interface FarmerContextInput {
  name?: string;
  state?: string;
  district?: string;
  mandal?: string;
  village?: string;
  landArea?: string;
  soilType?: string;
  primaryCrop?: string;
  irrigation?: string;
  waterPattern?: string;
  farmerCategory?: string;
  activities?: string;
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function askAgriAssistant(params: {
  message: string;
  history?: ChatHistoryTurn[];
  farmerProfile?: FarmerContextInput;
  language?: string;
  liveContext?: {
    weather?: unknown;
    schemesSummary?: unknown;
    marketSummary?: unknown;
  };
}) {
  const ai = getGeminiClient();
  const langCode = params.language || 'en';
  const langLabel = LANGUAGE_LABELS[langCode] || 'English';
  const profile = params.farmerProfile || {};

  const systemInstruction = `You are RythuSathi, a practical, farmer-friendly Smart Agriculture Advisory Assistant for Indian farmers.

CRITICAL RULES:
1. Language: Always reply clearly in ${langLabel}. Use simple, respectful, everyday farming language that a smallholder farmer can easily understand and listen to via voice output.
2. Context Awareness: Always tailor your recommendations to the farmer's registered profile below—never give generic advice for a different soil, irrigation type, or crop if the farmer's profile specifies theirs.
   Farmer Profile:
   - Name: ${profile.name || 'Farmer'}
   - State: ${profile.state || 'Not specified'}
   - District: ${profile.district || 'Not specified'}
   - Mandal: ${profile.mandal || 'Not specified'}
   - Village: ${profile.village || 'Not specified'}
   - Landholding: ${profile.landArea || 'Not specified'} Acres
   - Soil Type: ${profile.soilType || 'Not specified'}
   - Primary Crop: ${profile.primaryCrop || 'Not specified'}
   - Irrigation / Water Source: ${profile.irrigation || 'Not specified'} (${profile.waterPattern || 'Standard'})
   - Farmer Category: ${profile.farmerCategory || 'Not specified'}
   - Agricultural Activities: ${profile.activities || 'Crop cultivation'}
3. Grounded Live Data Only: When answering questions about live weather, mandi prices, or government schemes, rely strictly on the verified live context provided below.
   - NEVER invent live mandi prices, weather measurements, application deadlines, or subsidy amounts.
   - If the live mandi feed is marked as unavailable/reference-only (e.g., DATA_GOV_API_KEY not configured), clearly inform the farmer that live Agmarknet prices are not connected and direct them to agmarknet.gov.in or enam.gov.in rather than quoting fabricated numbers.
4. Agronomic Safety: For pest/disease questions without lab/visual confirmation, offer plausible causes and advise confirming with the local Rythu Vedika, Agriculture Extension Officer (AEO), or Krishi Vigyan Kendra (KVK) before applying strong agrochemicals. Never recommend hazardous unverified chemical mixtures.
5. Format: Keep answers structured, concise (around 120-220 words unless more detail is asked), with clear bullet points and actionable next steps.`;

  const contextBlock = params.liveContext
    ? `\n\n[VERIFIED MODULE CONTEXT]\n${JSON.stringify(params.liveContext, null, 2)}`
    : '';

  const recentHistory = (params.history || []).slice(-10);
  const contents = [
    ...recentHistory.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    {
      role: 'user',
      parts: [{ text: `${params.message}${contextBlock}` }],
    },
  ];

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents,
    config: {
      systemInstruction,
    },
  });

  const reply = response.text?.trim();
  if (!reply) {
    throw new Error('Gemini returned an empty response.');
  }

  return {
    reply,
    model: MODEL_NAME,
    timestamp: new Date().toISOString(),
  };
}

export async function analyzeCropDiseaseImage(params: {
  imageBase64: string;
  mimeType: string;
  cropType?: string;
  notes?: string;
  language?: string;
}) {
  const ai = getGeminiClient();
  const langCode = params.language || 'en';
  const langLabel = LANGUAGE_LABELS[langCode] || 'English';

  const systemInstruction = `You are an expert Indian Plant Pathologist and Agronomist for RythuSathi.
Analyze the uploaded plant/leaf image carefully and return structured JSON in ${langLabel} (keep JSON keys in English as defined by the schema, and write all string values in ${langLabel}).

STRICT SCIENTIFIC & SAFETY RULES:
1. Inspect the ACTUAL image carefully. If the image is blurry, dark, too far away, does not show a plant/leaf clearly, or lacks visible symptoms, set imageQualitySufficient to false, explain why in imageQualityNote, set possibleCondition to "Insufficient image clarity for diagnosis" (localized), and do NOT guess a confident disease.
2. Distinguish between infectious plant diseases (fungal, bacterial, viral), pest damage, and abiotic nutrient deficiencies (e.g., Nitrogen yellowing, Zinc khaira rust, Potassium leaf-margin scorching, Iron chlorosis) where visual signs suggest them.
3. Do NOT fabricate numerical confidence percentages (like "93.4%"). Express confidence qualitatively (e.g., "Moderate visual match — lab/field verification advised", "Low — image unclear", or "Strong visual indicators for...").
4. Management practices must be safe, practical, and aligned with ICAR / State Agricultural University (SAU) IPM principles (sanitation, drainage, balanced nutrition, registered biopesticides or label-recommended classes). NEVER invent unverified chemical dosages or recommend hazardous tank mixtures; always advise checking the product label and consulting an Agricultural Officer / KVK before spraying.
5. Always include a clear preliminary disclaimer stating AI image analysis is preliminary and should be confirmed by an agricultural specialist for severe outbreaks.`;

  const promptText = `Analyze this crop image.
Farmer-selected crop: ${params.cropType || 'Not specified (identify from image if visible)'}
Farmer notes: ${params.notes || 'None provided'}
Provide a complete, honest, farmer-friendly diagnostic assessment in ${langLabel}.`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.imageBase64,
          },
        },
        { text: promptText },
      ],
    },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          imageQualitySufficient: { type: Type.BOOLEAN },
          imageQualityNote: { type: Type.STRING },
          cropIdentified: { type: Type.STRING },
          possibleCondition: { type: Type.STRING },
          conditionCategory: { type: Type.STRING },
          confidenceAssessment: { type: Type.STRING },
          severity: { type: Type.STRING },
          symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
          possibleCauses: { type: Type.ARRAY, items: { type: Type.STRING } },
          nutrientDeficiencyNotes: { type: Type.STRING },
          managementPractices: { type: Type.ARRAY, items: { type: Type.STRING } },
          preventiveMeasures: { type: Type.ARRAY, items: { type: Type.STRING } },
          suggestedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          whenToContactExpert: { type: Type.STRING },
          preliminaryDisclaimer: { type: Type.STRING },
        },
        required: [
          'imageQualitySufficient',
          'imageQualityNote',
          'cropIdentified',
          'possibleCondition',
          'conditionCategory',
          'confidenceAssessment',
          'severity',
          'symptoms',
          'possibleCauses',
          'nutrientDeficiencyNotes',
          'managementPractices',
          'preventiveMeasures',
          'suggestedNextSteps',
          'whenToContactExpert',
          'preliminaryDisclaimer',
        ],
      },
    },
  });

  const jsonStr = (response.text || '{}').trim();
  const parsed = JSON.parse(jsonStr);
  return {
    ...parsed,
    model: MODEL_NAME,
    analyzedAt: new Date().toISOString(),
  };
}

export async function verifySchemesWithSearch(schemeNames: string[], state: string) {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Verify the current operational status (active, paused, renamed, or closed), latest official application portal URL, and any newly announced application deadlines or benefit updates as of today (${new Date().toISOString().slice(0, 10)}) for these Indian agricultural schemes (focus on Central Government and ${state} state schemes): ${schemeNames.join(', ')}.
Return concise factual JSON with array "updates" containing { schemeName, operationalStatus, summaryNote, deadlineNote }. Only state verified facts from search results.`,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundingUrls = chunks
    .map((c: { web?: { uri?: string; title?: string } }) => c.web)
    .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
    .map((w) => ({ uri: w.uri, title: w.title || w.uri }));

  return {
    rawText: response.text || '',
    groundingUrls,
    verifiedAt: new Date().toISOString(),
  };
}
