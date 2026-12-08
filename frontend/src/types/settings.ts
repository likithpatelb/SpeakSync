import type { LanguageMode } from "./transcription";

export type ModelSize = "base" | "small" | "medium";
export type ScriptPreference = "mixed" | "devanagari";
export type VadSensitivity = "low" | "medium" | "high";

export interface UserSettings {
  id: string;
  workspace_key: string;
  default_language_mode: LanguageMode;
  preferred_model: ModelSize;
  hinglish_script_preference: ScriptPreference;
  auto_save_on_stop: boolean;
  vad_sensitivity: VadSensitivity;
  updated_at: string;
}

export interface UserSettingsUpdatePayload {
  default_language_mode?: LanguageMode;
  preferred_model?: ModelSize;
  hinglish_script_preference?: ScriptPreference;
  auto_save_on_stop?: boolean;
  vad_sensitivity?: VadSensitivity;
}
