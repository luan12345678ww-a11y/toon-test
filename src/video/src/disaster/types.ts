export type SceneType = "satellite_map" | "pov_3d" | "archival" | "audio_waveform";
export type MoodType = "eerie" | "tense" | "somber";

export interface HudConfig {
  clock?: string;
  location?: string;
  oxygen_pct_start?: number;
  oxygen_pct_end?: number;
  depth_m_start?: number;
  depth_m_end?: number;
  pressure_atm_start?: number;
  pressure_atm_end?: number;
  temp_c?: number;
  warning_text?: string;
}

export interface MapPoint {
  name: string;
  sub?: string;
  lat: number;
  lon: number;
}

export interface MapConfig {
  bounds: { lon_min: number; lon_max: number; lat_min: number; lat_max: number };
  points: MapPoint[];
  zoom_start?: number;
  zoom_end?: number;
  image_public_path?: string;
  image_width?: number;
  image_height?: number;
  sat_source?: string;
}

export interface Pov3DConfig {
  environment?: "submersible_cabin" | "dark_tunnel" | "cockpit_night";
  flashlight_intensity?: number;
  breath_shake?: number;
  tilt_deg?: number;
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
  map_config?: MapConfig;
  pov_3d_config?: Pov3DConfig;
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
  mode: "test_1min" | "prod_8_12min";
  fps: number;
  width: number;
  height: number;
  total_dur: number;
  chapters: DisasterChapter[];
}

export type DisasterDocProps = {
  episode: DisasterEpisode;
  chapterIndex?: number;
};
