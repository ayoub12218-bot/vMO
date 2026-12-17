import React, { useState } from "react";
import {
  Clapperboard,
  Film,
  Layers,
  Loader2,
  Monitor,
  Smartphone,
  Square,
  Wand2,
} from "lucide-react";
import {
  DIALECT_OPTIONS,
  STUDIO_TEMPLATES,
  type StudioTemplate,
} from "../data/presets.ts";
import type {
  AspectRatioId,
  DialectId,
  ProjectState,
  SpeakerMode,
} from "../types/studio.ts";
import {
  buildProjectFromMontagePlan,
  createSeededProject,
} from "../utils/timelineEngine.ts";

interface CreationHubProps {
  currentAspectRatio: AspectRatioId;
  currentDialect: DialectId;
  onProjectCreated: (project: ProjectState) => void;
  onOpenEditor: () => void;
}

export const CreationHub: React.FC<CreationHubProps> = ({
  currentAspectRatio,
  currentDialect,
  onProjectCreated,
  onOpenEditor,
}) => {
  const [idea, setIdea] = useState(
    "رحلة سريعة لاكتشاف جمال الجزائر بين الصحراء والساحل بأسلوب ريلز سينمائي"
  );
  const [aspectRatio, setAspectRatio] =
    useState<AspectRatioId>(currentAspectRatio);
  const [dialect, setDialect] = useState<DialectId>(currentDialect);
  const [speakerMode, setSpeakerMode] = useState<SpeakerMode>("single");
  const [selectedTemplate, setSelectedTemplate] = useState<StudioTemplate>(
    STUDIO_TEMPLATES[0]
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectTemplate = (tpl: StudioTemplate) => {
    setSelectedTemplate(tpl);
    setAspectRatio(tpl.defaultAspect);
    setDialect(tpl.defaultDialect);
    setIdea(tpl.sampleIdea);
  };

  const handleGenerateMontage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = idea.trim();
    if (!trimmed) {
      setErrorMsg("يرجى كتابة فكرة الفيديو أولاً لتوليد المونتاج.");
      return;
    }
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const resp = await fetch("/api/ai/montage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: trimmed,
          aspectRatio,
          templateStyle: selectedTemplate.name,
          dialect,
          speakerMode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || "تعذر توليد المونتاج.");
      }

      const nextProject = buildProjectFromMontagePlan(
        data,
        aspectRatio,
        dialect,
        speakerMode
      );
      onProjectCreated(nextProject);
      onOpenEditor();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          "تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً. يمكنك فتح القالب الجاهز محلياً والعمل دون إنترنت."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenTemplateOffline = (tpl: StudioTemplate) => {
    const project = createSeededProject(tpl.defaultAspect, tpl.defaultDialect);
    project.title = tpl.name;
    onProjectCreated(project);
    onOpenEditor();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Main Creation Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#131A26] p-6 sm:p-8 flex flex-col justify-between">
          <form onSubmit={handleGenerateMontage} className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                توليد مونتاج كامل بالذكاء الاصطناعي
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                اكتب فكرتك، اختر الأبعاد والقالب واللهجة، وسنجهز لك المشاهد والانتقالات والموشن جرافيك والكابتشن المتزامن في خط زمني متكامل.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="montage-idea-input"
                className="block text-sm font-semibold text-slate-200"
              >
                فكرة الفيديو أو الموضوع
              </label>
              <textarea
                id="montage-idea-input"
                rows={3}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="مثال: إعلان مشوق لمقهى جديد في الجزائر العاصمة مع عرض خصم الافتتاح..."
                className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {/* Aspect Ratio Selector */}
            <div className="space-y-2">
              <span className="block text-sm font-semibold text-slate-200">
                أبعاد الفيديو
              </span>
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: "9:16",
                      label: "9:16 ريلز",
                      sub: "تيك توك وشورتس",
                      Icon: Smartphone,
                    },
                    {
                      id: "16:9",
                      label: "16:9 يوتيوب",
                      sub: "عرض أفقي سينمائي",
                      Icon: Monitor,
                    },
                    {
                      id: "1:1",
                      label: "1:1 مربع",
                      sub: "منشورات إنستغرام",
                      Icon: Square,
                    },
                  ] as const
                ).map(({ id, label, sub, Icon }) => {
                  const active = aspectRatio === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAspectRatio(id)}
                      className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-right transition-colors cursor-pointer ${
                        active
                          ? "border-amber-500 bg-amber-500/10 text-white"
                          : "border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <Icon
                          className={`w-4 h-4 ${active ? "text-amber-400" : "text-slate-400"}`}
                        />
                        <span>{label}</span>
                      </div>
                      <span className="text-xs text-slate-400">{sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dialect & Speaker Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label
                  htmlFor="hub-dialect-select"
                  className="block text-sm font-semibold text-slate-200"
                >
                  لغة ولهجة التعليق والكابتشن
                </label>
                <select
                  id="hub-dialect-select"
                  value={dialect}
                  onChange={(e) => setDialect(e.target.value as DialectId)}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                >
                  {DIALECT_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-semibold text-slate-200">
                  نمط السرد الصوتي
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0F17] border border-white/10">
                  <button
                    type="button"
                    onClick={() => setSpeakerMode("single")}
                    className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                      speakerMode === "single"
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    متحدث واحد
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeakerMode("dialogue")}
                    className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                      speakerMode === "dialogue"
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    حوار ثنائي
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={isGenerating}
                className="flex-1 min-w-[220px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري بناء المونتاج والموشن جرافيك...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>توليد مونتاج كامل بضغطة زر</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleOpenTemplateOffline(selectedTemplate)}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Clapperboard className="w-4 h-4 text-amber-400" />
                <span>فتح القالب في المحرر</span>
              </button>
            </div>
          </form>
        </div>

        {/* Selected Template Visual Preview */}
        <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#131A26] overflow-hidden flex flex-col">
          <div className="relative h-64 lg:flex-1 bg-[#0B0F17]">
            <img
              src={selectedTemplate.previewUrl}
              alt={selectedTemplate.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#131A26] via-[#131A26]/30 to-transparent" />
            <div className="absolute bottom-4 right-4 left-4 space-y-1">
              <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold">
                <span>{selectedTemplate.category}</span>
                <span aria-hidden="true">·</span>
                <span>قالب مختار</span>
              </div>
              <h2 className="text-lg font-bold text-white">
                {selectedTemplate.name}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedTemplate.description}
              </p>
            </div>
          </div>

          <div className="p-5 border-t border-white/10 grid grid-cols-3 gap-3 text-center">
            <div className="space-y-0.5">
              <div className="text-xs text-slate-400">الانتقالات</div>
              <div className="text-sm font-bold text-white">8 أنماط</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xs text-slate-400">الكابتشن</div>
              <div className="text-sm font-bold text-white">كاريوكي متزامن</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xs text-slate-400">التصدير</div>
              <div className="text-sm font-bold text-white">فيديو مباشر</div>
            </div>
          </div>
        </div>
      </section>

      {/* Ready Templates Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-400" />
              <span>قوالب جاهزة للبدء الفوري</span>
            </h2>
            <p className="text-xs text-slate-400">
              اختر قالباً لتعبئة الإعدادات أو افتحه مباشرة في المحرر المتقدم
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STUDIO_TEMPLATES.map((tpl) => {
            const isSelected = selectedTemplate.id === tpl.id;
            return (
              <div
                key={tpl.id}
                className={`rounded-xl border overflow-hidden transition-colors flex flex-col justify-between ${
                  isSelected
                    ? "border-amber-500 bg-[#172030]"
                    : "border-white/10 bg-[#131A26] hover:border-white/25"
                }`}
              >
                <div className="relative h-40 bg-[#0B0F17]">
                  <img
                    src={tpl.previewUrl}
                    alt={tpl.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-2.5 right-3 left-3 flex items-center justify-between text-xs text-slate-200 font-semibold">
                    <span>{tpl.category}</span>
                    <Film className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                </div>

                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white">{tpl.name}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-amber-500 text-slate-950"
                          : "bg-white/10 text-slate-200 hover:bg-white/15"
                      }`}
                    >
                      {isSelected ? "محدد" : "تحديد"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenTemplateOffline(tpl)}
                      className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      فتح
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
