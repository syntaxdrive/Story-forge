import type { AiScriptMode, AiStoryBreakdown } from '@/src/services/apiClient';
import { requestAiStoryBreakdown } from '@/src/services/apiClient';
import type { AiProviderConfig } from '@/src/types/ai';
import type { LightingMoodId } from '@/src/types/studio';

export async function generateAiDirectorProposal(params: {
  storyText: string;
  targetSceneCount: number;
  targetDurationSeconds: number;
  aspectRatio: '9:16' | '16:9';
  visualMood: LightingMoodId;
  scriptMode?: AiScriptMode;
  providerConfig?: AiProviderConfig;
}): Promise<AiStoryBreakdown> {
  return requestAiStoryBreakdown(params);
}
