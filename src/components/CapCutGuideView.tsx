import { ArrowRight, CheckCircle2, Layers, Sliders } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CAPCUT_SCENES } from '../data/presets';
import { renderAnimationFrame } from '../engine/canvasRenderer';
import { StudioLang, TextProjectConfig } from '../types/studio';

interface CapCutGuideViewProps {
  lang: StudioLang;
  config: TextProjectConfig;
  onGoToEditor: () => void;
}

export function CapCutGuideView({ lang, config, onGoToEditor }: CapCutGuideViewProps) {
  const [chromaIntensity, setChromaIntensity] = useState(45);
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Interactive Chroma Key simulation loop showing green screen removal as intensity increases
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const durationMs = config.durationSec * 1000;
          const t = ((now - start) % durationMs) / durationMs;

          // If intensity >= 28, Chroma Key cleanly removes the green screen; below 28 shows residual green
          const overrideBg = chromaIntensity >= 28 ? 'capcut-test' : 'green';
          renderAnimationFrame(ctx, canvas.width, canvas.height, config, t, {
            overrideBackground: overrideBg,
          });

          if (chromaIntensity > 0 && chromaIntensity < 28) {
            // Partial green keying visualization
            const greenOpacity = Math.max(0, 1 - chromaIntensity / 28);
            ctx.save();
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = `rgba(0, 255, 0, ${greenOpacity.toFixed(2)})`;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [config, chromaIntensity]);

  const steps =
    lang === 'bn'
      ? [
          {
            num: '01.',
            title: 'গ্রিন স্ক্রিন MP4 সেভ করুন',
            body: 'স্টুডিও থেকে আপনার পছন্দের টেক্সট ও অ্যানিমেশন সেট করে "গ্রিন স্ক্রিন MP4 (#00FF00)" হিসেবে রেন্ডার ও ফোনের গ্যালারিতে সেভ করুন।',
          },
          {
            num: '02.',
            title: 'CapCut-এ Overlay হিসেবে আনুন',
            body: 'CapCut অ্যাপ ওপেন করে মূল ভিডিও সিলেক্ট করুন। এরপর নিচের টুলবার থেকে Overlay → Add Overlay ট্যাপ করে গ্যালারি থেকে গ্রিন স্ক্রিন ভিডিওটি নিন।',
          },
          {
            num: '03.',
            title: 'Cutout → Chroma Key চালু করুন',
            body: 'ওভারলে লেয়ারটি সিলেক্ট থাকা অবস্থায় Cutout (বা Remove BG) → Chroma Key অপশনে যান এবং Color Picker দিয়ে সবুজ ব্যাকগ্রাউন্ড (#00FF00) সিলেক্ট করুন।',
          },
          {
            num: '04.',
            title: 'Intensity ও Shadow অ্যাডজাস্ট করুন',
            body: 'Intensity স্লাইডার ৩৫–৫৫ এবং Shadow ১০–২০ এর মধ্যে রাখুন। এতে সবুজ অংশ পুরোপুরি মুছে টেক্সট মূল ভিডিওর ওপর নিখুঁতভাবে বসে যাবে।',
          },
        ]
      : [
          {
            num: '01.',
            title: 'Render & Save Green Screen MP4',
            body: 'Design your animated text in the Studio, export as Green Screen MP4 (#00FF00), and save it directly to your phone gallery or computer.',
          },
          {
            num: '02.',
            title: 'Import as Overlay in CapCut',
            body: 'Open CapCut with your main video on the primary track. Tap Overlay → Add Overlay and pick the rendered MP4 from your gallery.',
          },
          {
            num: '03.',
            title: 'Select Cutout → Chroma Key',
            body: 'With the overlay clip selected, tap Cutout (Remove BG) → Chroma Key and point the Color Picker onto the bright green background.',
          },
          {
            num: '04.',
            title: 'Dial Intensity & Shadow',
            body: 'Set Intensity between 35 and 55 and Shadow around 10–20. The green backdrop disappears cleanly while keeping crisp edges around your typography.',
          },
        ];

  const activeScene = CAPCUT_SCENES[selectedSceneIdx] ?? CAPCUT_SCENES[0];

  return (
    <div className="mx-auto max-w-[1240px] space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#21262D] pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
            {lang === 'bn'
              ? 'ক্যাপকাট ওভারলে ও ক্রোম-কী ওয়ার্কফ্লো'
              : 'CapCut Overlay & Chroma Key Workflow'}
          </h1>
          <p className="max-w-2xl text-sm text-[#8B949E]">
            {lang === 'bn'
              ? 'রেন্ডার করা গ্রিন স্ক্রিন ভিডিও মাত্র ৪টি ধাপে ক্যাপকাটে মূল ভিডিওর ওপর বসান।'
              : 'Place your rendered green-screen text clip over any video in CapCut in four quick steps.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToEditor}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#28303D] bg-[#141820] px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#1D232E]"
        >
          <span>{lang === 'bn' ? 'স্টুডিওতে ফিরে যান' : 'Back to Studio'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: 4 Editorial Steps */}
        <div className="lg:col-span-7 space-y-4">
          {steps.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-[#21262D] bg-[#141820] p-5 transition-colors hover:border-[#2E3642]"
            >
              <div className="flex items-start gap-4">
                <span className="font-mono-tabular text-sm font-semibold text-[#FF5733] pt-0.5 shrink-0">
                  {step.num}
                </span>
                <div className="space-y-1.5">
                  <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                    {step.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#9DA7B3]">{step.body}</p>
                </div>
              </div>
            </div>
          ))}

          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs sm:text-sm text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>
              {lang === 'bn'
                ? 'টিপস: টেক্সটে সবুজ রঙ থাকলে এক্সপোর্ট সেটিংস থেকে "ব্লু স্ক্রিন MP4 (#0000FF)" নির্বাচন করুন।'
                : 'Pro Tip: If your text itself uses green colors, export with Blue Screen MP4 (#0000FF) instead.'}
            </span>
          </div>
        </div>

        {/* Right: Interactive CapCut Chroma Key Simulator */}
        <div className="lg:col-span-5 rounded-xl border border-[#21262D] bg-[#141820] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-[#FF5733]" />
              <span>
                {lang === 'bn' ? 'লাইভ ক্রোম-কী সিমুলেটর' : 'Live Chroma Key Simulator'}
              </span>
            </div>
            <span className="font-mono-tabular text-xs text-[#8B949E]">
              {chromaIntensity >= 28
                ? lang === 'bn'
                  ? 'কী-আউট সক্রিয়'
                  : 'Keyed Clean'
                : lang === 'bn'
                  ? 'গ্রিন স্ক্রিন দৃশ্যমান'
                  : 'Raw Green Screen'}
            </span>
          </div>

          <div className="relative aspect-[9/16] max-h-[380px] mx-auto overflow-hidden rounded-lg border border-[#28303D]">
            <img
              src={activeScene.imageUrl}
              alt={lang === 'bn' ? activeScene.labelBn : activeScene.labelEn}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <canvas
              ref={canvasRef}
              width={540}
              height={960}
              className="relative z-10 h-full w-full"
            />
          </div>

          {/* CapCut Chroma Intensity Control */}
          <div className="space-y-2 pt-2 border-t border-[#21262D]">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#E6EDF3]">
                <Sliders className="h-3.5 w-3.5 text-[#FF5733]" />
                {lang === 'bn' ? 'CapCut Chroma Key Intensity' : 'CapCut Chroma Key Intensity'}
              </span>
              <span className="font-mono-tabular font-semibold text-white">{chromaIntensity}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={chromaIntensity}
              onChange={(e) => setChromaIntensity(Number(e.target.value))}
              className="studio-slider w-full"
            />
            <p className="text-[11px] text-[#8B949E]">
              {lang === 'bn'
                ? 'স্লাইডার ডানে টেনে দেখুন কিভাবে গ্রিন স্ক্রিন সরে গিয়ে টেক্সট ভিডিওর ওপর বসে।'
                : 'Drag the slider to simulate removing the green screen in CapCut.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {CAPCUT_SCENES.map((scene, idx) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => setSelectedSceneIdx(idx)}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedSceneIdx === idx
                    ? 'bg-[#252C38] text-white'
                    : 'bg-[#0D1015] text-[#8B949E] hover:text-white'
                }`}
              >
                {lang === 'bn' ? scene.labelBn : scene.labelEn}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
