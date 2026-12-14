import {
  Check,
  Code2,
  Eye,
  EyeOff,
  FileUp,
  Film,
  ImagePlus,
  Info,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Play,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PROJECT_CONFIG } from '../data/presets';
import { compressImageFileToDataUrl } from '../firebase/materialService';
import { ADMIN_EMAIL, getRemainingDays } from '../firebase/userSubscriptionService';
import {
  AdminMotionTemplateRecord,
  AspectRatio,
  MaterialAssetRecord,
  SavedExportRecord,
  StudioLang,
  UserPlanType,
  UserSubscriptionRecord,
} from '../types/studio';
import {
  buildCustomizableEffectDocument,
  extractDefaultTextFromHtml,
  parseUploadedHtmlFile,
} from '../utils/htmlEffectBuilder';

interface ImpactInsight {
  parameter: string;
  whatChangesInVideo: string;
}

interface EditableElementInfo {
  slotId: string;
  label: string;
  defaultText: string;
}

interface AiAnalysisResult {
  suggestedTitle: string;
  summary: string;
  extractedDefaultText: string;
  editableElements?: EditableElementInfo[];
  fixedHtml: string;
  fixedCss: string;
  fixedJs: string;
  impactInsights: ImpactInsight[];
}

type AdminSectionTab = 'templates' | 'materials_videos' | 'permissions' | 'manage';

interface AdminPanelViewProps {
  lang: StudioLang;
  user: User | null;
  cloudTemplates: AdminMotionTemplateRecord[];
  materials: MaterialAssetRecord[];
  videos: SavedExportRecord[];
  allUsers: UserSubscriptionRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveToCloud: (payload: {
    id?: string;
    title: string;
    category: AdminMotionTemplateRecord['category'];
    aspectRatio: AspectRatio;
    htmlCode: string;
    cssCode: string;
    jsCode: string;
    isPublic: boolean;
  }) => Promise<string>;
  onDeleteFromCloud: (id: string) => Promise<void>;
  onSaveMaterial: (payload: {
    title: string;
    kind: 'photo' | 'material';
    aspectRatio: AspectRatio;
    imageDataUrl: string;
  }) => Promise<string>;
  onDeleteMaterial: (id: string) => Promise<void>;
  onGrantUserPlan: (targetUid: string, planType: UserPlanType) => Promise<void>;
  onLaunchEffectOnWebsite: (item: AdminMotionTemplateRecord) => void;
  onUploadVideoRecord: (record: SavedExportRecord) => Promise<void>;
  onDeleteVideoRecord: (id: string) => Promise<void>;
}

const LOCAL_DRAFTS_KEY = 'chromatypestudio_admin_motion_local_v1';
const ACTIVE_DRAFT_KEY = 'chromatypestudio_admin_active_draft_v1';
const ADMIN_SESSION_KEY = 'chromatypestudio_admin_unlocked_uid_v1';

const DEFAULT_STARTER_HTML = `<div class="stage">
  <h1 id="fx-main-text" data-fx-label="Main Headline" class="motion-title">
    স্বপ্ন দেখো বড়,<br>শুরু করো আজই!
  </h1>
</div>`;

const DEFAULT_STARTER_CSS = `body {
  margin: 0;
  height: 100vh;
  display: grid;
  place-items: center;
  background: transparent;
  font-family: var(--fx-font-family, 'Baloo Da 2', 'Hind Siliguri', sans-serif);
  overflow: hidden;
}
.stage { text-align: center; padding: 24px; }
.motion-title {
  margin: 0;
  font-size: var(--fx-font-size, 46px);
  line-height: 1.25;
  color: var(--fx-text-color, #ffe600);
  text-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
}`;

const DEFAULT_STARTER_JS = `const title = document.getElementById('fx-main-text');
if (title) {
  title.style.transition = 'transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1)';
  title.style.transform = 'scale(1.04)';
}`;

function loadLocalTemplates(): AdminMotionTemplateRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AdminMotionTemplateRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatPlanLabel(plan: UserPlanType, lang: StudioLang): string {
  switch (plan) {
    case 'monthly_1':
      return lang === 'bn' ? '১ মাস (৳২০)' : '1 Month (৳20)';
    case 'monthly_2':
      return lang === 'bn' ? '২ মাস (৳৪০)' : '2 Months (৳40)';
    case 'monthly_3':
      return lang === 'bn' ? '৩ মাস (৳৫০)' : '3 Months (৳50)';
    case 'trial':
      return lang === 'bn' ? '৭ দিন ট্রায়াল' : '7-Day Trial';
    default:
      return lang === 'bn' ? 'মেয়াদ শেষ' : 'Expired';
  }
}

