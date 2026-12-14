import { Film, Layers, Maximize2, Minimize2, Sparkles, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { CloudTemplateRecord, StudioLang, TextProjectConfig } from '../types/studio';

interface ScriptIdea {
  title: string;
  overlayText: string;
  recommendedAnimation: TextProjectConfig['animationId'];
  recommendedAudio: TextProjectConfig['audioPresetId'];
  hookNote: string;
}

interface FloatingBubbleOverlayProps {
  lang: StudioLang;
  isFloatingMode: boolean;
  onExitFloatingMode: () => void;
  templates: CloudTemplateRecord[];
  onApplyTemplate: (tpl: CloudTemplateRecord) => void;
  onApplyScriptIdea: (patch: Partial<TextProjectConfig>) => void;
  onQuickExportAlpha: () => void;
}

export function FloatingBubbleOverlay({
  lang,
  isFloatingMode,
  onExitFloatingMode,
  templates,
  onApplyTemplate,
  onApplyScriptIdea,
  onQuickExportAlpha,
}: FloatingBubbleOverlayProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [tab, setTab] = useState<'templates' | 'ai'>('templates');
  const [topic, setTopic] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<ScriptIdea[]>([]);

  if (!isFloatingMode) {
    // Persistent compact corner launcher button
    return (
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          onExitFloatingMode();
        }}
        className="hidden"
        aria-hidden="true"
      />
    );
  }

  const handleGenerate = async () => {
    if (!topic.trim()) return;
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          language: lang,
          tone: 'Viral CapCut Reels Hook',
        }),
      });
      const data = (await res.json()) as { ideas?: ScriptIdea[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'AI generation failed.');
      }
      setIdeas(data.ideas || []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI scripts.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      {/* Simulated CapCut Background Workspace Indicator */}
      <div className="pointer-events-auto fixed bottom-20 right-4 md:bottom-6 md:right-6 flex flex-col items-end gap-3">
        {isOpen && (
          <div className="w-[min(92vw,370px)] rounded-2xl border border-[#2D3643] bg-[#12161D]/95 backdrop-blur-xl shadow-2xl overflow-hidden">
            {/* Compact Window Header */}
            <div className="flex items-center justify-between border-b border-[#21262D] px-4 py-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#FF5733]" />
                <span className="font-display text-sm font-semibold text-white">
                  {lang === 'bn' ? 'কমপ্যাক্ট ওভারলে প্যানেল' : 'Compact Overlay Window'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onExitFloatingMode}
                  title={lang === 'bn' ? 'ফুল স্টুডিওতে ফিরুন' : 'Expand to Full Studio'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8B949E] hover:bg-[#1E242E] hover:text-white"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title={lang === 'bn' ? 'মিনিমাইজ করুন' : 'Minimize to Bubble'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8B949E] hover:bg-[#1E242E] hover:text-white"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Compact Tabs: Pre-made Templates | AI Script Generator */}
            <div className="grid grid-cols-2 gap-1 border-b border-[#21262D] p-1.5">
              <button
                type="button"
                onClick={() => setTab('templates')}
                className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                  tab === 'templates'
                    ? 'bg-[#252C38] text-white'
                    : 'text-[#8B949E] hover:text-white'
                }`}
              >
                {lang === 'bn' ? 'প্রি-মেইড টেম্পলেট' : 'Pre-made Templates'}
              </button>
              <button
                type="button"
                onClick={() => setTab('ai')}
                className={`min-h-[38px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === 'ai' ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5 text-[#FF5733]" />
                <span>{lang === 'bn' ? 'AI স্ক্রিপ্ট' : 'AI Script'}</span>
              </button>
            </div>

            {/* Compact Content Body */}
            <div className="max-h-[320px] overflow-y-auto p-3.5 space-y-2.5">
              {tab === 'templates' && (
                <>
                  {templates.slice(0, 6).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onApplyTemplate(tpl)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#242B36] bg-[#181D26] p-3 text-left hover:border-[#FF5733]/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {tpl.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8B949E] truncate">
                          {tpl.text.replace(/\n/g, ' ')}
                        </div>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#FF5733] shrink-0">
                        {tpl.aspectRatio}
                      </span>
                    </button>
                  ))}
                </>
              )}

              {tab === 'ai' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder={
                        lang === 'bn' ? 'ভিডিওর বিষয় লিখুন...' : 'Enter video topic...'
                      }
                      className="flex-1 rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-xs text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={loadingAi || !topic.trim()}
                      onClick={handleGenerate}
                      className="min-h-[38px] rounded-lg bg-[#FF5733] px-3 py-2 text-xs font-semibold text-white hover:bg-[#E84926] disabled:opacity-50"
                    >
                      {loadingAi ? '...' : lang === 'bn' ? 'তৈরি' : 'Go'}
                    </button>
                  </div>

                  {aiError && (
                    <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200">
                      {aiError}
                    </p>
                  )}

                  {ideas.map((idea, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        onApplyScriptIdea({
                          text: idea.overlayText,
                          animationId: idea.recommendedAnimation,
                          audioPresetId: idea.recommendedAudio,
                        })
                      }
                      className="w-full rounded-xl border border-[#242B36] bg-[#181D26] p-3 text-left hover:border-[#FF5733]"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <span>{idea.title}</span>
                        <span className="font-mono-tabular text-[10px] text-[#8B949E]">
                          {idea.recommendedAnimation}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-xs text-[#E6EDF3]">
                        {idea.overlayText}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Compact Footer Action */}
            <div className="flex items-center gap-2 border-t border-[#21262D] bg-[#0D1015] p-3">
              <button
                type="button"
                onClick={onQuickExportAlpha}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#FF5733] px-3 py-2 text-xs font-semibold text-white hover:bg-[#E84926]"
              >
                <Film className="h-3.5 w-3.5" />
                <span>
                  {lang === 'bn' ? 'স্বচ্ছ WebM রেন্ডার দিন' : 'Export Alpha WebM'}
                </span>
              </button>
              <button
                type="button"
                onClick={onExitFloatingMode}
                aria-label="Close floating mode"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#28303D] bg-[#181D26] text-[#8B949E] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Floating Bubble Icon (Always visible in Floating Overlay Mode) */}
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-label={lang === 'bn' ? 'ফ্লোটিং ওভারলে খুলুন/বন্ধ করুন' : 'Toggle floating overlay'}
          className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/20 bg-[#FF5733] text-white shadow-xl transition-transform hover:scale-105 active:scale-95"
        >
          <Sparkles className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
