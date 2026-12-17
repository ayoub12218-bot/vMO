import type {
  AudioFilterType,
  ColorFilterType,
  DialectId,
  KenBurnsType,
  MotionGraphicType,
  TransitionType,
} from "../types/studio.ts";

export const SCENE_ASSETS: Record<
  string,
  { title: string; url: string; tag: string }
> = {
  algiers_sunset: {
    title: "بانوراما البحر المتوسط",
    url: "/src/assets/images/scene_algiers_sunset_1797534626560.jpg",
    tag: "سفر ومدن",
  },
  tech_studio: {
    title: "استوديو البودكاست والإنتاج",
    url: "/src/assets/images/scene_tech_studio_1797534626208.jpg",
    tag: "تقنية وبودكاست",
  },
  desert_dunes: {
    title: "كثبان الصحراء الذهبية",
    url: "/src/assets/images/scene_desert_dunes_1797534628501.jpg",
    tag: "طبيعة ومغامرة",
  },
  urban_cafe: {
    title: "مقهى صباحي عصري",
    url: "/src/assets/images/scene_urban_cafe_1797534626042.jpg",
    tag: "لايف ستايل",
  },
  product_minimal: {
    title: "منصة عرض منتجات فاخرة",
    url: "/src/assets/images/scene_product_minimal_1797534626634.jpg",
    tag: "تجارة وإعلان",
  },
  motion_abstract: {
    title: "خلفية معمارية داكنة",
    url: "/src/assets/images/scene_motion_abstract_1797534626501.jpg",
    tag: "موشن جرافيك",
  },
};

export interface StudioTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  defaultAspect: "9:16" | "16:9" | "1:1";
  defaultDialect: DialectId;
  previewUrl: string;
  sampleIdea: string;
}

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "reels_dz_travel",
    name: "ريلز سياحي جزائري سريع",
    category: "ريلز 9:16",
    description: "انتقالات Whip Pan وZoom Blur مع كابتشن كاريوكي وإحصائيات سريعة",
    defaultAspect: "9:16",
    defaultDialect: "darja_dz",
    previewUrl: SCENE_ASSETS.desert_dunes.url,
    sampleIdea: "جولة سريعة في جمال الصحراء الجزائرية والساحل وقت الغروب بالدارجة",
  },
  {
    id: "youtube_podcast",
    name: "مقطع بودكاست وموشن احترافي",
    category: "يوتيوب 16:9",
    description: "عناوين Lower Thirds سينمائية مع فلتر Podcast وخفض تلقائي للموسيقى",
    defaultAspect: "16:9",
    defaultDialect: "ar_dz",
    previewUrl: SCENE_ASSETS.tech_studio.url,
    sampleIdea: "كيفاش تبدأ صناعة المحتوى الاحترافي من الصفر في الجزائر",
  },
  {
    id: "square_product",
    name: "إعلان منتج وبطاقة أرقام",
    category: "مربع 1:1",
    description: "بطاقات إحصائيات حديثة وشارات عروض مع انتقالات Liquid Wipe",
    defaultAspect: "1:1",
    defaultDialect: "ar_msa",
    previewUrl: SCENE_ASSETS.product_minimal.url,
    sampleIdea: "إطلاق ساعة ذكية جديدة ببطارية تدوم 14 يوماً وتصميم مقاوم للماء",
  },
  {
    id: "lifestyle_story",
    name: "قصة صباحية ومقهى إبداعي",
    category: "ريلز 9:16",
    description: "ألوان دافئة وحركة كاميرا Ken Burns ناعمة مع تعليق هادئ",
    defaultAspect: "9:16",
    defaultDialect: "fr",
    previewUrl: SCENE_ASSETS.urban_cafe.url,
    sampleIdea: "Une routine matinale productive avec un café artisanal à Alger",
  },
];

