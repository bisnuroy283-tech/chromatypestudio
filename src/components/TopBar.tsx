import { Crown, Film, Lock, LogOut, PictureInPicture2, Sparkles } from 'lucide-react';
import { StudioLang } from '../types/studio';
import { PWAInstallButton } from './FloatingStudioCompanion';

export type StudioView = 'showcase' | 'videos' | 'admin';

interface TopBarProps {
  activeView: StudioView;
  onChangeView: (view: StudioView) => void;
  lang: StudioLang;
  onChangeLang: (lang: StudioLang) => void;
  videosCount: number;
  userEmail?: string | null;
  remainingDays?: number;
  isAdmin?: boolean;
  onOpenPlans: () => void;
  onOpenFloatingHub: () => void;
  onSignOut: () => Promise<void>;
}

export function TopBar({
  activeView,
  onChangeView,
  lang,
  onChangeLang,
  videosCount,
  userEmail,
  remainingDays = 0,
  isAdmin = false,
  onOpenPlans,
  onOpenFloatingHub,
  onSignOut,
}: TopBarProps) {
  const navItems: Array<{ id: StudioView; label: string }> = [
    {
      id: 'showcase',
      label: lang === 'bn' ? 'টেক্সট ও মেটেরিয়াল' : 'Studio',
    },
    {
      id: 'videos',
      label:
        videosCount > 0
          ? `${lang === 'bn' ? 'ভিডিও' : 'Videos'} (${videosCount})`
          : lang === 'bn'
            ? 'ভিডিও'
            : 'Videos',
    },
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: lang === 'bn' ? 'অ্যাডমিন' : 'Admin',
          },
        ]
      : []),
  ];

  return (
    <>
      <header className="sticky top-0 z-30 h-14 border-b border-[#21262D] bg-[#0D1015]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onChangeView('showcase')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5733]"
          >
            ChromaType
          </button>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeView(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                    isActive ? 'text-white' : 'text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-[#FF5733]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Account / Floating / Install & Language */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton lang={lang} />

            <button
              type="button"
              onClick={onOpenFloatingHub}
              title={lang === 'bn' ? 'ভাসমান ও এডিটর কানেক্ট' : 'Floating Mode & Editor Connect'}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#141820] px-2.5 py-1 text-xs font-medium text-[#E6EDF3] hover:border-[#FF5733] whitespace-nowrap shrink-0"
            >
              <PictureInPicture2 className="h-3.5 w-3.5 text-[#FF5733]" />
              <span className="hidden sm:inline">
                {lang === 'bn' ? 'ভাসমান' : 'Float'}
              </span>
            </button>

            {userEmail && !isAdmin && (
              <button
                type="button"
                onClick={onOpenPlans}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#141820] px-2.5 py-1 text-xs font-medium text-[#E6EDF3] hover:border-[#FF5733] whitespace-nowrap shrink-0"
              >
                <Crown className="h-3.5 w-3.5 text-[#FF5733]" />
                <span className="font-mono-tabular">
                  {remainingDays > 0
                    ? lang === 'bn'
                      ? `${remainingDays} দিন`
                      : `${remainingDays}d`
                    : lang === 'bn'
                      ? 'প্ল্যান নিন'
                      : 'Upgrade'}
                </span>
              </button>
            )}

            {userEmail && (
              <button
                type="button"
                onClick={onSignOut}
                title={userEmail}
                aria-label="Sign out"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#28303D] bg-[#141820] px-2.5 py-1 text-xs text-[#C9D1D9] hover:text-white whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {lang === 'bn' ? 'লগআউট' : 'Sign Out'}
                </span>
              </button>
            )}

            <div
              role="group"
              aria-label="Language switch"
              className="flex items-center gap-1 rounded-lg border border-[#21262D] bg-[#141820] p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => onChangeLang('bn')}
                className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  lang === 'bn' ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  lang === 'en' ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className={`fixed bottom-0 left-0 right-0 z-40 grid ${
          isAdmin ? 'grid-cols-3' : 'grid-cols-2'
        } border-t border-[#21262D] bg-[#0D1015]/95 backdrop-blur-md md:hidden`}
      >
        <button
          type="button"
          onClick={() => onChangeView('showcase')}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeView === 'showcase' ? 'text-[#FF5733]' : 'text-[#8B949E]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>{lang === 'bn' ? 'স্টুডিও' : 'Studio'}</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeView('videos')}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeView === 'videos' ? 'text-[#FF5733]' : 'text-[#8B949E]'
          }`}
        >
          <Film className="h-4 w-4" />
          <span>
            {videosCount > 0
              ? `${lang === 'bn' ? 'ভিডিও' : 'Videos'} (${videosCount})`
              : lang === 'bn'
                ? 'ভিডিও'
                : 'Videos'}
          </span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => onChangeView('admin')}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              activeView === 'admin' ? 'text-[#FF5733]' : 'text-[#8B949E]'
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</span>
          </button>
        )}
      </nav>
    </>
  );
}
