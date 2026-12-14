import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { StudioLang } from '../types/studio';

interface MobileSpecViewProps {
  lang: StudioLang;
}

function CopyBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="rounded-xl border border-[#21262D] bg-[#141820] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#21262D] px-4 py-2.5">
        <span className="text-xs font-semibold text-[#E6EDF3]">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#28303D] bg-[#191E28] px-2.5 py-1 text-xs text-[#C9D1D9] hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono-tabular text-xs leading-relaxed text-[#9DA7B3]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MobileSpecView({ lang }: MobileSpecViewProps) {
  const [stack, setStack] = useState<'android-kotlin' | 'flutter' | 'react-native'>('android-kotlin');

  const androidManifest = `<!-- Floating Overlay Window + Media Gallery + Internet Sync -->
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"
  android:maxSdkVersion="28" />
<uses-permission android:name="android.permission.INTERNET" />

<service
  android:name=".overlay.FloatingOverlayService"
  android:enabled="true"
  android:exported="false"
  android:foregroundServiceType="mediaProjection" />`;

  const androidFloatingKotlin = `// FloatingOverlayService.kt (Background Floating Bubble + Compact Window)
class FloatingOverlayService : Service() {
  private lateinit var windowManager: WindowManager
  private lateinit var bubbleView: View

  override fun onCreate() {
    super.onCreate()
    windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.END
      x = 24; y = 260
    }
    bubbleView = LayoutInflater.from(this).inflate(R.layout.floating_bubble, null)
    bubbleView.setOnClickListener { toggleCompactOverlayPanel() }
    windowManager.addView(bubbleView, params)
  }
}`;

  const ffmpegTransparentCmd = `# Transparent Alpha WebM (VP9 yuva420p) + Audio Mix
ffmpeg -y -framerate 30 -i frame_%04d.png -i audio.wav \\
  -c:v libvpx-vp9 -pix_fmt yuva420p -crf 24 -b:v 0 -auto-alt-ref 0 \\
  -c:a libopus -b:a 128k -shortest overlay_alpha.webm

# Transparent Alpha MOV (RGBA) for CapCut Desktop/iOS
ffmpeg -y -framerate 30 -i frame_%04d.png -i audio.wav \\
  -c:v png -pix_fmt rgba -c:a aac -b:a 192k -shortest overlay_alpha.mov`;

  const firestoreAndroidSync = `// TemplateRepository.kt — Cloud Sync without App Update
val db = Firebase.firestore
fun listenTemplates(onUpdate: (List<CloudTemplate>) -> Unit): ListenerRegistration {
  return db.collection("templates")
    .whereEqualTo("isPublic", true)
    .limit(30)
    .addSnapshotListener { snap, err ->
      if (err != null || snap == null) return@addSnapshotListener
      onUpdate(snap.toObjects(CloudTemplate::class.java))
    }
}`;

  const flutterSnippet = `// pubspec.yaml: ffmpeg_kit_flutter_min_gpl + flutter_overlay_window + cloud_firestore + gal
import 'package:ffmpeg_kit_flutter_min_gpl/ffmpeg_kit.dart';
import 'package:gal/gal.dart';

Future<void> renderTransparentWebm(String frames, String audio, String out) async {
  final cmd = '-y -framerate 30 -i "\$frames" -i "\$audio" '
      '-c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0 -c:a libopus -shortest "\$out"';
  final session = await FFmpegKit.execute(cmd);
  if ((await session.getReturnCode())?.isValueSuccess() == true) {
    await Gal.putVideo(out, album: 'ChromaType');
  }
}`;

  const rnSnippet = `// npm i ffmpeg-kit-react-native @react-native-firebase/firestore react-native-floating-bubble
import { FFmpegKit, ReturnCode } from 'ffmpeg-kit-react-native';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';

export async function renderAlphaMov(frames: string, audio: string, out: string) {
  const cmd = \`-y -framerate 30 -i "\${frames}" -i "\${audio}" -c:v png -pix_fmt rgba -c:a aac -shortest "\${out}"\`;
  const session = await FFmpegKit.execute(cmd);
  if (ReturnCode.isSuccess(await session.getReturnCode())) {
    await CameraRoll.saveAsset(\`file://\${out}\`, { type: 'video', album: 'ChromaType' });
  }
}`;

  return (
    <div className="mx-auto max-w-[1240px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#21262D] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {lang === 'bn'
              ? 'অ্যান্ড্রয়েড ফ্লোটিং ওভারলে ও মোবাইল আর্কিটেকচার'
              : 'Android Floating Overlay & Mobile Architecture'}
          </h1>
          <p className="max-w-2xl text-sm text-[#8B949E]">
            {lang === 'bn'
              ? 'ফ্লোটিং উইন্ডো সার্ভিস (SYSTEM_ALERT_WINDOW), Firebase Firestore টেম্পলেট সিঙ্ক এবং লোকাল FFmpeg আলফা চ্যানেল রেন্ডারিং কোড।'
              : 'Android SYSTEM_ALERT_WINDOW floating bubble, Firestore live template sync, and FFmpegKit alpha WebM/MOV export code.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#21262D] bg-[#141820] p-1">
          {(
            [
              { id: 'android-kotlin', label: 'Android Kotlin' },
              { id: 'flutter', label: 'Flutter' },
              { id: 'react-native', label: 'React Native' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStack(item.id)}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                stack === item.id ? 'bg-[#FF5733] text-white' : 'text-[#8B949E] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {stack === 'android-kotlin' && (
          <CopyBlock
            title="Android Kotlin — FloatingOverlayService.kt (WindowManager Bubble)"
            code={androidFloatingKotlin}
          />
        )}
        {stack === 'flutter' && (
          <CopyBlock
            title="Flutter — FFmpegKit Alpha WebM + Gal Save"
            code={flutterSnippet}
          />
        )}
        {stack === 'react-native' && (
          <CopyBlock
            title="React Native — FFmpegKit Alpha MOV + CameraRoll"
            code={rnSnippet}
          />
        )}

        <CopyBlock
          title={
            lang === 'bn'
              ? 'FFmpeg স্বচ্ছ WebM ও MOV রেন্ডার কমান্ড (অডিওসহ)'
              : 'FFmpeg Transparent WebM & MOV Commands (with Audio)'
          }
          code={ffmpegTransparentCmd}
        />

        <CopyBlock
          title="AndroidManifest.xml — Overlay & Gallery Permissions"
          code={androidManifest}
        />

        <CopyBlock
          title="Firestore Cloud Sync — Real-time Templates Listener"
          code={firestoreAndroidSync}
        />
      </div>
    </div>
  );
}