export const TRANSITION_OPTIONS: Array<{ value: TransitionType; label: string }> = [
  { value: "whip_pan", label: "Whip Pan (سحب سريع)" },
  { value: "zoom_blur", label: "Zoom Blur (تكبير ضبابي)" },
  { value: "glitch", label: "Glitch (تقطيع رقمي)" },
  { value: "liquid_wipe", label: "Liquid Wipe (مسح سائل)" },
  { value: "diagonal_slice", label: "Diagonal Slice (قص قطري)" },
  { value: "slide", label: "Slide (انزلاق)" },
  { value: "flash", label: "Flash (ومضة ضوئية)" },
  { value: "dissolve", label: "Dissolve (تلاشي ناعم)" },
];

export const KEN_BURNS_OPTIONS: Array<{ value: KenBurnsType; label: string }> = [
  { value: "zoom_in", label: "تكبير تدريجي (Zoom In)" },
  { value: "zoom_out", label: "تصغير تدريجي (Zoom Out)" },
  { value: "pan_left", label: "تحريك لليسار (Pan Left)" },
  { value: "pan_right", label: "تحريك لليمين (Pan Right)" },
  { value: "none", label: "ثابت (بدون حركة)" },
];

export const COLOR_FILTER_OPTIONS: Array<{
  value: ColorFilterType;
  label: string;
}> = [
  { value: "none", label: "أصلي (بدون فلتر)" },
  { value: "warm_cinema", label: "سينمائي دافئ" },
  { value: "noir_contrast", label: "تباين نوار كلاسيكي" },
  { value: "vivid_pop", label: "ألوان مشبعة حيوية" },
  { value: "golden_hour", label: "الساعة الذهبية" },
];

export const MOTION_GRAPHIC_TYPES: Array<{
  value: MotionGraphicType;
  label: string;
}> = [
  { value: "kinetic_title", label: "عنوان حركي (Kinetic Title)" },
  { value: "lower_third", label: "شريط تعريف (Lower Third)" },
  { value: "stat_card", label: "بطاقة إحصائيات (Stat Card)" },
  { value: "badge", label: "شارة تمييز (Badge)" },
];

export const AUDIO_FILTER_OPTIONS: Array<{
  value: AudioFilterType;
  label: string;
  desc: string;
}> = [
  { value: "clean", label: "Clean", desc: "نقي وطبيعي مع تنقية الضوضاء" },
  { value: "podcast", label: "Podcast", desc: "دفء صوتي ووضوح إذاعي مضغوط" },
  { value: "cinema_echo", label: "Cinema Echo", desc: "صدى سينمائي عميق وواسع" },
  { value: "radio", label: "Radio", desc: "نبرة راديو كلاسيكية مركّزة" },
];

export const DIALECT_OPTIONS: Array<{
  value: DialectId;
  label: string;
  sample: string;
}> = [
  {
    value: "darja_dz",
    label: "الدارجة الجزائرية",
    sample: "صحا خويا! اليوم نوريلكم سر المونتاج الاحترافي في دقيقتين برك.",
  },
  {
    value: "ar_dz",
    label: "العربية الجزائرية",
    sample: "مرحباً بكم في هذا الدليل السريع لصناعة محتوى جزائري بجودة عالية.",
  },
  {
    value: "ar_msa",
    label: "العربية الفصحى",
    sample: "أهلاً بكم في استوديو الإبداع حيث تتحول الأفكار إلى قصص بصرية مدهشة.",
  },
  {
    value: "fr",
    label: "الفرنسية",
    sample: "Bienvenue dans notre studio créatif pour transformer vos idées en vidéos.",
  },
  {
    value: "en",
    label: "الإنجليزية",
    sample: "Welcome to our studio where your story turns into crisp motion.",
  },
];

export const VOICE_CAST = [
  { id: "Kore", label: "سارة / لينة (صوت نسائي دافئ)" },
  { id: "Puck", label: "أمير / يونس (صوت شبابي حيوي)" },
  { id: "Charon", label: "كريم / طارق (صوت وثائقي عميق)" },
  { id: "Fenrir", label: "عمر / رياض (صوت إعلاني قوي)" },
  { id: "Zephyr", label: "نور / مريم (صوت هادئ سلس)" },
];