export function AdminPanelView({
  lang,
  user,
  cloudTemplates,
  materials,
  videos,
  allUsers,
  onSignIn,
  onSignOut,
  onSaveToCloud,
  onDeleteFromCloud,
  onSaveMaterial,
  onDeleteMaterial,
  onGrantUserPlan,
  onLaunchEffectOnWebsite,
  onUploadVideoRecord,
  onDeleteVideoRecord,
}: AdminPanelViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoUploadRef = useRef<HTMLInputElement | null>(null);
  const materialInputRef = useRef<HTMLInputElement | null>(null);
  const lastAnalyzedSigRef = useRef<string>('');

  const [activeTab, setActiveTab] = useState<AdminSectionTab>('templates');

  // Admin security gate state (Google Login + Admin Passcode)
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [showPasscode, setShowPasscode] = useState<boolean>(false);
  const [verifyingPasscode, setVerifyingPasscode] = useState<boolean>(false);
  const [authGateError, setAuthGateError] = useState<string | null>(null);
  const [passcodeVerifiedForUid, setPasscodeVerifiedForUid] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY);
    } catch {
      return null;
    }
  });

  // Template state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY) || 'null');
      return saved?.title || 'বাংলা কাইনেটিক হুক';
    } catch {
      return 'বাংলা কাইনেটিক হুক';
    }
  });
  const [category, setCategory] = useState<AdminMotionTemplateRecord['category']>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY) || 'null');
      return saved?.category || 'reels';
    } catch {
      return 'reels';
    }
  });
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY) || 'null');
      return saved?.aspectRatio || '9:16';
    } catch {
      return '9:16';
    }
  });

  const [htmlCode, setHtmlCode] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY) || 'null');
      return saved?.htmlCode ?? DEFAULT_STARTER_HTML;
    } catch {
      return DEFAULT_STARTER_HTML;
    }
  });
  const [cssCode, setCssCode] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY) || 'null');
      return saved?.cssCode ?? DEFAULT_STARTER_CSS;
    } catch {
      return DEFAULT_STARTER_CSS;
    }
  });
  const [jsCode, setJsCode] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY) || 'null');
      return saved?.jsCode ?? DEFAULT_STARTER_JS;
    } catch {
      return DEFAULT_STARTER_JS;
    }
  });

  const [videoGoal, setVideoGoal] = useState<string>('');
  const [analyzingAi, setAnalyzingAi] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AiAnalysisResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [previewBg, setPreviewBg] = useState<'checker' | 'dark'>('dark');
  const [replaySeed, setReplaySeed] = useState<number>(0);
  const [localTemplates, setLocalTemplates] = useState<AdminMotionTemplateRecord[]>(loadLocalTemplates);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Materials & Videos upload state
  const [materialTitle, setMaterialTitle] = useState<string>('');
  const [materialKind, setMaterialKind] = useState<'photo' | 'material'>('material');
  const [materialAspect, setMaterialAspect] = useState<AspectRatio>('9:16');
  const [uploadingMaterial, setUploadingMaterial] = useState<boolean>(false);
  const [materialNotice, setMaterialNotice] = useState<string | null>(null);
  const [materialError, setMaterialError] = useState<string | null>(null);
  const [videoUploadNotice, setVideoUploadNotice] = useState<string | null>(null);

  // Permissions state
  const [userSearch, setUserSearch] = useState<string>('');
  const [grantingUid, setGrantingUid] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        ACTIVE_DRAFT_KEY,
        JSON.stringify({ title, category, aspectRatio, htmlCode, cssCode, jsCode }),
      );
    } catch {
      // ignore
    }
  }, [title, category, aspectRatio, htmlCode, cssCode, jsCode]);

  useEffect(() => {
    if (saveError && (title.trim() || htmlCode.trim() || cssCode.trim() || jsCode.trim())) {
      setSaveError(null);
    }
  }, [title, htmlCode, cssCode, jsCode, saveError]);

  const isAuthorizedAdminEmail = Boolean(
    user?.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  const isAdminUnlocked = Boolean(
    isAuthorizedAdminEmail &&
      user &&
      passcodeVerifiedForUid &&
      passcodeVerifiedForUid === user.uid,
  );

  const handleGoogleLogin = async () => {
    setAuthGateError(null);
    try {
      await onSignIn();
    } catch (err) {
      setAuthGateError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'Google লগইন ব্যর্থ হয়েছে। পপআপ ব্লকার বন্ধ করে চেষ্টা করুন।'
            : 'Google sign-in failed. Allow popups and retry.',
      );
    }
  };

  const handleUnlockAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthGateError(null);
    if (!user || !isAuthorizedAdminEmail) {
      setAuthGateError(
        lang === 'bn'
          ? `শুধুমাত্র অনুমোদিত অ্যাডমিন Gmail (${ADMIN_EMAIL}) দিয়ে এই প্যানেল খোলা যাবে।`
          : `Only the authorized Admin Gmail (${ADMIN_EMAIL}) can unlock this panel.`,
      );
      return;
    }
    if (!passcodeInput.trim()) {
      setAuthGateError(lang === 'bn' ? 'অ্যাডমিন পাসওয়ার্ড দিন।' : 'Enter admin password.');
      return;
    }

    setVerifyingPasscode(true);
    try {
      const res = await fetch('/api/admin/verify-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Incorrect admin password.');
      }

      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, user.uid);
      } catch {
        // ignore
      }
      setPasscodeVerifiedForUid(user.uid);
      setPasscodeInput('');
    } catch (err) {
      setAuthGateError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifyingPasscode(false);
    }
  };

  const handleLockAdmin = () => {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    setPasscodeVerifiedForUid(null);
  };

  const handleUploadReadyVideo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoUploadNotice(null);
    const ext = file.name.toLowerCase().endsWith('.webm')
      ? 'webm'
      : file.name.toLowerCase().endsWith('.mov')
        ? 'mov'
        : 'mp4';

    const record: SavedExportRecord = {
      id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: file.name.replace(/\.(mp4|webm|mov|m4v)$/i, '').slice(0, 48) || 'Uploaded Video',
      createdAt: Date.now(),
      format: ext,
      backgroundMode: 'custom',
      width: 0,
      height: 0,
      fps: 30,
      durationSec: 0,
      sizeBytes: file.size,
      renderMs: 0,
      hasAudio: true,
      blob: file,
      configSnapshot: DEFAULT_PROJECT_CONFIG,
    };

    await onUploadVideoRecord(record);
    setVideoUploadNotice(
      lang === 'bn'
        ? `"${record.title}" ভিডিওটি ওয়েবসাইটের ভিডিও সেকশনে আপলোড হয়েছে!`
        : `"${record.title}" uploaded to the Videos section!`,
    );
    e.target.value = '';
  };

  const handleUploadMaterialImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMaterial(true);
    setMaterialNotice(null);
    setMaterialError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const cleanTitle =
        materialTitle.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Material';
      await onSaveMaterial({
        title: cleanTitle,
        kind: materialKind,
        aspectRatio: materialAspect,
        imageDataUrl: dataUrl,
      });
      setMaterialTitle('');
      setMaterialNotice(
        lang === 'bn'
          ? `"${cleanTitle}" মেটেরিয়াল সেকশনে সেভ হয়েছে!`
          : `"${cleanTitle}" uploaded to Materials!`,
      );
    } catch (err) {
      setMaterialError(err instanceof Error ? err.message : 'Failed to upload image material.');
    } finally {
      setUploadingMaterial(false);
      e.target.value = '';
    }
  };

  const handleGrantPlan = async (targetUser: UserSubscriptionRecord, planType: UserPlanType) => {
    setGrantingUid(targetUser.uid);
    setPermissionNotice(null);
    try {
      await onGrantUserPlan(targetUser.uid, planType);
      setPermissionNotice(
        lang === 'bn'
          ? `${targetUser.email}-এর জন্য "${formatPlanLabel(planType, lang)}" চালু করা হয়েছে!`
          : `Updated ${targetUser.email} to ${formatPlanLabel(planType, lang)}!`,
      );
    } catch (err) {
      setPermissionNotice(err instanceof Error ? err.message : 'Failed to update permission.');
    } finally {
      setGrantingUid(null);
    }
  };

  const srcDoc = useMemo(
    () => buildCustomizableEffectDocument(htmlCode, cssCode, jsCode, {}),
    [htmlCode, cssCode, jsCode],
  );

  const runAiAnalysis = async (
    targetHtml: string,
    targetCss: string,
    targetJs: string,
    goal = videoGoal,
  ): Promise<{
    title: string;
    htmlCode: string;
    cssCode: string;
    jsCode: string;
  } | null> => {
    setAnalyzingAi(true);
    setAiError(null);
    try {
      const res = await fetch('/api/analyze-effect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          htmlCode: targetHtml,
          cssCode: targetCss,
          jsCode: targetJs,
          videoGoal: goal,
          language: lang,
        }),
      });
      const data = (await res.json()) as AiAnalysisResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'AI analysis failed.');
      }

      const nextTitle = (data.suggestedTitle || title).slice(0, 80);
      const nextHtml = data.fixedHtml || targetHtml;
      const nextCss = typeof data.fixedCss === 'string' ? data.fixedCss : targetCss;
      const nextJs = typeof data.fixedJs === 'string' ? data.fixedJs : targetJs;

      if (data.suggestedTitle) setTitle(nextTitle);
      if (data.fixedHtml) setHtmlCode(nextHtml);
      if (typeof data.fixedCss === 'string') setCssCode(nextCss);
      if (typeof data.fixedJs === 'string') setJsCode(nextJs);

      lastAnalyzedSigRef.current = `${nextHtml}::${nextCss}::${nextJs}`;
      setAnalysisResult(data);
      setReplaySeed((s) => s + 1);
      return {
        title: nextTitle,
        htmlCode: nextHtml,
        cssCode: nextCss,
        jsCode: nextJs,
      };
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to analyze code.');
      return null;
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleUploadEffectFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseUploadedHtmlFile(raw, file.name);
      setEditingId(undefined);
      setUploadedFilename(file.name);
      setTitle(parsed.title);
      setHtmlCode(parsed.htmlCode);
      setCssCode(parsed.cssCode);
      setJsCode(parsed.jsCode);
      setAnalysisResult(null);
      setAiError(null);
      lastAnalyzedSigRef.current = '';
      setReplaySeed((s) => s + 1);
      e.target.value = '';

      await runAiAnalysis(parsed.htmlCode, parsed.cssCode, parsed.jsCode, videoGoal);
    } catch {
      setAiError(lang === 'bn' ? 'ফাইলটি পড়া যায়নি।' : 'Could not read uploaded file.');
    }
  };

  const resolveAutoTitle = (rawHtml: string, fallbackName?: string | null): string => {
    const titleTagMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleTagMatch && titleTagMatch[1].trim()) {
      return titleTagMatch[1].trim().slice(0, 80);
    }
    const extracted = extractDefaultTextFromHtml(rawHtml).replace(/\s+/g, ' ').trim();
    if (extracted && extracted !== 'আপনার টেক্সট') {
      return extracted.slice(0, 48);
    }
    if (fallbackName) {
      return fallbackName.replace(/\.(html|htm|css|js)$/i, '').slice(0, 80) || 'Motion Effect';
    }
    return `Motion Effect ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  const handleHtmlBoxChange = (nextVal: string) => {
    const looksLikeFullDoc =
      /<!doctype|<html\b/i.test(nextVal) ||
      (/<style\b/i.test(nextVal) && /<script\b/i.test(nextVal));

    if (looksLikeFullDoc && !cssCode.trim() && !jsCode.trim()) {
      const parsed = parseUploadedHtmlFile(nextVal, uploadedFilename || 'Pasted Effect');
      setHtmlCode(parsed.htmlCode);
      if (parsed.cssCode) setCssCode(parsed.cssCode);
      if (parsed.jsCode) setJsCode(parsed.jsCode);
      if (!title.trim()) {
        setTitle(parsed.title || resolveAutoTitle(nextVal, uploadedFilename));
      }
      return;
    }

    setHtmlCode(nextVal);
    if (!title.trim() && nextVal.trim()) {
      setTitle(resolveAutoTitle(nextVal, uploadedFilename));
    }
  };

  const handleAnalyzeAndFixWithAi = () => {
    const effectiveHtml =
      htmlCode.trim() ||
      (cssCode.trim() || jsCode.trim()
        ? '<div class="fx-wrap"><h1 id="fx-main-text">স্বপ্ন দেখো বড়</h1></div>'
        : '');
    if (!effectiveHtml) {
      setAiError(
        lang === 'bn'
          ? 'বিশ্লেষণের জন্য অন্তত HTML, CSS বা JS কোড দিন।'
          : 'Paste HTML, CSS, or JS code first to analyze.',
      );
      return;
    }
    if (!htmlCode.trim()) setHtmlCode(effectiveHtml);
    return runAiAnalysis(effectiveHtml, cssCode, jsCode, videoGoal);
  };

  const handleClearAllCodes = () => {
    setEditingId(undefined);
    setUploadedFilename(null);
    setTitle('');
    setHtmlCode('');
    setCssCode('');
    setJsCode('');
    setVideoGoal('');
    setAnalysisResult(null);
    setAiError(null);
    setSaveMessage(null);
    setSaveError(null);
    lastAnalyzedSigRef.current = '';
    setReplaySeed((s) => s + 1);
  };

  const buildCurrentRecord = (
    id: string,
    source: 'cloud' | 'local',
    override?: { title: string; htmlCode: string; cssCode: string; jsCode: string },
  ): AdminMotionTemplateRecord => ({
    id,
    title: (override?.title ?? title).trim().slice(0, 80) || 'Untitled Motion',
    category,
    aspectRatio,
    htmlCode: override?.htmlCode ?? htmlCode,
    cssCode: override?.cssCode ?? cssCode,
    jsCode: override?.jsCode ?? jsCode,
    isPublic: true,
    authorId: user?.uid || 'local-admin',
    source,
    updatedAt: Date.now(),
  });

  const handleSaveTemplate = async (launchAfterSave = false) => {
    if (!htmlCode.trim() && !cssCode.trim() && !jsCode.trim()) {
      setSaveError(
        lang === 'bn'
          ? 'সেভ করার জন্য অন্তত HTML, CSS বা JavaScript কোড দিন।'
          : 'Please paste HTML, CSS, or JS code before saving.',
      );
      return;
    }

    let resolvedHtml = htmlCode;
    let resolvedCss = cssCode;
    let resolvedJs = jsCode;
    let resolvedTitle = title.trim();

    if (
      /<!doctype|<html\b/i.test(resolvedHtml) ||
      (/<style\b/i.test(resolvedHtml) &&
        /<script\b/i.test(resolvedHtml) &&
        !resolvedCss.trim() &&
        !resolvedJs.trim())
    ) {
      const parsed = parseUploadedHtmlFile(resolvedHtml, uploadedFilename || 'Motion Effect');
      resolvedHtml = parsed.htmlCode;
      if (!resolvedCss.trim() && parsed.cssCode) resolvedCss = parsed.cssCode;
      if (!resolvedJs.trim() && parsed.jsCode) resolvedJs = parsed.jsCode;
      if (!resolvedTitle) resolvedTitle = parsed.title;
      setHtmlCode(resolvedHtml);
      setCssCode(resolvedCss);
      setJsCode(resolvedJs);
    }

    if (!resolvedHtml.trim()) {
      resolvedHtml = '<div class="fx-wrap"><h1 id="fx-main-text">স্বপ্ন দেখো বড়</h1></div>';
      setHtmlCode(resolvedHtml);
    }

    if (!resolvedTitle) {
      resolvedTitle = resolveAutoTitle(resolvedHtml, uploadedFilename);
      setTitle(resolvedTitle);
    }

    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    let effectiveCode = {
      title: resolvedTitle.slice(0, 80),
      htmlCode: resolvedHtml,
      cssCode: resolvedCss,
      jsCode: resolvedJs,
    };

    const currentSig = `${resolvedHtml}::${resolvedCss}::${resolvedJs}`;
    if (currentSig !== lastAnalyzedSigRef.current) {
      const adapted = await runAiAnalysis(resolvedHtml, resolvedCss, resolvedJs, videoGoal);
      if (adapted) {
        effectiveCode = adapted;
      }
    }

    const cleanTitle = effectiveCode.title.trim().slice(0, 80) || 'Untitled Motion';
    const localId = editingId ?? `local_${Date.now()}`;
    const localRecord = buildCurrentRecord(localId, 'local', effectiveCode);

    const nextLocal = [localRecord, ...localTemplates.filter((t) => t.id !== localId)];
    setLocalTemplates(nextLocal);
    try {
      localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify(nextLocal));
    } catch {
      // ignore
    }

    let finalRecord = localRecord;

    if (user) {
      try {
        const cloudId = await onSaveToCloud({
          id: editingId && !editingId.startsWith('local_') ? editingId : undefined,
          title: cleanTitle,
          category,
          aspectRatio,
          htmlCode: effectiveCode.htmlCode,
          cssCode: effectiveCode.cssCode,
          jsCode: effectiveCode.jsCode,
          isPublic: true,
        });
        setEditingId(cloudId);
        finalRecord = buildCurrentRecord(cloudId, 'cloud', effectiveCode);
        setSaveMessage(
          lang === 'bn'
            ? 'টেমপ্লেটটি Firestore ও টেক্সট অ্যানিমেশন সেকশনে লাইভ হয়েছে!'
            : 'Saved to Firestore & live in Text Animations!',
        );
      } catch (err) {
        setSaveError(
          err instanceof Error
            ? `${lang === 'bn' ? 'লোকালে সেভ হয়েছে, Firestore বার্তা: ' : 'Saved locally: '}${err.message}`
            : 'Saved locally.',
        );
      }
    }

    setSaving(false);

    if (launchAfterSave) {
      onLaunchEffectOnWebsite(finalRecord);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleLoadSavedItem = (item: AdminMotionTemplateRecord) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setAspectRatio(item.aspectRatio);
    setHtmlCode(item.htmlCode);
    setCssCode(item.cssCode);
    setJsCode(item.jsCode);
    setReplaySeed((s) => s + 1);
    setActiveTab('templates');
  };

  const handleDeleteSavedItem = async (item: AdminMotionTemplateRecord) => {
    if (item.source === 'cloud') {
      try {
        await onDeleteFromCloud(item.id);
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Failed to delete from Firestore.');
      }
    } else {
      const next = localTemplates.filter((t) => t.id !== item.id);
      setLocalTemplates(next);
      localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify(next));
    }
  };

  const combinedSaved = [...cloudTemplates, ...localTemplates];

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) => u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q),
    );
  }, [allUsers, userSearch]);

  if (!isAdminUnlocked) {
    return (
      <div className="mx-auto max-w-[520px] py-8">
        <div className="rounded-2xl border border-[#28303D] bg-[#141820] p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#FF5733]/30 bg-[#FF5733]/10 text-[#FF5733]">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-xl font-bold text-white">
                {lang === 'bn' ? 'অ্যাডমিন প্যানেল আনলক' : 'Unlock Admin Panel'}
              </h1>
              <p className="text-xs text-[#8B949E] leading-relaxed">
                {lang === 'bn'
                  ? 'টেমপ্লেট, মেটেরিয়াল আপলোড এবং ইউজার পারমিশন নিয়ন্ত্রণের জন্য অ্যাডমিন পাসওয়ার্ড দিন।'
                  : 'Enter the admin password to manage templates, materials, videos, and user plans.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#242B36] bg-[#0D1015] p-4 space-y-3">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">
                    {user.displayName || 'Admin User'}
                  </div>
                  <div className="truncate font-mono-tabular text-[11px] text-[#8B949E]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleLockAdmin();
                    onSignOut();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#28303D] px-2.5 py-1 text-[11px] text-[#C9D1D9] hover:text-white"
                >
                  <LogOut className="h-3 w-3" />
                  <span>{lang === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0D1015] hover:bg-[#E6EDF3]"
              >
                <LogIn className="h-4 w-4" />
                <span>{lang === 'bn' ? 'Google দিয়ে লগইন করুন' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          <form onSubmit={handleUnlockAdmin} className="space-y-3">
            <label
              htmlFor="admin-passcode-input"
              className="flex items-center gap-2 text-xs font-semibold text-white"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#FF5733]" />
              <span>{lang === 'bn' ? 'অ্যাডমিন পাসওয়ার্ড' : 'Admin Password'}</span>
            </label>

            <div className="relative">
              <input
                id="admin-passcode-input"
                type={showPasscode ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder={lang === 'bn' ? 'পাসওয়ার্ড লিখুন...' : 'Enter password...'}
                className="w-full rounded-xl border border-[#28303D] bg-[#0D1015] px-4 py-3 pr-11 text-sm text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((s) => !s)}
                aria-label={showPasscode ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8B949E] hover:text-white"
              >
                {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {authGateError && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                {authGateError}
              </p>
            )}

            <button
              type="submit"
              disabled={verifyingPasscode}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF5733] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E84926] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {verifyingPasscode
                  ? lang === 'bn'
                    ? 'যাচাই হচ্ছে...'
                    : 'Verifying...'
                  : lang === 'bn'
                    ? 'আনলক করুন'
                    : 'Unlock Admin Panel'}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminSectionTab; label: string; icon: typeof Code2 }> = [
    {
      id: 'templates',
      label: lang === 'bn' ? '১. টেক্সট অ্যানিমেশন কোড' : '1. Text Animations',
      icon: Code2,
    },
    {
      id: 'materials_videos',
      label: lang === 'bn' ? '২. ফটো, মেটেরিয়াল ও ভিডিও' : '2. Materials & Videos',
      icon: ImagePlus,
    },
    {
      id: 'permissions',
      label: lang === 'bn' ? `৩. ইউজার পারমিশন (${allUsers.length})` : `3. Permissions (${allUsers.length})`,
      icon: Users,
    },
    {
      id: 'manage',
      label: lang === 'bn' ? '৪. সেভ করা আইটেম' : '4. Saved Items',
      icon: Layers,
    },
  ];

  return (
    <div className="mx-auto max-w-[1380px] space-y-6">
      {/* Clean Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#21262D] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            {lang === 'bn' ? 'অ্যাডমিন কন্ট্রোল প্যানেল' : 'Admin Control Panel'}
          </h1>
          <p className="text-xs text-[#8B949E]">
            {lang === 'bn'
              ? 'প্রতিটি কাজের জন্য আলাদা সেকশন — কোড, ছবি/মেটেরিয়াল, ভিডিও ও ইউজার পারমিশন'
              : 'Dedicated sections for Text Animations, Materials/Videos, User Permissions & Management'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLockAdmin}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#141820] px-3.5 py-1.5 text-xs font-medium text-[#C9D1D9] hover:border-red-500/40 hover:text-white"
        >
          <Lock className="h-3.5 w-3.5 text-[#FF5733]" />
          <span>{lang === 'bn' ? 'লক করুন' : 'Lock'}</span>
        </button>
      </div>

      {/* Section Switcher Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#FF5733] bg-[#FF5733]/15 text-white'
                  : 'border-[#21262D] bg-[#141820] text-[#8B949E] hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF5733]' : ''}`} />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: TEXT ANIMATIONS (HTML/CSS/JS) */}
      {activeTab === 'templates' && (
        <div className="space-y-5">
          {/* Upload .html + AI Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-xl border border-[#21262D] bg-[#141820] p-4">
            <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-lg border border-dashed border-[#364152] bg-[#0D1015] p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <FileUp className="h-4 w-4 text-[#FF5733]" />
                  <span>
                    {lang === 'bn' ? 'HTML টেমপ্লেট ফাইল আপলোড' : 'Upload HTML Effect File'}
                  </span>
                </div>
                <p className="text-xs text-[#8B949E]">
                  {uploadedFilename
                    ? `${lang === 'bn' ? 'লোড হয়েছে:' : 'Loaded:'} ${uploadedFilename}`
                    : lang === 'bn'
                      ? '.html ফাইল দিন বা নিচের বক্সে সরাসরি কোড লিখুন।'
                      : 'Upload an .html file or paste code directly in the boxes below.'}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm,.css,.js"
                onChange={handleUploadEffectFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#252C38] px-4 py-2 text-xs font-semibold text-white hover:bg-[#313A4A]"
              >
                <FileUp className="h-4 w-4 text-[#FF5733]" />
                <span>{lang === 'bn' ? '.html ফাইল বেছে নিন' : 'Choose .html File'}</span>
              </button>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-3 rounded-lg border border-[#242B36] bg-[#0D1015] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Wand2 className="h-4 w-4 text-[#FF5733]" />
                  <span>{lang === 'bn' ? 'AI অটো-ফিক্স' : 'AI Auto-Fix'}</span>
                </div>
                <button
                  type="button"
                  onClick={handleClearAllCodes}
                  className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>{lang === 'bn' ? 'সবগুলো কোড কাটুন' : 'Clear All'}</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={videoGoal}
                  onChange={(e) => setVideoGoal(e.target.value)}
                  placeholder={
                    lang === 'bn' ? 'ভিডিওর ধরন (ঐচ্ছিক, যেমন: রিলস)...' : 'Goal (optional)...'
                  }
                  className="flex-1 rounded-lg border border-[#28303D] bg-[#141820] px-3 py-2 text-xs text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={analyzingAi}
                  onClick={handleAnalyzeAndFixWithAi}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#FF5733] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E84926] disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {analyzingAi
                      ? lang === 'bn'
                        ? 'বিশ্লেষণ চলছে...'
                        : 'Analyzing...'
                      : lang === 'bn'
                        ? 'AI দিয়ে ফিক্স করুন'
                        : 'Analyze & Fix'}
                  </span>
                </button>
              </div>
              {aiError && <p className="text-xs text-red-300">{aiError}</p>}
            </div>
          </div>

          {analysisResult && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-start gap-2.5">
              <Info className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              <p className="text-xs text-[#E6EDF3] leading-relaxed">{analysisResult.summary}</p>
            </div>
          )}

          {/* Code Boxes & Live Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-[#21262D] bg-[#141820] p-4">
                <div className="sm:col-span-6 space-y-1">
                  <label htmlFor="admin-tpl-title" className="block text-xs font-medium text-[#8B949E]">
                    {lang === 'bn' ? 'টেমপ্লেটের নাম' : 'Template Title'}
                  </label>
                  <input
                    id="admin-tpl-title"
                    type="text"
                    maxLength={80}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-sm text-white focus:border-[#FF5733] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="admin-tpl-cat" className="block text-xs font-medium text-[#8B949E]">
                    {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
                  </label>
                  <select
                    id="admin-tpl-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AdminMotionTemplateRecord['category'])}
                    className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-sm text-white"
                  >
                    <option value="reels">Reels</option>
                    <option value="vlog">Vlog</option>
                    <option value="lyrics">Lyrics</option>
                    <option value="promo">Promo</option>
                    <option value="quotes">Quotes</option>
                  </select>
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="admin-tpl-ratio" className="block text-xs font-medium text-[#8B949E]">
                    {lang === 'bn' ? 'রেশিও' : 'Ratio'}
                  </label>
                  <select
                    id="admin-tpl-ratio"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-sm text-white"
                  >
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                    <option value="16:9">16:9</option>
                  </select>
                </div>
              </div>

              {/* HTML Box */}
              <div className="rounded-xl border border-[#21262D] bg-[#141820] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#21262D] px-4 py-2">
                  <span className="text-xs font-semibold text-white">1. HTML</span>
                  <div className="flex items-center gap-3">
                    {htmlCode && (
                      <button
                        type="button"
                        onClick={() => setHtmlCode('')}
                        className="text-xs text-red-300/80 hover:text-red-200"
                      >
                        {lang === 'bn' ? 'কাটুন' : 'Clear'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy('html', htmlCode)}
                      className="text-xs text-[#8B949E] hover:text-white"
                    >
                      {copiedKey === 'html' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  spellCheck={false}
                  value={htmlCode}
                  onChange={(e) => handleHtmlBoxChange(e.target.value)}
                  className="w-full resize-y bg-[#0B0E13] p-3.5 font-mono-tabular text-xs text-[#E6EDF3] focus:outline-none"
                />
              </div>

              {/* CSS Box */}
              <div className="rounded-xl border border-[#21262D] bg-[#141820] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#21262D] px-4 py-2">
                  <span className="text-xs font-semibold text-white">2. CSS</span>
                  <div className="flex items-center gap-3">
                    {cssCode && (
                      <button
                        type="button"
                        onClick={() => setCssCode('')}
                        className="text-xs text-red-300/80 hover:text-red-200"
                      >
                        {lang === 'bn' ? 'কাটুন' : 'Clear'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy('css', cssCode)}
                      className="text-xs text-[#8B949E] hover:text-white"
                    >
                      {copiedKey === 'css' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  spellCheck={false}
                  value={cssCode}
                  onChange={(e) => setCssCode(e.target.value)}
                  className="w-full resize-y bg-[#0B0E13] p-3.5 font-mono-tabular text-xs text-[#E6EDF3] focus:outline-none"
                />
              </div>

              {/* JS Box */}
              <div className="rounded-xl border border-[#21262D] bg-[#141820] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#21262D] px-4 py-2">
                  <span className="text-xs font-semibold text-white">3. JavaScript</span>
                  <div className="flex items-center gap-3">
                    {jsCode && (
                      <button
                        type="button"
                        onClick={() => setJsCode('')}
                        className="text-xs text-red-300/80 hover:text-red-200"
                      >
                        {lang === 'bn' ? 'কাটুন' : 'Clear'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy('js', jsCode)}
                      className="text-xs text-[#8B949E] hover:text-white"
                    >
                      {copiedKey === 'js' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={4}
                  spellCheck={false}
                  value={jsCode}
                  onChange={(e) => setJsCode(e.target.value)}
                  className="w-full resize-y bg-[#0B0E13] p-3.5 font-mono-tabular text-xs text-[#E6EDF3] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveTemplate(false)}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#28303D] bg-[#191E28] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#232A38] disabled:opacity-60"
                >
                  <Save className="h-4 w-4 text-[#FF5733]" />
                  <span>{saving ? '...' : lang === 'bn' ? 'সেভ করুন' : 'Save Template'}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveTemplate(true)}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#FF5733] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E84926] disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  <span>{lang === 'bn' ? 'সেভ করে চালু করুন' : 'Save & Launch'}</span>
                </button>
              </div>

              {saveMessage && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  {saveMessage}
                </p>
              )}
              {saveError && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                  {saveError}
                </p>
              )}
            </div>

            {/* Right Live Preview */}
            <div className="lg:col-span-5 rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  {lang === 'bn' ? 'লাইভ প্রিভিউ' : 'Live Preview'}
                </span>
                <div className="flex items-center gap-1">
                  {(['dark', 'checker'] as const).map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setPreviewBg(bg)}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-[11px] font-medium ${
                        previewBg === bg ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
                      }`}
                    >
                      {bg === 'checker' ? 'Alpha' : 'Dark'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setReplaySeed((s) => s + 1)}
                    aria-label="Replay animation"
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-[#28303D] bg-[#0D1015] text-[#C9D1D9] hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-center rounded-xl border border-[#242B36] bg-[#090B0E] p-4">
                <div
                  className={`relative overflow-hidden rounded-lg border border-[#30363D] ${
                    previewBg === 'checker' ? 'alpha-checkerboard' : 'bg-[#0D1015]'
                  }`}
                  style={{
                    aspectRatio:
                      aspectRatio === '9:16'
                        ? '9 / 16'
                        : aspectRatio === '16:9'
                          ? '16 / 9'
                          : '1 / 1',
                    height: aspectRatio === '16:9' ? 'auto' : '400px',
                    width: aspectRatio === '16:9' ? '100%' : 'auto',
                    maxWidth: '100%',
                  }}
                >
                  <iframe
                    key={replaySeed}
                    title="Admin Preview"
                    sandbox="allow-scripts"
                    srcDoc={srcDoc}
                    className="h-full w-full border-0 bg-transparent"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: SEPARATE PHOTO/MATERIAL UPLOAD & VIDEO UPLOAD */}
      {activeTab === 'materials_videos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card A: Photo / Material Upload */}
          <div className="rounded-xl border border-[#21262D] bg-[#141820] p-5 space-y-4">
            <div className="space-y-1 border-b border-[#21262D] pb-3">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <ImagePlus className="h-4 w-4 text-[#FF5733]" />
                <span>
                  {lang === 'bn' ? 'ফটো ও মেটেরিয়াল আপলোড' : 'Upload Photo & Material'}
                </span>
              </div>
              <p className="text-xs text-[#8B949E]">
                {lang === 'bn'
                  ? 'এখানে আপলোড করা ছবিগুলো ওয়েবসাইটের "ফটো ও মেটেরিয়াল" সেকশনে এবং কাস্টমাইজারে দেখা যাবে।'
                  : 'Uploaded images appear in the dedicated Photo & Materials section and Customizer.'}
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#8B949E]">
                  {lang === 'bn' ? 'ছবি বা মেটেরিয়ালের নাম' : 'Material Title'}
                </label>
                <input
                  type="text"
                  value={materialTitle}
                  onChange={(e) => setMaterialTitle(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: ডার্ক স্টুডিও ব্যাকগ্রাউন্ড...' : 'e.g. Dark Studio Backdrop'}
                  className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-sm text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#8B949E]">
                    {lang === 'bn' ? 'ধরন' : 'Type'}
                  </label>
                  <select
                    value={materialKind}
                    onChange={(e) => setMaterialKind(e.target.value as 'photo' | 'material')}
                    className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-sm text-white"
                  >
                    <option value="material">{lang === 'bn' ? 'মেটেরিয়াল' : 'Material'}</option>
                    <option value="photo">{lang === 'bn' ? 'ফটো ব্যাকগ্রাউন্ড' : 'Photo'}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#8B949E]">
                    {lang === 'bn' ? 'রেশিও' : 'Ratio'}
                  </label>
                  <select
                    value={materialAspect}
                    onChange={(e) => setMaterialAspect(e.target.value as AspectRatio)}
                    className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-sm text-white"
                  >
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                    <option value="16:9">16:9</option>
                  </select>
                </div>
              </div>

              <input
                ref={materialInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadMaterialImage}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingMaterial}
                onClick={() => materialInputRef.current?.click()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF5733] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E84926] disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" />
                <span>
                  {uploadingMaterial
                    ? lang === 'bn'
                      ? 'আপলোড হচ্ছে...'
                      : 'Uploading...'
                    : lang === 'bn'
                      ? 'ছবি / মেটেরিয়াল বেছে নিন'
                      : 'Choose Image File'}
                </span>
              </button>

              {materialNotice && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  {materialNotice}
                </p>
              )}
              {materialError && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                  {materialError}
                </p>
              )}
            </div>
          </div>

          {/* Card B: Ready Video Upload */}
          <div className="rounded-xl border border-[#21262D] bg-[#141820] p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="space-y-1 border-b border-[#21262D] pb-3">
                <div className="flex items-center gap-2 text-base font-bold text-white">
                  <Film className="h-4 w-4 text-[#FF5733]" />
                  <span>
                    {lang === 'bn' ? 'রেডি ভিডিও আপলোড (.mp4 / .webm)' : 'Upload Ready Video'}
                  </span>
                </div>
                <p className="text-xs text-[#8B949E]">
                  {lang === 'bn'
                    ? 'আপলোড করা ভিডিওগুলো ওয়েবসাইটের "ভিডিও সমূহ" সেকশনে দেখা যাবে।'
                    : 'Uploaded videos appear directly in the Videos section on the website.'}
                </p>
              </div>
              <p className="text-xs text-[#9DA7B3] pt-2">
                {lang === 'bn'
                  ? 'MP4, WebM অথবা MOV ফরম্যাটের ভিডিও সরাসরি ডিভাইস থেকে আপলোড করতে নিচের বাটনে ক্লিক করুন।'
                  : 'Select an MP4, WebM, or MOV file from your device.'}
              </p>
            </div>

            <div className="space-y-3 pt-4">
              <input
                ref={videoUploadRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                onChange={handleUploadReadyVideo}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => videoUploadRef.current?.click()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#252C38] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#313A4A]"
              >
                <Film className="h-4 w-4 text-[#FF5733]" />
                <span>{lang === 'bn' ? 'ভিডিও ফাইল আপলোড করুন' : 'Select Video File'}</span>
              </button>

              {videoUploadNotice && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{videoUploadNotice}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: USER GMAIL & MONTHLY PERMISSIONS */}
      {activeTab === 'permissions' && (
        <div className="rounded-xl border border-[#21262D] bg-[#141820] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#21262D] pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {lang === 'bn'
                  ? 'ইউজার Gmail ও মাসিক পারমিশন'
                  : 'User Gmail Accounts & Monthly Permissions'}
              </h2>
              <p className="text-xs text-[#8B949E]">
                {lang === 'bn'
                  ? 'সাইনআপ করা প্রতিটি ইউজারের Gmail এখান থেকে দেখে ১ মাস (৳২০), ২ মাস (৳৪০), ৩ মাস (৳৫০) পারমিশন দিন।'
                  : 'View signed-up Gmail accounts and grant 1 Month (৳20), 2 Months (৳40), or 3 Months (৳50).'}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B949E]" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={lang === 'bn' ? 'Gmail দিয়ে খুঁজুন...' : 'Search by Gmail...'}
                className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] py-2 pl-9 pr-3 text-xs text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
              />
            </div>
          </div>

          {permissionNotice && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              {permissionNotice}
            </div>
          )}

          {filteredUsers.length === 0 ? (
            <p className="rounded-xl border border-[#21262D] bg-[#0D1015] p-6 text-center text-xs text-[#8B949E]">
              {lang === 'bn'
                ? 'এখনো কোনো ইউজার Google দিয়ে সাইনআপ করেনি।'
                : 'No signed-up users found yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredUsers.map((u) => {
                const daysLeft = getRemainingDays(u.expiresAtMs);
                const active = u.planStatus === 'active' && daysLeft > 0;
                const busy = grantingUid === u.uid;
                return (
                  <div
                    key={u.uid}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-[#242B36] bg-[#0D1015] p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-sm font-semibold text-white">
                          {u.email}
                        </span>
                        <span
                          className={`font-mono-tabular text-[11px] font-semibold ${
                            active ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          · {formatPlanLabel(u.planType, lang)} ({daysLeft}{' '}
                          {lang === 'bn' ? 'দিন বাকি' : 'days left'})
                        </span>
                      </div>
                      <div className="text-xs text-[#8B949E]">{u.displayName}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGrantPlan(u, 'monthly_1')}
                        className="min-h-[34px] rounded-lg border border-[#28303D] bg-[#141820] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#FF5733] disabled:opacity-50"
                      >
                        {lang === 'bn' ? '১ মাস (৳২০)' : '1M (৳20)'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGrantPlan(u, 'monthly_2')}
                        className="min-h-[34px] rounded-lg border border-[#28303D] bg-[#141820] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#FF5733] disabled:opacity-50"
                      >
                        {lang === 'bn' ? '২ মাস (৳৪০)' : '2M (৳40)'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGrantPlan(u, 'monthly_3')}
                        className="min-h-[34px] rounded-lg bg-[#FF5733] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E84926] disabled:opacity-50"
                      >
                        {lang === 'bn' ? '৩ মাস (৳৫০)' : '3M (৳50)'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGrantPlan(u, 'trial')}
                        className="min-h-[34px] rounded-lg border border-[#28303D] bg-[#141820] px-3 py-1.5 text-xs text-[#C9D1D9] hover:text-white disabled:opacity-50"
                      >
                        {lang === 'bn' ? '৭ দিন ট্রায়াল' : '7d Trial'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGrantPlan(u, 'expired')}
                        className="min-h-[34px] rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-200 hover:bg-red-500/20 disabled:opacity-50"
                      >
                        {lang === 'bn' ? 'বন্ধ' : 'Revoke'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: DIVIDED MANAGE ITEMS */}
      {activeTab === 'manage' && (
        <div className="space-y-8">
          {/* Sub-section A: Text Animation Templates */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white border-b border-[#21262D] pb-2">
              {lang === 'bn'
                ? `টেক্সট অ্যানিমেশন টেমপ্লেট (${combinedSaved.length})`
                : `Text Animation Templates (${combinedSaved.length})`}
            </h2>
            {combinedSaved.length === 0 ? (
              <p className="text-xs text-[#8B949E]">
                {lang === 'bn' ? 'কোনো টেমপ্লেট নেই।' : 'No saved templates yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {combinedSaved.map((item) => (
                  <div
                    key={`${item.source}-${item.id}`}
                    className="flex flex-col justify-between rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white truncate">{item.title}</h3>
                        <span className="font-mono-tabular text-[11px] text-[#8B949E]">
                          {item.aspectRatio}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#8B949E]">{item.category}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onLaunchEffectOnWebsite(item)}
                        className="min-h-[36px] flex-1 rounded-lg bg-[#FF5733] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E84926]"
                      >
                        {lang === 'bn' ? 'চালু করুন' : 'Launch'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadSavedItem(item)}
                        className="min-h-[36px] rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-1.5 text-xs text-[#E6EDF3]"
                      >
                        {lang === 'bn' ? 'এডিট' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedItem(item)}
                        aria-label="Delete template"
                        className="flex h-[36px] w-[36px] items-center justify-center rounded-lg border border-[#28303D] bg-[#0D1015] text-[#8B949E] hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sub-section B: Photo & Materials */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white border-b border-[#21262D] pb-2">
              {lang === 'bn'
                ? `ফটো ও মেটেরিয়াল (${materials.length})`
                : `Photos & Materials (${materials.length})`}
            </h2>
            {materials.length === 0 ? (
              <p className="text-xs text-[#8B949E]">
                {lang === 'bn' ? 'কোনো মেটেরিয়াল নেই।' : 'No materials uploaded yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="overflow-hidden rounded-xl border border-[#21262D] bg-[#141820]"
                  >
                    <img
                      src={mat.imageDataUrl}
                      alt={mat.title}
                      className="h-32 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{mat.title}</div>
                        <div className="text-[11px] text-[#8B949E]">{mat.kind}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteMaterial(mat.id)}
                        aria-label="Delete material"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#28303D] text-[#8B949E] hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sub-section C: Uploaded Videos */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white border-b border-[#21262D] pb-2">
              {lang === 'bn' ? `ভিডিও সমূহ (${videos.length})` : `Videos (${videos.length})`}
            </h2>
            {videos.length === 0 ? (
              <p className="text-xs text-[#8B949E]">
                {lang === 'bn' ? 'কোনো ভিডিও নেই।' : 'No videos yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {videos.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#21262D] bg-[#141820] p-4"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">{v.title}</div>
                      <div className="font-mono-tabular text-[11px] text-[#8B949E]">
                        {v.format.toUpperCase()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteVideoRecord(v.id)}
                      aria-label="Delete video"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#28303D] text-[#8B949E] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
