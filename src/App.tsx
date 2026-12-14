import { signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useState } from 'react';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthGateScreen, UpgradePlanModal } from './components/AuthSubscriptionGate';
import { EffectCustomizerModal } from './components/EffectCustomizerModal';
import {
  FloatingCompanionHub,
  FloatingQuickOrb,
  OfflineIndicator,
} from './components/FloatingStudioCompanion';
import { GalleryView } from './components/GalleryView';
import { ShowcaseHomeView } from './components/ShowcaseHomeView';
import { StudioView, TopBar } from './components/TopBar';
import { auth, googleProvider, testFirestoreConnection } from './firebase/client';
import {
  deleteMaterialAssetFromCloud,
  saveMaterialAssetToCloud,
  subscribeMaterials,
} from './firebase/materialService';
import {
  deleteAdminMotionTemplateFromCloud,
  saveAdminMotionTemplateToCloud,
  subscribeAdminMotionTemplates,
} from './firebase/motionTemplateService';
import {
  ADMIN_EMAIL,
  adminGrantUserPlan,
  ensureUserTrialProfile,
  getRemainingDays,
  isSubscriptionActive,
  subscribeAllUsersForAdmin,
  subscribeMySubscription,
} from './firebase/userSubscriptionService';
import {
  AdminMotionTemplateRecord,
  MaterialAssetRecord,
  SavedExportRecord,
  StudioLang,
  UserSubscriptionRecord,
} from './types/studio';
import {
  deleteGalleryExport,
  listGalleryExports,
  saveExportToGallery,
} from './utils/galleryStore';

const LANG_STORAGE_KEY = 'chromatypestudio_lang_v1';
const FLOATING_ORB_KEY = 'chromatypestudio_floating_orb_v1';

class StudioErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0D1015] p-6 text-white">
          <div className="max-w-md rounded-xl border border-red-500/40 bg-[#141820] p-6 space-y-3">
            <h2 className="font-display text-lg font-bold">Something went wrong</h2>
            <p className="text-xs text-[#9DA7B3] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#FF5733] px-4 py-2 text-xs font-semibold text-white"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function loadInitialLang(): StudioLang {
  try {
    const raw = localStorage.getItem(LANG_STORAGE_KEY);
    if (raw === 'en' || raw === 'bn') return raw;
  } catch {
    // ignore
  }
  return 'bn';
}

