// ─────────────────────────────────────────────
//  EditAI — Style Profile
//  Tipagem completa do perfil de edição gerado
//  pela IA a partir dos vídeos de referência
// ─────────────────────────────────────────────

export type RhythmProfile = 'fast' | 'medium' | 'slow' | 'dynamic'
export type EnergyCurve   = 'rising' | 'falling' | 'constant' | 'wave' | 'spike'
export type EasingType    = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out' | 'bounce'
export type OverallMood   = 'warm' | 'cool' | 'neutral' | 'dramatic' | 'vibrant' | 'muted' | 'cinematic'
export type ArcType       = 'problem_solution' | 'before_after' | 'tutorial_steps' | 'story' | 'listicle' | 'myth_busting'
export type AspectRatio   = '9:16' | '16:9' | '1:1' | '4:5'
export type PlatformTarget = 'instagram_reels' | 'tiktok' | 'youtube_shorts' | 'linkedin'

// ── Pacing ───────────────────────────────────
export interface Pacing {
  avg_scene_duration_ms:      number   // duração média de cada cena
  min_scene_duration_ms:      number
  max_scene_duration_ms:      number
  cut_frequency_per_minute:   number   // cortes por minuto
  rhythm_profile:             RhythmProfile
  beat_sync_enabled:          boolean  // cortes sincronizados com batida
  beat_sync_strength:         number   // 0–1
  energy_curve:               EnergyCurve
  pattern_interrupt_every_sec: number  // intervalo de "gancho de retenção"
  pause_strategy:             'no_pause' | 'micro_pause' | 'breathing'
}

// ── Transições ───────────────────────────────
export type TransitionType =
  | 'cut' | 'fade' | 'dissolve'
  | 'zoom_in' | 'zoom_out'
  | 'wipe' | 'spin' | 'glitch' | 'whip'

export interface TransitionWeight {
  type:   TransitionType
  weight: number   // 0–1, soma de todos = 1
}

export interface Transitions {
  default_type:        TransitionType
  default_duration_ms: number
  easing:              EasingType
  sync_to_beat:        boolean
  sequence_weights:    TransitionWeight[]
  flash_frame_on_cut:  boolean
  flash_frame_duration_ms: number
}

// ── Color Grading ────────────────────────────
export interface HSLAdjustment {
  hue:        number   // -180 a 180
  saturation: number   // -1 a 1
  luminance:  number   // -1 a 1
}

export interface ColorGrading {
  overall_mood:              OverallMood
  lut_preset:                string      // 'none' | nome do LUT
  brightness:                number      // -1 a 1
  contrast:                  number      // -1 a 1
  saturation:                number      // -1 a 1
  vibrance:                  number      // -1 a 1
  shadows:                   number      // -1 a 1
  midtones:                  number      // -1 a 1
  highlights:                number      // -1 a 1
  color_temperature_offset:  number      // negativo = frio, positivo = quente
  tint:                      number      // -100 a 100
  hsl_adjustments: {
    red:    HSLAdjustment
    orange: HSLAdjustment
    skin:   HSLAdjustment
  }
  vignette_strength:  number   // 0–1
  grain_amount:       number   // 0–1
  sharpness:          number   // 0–1
  clarity:            number   // 0–1
  dehaze:             number   // 0–1
}

// ── Text Overlays ────────────────────────────
export type TextPosition  = 'top_center' | 'center' | 'bottom_center' | 'top_left' | 'bottom_left' | 'top_right' | 'bottom_right'
export type AnimationType = 'fade' | 'slide_up' | 'slide_down' | 'scale' | 'typewriter' | 'glitch' | 'none'

export interface HookText {
  enabled:           boolean
  start_ms:          number
  end_ms:            number
  position:          TextPosition
  safe_zone_respect: boolean
  font_family:       string
  font_weight:       'black' | 'bold' | 'semibold' | 'regular'
  font_size_vw:      number
  line_height:       number
  max_chars_per_line: number
  color_primary:     string   // hex
  color_stroke:      string   // hex
  stroke_width_px:   number
  shadow_enabled:    boolean
  animation_in:      AnimationType
  animation_out:     AnimationType
  animation_duration_ms: number
}

export interface CaptionStyle {
  enabled:                 boolean
  auto_generated:          boolean
  word_by_word_highlight:  boolean
  highlight_color:         string
  highlight_style:         'background' | 'underline' | 'color_swap'
  position:                TextPosition
  font_family:             string
  font_weight:             string
  font_size_vw:            number
  max_words_per_line:      number
  background_enabled:      boolean
  background_color:        string
  background_opacity:      number
  background_padding_px:   number
  background_radius_px:    number
}

export interface CTAOverlay {
  enabled:           boolean
  timing:            'last_3_seconds' | 'middle' | 'both'
  position:          TextPosition
  animation_in:      AnimationType
  font_weight:       string
  color_primary:     string
  background_enabled:  boolean
  background_color:    string
  background_opacity:  number
}

export interface TextOverlays {
  hook_text:    HookText
  caption_style: CaptionStyle
  cta_overlay:  CTAOverlay
}

