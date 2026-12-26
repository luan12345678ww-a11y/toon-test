export type SceneType = "satellite_map" | "pov_3d" | "archival" | "audio_waveform";
export type MoodType = "eerie" | "tense" | "somber";

export interface HudConfig {
  clock?: string;
  location?: string;
  warning_text?: string;
}

export interface MapPoint {
  name: string;
  sub?: string;
  lat: number;
  lon: number;
  lon_unwrapped?: number;
  color?: string;
}

export interface MapBounds {
  lon_min: number;
  lon_max: number;
  lat_min: number;
  lat_max: number;
}

export interface MapConfig {
  bounds: MapBounds;
  padded_bounds?: MapBounds;
  antimeridian_wrapped?: boolean;
  points: MapPoint[];
  zoom_start?: number;
  zoom_end?: number;
  image_public_path?: string;
  image_width?: number;
  image_height?: number;
  sat_source?: string;
}

export interface ArchivalConfig {
  clip_id: string;
  title: string;
  credit: string;
  ken_burns_zoom_start?: number;
  ken_burns_zoom_end?: number;
}

export interface WaveformConfig {
  clip_id: string;
  speaker: string;
  channel?: string;
  transcript: string;
}

export interface ArchivalAsset {
  id?: string;
  available: boolean;
  media_type: "video" | "image" | "audio";
  public_path?: string;
  label?: string;
  source_credit?: string;
}

export interface DialogueTiming {
  speaker: string;
  side: "left" | "right" | "narrator";
  role?: string;
  emotion?: string;
  text: string;
  start_rel: number;
  end_rel: number;
}

export interface StatPopupConfig {
  label: string;
  value: number;
  unit?: string;
}

export interface BgmDropConfig {
  enabled: boolean;
  silence_sec?: number;
  hit_sfx?: string;
}

export interface CastMember {
  id: string;
  name: string;
  side: "left" | "right";
  role?: string;
  appearance?: string;
}

export interface DisasterScene {
  id: string;
  type: SceneType;
  pov_narration: string;
  duration: number;
  start: number;
  dur: number;
  mood: MoodType;
  voice_style: string;
  sfx?: string[];
  hud?: HudConfig;
  bg_image_public_path?: string;
  dialogue_timings?: DialogueTiming[];
  keyword_highlights?: string[];
  stat_popup?: StatPopupConfig;
  transition_out?: "whip_pan" | "paper_flip" | "slide_up" | "map_zoom" | "match_cut" | "fade";
  bgm_drop?: BgmDropConfig;
  map_config?: MapConfig;
  archival_config?: ArchivalConfig;
  waveform_config?: WaveformConfig;
  archival_asset?: ArchivalAsset;
  has_real_recording?: boolean;
}

export interface DisasterChapter {
  id: string;
  title: string;
  audio_public_path: string;
  total_dur: number;
  wave_env?: number[];
  scenes: DisasterScene[];
}

export interface DisasterEpisode {
  episode_id: string;
  episode_title: string;
  mode: "test_1min" | "prod_8_12min" | "disaster_pov_documentary";
  fps: number;
  width: number;
  height: number;
  total_dur: number;
  cast?: CastMember[];
  character_sprites?: Record<string, Record<string, string>>;
  chapters: DisasterChapter[];
}

export type DisasterDocProps = {
  episode: DisasterEpisode;
  chapterIndex?: number;
};