function StudioApp() {
  const [lang, setLang] = useState<StudioLang>(loadInitialLang);
  const [activeView, setActiveView] = useState<StudioView>('showcase');
  const [galleryItems, setGalleryItems] = useState<SavedExportRecord[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [userProfile, setUserProfile] = useState<UserSubscriptionRecord | null>(null);
  const [profileReady, setProfileReady] = useState<boolean>(false);
  const [showPlanModal, setShowPlanModal] = useState<boolean>(false);
  const [floatingHubOpen, setFloatingHubOpen] = useState<boolean>(false);
  const [floatingOrbEnabled, setFloatingOrbEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(FLOATING_ORB_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [adminMotionTemplates, setAdminMotionTemplates] = useState<AdminMotionTemplateRecord[]>(
    [],
  );
  const [materials, setMaterials] = useState<MaterialAssetRecord[]>([]);
  const [allUsersForAdmin, setAllUsersForAdmin] = useState<UserSubscriptionRecord[]>([]);
  const [selectedHtmlEffect, setSelectedHtmlEffect] =
    useState<AdminMotionTemplateRecord | null>(null);

  const isAdminUser = Boolean(
    user?.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setUserProfile(null);
        setProfileReady(false);
        setAllUsersForAdmin([]);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setProfileReady(false);

    ensureUserTrialProfile(user)
      .then((initialProfile) => {
        if (active) {
          setUserProfile(initialProfile);
          setProfileReady(true);
        }
      })
      .catch(() => {
        if (active) setProfileReady(true);
      });

    const unsubProfile = subscribeMySubscription(
      user.uid,
      (prof) => {
        if (active) {
          setUserProfile(prof);
          setProfileReady(true);
        }
      },
      () => {
        if (active) setProfileReady(true);
      },
    );

    return () => {
      active = false;
      unsubProfile();
    };
  }, [user]);

  useEffect(() => {
    if (!authReady || !user) return;
    const unsubAdmin = subscribeAdminMotionTemplates(
      (docs) => setAdminMotionTemplates(docs),
      () => {},
    );
    const unsubMaterials = subscribeMaterials(
      (items) => setMaterials(items),
      () => {},
    );
    return () => {
      unsubAdmin();
      unsubMaterials();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!isAdminUser && activeView === 'admin') {
      setActiveView('showcase');
    }
  }, [isAdminUser, activeView]);

  useEffect(() => {
    if (!user || !isAdminUser) {
      setAllUsersForAdmin([]);
      return;
    }
    const unsubUsers = subscribeAllUsersForAdmin(
      (users) => setAllUsersForAdmin(users),
      () => {},
    );
    return () => unsubUsers();
  }, [user, isAdminUser]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(FLOATING_ORB_KEY, String(floatingOrbEnabled));
    } catch {
      // ignore
    }
  }, [floatingOrbEnabled]);

  useEffect(() => {
    listGalleryExports()
      .then(setGalleryItems)
      .catch(() => {});
  }, []);

  const handleSaveVideoRecord = useCallback(async (record: SavedExportRecord) => {
    await saveExportToGallery(record);
    setGalleryItems((prev) => [record, ...prev]);
  }, []);

  const handleDeleteGalleryItem = useCallback(async (id: string) => {
    await deleteGalleryExport(id);
    setGalleryItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    setSelectedHtmlEffect(null);
    setShowPlanModal(false);
    await signOut(auth);
  };

  if (!authReady || (user && !profileReady)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0D1015] text-sm text-[#8B949E]">
        {lang === 'bn' ? 'স্টুডিও লোড হচ্ছে...' : 'Loading studio...'}
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGateScreen lang={lang} onGoogleSignIn={handleSignIn} onChangeLang={setLang} />
    );
  }

  const hasActiveAccess = isSubscriptionActive(userProfile, user.email);
  const remainingDays = userProfile ? getRemainingDays(userProfile.expiresAtMs) : 0;

  return (
    <div className="min-h-screen bg-[#0D1015] text-[#F0F4F8] pb-20 md:pb-10">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        lang={lang}
        onChangeLang={setLang}
        videosCount={galleryItems.length}
        userEmail={user.email}
        remainingDays={remainingDays}
        isAdmin={isAdminUser}
        onOpenPlans={() => setShowPlanModal(true)}
        onOpenFloatingHub={() => setFloatingHubOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 sm:py-8">
        {activeView === 'showcase' && (
          <ShowcaseHomeView
            lang={lang}
            adminMotionTemplates={adminMotionTemplates}
            materials={materials}
            videos={galleryItems}
            isAdmin={isAdminUser}
            onSelectHtmlEffect={(item) => {
              if (!hasActiveAccess) {
                setShowPlanModal(true);
                return;
              }
              setSelectedHtmlEffect(item);
            }}
            onDeleteVideo={handleDeleteGalleryItem}
            onOpenAdmin={() => setActiveView('admin')}
          />
        )}

        {activeView === 'videos' && (
          <GalleryView
            lang={lang}
            items={galleryItems}
            onDelete={handleDeleteGalleryItem}
            onGoToEffects={() => setActiveView('showcase')}
          />
        )}

        {activeView === 'admin' && isAdminUser && (
          <AdminPanelView
            lang={lang}
            user={user}
            cloudTemplates={adminMotionTemplates}
            materials={materials}
            videos={galleryItems}
            allUsers={allUsersForAdmin}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveToCloud={saveAdminMotionTemplateToCloud}
            onDeleteFromCloud={deleteAdminMotionTemplateFromCloud}
            onSaveMaterial={saveMaterialAssetToCloud}
            onDeleteMaterial={deleteMaterialAssetFromCloud}
            onGrantUserPlan={adminGrantUserPlan}
            onLaunchEffectOnWebsite={(item) => {
              setSelectedHtmlEffect(item);
              setActiveView('showcase');
            }}
            onUploadVideoRecord={handleSaveVideoRecord}
            onDeleteVideoRecord={handleDeleteGalleryItem}
          />
        )}
      </main>

      <EffectCustomizerModal
        lang={lang}
        effect={selectedHtmlEffect}
        onClose={() => setSelectedHtmlEffect(null)}
        onSaveExportedRecord={handleSaveVideoRecord}
        onEditCodeInAdmin={
          isAdminUser
            ? (fx) => {
                try {
                  localStorage.setItem(
                    'chromatypestudio_admin_active_draft_v1',
                    JSON.stringify({
                      title: fx.title,
                      category: fx.category,
                      aspectRatio: fx.aspectRatio,
                      htmlCode: fx.htmlCode,
                      cssCode: fx.cssCode,
                      jsCode: fx.jsCode,
                    }),
                  );
                } catch {
                  // ignore
                }
                setSelectedHtmlEffect(null);
                setActiveView('admin');
              }
            : undefined
        }
      />

      {((!hasActiveAccess && !isAdminUser) || showPlanModal) && user.email && (
        <UpgradePlanModal
          lang={lang}
          userEmail={user.email}
          profile={userProfile}
          blocking={!hasActiveAccess && !isAdminUser}
          onClose={hasActiveAccess ? () => setShowPlanModal(false) : undefined}
          onSignOut={handleSignOut}
        />
      )}

      <FloatingQuickOrb
        lang={lang}
        visible={floatingOrbEnabled && !selectedHtmlEffect && !floatingHubOpen && hasActiveAccess}
        templates={adminMotionTemplates}
        videos={galleryItems}
        onSelectTemplate={(tpl) => setSelectedHtmlEffect(tpl)}
        onOpenVideos={() => setActiveView('videos')}
        onOpenCompanionHub={() => setFloatingHubOpen(true)}
      />

      <FloatingCompanionHub
        lang={lang}
        open={floatingHubOpen}
        floatingOrbEnabled={floatingOrbEnabled}
        onToggleFloatingOrb={setFloatingOrbEnabled}
        onClose={() => setFloatingHubOpen(false)}
        templates={adminMotionTemplates}
        videos={galleryItems}
        onSelectTemplate={(tpl) => {
          setFloatingHubOpen(false);
          if (!hasActiveAccess) {
            setShowPlanModal(true);
            return;
          }
          setSelectedHtmlEffect(tpl);
        }}
      />

      <OfflineIndicator lang={lang} />
    </div>
  );
}

export default function App() {
  return (
    <StudioErrorBoundary>
      <StudioApp />
    </StudioErrorBoundary>
  );
}