// ── Movimento de câmera ──────────────────────
export type MotionType =
  | 'slow_zoom_in' | 'slow_zoom_out'
  | 'slow_pan_left' | 'slow_pan_right'
  | 'subtle_shake' | 'none'

export interface MotionWeight {
  type:      MotionType
  intensity: number   // 0–1
  weight:    number   // 0–1
}

export interface CameraMotion {
  stabilization_enabled:  boolean
  stabilization_strength: number   // 0–1
  artificial_motion: {
    enabled:          boolean
    sequence_weights: MotionWeight[]
  }
  zoom_punch_on_cut: {
    enabled:     boolean
    intensity:   number
    duration_ms: number
  }
}

// ── Áudio ────────────────────────────────────
export interface AudioMusic {
  genre:            string
  energy_level:     'high' | 'medium' | 'low'
  bpm_range:        { min: number; max: number }
  intro_fade_in_ms: number
  outro_fade_out_ms: number
  loop_enabled:     boolean
  volume_db:        number
  eq_high_pass_hz:  number
}

export interface AudioVoice {
  eq_low_cut_hz:          number
  eq_presence_boost_hz:   number
  eq_presence_boost_db:   number
  compressor_threshold_db: number
  compressor_ratio:        number
  de_esser_enabled:        boolean
  noise_reduction_enabled: boolean
  noise_reduction_strength: number
  volume_db:               number
}

export interface AudioDucking {
  enabled:         boolean
  music_duck_db:   number
  duck_attack_ms:  number
  duck_release_ms: number
  duck_hold_ms:    number
}

export interface AudioSFX {
  whoosh_on_transition:   boolean
  whoosh_type:            'soft' | 'medium' | 'hard'
  whoosh_volume_db:       number
  impact_on_text_appear:  boolean
  impact_type:            'pop' | 'snap' | 'thud' | 'click'
  impact_volume_db:       number
}

export interface SilenceRemoval {
  enabled:                boolean
  silence_threshold_db:   number
  min_silence_to_cut_ms:  number
  padding_before_ms:      number
  padding_after_ms:       number
}

export interface Audio {
  music:            AudioMusic
  voice:            AudioVoice
  ducking:          AudioDucking
  sfx:              AudioSFX
  silence_removal:  SilenceRemoval
}

// ── Estrutura narrativa ──────────────────────
export interface EnergyKeyframe {
  position_pct: number   // 0–1
  energy:       number   // 0–1
}

export interface NarrativeStructure {
  hook: {
    type:     'question' | 'shocking_fact' | 'visual_hook' | 'sound_hook' | 'bold_statement' | 'pattern_interrupt'
    duration_sec: number
    strategy: 'problem' | 'curiosity' | 'controversy' | 'result_first'
  }
  arc_type: ArcType
  retention_hooks: {
    enabled:        boolean
    frequency_sec:  number
    types:          string[]
  }
  cta: {
    type:      'follow' | 'comment' | 'save' | 'link_in_bio' | 'share' | 'dm'
    timing:    'end_only' | 'mid_and_end' | 'multiple'
    verbal_cta:  boolean
    visual_cta:  boolean
  }
  energy_curve: EnergyKeyframe[]
}

// ── Formato ──────────────────────────────────
export interface Format {
  aspect_ratio:      AspectRatio
  resolution:        string
  fps:               number
  bitrate_mbps:      number
  codec:             'h264' | 'h265'
  duration_target_sec: number
  safe_zone_pct:     number
  platform_target:   PlatformTarget
}

// ── Brand ────────────────────────────────────
export interface Brand {
  color_palette: {
    primary:   string
    secondary: string
    accent:    string
  }
  logo: {
    enabled:           boolean
    asset_url:         string | null
    position:          TextPosition
    size_pct_of_width: number
    opacity:           number
    timing:            'always' | 'intro_only' | 'outro_only'
    animation_in:      AnimationType
  }
  watermark: {
    enabled:       boolean
    text:          string
    position:      TextPosition
    font_size_vw:  number
    opacity:       number
  }
  intro: {
    enabled:    boolean
    duration_sec: number
    animation:  string
  }
  outro: {
    enabled:          boolean
    duration_sec:     number
    cta_text:         string
    background_color: string
  }
}

// ── Style Profile (tipo raiz) ─────────────────
export interface StyleProfile {
  profile_id:             string
  profile_name:           string
  created_at:             string
  updated_at:             string
  user_id:                string
  analyzed_from_videos:   string[]
  confidence_score:       number   // 0–1
  pacing:                 Pacing
  transitions:            Transitions
  color_grading:          ColorGrading
  text_overlays:          TextOverlays
  camera_motion:          CameraMotion
  audio:                  Audio
  narrative_structure:    NarrativeStructure
  format:                 Format
  brand:                  Brand
}

// ── Tipo parcial para análise incremental ────
export type PartialStyleProfile = Partial<StyleProfile> & {
  profile_id:   string
  profile_name: string
  user_id:      string
}

// ── Resultado da análise de um vídeo ─────────
export interface VideoAnalysisResult {
  video_id:        string
  video_url:       string
  duration_sec:    number
  analyzed_at:     string
  extracted_data:  Partial<StyleProfile>
  confidence:      number
  warnings:        string[]
}
