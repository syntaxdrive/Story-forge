export type AiProviderKind =
  | 'gemini'
  | 'groq'
  | 'openai'
  | 'openrouter'
  | 'together'
  | 'ollama_local';

export interface AiProviderPreset {
  id: AiProviderKind;
  label: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresApiKey: boolean;
  isLocalOffline: boolean;
}

export interface AiProviderConfig {
  provider: AiProviderKind;
  baseUrl: string;
  model: string;
  /** Held strictly in JS/React memory only; never persisted to localStorage or project files */
  apiKey: string;
}

export const AI_PROVIDER_PRESETS: Record<AiProviderKind, AiProviderPreset> = {
  gemini: {
    id: 'gemini',
    label: 'Gemini AI (Built-in)',
    description: 'Server-managed Gemini 4 Flash director & Neural TTS',
    defaultBaseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: ['gemini-4-hydrogen'],
    requiresApiKey: false,
    isLocalOffline: false,
  },
  groq: {
    id: 'groq',
    label: 'Groq API (Ultra-Fast)',
    description: 'Llama 3.3 70B & Qwen via Groq OpenAI-compatible API',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b',
      'openai/gpt-oss-120b',
    ],
    requiresApiKey: true,
    isLocalOffline: false,
  },
  openai: {
    id: 'openai',
    label: 'OpenAI API',
    description: 'GPT-4o / GPT-4.1 story breakdown & optional OpenAI TTS',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
    requiresApiKey: true,
    isLocalOffline: false,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter API',
    description: 'Access Claude, Llama, DeepSeek, or Mistral via OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct',
    suggestedModels: [
      'meta-llama/llama-3.3-70b-instruct',
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3',
    ],
    requiresApiKey: true,
    isLocalOffline: false,
  },
  together: {
    id: 'together',
    label: 'Together AI',
    description: 'Open-weights Llama / Qwen JSON story generation',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    suggestedModels: ['meta-llama/Llama-3.3-70B-Instruct-Turbo'],
    requiresApiKey: true,
    isLocalOffline: false,
  },
  ollama_local: {
    id: 'ollama_local',
    label: 'Local Ollama (100% Offline)',
    description: 'Runs offline directly against local Ollama / LM Studio on localhost',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'llama3.2',
    suggestedModels: ['llama3.2', 'llama3.1:8b', 'qwen2.5:7b', 'mistral'],
    requiresApiKey: false,
    isLocalOffline: true,
  },
};
