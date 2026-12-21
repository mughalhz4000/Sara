import { useState } from 'react';
import { Globe, Moon, Sun, ArrowRight } from 'lucide-react';
import { ASSET_PATHS, type LanguageCode, type ThemeMode } from '../types';
import { DICTIONARY, LANGUAGES } from '../lib/i18n';

interface SignInViewProps {
  language: LanguageCode;
  theme: ThemeMode;
  saraAvatarUrl: string;
  onLanguageChange: (lang: LanguageCode) => void;
  onThemeToggle: () => void;
  onSignIn: () => Promise<void>;
  error: string | null;
}

export function SignInView({
  language,
  theme,
  saraAvatarUrl,
  onLanguageChange,
  onThemeToggle,
  onSignIn,
  error,
}: SignInViewProps) {
  const t = DICTIONARY[language];
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col overflow-hidden bg-[#0B1120] text-white">
      {/* Full-bleed background portrait directly behind the hero text */}
      <div className="absolute inset-0 z-0" aria-hidden="true">
        <img
          src={ASSET_PATHS.signinBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B1120]/60 via-[#0B1120]/45 to-[#0B1120]/82" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1120]/78 via-[#0B1120]/48 to-transparent rtl:bg-gradient-to-l" />
      </div>

      {/* Transparent overlay header */}
      <header className="relative z-10 w-full max-w-[1280px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8 border-b border-white/15">
        <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0 text-white">
          {t.brand}
        </span>

        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-1.5 text-sm text-white/85">
            <Globe className="w-4 h-4 shrink-0" />
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="bg-transparent text-sm font-medium text-white focus:outline-none cursor-pointer"
            >
              {LANGUAGES.map((lang) => (
                <option
                  key={lang.code}
                  value={lang.code}
                  className="bg-[#0F172A] text-white"
                >
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={onThemeToggle}
            aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
            className="p-2 rounded-lg text-white/85 hover:bg-white/10 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main hero content layered directly over the user's photo */}
      <main className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-14 lg:py-20 flex flex-col justify-end lg:justify-center">
        <div className="max-w-2xl space-y-8">
          <div className="flex items-center gap-3.5">
            <img
              src={saraAvatarUrl}
              alt="Sara AI Assistant"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover object-top border border-white/40 shrink-0"
            />
            <div className="text-sm text-white/85">
              <span className="font-medium text-white">Sara AI Assistant</span>
              <span className="mx-2 text-white/45">·</span>
              <span>{t.eightLanguages}</span>
            </div>
          </div>

          <div className="space-y-4">
            <h1
              className="font-display font-semibold tracking-tight text-white leading-[1.12] max-w-2xl"
              style={{ fontSize: 'clamp(2.2rem, 4vw, 3.35rem)', textWrap: 'balance' }}
            >
              {t.signInTitle}
            </h1>
            <p className="text-base text-white/85 leading-relaxed max-w-xl">
              {t.signInSubtitle}
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={signingIn}
              onClick={handleSignIn}
              className="inline-flex items-center justify-center gap-3 px-6 py-3.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#2563EB] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{signingIn ? t.signingIn : t.signInButton}</span>
              <ArrowRight className="w-4 h-4 shrink-0 rtl:rotate-180" />
            </button>
            {error && (
              <p className="text-sm text-[#FCA5A5] max-w-md">{error}</p>
            )}
          </div>

          <div className="pt-8 border-t border-white/20 grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm max-w-2xl">
            <div>
              <div className="font-medium text-white">{t.featSupportTitle}</div>
              <div className="text-white/75 mt-0.5">{t.featSupportSub}</div>
            </div>
            <div>
              <div className="font-medium text-white">{t.featTasksTitle}</div>
              <div className="text-white/75 mt-0.5">{t.featTasksSub}</div>
            </div>
            <div>
              <div className="font-medium text-white">{t.featInsightsTitle}</div>
              <div className="text-white/75 mt-0.5">{t.featInsightsSub}</div>
            </div>
            <div>
              <div className="font-medium text-white">{t.featAnalyticsTitle}</div>
              <div className="text-white/75 mt-0.5">{t.featAnalyticsSub}</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
