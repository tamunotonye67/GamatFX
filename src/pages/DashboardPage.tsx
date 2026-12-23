import { useState, useEffect, useRef, useMemo } from "react";
import { useStore } from "../lib/store";
import { downloadCertificate, certificatePreview, type CertData } from "../lib/certificate";
import { COURSES, getCourse, totalLessons, naira, compactNaira, asCourse, COURSE_ALIASES, type Course } from "../lib/courses";
import { navigate } from "../lib/router";
import {
  LayoutDashboard, BookOpen, Award, User as UserIcon, CalendarDays,
  PlayCircle, ArrowUpRight, Clock, CheckCircle2, Lock, LogOut, Save, Download,
  Receipt, ShieldCheck, Loader2, Eye, Camera, Trash2, Cake, EyeOff, AlertCircle,
  ListChecks, PenSquare, Plus, Send, FileText, Users, Share2, Wallet, MousePointerClick,
  TrendingUp, History, Copy, Building2, CreditCard, Check, X, Video, Bell, Volume2, HelpCircle,
} from "lucide-react";
import { getQuiz } from "../lib/quizzes";
import RichTextEditor from "../components/RichTextEditor";
import { CONTACT } from "../lib/contact";
import { rankForXp, progressToNext, nextRank } from "../lib/combat";
import { uploadAvatar } from "../lib/supabaseStorage";
import AffiliateCard from "../components/AffiliateCard";
import ImageCropModal from "../components/ImageCropModal";
import AvatarPicker from "../components/AvatarPicker";
import { formatAccountName, formatStudentName, capitalizeWord } from "../lib/formatName";
import { normalizeImageUrl, handleImageError, DEFAULT_FALLBACK_IMAGES } from "../lib/imageUrl";
import CertificatePaymentModal from "../components/CertificatePaymentModal";
import { useSolidNavbar } from "../lib/chrome";
import TradeJournalTab from "../components/TradeJournalTab";
import MentorshipBookingTab from "../components/MentorshipBookingTab";
import { getNotifPrefs, setNotifPrefs, hydrateNotifPrefsFromSupabase, playNotificationChime, type NotifPrefs } from "../lib/notifPrefs";
import GuideVideoGrid from "../components/GuideVideoGrid";
import PwaInstallBanner from "../components/PwaInstallBanner";
import { subscribeToPush, unsubscribeFromPush } from "../lib/push";

type Tab = "overview" | "courses" | "journal" | "booking" | "certificates" | "affiliate" | "wallet" | "events" | "billing" | "posts" | "team-bio" | "profile" | "guide";

const baseTabs: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "courses", label: "My Courses", icon: BookOpen },
  { id: "journal", label: "Trade Journal", icon: TrendingUp },
  { id: "booking", label: "1-on-1 Booking", icon: Video },
  { id: "certificates", label: "Certificates", icon: Award },
  { id: "affiliate", label: "Invite & Earn", icon: Share2 },
  { id: "wallet", label: "Wallet", icon: Wallet },
  { id: "billing", label: "Billing", icon: Receipt },
  { id: "events", label: "My Events", icon: CalendarDays },
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "guide", label: "Help & Guide", icon: HelpCircle },
];

const NIGERIAN_BANKS = [
  "Access Bank",
  "Citibank Nigeria",
  "Ecobank Nigeria",
  "Fidelity Bank",
  "First Bank of Nigeria",
  "First City Monument Bank (FCMB)",
  "Globus Bank",
  "Guaranty Trust Bank (GTBank)",
  "Heritage Bank",
  "Jaiz Bank",
  "Keystone Bank",
  "Kuda Bank",
  "Lotus Bank",
  "Moniepoint MFB",
  "OPay",
  "Palmpay",
  "Parallex Bank",
  "Polaris Bank",
  "PremiumTrust Bank",
  "Providus Bank",
  "Stanbic IBTC Bank",
  "Standard Chartered Bank",
  "Sterling Bank",
  "SunTrust Bank",
  "TAJBank",
  "Titan Trust Bank",
  "Union Bank of Nigeria",
  "United Bank for Africa (UBA)",
  "Unity Bank",
  "Wema Bank",
  "Zenith Bank",
  "Other Bank",
];

const CATEGORIES = ["Fundamentals", "Technical", "Psychology", "Risk", "News"];

function shortCourseLevel(level?: string) {
  if (!level) return "Exam";
  if (/intermediate to advanced/i.test(level)) return "Inter – Adv";
  if (/beginner to intermediate/i.test(level)) return "Beg – Inter";
  if (/advanced \/ funded/i.test(level)) return "Adv / Funded";
  return level;
}

export default function DashboardPage() {
  const store = useStore();
  const { user, isAuthed, enrollments, myRegistrations, myPayments, stats, progressOf, logout, isAdmin, isStaff, combat } = store;
  useSolidNavbar(!isAuthed || !user);
  const combatRank = rankForXp(combat.xp);
  const combatNext = nextRank(combat.xp);
  const combatPct = progressToNext(combat.xp);
  const VALID_TABS: Tab[] = [
    "overview", "courses", "journal", "booking", "certificates",
    "affiliate", "wallet", "events", "billing", "posts", "team-bio", "profile", "guide",
  ];

  const [tab, setTabState] = useState<Tab>(() => {
    try {
      const qStr = window.location.hash.split("?")[1] || "";
      const param = new URLSearchParams(qStr).get("tab") as Tab | null;
      if (param && VALID_TABS.includes(param)) {
        return param;
      }
      const saved = sessionStorage.getItem("gamat_fx_dashboard_tab") || localStorage.getItem("gamat_fx_dashboard_tab");
      if (saved && VALID_TABS.includes(saved as Tab)) {
        return saved as Tab;
      }
    } catch {}
    return "overview";
  });

  const setTab = (nextTab: Tab) => {
    setTabState(nextTab);
    try {
      sessionStorage.setItem("gamat_fx_dashboard_tab", nextTab);
      localStorage.setItem("gamat_fx_dashboard_tab", nextTab);
      const nextHash = `#/dashboard?tab=${encodeURIComponent(nextTab)}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", nextHash);
      }
      sessionStorage.setItem("gamat_fx_active_route", `/dashboard?tab=${encodeURIComponent(nextTab)}`);
      localStorage.setItem("gamat_fx_last_route", `/dashboard?tab=${encodeURIComponent(nextTab)}`);
    } catch {}
  };

  useEffect(() => {
    const syncTabFromUrl = () => {
      const qStr = window.location.hash.split("?")[1] || "";
      const param = new URLSearchParams(qStr).get("tab") as Tab | null;
      if (param && VALID_TABS.includes(param)) {
        setTabState(param);
        try {
          sessionStorage.setItem("gamat_fx_dashboard_tab", param);
          localStorage.setItem("gamat_fx_dashboard_tab", param);
        } catch {}
      }
    };
    syncTabFromUrl();
    window.addEventListener("hashchange", syncTabFromUrl);
    return () => window.removeEventListener("hashchange", syncTabFromUrl);
  }, []);

  /* Affiliate Ad Popup State & 72-hour Cooldown */
  const [showAffiliateAd, setShowAffiliateAd] = useState(false);
  const affiliateCooldownMs = 72 * 60 * 60 * 1000; // 72 hours
  const affiliateStorageKey = user ? `gamat_affiliate_ad_interacted_${user.id}` : "gamat_affiliate_ad_interacted";

  useEffect(() => {
    if (!isAuthed || !user || tab === "wallet" || tab === "affiliate") {
      setShowAffiliateAd(false);
      return;
    }

    const checkAndShow = () => {
      if ((tab as string) === "wallet" || (tab as string) === "affiliate") return;
      try {
        const last = localStorage.getItem(affiliateStorageKey);
        const lastTime = last ? Number(last) : 0;
        if (!lastTime || Date.now() - lastTime >= affiliateCooldownMs) {
          setShowAffiliateAd(true);
        }
      } catch {
        setShowAffiliateAd(true);
      }
    };

    // Polite initial appearance after 4 seconds
    const initialTimer = setTimeout(checkAndShow, 4000);

    return () => {
      clearTimeout(initialTimer);
    };
  }, [isAuthed, user, tab, affiliateStorageKey, affiliateCooldownMs]);

  useEffect(() => {
    if (!showAffiliateAd || tab === "affiliate") return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "contain";
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [showAffiliateAd, tab]);

  const recordAffiliateAdInteraction = () => {
    setShowAffiliateAd(false);
    try {
      localStorage.setItem(affiliateStorageKey, Date.now().toString());
    } catch {}
  };

  const handleDismissAffiliateAd = () => {
    recordAffiliateAdInteraction();
  };

  const handleJoinAffiliateFromAd = () => {
    recordAffiliateAdInteraction();
    setTab("affiliate");
    window.scrollTo({ top: 380, behavior: "smooth" });
  };

  const [paymentModalCourseId, setPaymentModalCourseId] = useState<string | null>(null);
  const [cropModal, setCropModal] = useState<{ src: string; target: "profile" | "team" } | null>(null);

  const openCropModal = (file: File, target: "profile" | "team") => {
    const objectUrl = URL.createObjectURL(file);
    setCropModal((prev) => {
      if (prev?.src.startsWith("blob:")) {
        try { URL.revokeObjectURL(prev.src); } catch {}
      }
      return { src: objectUrl, target };
    });
  };

  const closeCropModal = () => {
    setCropModal((prev) => {
      if (prev?.src.startsWith("blob:")) {
        try { URL.revokeObjectURL(prev.src); } catch {}
      }
      return null;
    });
  };

  const handleCropModalComplete = async (croppedBlob: Blob, croppedDataUrl: string) => {
    closeCropModal();
    if (!user) return;
    try {
      const croppedFile = new File([croppedBlob], `avatar_${user.id}_${Date.now()}.jpg`, { type: "image/jpeg" });
      const res = await uploadAvatar(user.id, croppedFile);
      if (res.ok && res.url) {
        store.updateProfile({ avatar: res.url });
        return;
      }
    } catch (e) {
      console.warn("Avatar cloud upload fallback:", e);
    }
    store.updateProfile({ avatar: croppedDataUrl });
  };

  const tabSectionRef = useRef<HTMLElement | null>(null);
  const [tabsStuck, setTabsStuck] = useState(false);

  useEffect(() => {
    const update = () => {
      const el = tabSectionRef.current;
      if (!el || window.innerWidth >= 1024) {
        setTabsStuck(false);
        return;
      }
      const headerH =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue("--header-h") || "72"
        ) || 72;
      const topPadding = window.innerWidth >= 640 ? 48 : 32; // py-8 sm:py-12
      const stuck = el.getBoundingClientRect().top + topPadding <= headerH + 2;
      setTabsStuck((prev) => (prev === stuck ? prev : stuck));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  // All academy courses available for learning and certification assessments
  const allAvailableCourses = useMemo<Course[]>(() => {
    const list: Course[] = [];
    const seen = new Set<string>();

    // Prioritize courses the student is already enrolled in
    enrollments.forEach((e) => {
      const c = getCourse(e.courseId) || (store.managedCourses.find((m) => m.id === e.courseId) ? asCourse(store.managedCourses.find((m) => m.id === e.courseId)!) : undefined);
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        list.push(c);
      }
    });

    // Built-in courses
    COURSES.forEach((c) => {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        list.push(c);
      }
    });

    // Admin managed courses
    store.managedCourses.forEach((m) => {
      const c = asCourse(m);
      if (!seen.has(c.id)) {
        seen.add(c.id);
        list.push(c);
      }
    });

    return list;
  }, [enrollments, store.managedCourses]);

  // Unique certified course IDs (unlocked and ready to view/download)
  const certifiedIds = useMemo(() => {
    if (!isAuthed || !user) return [];
    const ids = new Set<string>();
    allAvailableCourses.forEach((c) => {
      if (store.isCertificateUnlocked(c.id)) ids.add(c.id);
    });
    // Check any passed attempts where cert was unlocked
    store.attempts.forEach((a) => {
      if (a.passed) {
        const canonical = COURSE_ALIASES[a.courseId] || a.courseId;
        if (store.isCertificateUnlocked(a.courseId) || store.isCertificateUnlocked(canonical)) {
          const c = getCourse(a.courseId) || getCourse(canonical);
          if (c) ids.add(c.id);
          else ids.add(canonical);
        }
      }
    });
    return Array.from(ids);
  }, [isAuthed, user, allAvailableCourses, store.isCertificateUnlocked, store.attempts]);

  // Courses where exam was passed, but ₦10,000 certificate fee is pending payment
  const pendingPaymentCertIds = useMemo(() => {
    if (!isAuthed || !user) return [];
    const ids = new Set<string>();
    allAvailableCourses.forEach((c) => {
      if (store.isCertificatePendingPayment(c.id)) ids.add(c.id);
    });
    store.attempts.forEach((a) => {
      if (a.passed) {
        const canonical = COURSE_ALIASES[a.courseId] || a.courseId;
        if (store.isCertificatePendingPayment(a.courseId) || store.isCertificatePendingPayment(canonical)) {
          const c = getCourse(a.courseId) || getCourse(canonical);
          if (c) ids.add(c.id);
          else ids.add(canonical);
        }
      }
    });
    return Array.from(ids);
  }, [isAuthed, user, allAvailableCourses, store.isCertificatePendingPayment, store.attempts]);

  // Courses awaiting exam completion
  const awaitingQuizIds = useMemo(() => {
    return allAvailableCourses
      .map((c) => c.id)
      .filter((id) => !certifiedIds.includes(id) && !pendingPaymentCertIds.includes(id));
  }, [allAvailableCourses, certifiedIds, pendingPaymentCertIds]);

  if (!isAuthed || !user) {
    if (store.authLoading) {
      return (
        <section className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-brand" />
          <h1 className="mt-6 font-display text-2xl font-extrabold text-ink">Signing you in…</h1>
          <p className="mt-2 max-w-sm text-sm text-muted">Completing your Google authentication, please wait.</p>
        </section>
      );
    }
    return (
      <section className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 text-center">
        <Lock className="h-14 w-14 text-brand" />
        <h1 className="mt-6 font-display text-3xl font-extrabold text-ink">Sign in to view your dashboard</h1>
        <p className="mt-3 max-w-sm text-muted">Track your courses, progress and certificates in one place.</p>
        {store.authError && (
          <div className="mt-4 max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            Google sign-in error: {store.authError}
          </div>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button onClick={() => navigate("/login")} className="btn-primary">Log In</button>
          <button onClick={() => navigate("/signup")} className="btn-outline-dark">Create Account</button>
        </div>
      </section>
    );
  }

  const initials = `${capitalizeWord(user.firstName)[0] ?? ""}${capitalizeWord(user.lastName)[0] ?? ""}`.toUpperCase();

  // Writers get articles; staff/admin also get a team-bio submission tab.
  const isTeamMember = user.role === "staff" || user.role === "admin";
  let tabs = [...baseTabs];
  if (store.can("posts:write")) {
    const profileIdx = tabs.findIndex((t) => t.id === "profile");
    tabs = [...tabs.slice(0, profileIdx), { id: "posts" as Tab, label: "My Articles", icon: PenSquare }, ...tabs.slice(profileIdx)];
  }
  if (isTeamMember) {
    const profileIdx = tabs.findIndex((t) => t.id === "profile");
    tabs = [
      ...tabs.slice(0, profileIdx),
      { id: "team-bio" as Tab, label: "Team Bio", icon: Users },
      ...tabs.slice(profileIdx),
    ];
  }

  return (
    <div className="min-h-screen bg-cream pt-[var(--header-h,72px)]">
      {/* Header */}
      <section className="relative overflow-hidden bg-ink pb-24 pt-8 sm:pb-28 sm:pt-12 text-white border-b border-white/5">
        {/* Ambient subtle glow for laptops and large screens */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-[600px] rounded-full bg-brand/10 blur-3xl" />

        <div className="container-x relative flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8">
          {/* 1. User Profile Block */}
          <div className="flex items-center gap-4 sm:gap-5 min-w-0 lg:max-w-md">
            {user.avatar ? (
              <img
                src={normalizeImageUrl(user.avatar, DEFAULT_FALLBACK_IMAGES.avatar)}
                onError={handleImageError(DEFAULT_FALLBACK_IMAGES.avatar)}
                alt=""
                className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-2xl object-cover ring-2 ring-white/10 ring-offset-2 ring-offset-ink shadow-xl"
              />
            ) : (
              <span className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand via-brand to-brand-dark font-display text-xl sm:text-2xl font-extrabold text-white ring-2 ring-white/10 ring-offset-2 ring-offset-ink shadow-xl">
                {initials}
              </span>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-white/50">
                  Welcome back
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    user.role === "admin"
                      ? "bg-brand/20 text-brand-light border border-brand/30"
                      : user.role === "staff"
                      ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                      : "bg-white/10 text-white/80 border border-white/10"
                  }`}
                >
                  {user.role === "admin" ? "Admin" : user.role === "staff" ? "Staff" : "Student"}
                </span>
              </div>
              <h1 className="truncate font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {formatAccountName(user)}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-white/50">
                <span className="truncate">{user.email}</span>
                {user.birthday && (
                  <span className="inline-flex items-center gap-1 text-xs text-white/40">
                    <Cake className="h-3.5 w-3.5 text-brand" />
                    {new Date(user.birthday).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 2. Trader Rank Progress Card - Prominent, centered, and balanced on laptop/desktop */}
          <div className="w-full lg:max-w-sm xl:max-w-md lg:mx-auto">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 sm:p-4 backdrop-blur-md shadow-xl transition-all hover:border-white/20">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                    style={{ background: combatRank.color }}
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-xs sm:text-sm font-bold text-white tracking-wide truncate">
                        Lv.{combatRank.level} · {combatRank.title}
                      </span>
                    </div>
                    <p className="text-[10px] text-white/45 truncate hidden sm:block">
                      {combatRank.blurb}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display text-xs sm:text-sm font-bold text-white">
                    {combat.xp.toLocaleString()} <span className="text-[10px] font-normal text-white/50">XP</span>
                  </div>
                  <p className="text-[10px] text-white/45">
                    {combatNext ? `${(combatNext.minXp - combat.xp).toLocaleString()} to Lv.${combatNext.level}` : "Max rank"}
                  </p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
                <div
                  className="h-full rounded-full transition-all duration-500 shadow-xs"
                  style={{ width: `${combatPct}%`, background: combatRank.color }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px] text-white/45">
                <span className="flex items-center gap-1.5">
                  <Award className="h-3 w-3 text-brand-light" />
                  <span>Rank Progress</span>
                </span>
                <span className="font-semibold text-white/75">{Math.round(combatPct)}%</span>
              </div>
            </div>
          </div>

          {/* 3. CTA Action */}
          <div className="shrink-0 flex items-center justify-start lg:justify-end">
            <button
              onClick={() => navigate("/courses")}
              className="btn-primary w-full sm:w-auto whitespace-nowrap shadow-md hover:shadow-lg transition-all"
            >
              Browse Courses <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Stats */}
      <div className="container-x relative z-10 -mt-14 sm:-mt-16">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[
            { icon: BookOpen, v: stats.enrolled, l: "Courses enrolled" },
            { icon: CheckCircle2, v: stats.lessonsDone, l: "Lessons completed" },
            { icon: Clock, v: `${stats.hours}h`, l: "Learning time" },
            { icon: Award, v: stats.completed, l: "Certificates earned" },
          ].map((s) => (
            <div key={s.l} className="rounded-2xl border border-line bg-white p-4 sm:p-6 shadow-[0_14px_45px_-25px_rgba(22,24,28,0.3)]">
              <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-brand-light text-brand">
                <s.icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <p className="mt-3 sm:mt-4 font-display text-2xl sm:text-3xl font-extrabold text-ink">{s.v}</p>
              <p className="mt-0.5 text-xs sm:text-sm text-muted">{s.l}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs + content */}
      <section ref={tabSectionRef} className="container-x grid gap-6 sm:gap-8 py-8 sm:py-12 lg:grid-cols-[240px_1fr]">
        <aside
          className={`sticky top-[var(--header-h,72px)] z-30 min-w-0 transition-all duration-200 lg:static lg:z-auto lg:mx-0 ${
            tabsStuck ? "-mx-4 sm:-mx-6" : ""
          }`}
        >
          <div
            className={`flex items-center gap-1.5 overflow-x-auto text-ink transition-all duration-200 lg:rounded-2xl lg:border lg:border-line lg:bg-slate-100/90 lg:shadow-xs lg:flex-col lg:items-stretch lg:gap-0 lg:p-2.5 lg:sticky lg:top-[calc(var(--header-h,72px)+16px)] z-20 no-scrollbar ${
              tabsStuck
                ? "rounded-none border-b border-line bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 shadow-sm"
                : "rounded-2xl border border-line bg-slate-100/80 p-2 shadow-xs"
            }`}
          >
            <div className="hidden lg:flex items-center justify-between px-2.5 pb-2 mb-2 border-b border-line/80">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                Workspace
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
            </div>
            <div className="flex items-center gap-1.5 lg:flex-col lg:items-stretch lg:gap-0.5">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex shrink-0 items-center gap-2 lg:w-full rounded-xl px-3.5 py-2 lg:px-2.5 lg:py-1.5 text-left text-xs sm:text-sm lg:text-[12.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
                    tab === t.id
                      ? "bg-brand text-white shadow-xs"
                      : "text-ink/75 hover:bg-white hover:text-brand hover:shadow-2xs"
                  }`}
                >
                  <t.icon className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" /> {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 shrink-0 lg:flex-col lg:items-stretch lg:gap-1 lg:border-t lg:border-line/80 lg:pt-2.5 lg:mt-2.5">
              {(isAdmin || isStaff) && (
                <button
                  onClick={() => navigate("/admin")}
                  className="flex shrink-0 items-center gap-2 lg:w-full rounded-xl border border-line bg-white px-3.5 py-2 lg:px-2.5 lg:py-1.5 text-left text-xs sm:text-sm lg:text-[12.5px] font-semibold text-ink shadow-2xs whitespace-nowrap transition hover:border-brand/30 hover:text-brand cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0 text-brand" /> Admin Panel
                </button>
              )}
              <button
                onClick={() => { logout(); navigate("/"); }}
                className="flex shrink-0 items-center gap-2 lg:w-full rounded-xl px-3.5 py-2 lg:px-2.5 lg:py-1.5 text-left text-xs sm:text-sm lg:text-[12.5px] font-semibold text-muted whitespace-nowrap transition hover:bg-red-50 hover:text-brand cursor-pointer"
              >
                <LogOut className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" /> Log out
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0 min-h-[500px] lg:min-h-[calc(100vh-10rem)]">
          <PwaInstallBanner userId={user.id} />
          {!user.birthday && tab !== "profile" && (
            <BirthdayOnboardingBanner userId={user.id} onGoToProfile={() => setTab("profile")} />
          )}
          {tab === "overview" && <Overview />}
          {tab === "courses" && <MyCourses />}
          {tab === "journal" && <TradeJournalTab userId={user.id} />}
          {tab === "booking" && <MentorshipBookingTab userId={user.id} userEmail={user.email} userName={formatAccountName(user)} />}
          {tab === "certificates" && <Certificates completed={certifiedIds} pendingPayment={pendingPaymentCertIds} pending={awaitingQuizIds} name={formatAccountName(user)} />}
          {tab === "affiliate" && <AffiliateSection user={user} enrollments={enrollments} myPayments={myPayments} setTab={setTab} />}
          {tab === "wallet" && <WalletSection user={user} enrollments={enrollments} setTab={setTab} />}
          {tab === "billing" && <BillingSection />}
          {tab === "events" && <MyEvents />}
          {tab === "posts" && <MyArticles />}
          {tab === "team-bio" && <TeamBioForm />}
          {tab === "profile" && <ProfileTab user={user} store={store} openCropModal={openCropModal} />}
          {tab === "guide" && <PlatformGuideTab isTeamMember={isTeamMember} onSwitchTab={setTab} />}
        </div>
      </section>

      {cropModal && (
        <ImageCropModal
          imageSrc={cropModal.src}
          onCrop={handleCropModalComplete}
          onCancel={closeCropModal}
        />
      )}

      {/* Centered Red Gradient Affiliate Modal with Blurred Backdrop */}
      {showAffiliateAd && tab !== "affiliate" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="GAMAT Ambassador Program"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 overscroll-contain touch-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleDismissAffiliateAd();
          }}
        >
          <div
            className="relative w-full max-w-lg sm:max-w-2xl lg:max-w-3xl max-h-[85vh] sm:max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y transform-gpu rounded-3xl bg-gradient-to-br from-[#c4151c] via-[#9e1016] to-[#14151a] text-white shadow-[0_25px_70px_-15px_rgba(196,21,28,0.65)] border border-white/20"
          >
            {/* Close Button top-right */}
            <button
              type="button"
              onClick={handleDismissAffiliateAd}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 rounded-full bg-black/45 p-2 text-white/85 hover:bg-black/65 hover:text-white transition-colors cursor-pointer ring-1 ring-white/20"
              aria-label="Close advertisement"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid sm:grid-cols-12 items-stretch">
              {/* Left Column: Smiling Student with Backpack & Tablet */}
              <div className="relative sm:col-span-5 h-40 sm:h-auto min-h-[160px] sm:min-h-full overflow-hidden bg-black/30">
                <img
                  src="/images/affiliate-modal-student.jpg"
                  alt="GAMAT student trading with tablet and carrying backpack"
                  className="h-full w-full object-cover object-top sm:object-center"
                />
                {/* Subtle gradient overlay on mobile & desktop edge */}
                <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-transparent via-transparent to-[#9e1016]/80 sm:to-[#9e1016]" />

                {/* Small float badge on image */}
                <div className="absolute bottom-3 left-3 z-10 rounded-xl bg-black/60 px-3 py-1.5 backdrop-blur-md border border-white/15">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Student &amp; Ambassador</p>
                  <p className="text-xs font-black text-white">GAMAT FX Academy</p>
                </div>
              </div>

              {/* Right Column: Copy & CTAs */}
              <div className="relative sm:col-span-7 p-4 sm:p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white backdrop-blur-xs ring-1 ring-white/25 shadow-xs">
                      <Share2 className="h-3 w-3 text-amber-300" />
                      Ambassador Program
                    </span>
                  </div>

                  <h3 className="mt-3.5 font-display text-xl sm:text-2xl font-black leading-tight text-white">
                    Earn {store.affiliateSettings?.defaultCommissionPercent || 15}% Cash Commission on Every Student Referral
                  </h3>

                  <p className="mt-2 text-xs sm:text-sm text-white/85 leading-relaxed">
                    Partner with GAMAT FX. Share your unique link with fellow traders, course mates, or physical academy peers. Earn instant cash payouts directly to your bank or USDT wallet whenever they enroll.
                  </p>

                  {/* Highlights */}
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-bold text-white/90">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1.5 backdrop-blur-xs border border-white/10">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" /> Direct Bank &amp; USDT
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1.5 backdrop-blur-xs border border-white/10">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" /> Instant Tracking
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1.5 backdrop-blur-xs border border-white/10 sm:col-span-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" /> 5% Welcome Discount for Your Friends
                    </span>
                  </div>
                </div>

                {/* CTAs */}
                <div className="mt-6 flex flex-wrap items-center gap-3 pt-3 border-t border-white/15">
                  <button
                    type="button"
                    onClick={handleJoinAffiliateFromAd}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 font-display text-xs sm:text-sm font-black text-[#9e1016] shadow-xl hover:bg-cream hover:shadow-2xl transition cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    <span>Join &amp; Get Referral Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissAffiliateAd}
                    className="text-xs font-bold text-white/75 hover:text-white transition px-3 py-2 cursor-pointer"
                  >
                    Maybe later
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  /* ---------------------------- Tab panels ---------------------------- */

  function Overview() {
    const inProgress = enrollments.filter((e) => {
      const p = progressOf(e.courseId);
      return p > 0 && p < 100;
    });
    const next = inProgress[0] ?? enrollments[0];
    const nextCourse = next ? getCourse(next.courseId) : undefined;

    return (
      <div className="space-y-8">
        {nextCourse ? (
          <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_18px_50px_-30px_rgba(22,24,28,0.3)]">
            <div className="grid sm:grid-cols-[240px_1fr]">
              <img
                src={normalizeImageUrl(nextCourse.poster, DEFAULT_FALLBACK_IMAGES.course)}
                onError={handleImageError(DEFAULT_FALLBACK_IMAGES.course)}
                alt=""
                className="h-48 sm:h-full min-h-[160px] w-full object-cover"
              />
              <div className="p-5 sm:p-7">
                <span className="chip">Continue learning</span>
                <h2 className="mt-3 font-display text-lg sm:text-xl font-bold text-ink">{nextCourse.title}</h2>
                <div className="mt-4 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progressOf(nextCourse.id)}%` }} />
                  </div>
                  <span className="text-sm font-bold text-brand">{progressOf(nextCourse.id)}%</span>
                </div>
                <button onClick={() => navigate(`/learn/${nextCourse.id}`)} className="btn-primary mt-5 w-full sm:w-auto">
                  <PlayCircle className="h-4 w-4" /> Resume Course
                </button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState title="You haven't enrolled yet" body="Browse our catalogue and start your first course today." cta="Browse Courses" to="/courses" />
        )}

        <div>
          <h2 className="font-display text-xl font-bold text-ink">Recommended for you</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {COURSES.filter((c) => !store.isEnrolled(c.id)).slice(0, 4).map((c) => (
              <button key={c.id} onClick={() => navigate(`/courses/${c.id}`)} className="card text-left !p-5">
                <img
                  src={normalizeImageUrl(c.poster, DEFAULT_FALLBACK_IMAGES.course)}
                  onError={handleImageError(DEFAULT_FALLBACK_IMAGES.course)}
                  alt=""
                  className="h-28 w-full rounded-xl object-cover"
                />
                <p className="mt-3 font-display text-sm font-bold text-ink">{c.title}</p>
                <p className="mt-1 text-xs text-muted">{c.level} · {totalLessons(c)} lessons</p>
                <p className="mt-2 font-display text-base font-extrabold text-brand">{naira(c.price)}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function MyCourses() {
    if (!enrollments.length) {
      return <EmptyState title="No courses yet" body="When you enroll in a course it will appear here." cta="Browse Courses" to="/courses" />;
    }
    return (
      <div className="space-y-5">
        {enrollments.map((e) => {
          const c = getCourse(e.courseId);
          if (!c) return null;
          const p = progressOf(c.id);
          return (
            <div key={c.id} className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_14px_45px_-28px_rgba(22,24,28,0.3)]">
              <div className="grid sm:grid-cols-[200px_1fr]">
                <img
                  src={normalizeImageUrl(c.poster, DEFAULT_FALLBACK_IMAGES.course)}
                  onError={handleImageError(DEFAULT_FALLBACK_IMAGES.course)}
                  alt=""
                  className="h-44 sm:h-full min-h-[140px] w-full object-cover"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="chip">{c.tag}</span>
                      <h3 className="mt-2 font-display text-lg font-bold text-ink">{c.title}</h3>
                      <p className="mt-1 text-xs text-muted">
                        {e.completedLessons.length} of {totalLessons(c)} lessons · enrolled {new Date(e.enrolledAt).toLocaleDateString()}
                      </p>
                    </div>
                    {p === 100 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-light px-3 py-1 text-xs font-bold text-brand">
                        <Award className="h-3.5 w-3.5" /> Complete
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${p}%` }} />
                    </div>
                    <span className="text-sm font-bold text-brand">{p}%</span>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button onClick={() => navigate(`/learn/${c.id}`)} className="btn-primary">
                      <PlayCircle className="h-4 w-4" /> {p > 0 ? "Continue" : "Start Course"}
                    </button>
                    <button onClick={() => navigate(`/courses/${c.id}`)} className="btn-outline-dark">Details</button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function Certificates({ completed, pendingPayment = [], pending, name }: { completed: string[]; pendingPayment?: string[]; pending: string[]; name: string }) {
    const studentName = formatStudentName(name.trim() || formatAccountName(user)) || "GAMAT FX Student";

    if (!completed.length && !pendingPayment.length && !pending.length) {
      return (
        <EmptyState
          title="No certificates yet"
          body="Take any course assessment and pass with 70% or higher to unlock and download your official certificate."
          cta="Browse Courses"
          to="/courses"
        />
      );
    }
    return (
      <div className="space-y-8">
        {/* Top Header Bar */}
        <div className="border-b border-line pb-5">
          <h2 className="font-display text-2xl font-extrabold text-ink">
            Certificates &amp; Assessments
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            Track your earned certificates, take academy examinations, and unlock accredited certification.
          </p>
        </div>

        {completed.length > 0 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-xl font-bold text-ink">
                Earned Certificates ({completed.length})
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-muted">
                Official accredited certificates earned through verified assessments and completed coursework.
              </p>
            </div>
            <div className="space-y-6">
              {completed.map((id) => {
                const c = getCourse(id) || (store.managedCourses.find((m) => m.id === id) ? asCourse(store.managedCourses.find((m) => m.id === id)!) : undefined);
                if (!c) return null;
                const enr = enrollments.find((e) => e.courseId === id || COURSE_ALIASES[e.courseId] === id);
                const issued = new Date(enr?.enrolledAt ?? Date.now());
                const data = {
                  name: studentName,
                  course: c.title,
                  date: issued.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
                  serial: `GX-${id.slice(0, 4).toUpperCase()}-${(user!.id).slice(-5).toUpperCase()}`,
                  hours: c.duration,
                };
                return <CertificateCard key={id} data={data} />;
              })}
            </div>
          </div>
        )}

        {pendingPayment.length > 0 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-xl font-bold text-ink">
                Passed Assessments — Certificate Fee Pending ({pendingPayment.length})
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-muted">
                You passed these examinations! Because you took the assessment directly without an online course enrollment, an official certification fee of ₦10,000 applies to issue your accredited certificate.
              </p>
            </div>
            <div className="space-y-4">
              {pendingPayment.map((id) => {
                const c = getCourse(id) || (store.managedCourses.find((m) => m.id === id) ? asCourse(store.managedCourses.find((m) => m.id === id)!) : undefined);
                const best = store.bestAttempt(id);
                if (!c) return null;
                return (
                  <div key={id} className="rounded-2xl border border-line bg-white p-4 sm:p-5 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {/* Course Thumbnail (Above on mobile, extreme left on desktop) + Info */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                        {c.poster ? (
                          <img
                            src={c.poster}
                            alt={c.title}
                            className="w-full h-36 sm:h-24 sm:w-36 shrink-0 rounded-xl object-cover border border-line shadow-xs"
                          />
                        ) : (
                          <div className="w-full h-36 sm:h-24 sm:w-36 shrink-0 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
                            <Award className="h-6 w-6" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 whitespace-nowrap">
                              <Check className="h-3 w-3 shrink-0" />
                              <span className="sm:hidden">Exam Passed ({best?.score ?? 70}%)</span>
                              <span className="hidden sm:inline">Examination Passed ({best?.score ?? 70}%)</span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200 whitespace-nowrap">
                              <span className="sm:hidden">Cert Fee: ₦10,000</span>
                              <span className="hidden sm:inline">Certificate Fee: ₦10,000</span>
                            </span>
                          </div>

                          <h4 className="mt-2 font-display text-base sm:text-lg font-bold text-ink">
                            {c.title}
                          </h4>

                          <p className="mt-1 text-xs text-muted">
                            Complete the ₦10,000 certificate fee to unlock your official verified certificate with serial number.
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center">
                        <button
                          onClick={() => setPaymentModalCourseId(id)}
                          className="btn-primary w-full sm:w-auto !py-2.5 !px-6 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <ShieldCheck className="h-4 w-4" /> Claim Certificate
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {pending.length > 0 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-xl font-bold text-ink">
                Certification Assessments ({pending.length})
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-muted">
                Assessments are accessible to everyone. Pass any assessment (70% pass mark required) to qualify for your official verified certificate.
              </p>
            </div>
            <div className="space-y-4">
              {pending.map((id) => {
                const c = getCourse(id) || (store.managedCourses.find((m) => m.id === id) ? asCourse(store.managedCourses.find((m) => m.id === id)!) : undefined);
                const quiz = store.getCourseQuiz(id) || getQuiz(id);
                const best = store.bestAttempt(id);
                if (!c) return null;
                const isFreeCourse = store.isCourseEnrolledOrPaid(id);
                return (
                  <div key={id} className="rounded-2xl border border-line bg-white p-4 sm:p-5 shadow-sm hover:border-brand/30 transition">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {/* Course Thumbnail (Above on mobile, extreme left on desktop) + Info */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                        {c.poster ? (
                          <img
                            src={c.poster}
                            alt={c.title}
                            className="w-full h-36 sm:h-24 sm:w-36 shrink-0 rounded-xl object-cover border border-line shadow-xs"
                          />
                        ) : (
                          <div className="w-full h-36 sm:h-24 sm:w-36 shrink-0 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
                            <BookOpen className="h-6 w-6" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="chip !text-[11px] !py-0.5 !px-2.5 whitespace-nowrap">
                              <span className="sm:hidden">{shortCourseLevel(c.level)}</span>
                              <span className="hidden sm:inline">{c.level || "Academy Exam"}</span>
                            </span>
                            {isFreeCourse ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                                <Check className="h-3 w-3" /> Included with Course
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                ₦10,000 on passing
                              </span>
                            )}
                          </div>

                          <h4 className="mt-2 font-display text-base sm:text-lg font-bold text-ink">
                            {c.title}
                          </h4>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                            <span>50 Questions</span>
                            <span>•</span>
                            <span>60 Mins</span>
                            <span>•</span>
                            <span>{quiz?.passMark ?? 70}% pass mark</span>
                            {best && (
                              <>
                                <span>•</span>
                                <span className="font-semibold text-brand">
                                  Best attempt: {best.score}% ({Math.max(0, (quiz?.passMark ?? 70) - best.score)}% to pass)
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center">
                        <button
                          onClick={() => navigate(`/quiz/${id}`)}
                          className="btn-primary w-full sm:w-auto !py-2.5 !px-6 text-sm font-semibold flex items-center justify-center gap-2"
                        >
                          <ListChecks className="h-4 w-4" /> Begin Exam
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {paymentModalCourseId && (
          <CertificatePaymentModal
            courseId={paymentModalCourseId}
            isOpen={true}
            onClose={() => setPaymentModalCourseId(null)}
            onSuccess={() => {
              setPaymentModalCourseId(null);
            }}
          />
        )}
      </div>
    );
  }

  function MyEvents() {
    const [dashCodeByReg, setDashCodeByReg] = useState<Record<string, string>>({});
    const [dashErrByReg, setDashErrByReg] = useState<Record<string, string>>({});
    const [dashOkByReg, setDashOkByReg] = useState<Record<string, string>>({});

    if (!myRegistrations.length) {
      return <EmptyState title="No event registrations" body="Register for a mentorship intake or webinar to see it here." cta="View Events" to="/events" />;
    }
    return (
      <div className="space-y-4">
        {myRegistrations.map((r) => {
          const evObj = store.allEvents.find((e) => e.id === r.eventId);
          const sortedSessions = [...(r.attendedSessions || [])].sort((a, b) =>
            (a.label || "").localeCompare(b.label || "", undefined, { numeric: true, sensitivity: "base" })
          );
          const totalSessionsCount = evObj?.sessions?.length || 0;
          const isMultiSession = totalSessionsCount > 0;
          const allSessionsCompleted =
            !isMultiSession ||
            evObj!.sessions!.every((ses) =>
              (r.attendedSessions || []).some((a) => a.sessionId === ses.id)
            );
          const isFullyAttended = isMultiSession ? allSessionsCompleted : Boolean(r.checkedIn);
          return (
            <div key={r.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-2xs">
              {/* Top Row: Status & Ticket */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line/60 bg-cream/30 px-4 py-3 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip ${r.status === "cancelled" ? "!bg-line/60 !text-muted" : ""}`}>
                    {r.status === "confirmed" ? "Confirmed" : "Cancelled"}
                  </span>
                  {r.status === "confirmed" && isFullyAttended && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      Attended ✓
                    </span>
                  )}
                  {r.status === "confirmed" && !isFullyAttended && isMultiSession && sortedSessions.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      {sortedSessions.length}/{totalSessionsCount} Sessions
                    </span>
                  )}
                  {r.status === "confirmed" && !isFullyAttended && !(isMultiSession && sortedSessions.length > 0) && r.seatConfirmed && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      Seat Confirmed
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center gap-2 rounded-lg border border-dashed border-brand/40 bg-brand-light px-2.5 py-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-muted">Ticket</span>
                  <span className="font-display text-xs font-extrabold text-brand">{r.ticket}</span>
                </div>
              </div>

              {/* Main Body: Event Info + Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 sm:p-6">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base sm:text-lg font-bold text-ink leading-snug">
                    {r.eventTitle}
                  </h3>
                  <p className="mt-1 text-xs text-muted">
                    {r.eventDate} · registered {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>

                {r.status === "confirmed" && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isFullyAttended && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadCertificate(
                            {
                              name: (user ? `${user.firstName} ${user.lastName}`.trim() : "") || r.name,
                              course: `${r.eventTitle} — Attendance`,
                              date: r.eventDate,
                              serial: `EVT-${r.ticket}`,
                            },
                            store.publishedTeam
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        <Award className="h-3.5 w-3.5" /> Attendance Certificate
                      </button>
                    )}
                    {!r.seatConfirmed && !isFullyAttended && sortedSessions.length === 0 && (
                      <button
                        type="button"
                        onClick={() => store.confirmEventSeat(r.id)}
                        className="btn-primary !py-2 !px-3.5 text-xs"
                      >
                        Confirm Seat
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (confirm("Cancel this registration? Your seat will be released.")) {
                          store.cancelRegistration(r.id);
                        }
                      }}
                      className="btn-outline-dark !py-2 !px-3.5 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {/* Session Attendance Track (when multi-day sessions attended) */}
              {r.status === "confirmed" && sortedSessions.length > 0 && (
                <div className="border-t border-line/60 bg-emerald-50/30 px-4 py-3 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800/80">
                      Session Attendance
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      {sortedSessions.length}
                      {totalSessionsCount > 0 ? ` / ${totalSessionsCount}` : ""} session{sortedSessions.length === 1 ? "" : "s"} completed
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sortedSessions.map((a) => (
                      <span
                        key={a.sessionId}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-200/90 px-2.5 py-1 text-[11px] font-bold text-emerald-700 shadow-2xs"
                      >
                        {a.label} <span className="text-emerald-500">✓</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer: Live Check-In */}
              {r.status === "confirmed" && !isFullyAttended && (
                <form
                  onSubmit={(evForm) => {
                    evForm.preventDefault();
                    setDashErrByReg((p) => ({ ...p, [r.id]: "" }));
                    setDashOkByReg((p) => ({ ...p, [r.id]: "" }));
                    const res = store.checkInWithCode(r.eventId, r.ticket, dashCodeByReg[r.id] || "");
                    if (res.ok) {
                      setDashCodeByReg((p) => ({ ...p, [r.id]: "" }));
                      setDashOkByReg((p) => ({ ...p, [r.id]: "Attendance checked in!" }));
                    } else {
                      setDashErrByReg((p) => ({ ...p, [r.id]: res.error || "Invalid code" }));
                    }
                  }}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-line bg-cream/50 px-4 py-3 sm:px-6"
                >
                  <span className="text-xs font-semibold text-ink shrink-0">Live Check-In:</span>
                  <div className="flex flex-1 items-center gap-2 w-full sm:max-w-xs">
                    <input
                      type="text"
                      value={dashCodeByReg[r.id] || ""}
                      onChange={(e) => setDashCodeByReg((p) => ({ ...p, [r.id]: e.target.value.toUpperCase() }))}
                      placeholder={evObj?.sessions?.length ? "Enter class session code" : "Enter event / class code"}
                      className="flex-1 min-w-0 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-mono text-ink outline-none focus:border-brand"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-bold text-white hover:bg-brand-dark transition cursor-pointer shrink-0"
                    >
                      Check In
                    </button>
                  </div>
                  {dashOkByReg[r.id] && <p className="text-[11px] font-semibold text-emerald-700">{dashOkByReg[r.id]}</p>}
                  {dashErrByReg[r.id] && <p className="text-[11px] font-semibold text-rose-600">{dashErrByReg[r.id]}</p>}
                </form>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  /* ---------------------------- Billing panel ---------------------------- */

  function BillingSection() {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">Billing &amp; Invoices</h2>
          <p className="mt-1 text-sm text-muted">
            Payment records, transaction reference numbers, and receipts for your enrolled courses and tools.
          </p>
        </div>

        {/* Shortcut to Wallet */}
        <div className="rounded-2xl border border-line bg-cream/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-line text-ink shrink-0">
              <Wallet className="h-4 w-4 text-brand" />
            </div>
            <div>
              <p className="font-bold text-ink text-sm">Affiliate Commission &amp; Payout Wallet</p>
              <p className="text-[11px] text-muted">Looking for your referral earnings, balance, or payout disbursement settings?</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("wallet")}
            className="px-4 py-2 rounded-xl bg-white border border-line text-xs font-bold text-ink hover:border-brand hover:text-brand transition cursor-pointer shrink-0 self-start sm:self-center"
          >
            Go to Wallet →
          </button>
        </div>

        {myPayments.length === 0 ? (
          <EmptyState
            title="No payment records yet"
            body="Your course purchase receipts and transaction references will appear here once you enroll in paid courses or trading tools."
            cta="Browse Courses"
            to="/courses"
          />
        ) : (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-xs sm:text-sm">
                  <thead className="bg-cream text-left font-bold text-muted border-b border-line">
                    <tr>
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-5 py-3">Course / Tool</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {myPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3.5">
                          <code className="rounded bg-cream px-2 py-1 text-xs font-mono font-bold text-brand">
                            {p.ref}
                          </code>
                        </td>
                        <td className="px-5 py-3.5 text-ink font-semibold">{p.courseTitle}</td>
                        <td className="px-5 py-3.5 font-bold text-ink">{naira(p.amount)}</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              p.status === "paid"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : p.status === "refunded"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-line text-muted"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-muted">
                          {new Date(p.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Refund & Billing Support notice */}
            <div className="rounded-2xl border border-line bg-white p-5 text-xs text-muted flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-bold text-ink text-sm">Need billing assistance or refund review?</p>
                <p className="mt-1 leading-relaxed">
                  Enrollments are generally non-refundable. If you have exceptional circumstances (e.g. within 7 days of purchase without accessing materials), our support team can review your request.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={CONTACT.whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary !py-2 !text-xs"
                >
                  Message Support
                </a>
                <button
                  type="button"
                  onClick={() => navigate("/contact")}
                  className="btn-outline-dark !py-2 !text-xs cursor-pointer"
                >
                  Contact Form
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ------------------------ Staff article editor ------------------------ */

  function MyArticles() {
    const canPublish = store.can("posts:publish");
    const canManageAll = store.can("posts:manage");
    const list = canManageAll ? store.posts : store.myPosts;
    const blank = { id: "", slug: "", title: "", excerpt: "", category: CATEGORIES[0], body: "", image: "", tags: "" };
    const [editing, setEditing] = useState<typeof blank | null>(null);
    const [msg, setMsg] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const open = (p?: typeof store.posts[number]) =>
      setEditing(p
        ? { id: p.id, slug: p.slug, title: p.title, excerpt: p.excerpt, category: p.category, body: p.body, image: p.image ?? "", tags: p.tags.join(", ") } as typeof blank
        : { ...blank });

    const submit = (status: "draft" | "published") => {
      if (!editing) return;
      const res = store.savePost({
        id: editing.id || undefined,
        slug: editing.slug, title: editing.title, excerpt: editing.excerpt,
        category: editing.category, body: editing.body, image: editing.image || undefined,
        tags: editing.tags.split(",").map((t) => t.trim()).filter(Boolean),
        status,
      });
      if (!res.ok) { setError(res.error ?? "Could not save."); return; }
      setError(null);
      setEditing(null);
      setMsg(status === "published"
        ? (canPublish ? "Article published." : "Submitted for editor review.")
        : "Draft saved.");
      window.setTimeout(() => setMsg(null), 3500);
    };

    if (editing) {
      return (
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-[0_18px_50px_-32px_rgba(22,24,28,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-ink">{editing.id ? "Edit article" : "New article"}</h2>
            <button onClick={() => { setEditing(null); setError(null); }} className="btn-outline-dark !py-2.5">Cancel</button>
          </div>

          {error && (
            <p className="mt-5 flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-light p-3 text-sm text-ink/80">
              <AlertCircle className="h-4 w-4 shrink-0 text-brand" /> {error}
            </p>
          )}

          <div className="mt-6 space-y-5">
            <Input label="Title" value={editing.title} onChange={(v) => setEditing({ ...editing, title: v })} ph="How to read the economic calendar" />
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Category</label>
                <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white">
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <Input label="Tags (comma separated)" value={editing.tags} onChange={(v) => setEditing({ ...editing, tags: v })} ph="NFP, CPI" />
            </div>
            <Input label="Cover image URL (optional)" value={editing.image} onChange={(v) => setEditing({ ...editing, image: v })} ph="https://…" />
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Excerpt</label>
              <textarea rows={2} value={editing.excerpt} onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
                placeholder="A one or two sentence summary shown on the blog index."
                className="w-full resize-none rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Article body</label>
              <RichTextEditor
                value={editing.body}
                onChange={(html) => setEditing((prev) => (prev ? { ...prev, body: html } : prev))}
                placeholder="Start writing your article… Use the toolbar to format headings, lists, quotes and links."
              />
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <button onClick={() => submit("draft")} className="btn-outline-dark"><Save className="h-4 w-4" /> Save draft</button>
            <button onClick={() => submit("published")} className="btn-primary">
              <Send className="h-4 w-4" /> {canPublish ? "Publish now" : "Submit for review"}
            </button>
            {!canPublish && <span className="text-xs text-muted">Your level requires editor approval before publishing.</span>}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">My articles</h2>
            <p className="mt-1 text-sm text-muted">
              {canManageAll ? "You can edit and publish any article." : "Write drafts and submit them for editor review."}
            </p>
          </div>
          <button onClick={() => open()} className="btn-primary"><Plus className="h-4 w-4" /> New article</button>
        </div>

        {msg && (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> {msg}
          </p>
        )}

        {list.length ? (
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {list.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 sm:gap-4 p-4 sm:p-5">
                <FileText className="h-5 w-5 shrink-0 text-brand" />
                <div className="min-w-[160px] flex-1">
                  <p className="truncate font-display text-base font-bold text-ink">{p.title || "Untitled"}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {p.category} · {p.authorName} · updated {new Date(p.updatedAt).toLocaleDateString()}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                  p.status === "published" ? "bg-emerald-50 text-emerald-700"
                    : p.status === "pending" ? "bg-amber-50 text-amber-700" : "bg-line/60 text-muted"}`}>
                  {p.status}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => open(p)} className="btn-outline-dark !py-2"><PenSquare className="h-4 w-4" /> Edit</button>
                  {canPublish && p.status !== "published" && (
                    <button onClick={() => store.setPostStatus(p.id, "published")} className="btn-primary !py-2">Publish</button>
                  )}
                  {canPublish && p.status === "published" && (
                    <button onClick={() => store.setPostStatus(p.id, "draft")} className="btn-outline-dark !py-2">Unpublish</button>
                  )}
                  <button onClick={() => { if (confirm("Delete this article?")) store.deletePost(p.id); }}
                    className="rounded-lg p-2 text-muted transition hover:bg-brand-light hover:text-brand" aria-label="Delete">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line bg-white p-10 sm:p-14 text-center">
            <PenSquare className="mx-auto h-12 w-12 text-brand/35" />
            <h3 className="mt-5 font-display text-lg font-bold text-ink">No articles yet</h3>
            <p className="mt-1.5 text-sm text-muted">Write your first piece for the GAMAT blog.</p>
            <button onClick={() => open()} className="btn-primary mt-6"><Plus className="h-4 w-4" /> New article</button>
          </div>
        )}
      </div>
    );
  }

  function TeamBioForm() {
    const { submitTeamBio, teamBios, updateProfile, user: u } = store;
    const mine = teamBios.filter((b) => b.userId === u?.id);
    const latest = mine[0];
    const fileRef = useRef<HTMLInputElement | null>(null);
    const draftKey = `gamat_team_bio_draft_${u?.id || "anon"}`;
    const [form, setForm] = useState(() => {
      const defaults = {
        role: latest?.role || u?.jobTitle || "",
        focus: latest?.focus || "",
        bio: latest?.bio || u?.bio || "",
        longBio: latest?.longBio || "",
        expertiseText: latest?.expertiseText || "",
        milestonesText: latest?.milestonesText || "",
      };
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            return { ...defaults, ...parsed };
          }
        }
      } catch {}
      return defaults;
    });
    useEffect(() => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(form));
      } catch {}
    }, [draftKey, form]);
    const [photo, setPhoto] = useState(u?.avatar || latest?.avatar || "");
    const [msg, setMsg] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const pickPhoto = (file?: File) => {
      if (!file) return;
      const isImg = file.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif)$/i.test(file.name);
      if (!isImg) { setError("Please choose an image file."); return; }
      if (file.size > 8 * 1024 * 1024) { setError("Image must be smaller than 8MB."); return; }
      setError(null);
      openCropModal(file, "team");
    };

    const submit = (e: React.FormEvent) => {
      e.preventDefault();
      setSaving(true);
      if (photo && photo !== u?.avatar) updateProfile({ avatar: photo });
      const res = submitTeamBio(form);
      setSaving(false);
      if (!res.ok) { setError(res.error ?? "Could not submit."); setMsg(null); return; }
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      setError(null);
      setMsg("Bio and photo submitted for admin review. Your photo already updates your account and any linked team page.");
    };

    return (
      <div className="space-y-6">
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-sm">
          <h2 className="font-display text-xl font-bold text-ink">Team bio for the public site</h2>
          <p className="mt-2 text-sm text-muted">
            Upload your photo and bio for About the Team. Your picture updates your account immediately
            and syncs to your public team page when linked; admins review the written bio before publish.
          </p>

          {latest && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-cream px-3 py-1 text-xs font-bold text-ink">
              Latest submission:{" "}
              <span className={
                latest.status === "approved" ? "text-emerald-600"
                  : latest.status === "pending" ? "text-amber-600" : "text-muted"
              }>
                {latest.status}
              </span>
            </p>
          )}

          <form onSubmit={submit} className="mt-6 space-y-5">
            {error && <p className="rounded-xl border border-brand/30 bg-brand-light p-3 text-sm">{error}</p>}
            {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</p>}

            {/* Photo upload */}
            <div className="rounded-2xl border border-line bg-cream p-4 sm:p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-muted text-center sm:text-left">Profile photo</p>
              <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
                <div className="relative shrink-0">
                  {photo ? (
                    <img src={photo} alt="Team photo" className="h-24 w-24 rounded-2xl object-cover ring-4 ring-brand/20" />
                  ) : (
                    <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark font-display text-2xl font-extrabold text-white">
                      {((u?.firstName?.[0] ?? "") + (u?.lastName?.[0] ?? "")).toUpperCase()}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white shadow-lg transition hover:bg-brand cursor-pointer"
                    aria-label="Upload picture"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex w-full flex-col items-center gap-2.5 sm:w-auto sm:items-start">
                  <div className="flex flex-wrap justify-center gap-2.5 sm:justify-start sm:gap-3">
                    <button type="button" onClick={() => fileRef.current?.click()} className="btn-outline-dark !py-2.5 !px-4 text-xs sm:text-sm">
                      <Camera className="h-4 w-4" /> {photo ? "Change photo" : "Upload photo"}
                    </button>
                    {photo && (
                      <button type="button" onClick={() => { setPhoto(""); updateProfile({ avatar: undefined }); }} className="btn-outline-dark !py-2.5 !px-4 text-xs sm:text-sm">
                        <Trash2 className="h-4 w-4" /> Remove
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-muted text-center sm:text-left">JPG or PNG, square works best. Max 3MB. Shows on your team page, forum and dashboard.</p>
                </div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              </div>

              <AvatarPicker
                value={photo}
                onChange={(url) => {
                  setPhoto(url);
                }}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Role / title *</label>
                <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white"
                  placeholder="Senior Market Analyst" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Focus line</label>
                <input value={form.focus} onChange={(e) => setForm({ ...form, focus: e.target.value })}
                  className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white"
                  placeholder="Indices · Crypto" />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Short bio *</label>
              <textarea required rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="w-full resize-none rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white"
                placeholder="2–3 sentences for your team card and profile header." />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Long bio</label>
              <textarea rows={6} value={form.longBio} onChange={(e) => setForm({ ...form, longBio: e.target.value })}
                className="w-full resize-y rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white"
                placeholder="Full profile story shown on your individual team page." />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Expertise (one per line)</label>
              <textarea rows={4} value={form.expertiseText} onChange={(e) => setForm({ ...form, expertiseText: e.target.value })}
                className="w-full resize-none rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white"
                placeholder={"Price action & liquidity\nSession analysis"} />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Milestones (one per line: Year — Title: Body)
              </label>
              <textarea rows={4} value={form.milestonesText} onChange={(e) => setForm({ ...form, milestonesText: e.target.value })}
                className="w-full resize-none rounded-xl border border-line bg-cream px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white"
                placeholder="2023 — Joined GAMAT: Took ownership of student success systems." />
            </div>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : <><Send className="h-4 w-4" /> Submit for admin review</>}
            </button>
          </form>
        </div>

        {mine.length > 1 && (
          <div className="rounded-2xl border border-line bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Submission history</p>
            <ul className="mt-3 space-y-2">
              {mine.map((b) => (
                <li key={b.id} className="flex items-center justify-between rounded-xl bg-cream px-3 py-2 text-sm">
                  <span className="text-ink">{new Date(b.createdAt).toLocaleDateString()}</span>
                  <span className="font-bold capitalize text-brand">{b.status}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function AffiliateSection({
  user,
  enrollments,
  myPayments,
  setTab,
}: {
  user: NonNullable<ReturnType<typeof useStore>["user"]>;
  enrollments: ReturnType<typeof useStore>["enrollments"];
  myPayments: ReturnType<typeof useStore>["myPayments"];
  setTab: (t: Tab) => void;
}) {
  const store = useStore();
  const profile = store.myAffiliateProfile;
  const [copiedCode, setCopiedCode] = useState(false);

  if (!profile) return null;

  const commissionPercent = store.affiliateSettings?.defaultCommissionPercent || 15;
  const minPayout = store.affiliateSettings?.minimumPayoutAmount || 10000;

  const referredAccounts = (store.admin?.accounts || []).filter(
    (a) =>
      a.id !== user.id &&
      a.referredBy &&
      (a.referredBy === user.id ||
        a.referredBy.trim().toUpperCase() === profile.referralCode.trim().toUpperCase())
  );
  const actualReferredCount = Math.max(profile.totalSignups, referredAccounts.length);

  const paidPrices = [
    ...COURSES.map((c) => c.price || 0),
    ...store.managedCourses.filter((m) => m.published !== false).map((m) => m.price || 0),
  ].filter((p) => p > 0);
  const minEarn = paidPrices.length ? Math.round((Math.min(...paidPrices) * commissionPercent) / 100) : 0;
  const maxEarn = paidPrices.length ? Math.round((Math.max(...paidPrices) * commissionPercent) / 100) : 0;
  const earnRangeLabel =
    minEarn > 0 && maxEarn > minEarn
      ? `${naira(minEarn)} – ${naira(maxEarn)}`
      : minEarn > 0
      ? naira(minEarn)
      : `${commissionPercent}%`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  return (
    <div className="space-y-8">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-ink">
            Invite & Earn Commissions
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            Share your personal invite link or enrollment announcement card. Earn <strong>{commissionPercent}% commission ({earnRangeLabel} per paid referral)</strong> when friends enroll in paid programs or store tools.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyCode}
          title="Click to copy invite code"
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink shadow-xs hover:border-brand/40 hover:bg-cream/40 transition cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Invite Code:</span>
          <code className="font-mono text-xs font-black text-brand select-all bg-cream/70 px-2 py-0.5 rounded-md border border-line/60">
            {profile.referralCode}
          </code>
          {copiedCode ? (
            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600">
              <Check className="h-3.5 w-3.5" />
              <span>Copied!</span>
            </span>
          ) : (
            <Copy className="h-3.5 w-3.5 text-muted hover:text-ink transition" />
          )}
        </button>
      </div>

      {/* Top Earnings & Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Available Balance</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2 min-w-0">
            <span
              className="font-display text-2xl font-extrabold text-ink tabular-nums truncate"
              title={naira(profile.pendingBalance)}
            >
              {profile.pendingBalance >= 1_000_000 ? compactNaira(profile.pendingBalance) : naira(profile.pendingBalance)}
            </span>
            <button
              type="button"
              onClick={() => setTab("wallet")}
              disabled={profile.pendingBalance < minPayout}
              className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition disabled:opacity-40 cursor-pointer shrink-0"
            >
              Withdraw
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">Min withdrawal: {naira(minPayout)}</p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Total Earned</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Award className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 min-w-0">
            <span
              className="font-display text-2xl font-extrabold text-ink tabular-nums truncate block"
              title={naira(profile.totalEarned)}
            >
              {profile.totalEarned >= 1_000_000 ? compactNaira(profile.totalEarned) : naira(profile.totalEarned)}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">{earnRangeLabel} per referral ({commissionPercent}%)</p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Referred Students</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-ink">
              {actualReferredCount}
            </span>
            <span className="text-xs font-semibold text-emerald-600">
              ({profile.totalConversions} paid)
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">Active accounts registered with your code</p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Link Visits</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
              <MousePointerClick className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="font-display text-2xl font-extrabold text-ink">
              {profile.totalClicks}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">Traffic to your personal invite link</p>
        </div>
      </div>

      {referredAccounts.length > 0 && (
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-ink">
              Referred Students ({referredAccounts.length})
            </h3>
            <span className="text-xs text-muted">Registered using your invite link/code</span>
          </div>
          <div className="divide-y divide-line/60">
            {referredAccounts.map((ra) => (
              <div key={ra.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  {ra.avatar ? (
                    <img src={ra.avatar} alt={formatAccountName(ra)} className="h-8 w-8 rounded-full object-cover border border-line" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
                      {(ra.firstName?.[0] || "") + (ra.lastName?.[0] || "")}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">{formatAccountName(ra)}</p>
                    <p className="truncate text-[11px] text-muted">
                      Joined {new Date(ra.joined).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  Registered
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compute enrolled & paid courses for this student */}
      {(() => {
        const resolveCourse = (id: string) =>
          getCourse(id) || store.managedCourses.find((m) => m.id === id);

        const studentEnrolledCourses: { id: string; title: string; isPaid?: boolean; enrolledAt?: string }[] = [];

        // 1. From active enrollments (exclude store items / events)
        enrollments.forEach((e) => {
          if (e.courseId.startsWith("store-") || e.courseId.startsWith("event-")) return;
          const course = resolveCourse(e.courseId);
          if (!course) return;
          const title = course.title;
          const isPaid =
            (course.price ?? 0) > 0 ||
            myPayments.some((p) => p.courseId === e.courseId && p.status === "paid");
          if (!studentEnrolledCourses.some((item) => item.title.toLowerCase() === title.toLowerCase())) {
            studentEnrolledCourses.push({
              id: e.courseId,
              title,
              isPaid,
              enrolledAt: e.enrolledAt,
            });
          }
        });

        // 2. From confirmed course payments (strictly exclude store-* and event-* purchases)
        myPayments
          .filter((p) => p.status === "paid" && !p.courseId.startsWith("store-") && !p.courseId.startsWith("event-"))
          .forEach((p) => {
            const course = resolveCourse(p.courseId);
            if (!course) return;
            const title = course.title;
            if (!studentEnrolledCourses.some((item) => item.title.toLowerCase() === title.toLowerCase())) {
              studentEnrolledCourses.push({
                id: p.courseId,
                title,
                isPaid: true,
                enrolledAt: p.createdAt,
              });
            }
          });

        const catalogCourses = [
          ...COURSES.map((c) => ({ id: c.id, title: c.title, price: c.price })),
          ...store.managedCourses
            .filter((m) => m.published !== false && !COURSES.some((c) => c.id === m.id))
            .map((m) => ({ id: m.id, title: m.title, price: m.price })),
        ];

        return (
          <AffiliateCard
            profile={profile}
            avatarUrl={user.avatar}
            enrolledCourses={studentEnrolledCourses}
            availableCourses={catalogCourses}
            commissionPercent={commissionPercent}
            minimumPayoutAmount={minPayout}
            onUpdateQuote={(quote) => store.updateMyAffiliateProfile({ personalQuote: quote })}
            onUpdateCourseTitle={(title) => store.updateMyAffiliateProfile({ enrolledCourseTitle: title })}
            onUpdateDisplayName={(name) => store.updateMyAffiliateProfile({ cardDisplayName: name })}
          />
        );
      })()}

      {/* Link to Student Wallet */}
      <div className="pt-2">
        <div className="rounded-2xl border border-line bg-white p-4 sm:p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1">
            <div className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0 mt-0.5 shadow-xs border border-emerald-100/60">
              <Wallet className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-display text-sm sm:text-base font-bold text-ink leading-snug">
                Commission Ledger &amp; Preferred Payout Method
              </h4>
              <p className="mt-1 text-xs text-muted leading-relaxed">
                Track your referral sales, monitor withdrawal payouts, and set your default bank or USDT account in your Wallet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("wallet")}
            className="px-4 py-2.5 rounded-xl bg-ink text-white font-bold text-xs hover:bg-slate-800 transition cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 w-full sm:w-auto shadow-xs"
          >
            <span>Open Student Wallet</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------- Student Wallet Hub ---------------------------- */

function WalletSection({
  user,
  enrollments: _enrollments,
  setTab,
}: {
  user: NonNullable<ReturnType<typeof useStore>["user"]>;
  enrollments: ReturnType<typeof useStore>["enrollments"];
  setTab: (t: Tab) => void;
}) {
  const store = useStore();
  const profile = store.myAffiliateProfile;
  const commissions = store.affiliateCommissions.filter(
    (c) => c.affiliateUserId === user.id || (profile && c.affiliateCode === profile.referralCode)
  );
  const myPayouts = store.payoutRequests.filter((p) => p.affiliateUserId === user.id);
  const minPayout = store.affiliateSettings?.minimumPayoutAmount || 10000;
  const commissionPercent = store.affiliateSettings?.defaultCommissionPercent || 15;

  // Withdrawal modal state
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState(
    profile && profile.pendingBalance >= minPayout ? profile.pendingBalance : minPayout
  );
  const [payoutMethod, setPayoutMethod] = useState<"bank" | "usdt" | "paypal">(profile?.payoutMethod || "bank");
  const [payoutDetails, setPayoutDetails] = useState(profile?.payoutDetails || "");
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [payoutSuccess, setPayoutSuccess] = useState(false);

  // Preferred payout method configuration state
  const [isEditingMethod, setIsEditingMethod] = useState(!profile?.payoutDetails);
  const [prefMethod, setPrefMethod] = useState<"bank" | "usdt" | "paypal">(profile?.payoutMethod || "bank");
  const [bankName, setBankName] = useState("");
  const [customBankName, setCustomBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState(
    formatAccountName(user)
  );
  const [usdtAddress, setUsdtAddress] = useState("");
  const [paypalEmail, setPaypalEmail] = useState(user.email || "");
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync from profile on mount/change only when not actively editing
  useEffect(() => {
    if (isEditingMethod) return;
    if (profile?.payoutMethod) {
      setPrefMethod(profile.payoutMethod);
      setPayoutMethod(profile.payoutMethod);
    }
    if (profile?.payoutDetails) {
      setPayoutDetails(profile.payoutDetails);
      if (profile.payoutMethod === "usdt") {
        setUsdtAddress(profile.payoutDetails.replace(/^TRC20:\s*/i, ""));
      } else if (profile.payoutMethod === "paypal") {
        setPaypalEmail(profile.payoutDetails.replace(/^PayPal:\s*/i, ""));
      } else if (profile.payoutMethod === "bank") {
        const parts = profile.payoutDetails.split(/[•-]/).map((s) => s.trim());
        if (parts[0]) {
          if (NIGERIAN_BANKS.includes(parts[0])) {
            setBankName(parts[0]);
          } else {
            setBankName("Other Bank");
            setCustomBankName(parts[0]);
          }
        }
        if (parts[1]) {
          const accNum = parts[1].split(" ")[0];
          setAccountNumber(accNum);
        }
      }
    }
  }, [profile?.payoutMethod, profile?.payoutDetails, isEditingMethod]);

  const handleSavePreferredMethod = (e: React.FormEvent) => {
    e.preventDefault();
    let formatted = "";
    if (prefMethod === "bank") {
      const resolvedBank = bankName === "Other Bank" ? customBankName.trim() : bankName.trim();
      if (!resolvedBank || !accountNumber.trim() || !accountName.trim()) return;
      formatted = `${resolvedBank} • ${accountNumber.trim()} (${accountName.trim()})`;
    } else if (prefMethod === "usdt") {
      if (!usdtAddress.trim()) return;
      formatted = `TRC20: ${usdtAddress.trim()}`;
    } else if (prefMethod === "paypal") {
      if (!paypalEmail.trim()) return;
      formatted = `PayPal: ${paypalEmail.trim()}`;
    }

    store.updateMyAffiliateProfile({
      payoutMethod: prefMethod,
      payoutDetails: formatted,
    });
    setPayoutMethod(prefMethod);
    setPayoutDetails(formatted);
    setIsEditingMethod(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleRequestPayout = (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError(null);
    const res = store.requestPayout(Number(payoutAmount), payoutMethod, payoutDetails);
    if (!res.ok) {
      setPayoutError(res.error || "Unable to submit withdrawal request.");
      return;
    }
    setPayoutSuccess(true);
    setTimeout(() => {
      setPayoutSuccess(false);
      setPayoutModalOpen(false);
    }, 2000);
  };

  const hasSavedMethod = Boolean(profile?.payoutDetails);

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-ink">
            Student Wallet &amp; Payouts
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            Manage your commission earnings, configure your default payout account, and monitor payment records.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab("affiliate")}
            className="px-3.5 py-2 rounded-xl border border-line bg-white text-xs font-bold text-ink hover:bg-slate-50 transition cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <Share2 className="h-3.5 w-3.5 text-brand" />
            <span>Invite &amp; Earn</span>
          </button>
        </div>
      </div>

      {/* 3 Top Financial Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Available Commission Balance */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Available Balance</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2 min-w-0">
            <span
              className="font-display text-2xl font-extrabold text-ink tabular-nums truncate"
              title={naira(profile?.pendingBalance || 0)}
            >
              {(profile?.pendingBalance || 0) >= 1_000_000
                ? compactNaira(profile?.pendingBalance || 0)
                : naira(profile?.pendingBalance || 0)}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!hasSavedMethod) {
                  setIsEditingMethod(true);
                }
                setPayoutAmount(profile && profile.pendingBalance >= minPayout ? profile.pendingBalance : minPayout);
                setPayoutModalOpen(true);
              }}
              disabled={(profile?.pendingBalance || 0) < minPayout}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition disabled:opacity-40 cursor-pointer shrink-0"
            >
              Withdraw
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">
            {(profile?.pendingBalance || 0) < minPayout
              ? `Requires minimum ${naira(minPayout)} balance to withdraw`
              : `Ready to disburse to your preferred account`}
          </p>
        </div>

        {/* Total Paid Out */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Total Disbursed</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 min-w-0">
            <span className="font-display text-2xl font-extrabold text-ink tabular-nums truncate block">
              {naira(profile?.paidOut || 0)}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">Paid to your bank or crypto account</p>
        </div>

        {/* Total Earned */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-bold uppercase tracking-wider">Total Earned</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 min-w-0">
            <span className="font-display text-2xl font-extrabold text-ink tabular-nums truncate block">
              {naira(profile?.totalEarned || 0)}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">{commissionPercent}% commission on referred enrollments</p>
        </div>
      </div>

      {/* Preferred Payment Method Card */}
      <div className="rounded-2xl border border-line bg-white p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h3 className="font-display text-base sm:text-lg font-extrabold text-ink">
              Preferred Payout Destination
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Your default disbursement account for affiliate commission withdrawals.
            </p>
          </div>

          {!isEditingMethod && hasSavedMethod && (
            <button
              type="button"
              onClick={() => setIsEditingMethod(true)}
              className="btn-outline-dark !py-1.5 !px-3.5 !text-xs self-start sm:self-auto cursor-pointer"
            >
              Change Method
            </button>
          )}
        </div>

        {savedNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Preferred payout method saved successfully! Future withdrawals will disburse here automatically.</span>
          </div>
        )}

        {!isEditingMethod && hasSavedMethod ? (
          <div className="rounded-xl border border-line bg-cream/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-line shadow-xs shrink-0">
                {profile?.payoutMethod === "bank" ? (
                  <Building2 className="h-5 w-5 text-brand" />
                ) : profile?.payoutMethod === "usdt" ? (
                  <Wallet className="h-5 w-5 text-brand" />
                ) : (
                  <CreditCard className="h-5 w-5 text-brand" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-ink">
                    {profile?.payoutDetails}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active Default
                  </span>
                </div>
                <p className="text-xs text-muted mt-0.5">
                  Disbursement Method: <span className="font-semibold text-ink">{profile?.payoutMethod === "bank" ? "Nigerian Bank Transfer" : profile?.payoutMethod === "usdt" ? "USDT (TRC-20)" : "PayPal"}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsEditingMethod(true)}
              className="btn-outline-dark !py-2 !px-4 !text-xs self-start sm:self-auto cursor-pointer"
            >
              Edit Details
            </button>
          </div>
        ) : (
          <form onSubmit={handleSavePreferredMethod} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-ink">
                Choose Disbursement Method
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPrefMethod("bank")}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center gap-3 ${
                    prefMethod === "bank"
                      ? "border-brand bg-brand/5 text-ink ring-1 ring-brand/30 shadow-xs"
                      : "border-line bg-cream/40 text-muted hover:text-ink hover:bg-cream"
                  }`}
                >
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${prefMethod === "bank" ? "bg-brand text-white" : "bg-white border border-line text-muted"}`}>
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-xs">Nigerian Bank</p>
                    <p className="text-[10px] text-muted">Direct transfer in ₦ (NGN)</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPrefMethod("usdt")}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center gap-3 ${
                    prefMethod === "usdt"
                      ? "border-brand bg-brand/5 text-ink ring-1 ring-brand/30 shadow-xs"
                      : "border-line bg-cream/40 text-muted hover:text-ink hover:bg-cream"
                  }`}
                >
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${prefMethod === "usdt" ? "bg-brand text-white" : "bg-white border border-line text-muted"}`}>
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-xs">USDT (TRC-20)</p>
                    <p className="text-[10px] text-muted">Crypto wallet address</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPrefMethod("paypal")}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center gap-3 ${
                    prefMethod === "paypal"
                      ? "border-brand bg-brand/5 text-ink ring-1 ring-brand/30 shadow-xs"
                      : "border-line bg-cream/40 text-muted hover:text-ink hover:bg-cream"
                  }`}
                >
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${prefMethod === "paypal" ? "bg-brand text-white" : "bg-white border border-line text-muted"}`}>
                    <CreditCard className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-xs">PayPal</p>
                    <p className="text-[10px] text-muted">International email payout</p>
                  </div>
                </button>
              </div>
            </div>

            {prefMethod === "bank" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">Bank Name</label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-semibold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition cursor-pointer shadow-2xs"
                    required
                  >
                    <option value="">Select your bank</option>
                    {NIGERIAN_BANKS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  {bankName === "Other Bank" && (
                    <input
                      type="text"
                      placeholder="Enter bank name"
                      value={customBankName}
                      onChange={(e) => setCustomBankName(e.target.value)}
                      className="mt-2.5 w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-semibold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition shadow-2xs"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">Account Number</label>
                  <input
                    type="text"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    placeholder="10-digit NUBAN"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                    className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-mono font-semibold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition shadow-2xs"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">Account Name</label>
                  <input
                    type="text"
                    placeholder="Beneficiary full name"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-semibold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition shadow-2xs"
                    required
                  />
                </div>
              </div>
            )}

            {prefMethod === "usdt" && (
              <div className="pt-1 space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">USDT TRC-20 Wallet Address</label>
                <input
                  type="text"
                  placeholder="e.g. TYDzsYBPjxNYt8CqCXp... (TRON TRC-20 network only)"
                  value={usdtAddress}
                  onChange={(e) => setUsdtAddress(e.target.value)}
                  className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-mono font-semibold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition shadow-2xs"
                  required
                />
                <p className="text-[11px] text-muted">Please ensure your address accepts incoming transfers on the TRON (TRC-20) network.</p>
              </div>
            )}

            {prefMethod === "paypal" && (
              <div className="pt-1 space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">PayPal Email Address</label>
                <input
                  type="email"
                  placeholder="student@example.com"
                  value={paypalEmail}
                  onChange={(e) => setPaypalEmail(e.target.value)}
                  className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-semibold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition shadow-2xs"
                  required
                />
                <p className="text-[11px] text-muted">Disbursements will be routed to your active PayPal email address.</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="submit"
                className="btn-primary !py-2.5 !px-5 !text-xs cursor-pointer shadow-sm"
              >
                Save Preferred Method
              </button>
              {hasSavedMethod && (
                <button
                  type="button"
                  onClick={() => setIsEditingMethod(false)}
                  className="btn-outline-dark !py-2.5 !px-4 !text-xs cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Activity & Payout History */}
      <div className="space-y-4">
        <div>
          <h3 className="font-display text-lg font-bold text-ink">
            Activity &amp; Payout History
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Track student commissions earned through your referral code and monitor your withdrawal requests.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Referral Commissions Card */}
          <div className="rounded-3xl border border-line bg-white p-6 shadow-sm flex flex-col justify-between min-h-[260px]">
            <div>
              <div className="flex items-center justify-between border-b border-line pb-4 mb-2">
                <div className="flex items-center gap-2.5">
                  <TrendingUp className="h-5 w-5 text-brand" />
                  <div>
                    <h4 className="font-display text-base font-bold text-ink leading-tight">
                      Referral Commissions
                    </h4>
                    <p className="text-[11px] text-muted">{commissionPercent}% on all student enrollments</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-muted bg-cream px-3 py-1 rounded-full border border-line">
                  {commissions.length} {commissions.length === 1 ? "Sale" : "Sales"}
                </span>
              </div>

              {commissions.length === 0 ? (
                <div className="py-10 text-center">
                  <Users className="mx-auto h-10 w-10 text-muted/30" />
                  <p className="mt-3 font-semibold text-ink text-sm">No referral commissions yet</p>
                  <p className="mt-1 text-xs text-muted max-w-xs mx-auto leading-relaxed">
                    Share your card or invite link to earn {commissionPercent}% cash commission whenever anyone enrolls.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-line pt-1 max-h-72 overflow-y-auto pr-1">
                  {commissions.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-ink">{c.orderTitle}</p>
                        <p className="text-[11px] text-muted">
                          Referred: {c.customerName} • {new Date(c.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-display font-extrabold text-emerald-600">+{naira(c.commissionAmount)}</p>
                        <span className="text-[10px] uppercase font-bold text-muted">{c.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Withdrawal History Card */}
          <div className="rounded-3xl border border-line bg-white p-6 shadow-sm flex flex-col justify-between min-h-[260px]">
            <div>
              <div className="flex items-center justify-between border-b border-line pb-4 mb-2">
                <div className="flex items-center gap-2.5">
                  <History className="h-5 w-5 text-brand" />
                  <div>
                    <h4 className="font-display text-base font-bold text-ink leading-tight">
                      Withdrawal History
                    </h4>
                    <p className="text-[11px] text-muted">Bank, USDT, or PayPal payouts</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-muted bg-cream px-3 py-1 rounded-full border border-line">
                  {myPayouts.length} {myPayouts.length === 1 ? "Payout" : "Payouts"}
                </span>
              </div>

              {myPayouts.length === 0 ? (
                <div className="py-10 text-center">
                  <Wallet className="mx-auto h-10 w-10 text-muted/30" />
                  <p className="mt-3 font-semibold text-ink text-sm">No withdrawals requested yet</p>
                  <p className="mt-1 text-xs text-muted max-w-xs mx-auto leading-relaxed">
                    You can request a withdrawal once your commission balance reaches {naira(minPayout)}.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-line pt-1 max-h-72 overflow-y-auto pr-1">
                  {myPayouts.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-ink">{naira(p.amount)}</p>
                        <p className="text-[11px] text-muted capitalize">
                          {p.method} • {new Date(p.requestedAt).toLocaleDateString()}
                        </p>
                        {p.adminNote && <p className="text-[10px] text-emerald-600 font-medium mt-0.5">{p.adminNote}</p>}
                      </div>
                      <div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            p.status === "paid"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : p.status === "pending"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Course Invoices & Billing Shortcut */}
      <div className="rounded-2xl border border-line bg-cream/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-line text-ink shrink-0">
            <Receipt className="h-4 w-4 text-brand" />
          </div>
          <div>
            <p className="font-bold text-ink text-sm">Course Purchase Receipts &amp; Invoices</p>
            <p className="text-[11px] text-muted">Looking for transaction references and invoices from courses you enrolled in?</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setTab("billing")}
          className="px-4 py-2 rounded-xl bg-white border border-line text-xs font-bold text-ink hover:border-brand hover:text-brand transition cursor-pointer shrink-0 self-start sm:self-center"
        >
          View Billing &amp; Invoices →
        </button>
      </div>

      {/* Withdrawal Request Modal */}
      {payoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h4 className="font-display text-base font-bold text-ink">Request Affiliate Payout</h4>
              <button
                type="button"
                onClick={() => setPayoutModalOpen(false)}
                className="rounded-lg p-1 text-muted hover:bg-slate-100 hover:text-ink cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRequestPayout} className="mt-4 space-y-4 text-xs">
              {payoutError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 font-medium">
                  {payoutError}
                </div>
              )}
              {payoutSuccess && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-700 font-medium flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" /> Payout request submitted! Our finance team will disburse shortly.
                </div>
              )}

              <div>
                <label className="block font-bold text-ink mb-1">
                  Withdrawal Amount (₦) — Available: {naira(profile?.pendingBalance || 0)}
                </label>
                <input
                  type="number"
                  step={1000}
                  min={minPayout}
                  max={profile?.pendingBalance || 0}
                  value={payoutAmount || ""}
                  onChange={(e) => setPayoutAmount(e.target.value === "" ? 0 : Number(e.target.value))}
                  className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-bold text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition shadow-2xs"
                  required
                />
                <p className="mt-1 text-[11px] text-muted">Minimum withdrawal: {naira(minPayout)}</p>
              </div>

              <div>
                <label className="block font-bold text-ink mb-1">Disbursement Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["bank", "usdt", "paypal"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayoutMethod(m)}
                      className={`p-2.5 rounded-xl border text-center font-bold capitalize transition cursor-pointer text-xs ${
                        payoutMethod === m ? "border-brand bg-brand/10 text-brand" : "border-line bg-white text-muted hover:text-ink"
                      }`}
                    >
                      {m === "bank" ? "Nigerian Bank" : m === "usdt" ? "USDT (TRC20)" : "PayPal"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-ink mb-1">
                  {payoutMethod === "bank"
                    ? "Bank Name, Account Number & Name"
                    : payoutMethod === "usdt"
                    ? "USDT TRC20 Wallet Address"
                    : "PayPal Email Address"}
                </label>
                <textarea
                  rows={3}
                  value={payoutDetails}
                  onChange={(e) => setPayoutDetails(e.target.value)}
                  placeholder={
                    payoutMethod === "bank"
                      ? "e.g. Zenith Bank • 0123456789 • John Doe"
                      : payoutMethod === "usdt"
                      ? "e.g. TRC20: TYs27F38kdP92mdLm78qZ03kdfk19..."
                      : "e.g. PayPal: payments@example.com"
                  }
                  className="w-full rounded-xl border border-line bg-cream p-4 text-sm font-medium text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none transition leading-relaxed shadow-2xs"
                  required
                />
                {hasSavedMethod && payoutDetails === profile?.payoutDetails && (
                  <p className="mt-1 text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                    <Check className="h-3 w-3" /> Auto-filled from your preferred payout destination
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setPayoutModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-line font-bold text-ink hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={(profile?.pendingBalance || 0) < minPayout}
                  className="px-5 py-2 rounded-xl bg-brand text-white font-bold hover:bg-brand-dark transition cursor-pointer"
                >
                  Submit Withdrawal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


function ProfileTab({
  user,
  store,
  openCropModal,
}: {
  user: NonNullable<ReturnType<typeof useStore>["user"]>;
  store: ReturnType<typeof useStore>;
  openCropModal: (file: File, target: "profile" | "team") => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const draftKey = `gamat_profile_draft_${user.id}`;
  const [form, setForm] = useState(() => {
    const defaults = {
      firstName: user.firstName,
      middleName: user.middleName ?? "",
      lastName: user.lastName,
      nickname: user.nickname ?? "",
      phone: user.phone ?? "",
      country: user.country ?? "",
      birthday: user.birthday ?? "",
      bio: user.bio ?? "",
    };
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return { ...defaults, ...parsed };
        }
      }
    } catch {}
    return defaults;
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(form));
    } catch {}
  }, [draftKey, form]);
  const [avatar, setAvatar] = useState(user.avatar ?? "");
  useEffect(() => {
    setAvatar(user.avatar ?? "");
  }, [user.avatar]);

  // Parse YYYY-MM-DD into separate Day / Month / Year parts so mobile selects stay in sync
  const parseBday = (val: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val);
    if (!m) return { y: "", mo: "", d: "" };
    return { y: m[1], mo: m[2], d: m[3] };
  };
  const [dobParts, setDobParts] = useState(() => parseBday(form.birthday ?? ""));

  const updateDobPart = (part: "y" | "mo" | "d", val: string) => {
    setDobParts((prev) => {
      const next = { ...prev, [part]: val };
      if (next.y && next.mo && next.d) {
        const maxDay = new Date(Number(next.y), Number(next.mo), 0).getDate();
        const clampedDay = String(Math.min(Number(next.d), maxDay)).padStart(2, "0");
        next.d = clampedDay;
        setForm((f: typeof form) => ({ ...f, birthday: `${next.y}-${next.mo}-${clampedDay}` }));
      } else if (!next.y && !next.mo && !next.d) {
        setForm((f: typeof form) => ({ ...f, birthday: "" }));
      }
      return next;
    });
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 100 }, (_, i) => String(currentYear - i));
  const maxDaysInSelectedMonth =
    dobParts.y && dobParts.mo
      ? new Date(Number(dobParts.y), Number(dobParts.mo), 0).getDate()
      : dobParts.mo
        ? new Date(2000, Number(dobParts.mo), 0).getDate()
        : 31;
  const days = Array.from({ length: maxDaysInSelectedMonth }, (_, i) => String(i + 1).padStart(2, "0"));

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Has anything actually changed?
  const dirty =
    form.firstName !== user.firstName ||
    form.middleName !== (user.middleName ?? "") ||
    form.lastName !== user.lastName ||
    form.nickname !== (user.nickname ?? "") ||
    form.phone !== (user.phone ?? "") ||
    form.country !== (user.country ?? "") ||
    form.birthday !== (user.birthday ?? "") ||
    form.bio !== (user.bio ?? "") ||
    avatar !== (user.avatar ?? "");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.firstName.trim()) { setErr("First name is required."); return; }
    if (!form.lastName.trim()) { setErr("Last name is required."); return; }

    setSaving(true);
    window.setTimeout(() => {
      store.updateProfile({
        firstName: capitalizeWord(form.firstName.trim()),
        middleName: form.middleName.trim() ? capitalizeWord(form.middleName.trim()) : undefined,
        lastName: capitalizeWord(form.lastName.trim()),
        nickname: form.nickname.trim() ? formatStudentName(form.nickname) : undefined,
        phone: form.phone.trim() || undefined,
        country: form.country.trim() || undefined,
        birthday: form.birthday || undefined,
        bio: form.bio.trim() || undefined,
        avatar: avatar || undefined,
      });
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      setSaving(false);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    }, 500);
  };

  const pick = (file?: File) => {
    if (!file) return;
    const isImg = file.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif)$/i.test(file.name);
    if (!isImg) { setErr("Please choose an image file."); return; }
    if (file.size > 8 * 1024 * 1024) { setErr("Image must be smaller than 8MB."); return; }
    setErr(null);
    openCropModal(file, "profile");
  };

  const initials = `${form.firstName[0] ?? ""}${form.lastName[0] ?? ""}`.toUpperCase();
  const parsedForLabel = parseBday(form.birthday);
  const bdayLabel =
    parsedForLabel.d && parsedForLabel.mo
      ? `${Number(parsedForLabel.d)} ${MONTHS[Number(parsedForLabel.mo) - 1] ?? ""}`
      : "";

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="space-y-6">
      {/* Avatar + identity */}
      <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-[0_18px_50px_-32px_rgba(22,24,28,0.3)]">
        <h2 className="font-display text-xl font-bold text-ink">Profile picture</h2>
        <p className="mt-1 text-sm text-muted">Shown on your dashboard, certificates area and community profile.</p>

        <div className="mt-6 flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
          <div className="relative shrink-0">
            {avatar ? (
              <img
                src={normalizeImageUrl(avatar, DEFAULT_FALLBACK_IMAGES.avatar)}
                onError={handleImageError(DEFAULT_FALLBACK_IMAGES.avatar)}
                alt="Profile"
                className="h-24 w-24 rounded-2xl object-cover ring-4 ring-brand-light"
              />
            ) : (
              <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark font-display text-2xl font-extrabold text-white">
                {initials}
              </span>
            )}
            <button type="button" onClick={() => fileRef.current?.click()}
              className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white shadow-lg transition hover:bg-brand"
              aria-label="Upload picture">
              <Camera className="h-4 w-4" />
            </button>
          </div>

          <div className="flex w-full flex-col items-center gap-2.5 sm:w-auto sm:items-start">
            <div className="flex flex-wrap justify-center gap-2.5 sm:justify-start sm:gap-3">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-outline-dark !py-2.5 !px-4 text-xs sm:text-sm">
                <Camera className="h-4 w-4" /> {avatar ? "Change photo" : "Upload photo"}
              </button>
              {avatar && (
                <button type="button" onClick={() => { setAvatar(""); store.updateProfile({ avatar: undefined }); }} className="btn-outline-dark !py-2.5 !px-4 text-xs sm:text-sm">
                  <Trash2 className="h-4 w-4" /> Remove
                </button>
              )}
            </div>
            <p className="text-xs text-muted">Crop and position freely before saving. Max 8MB.</p>
            {err && <p className="text-xs font-semibold text-brand">{err}</p>}
          </div>

          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </div>

        <AvatarPicker
          value={avatar}
          onChange={(url) => {
            setAvatar(url);
          }}
        />
      </div>

      {/* Details */}
      <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-[0_18px_50px_-32px_rgba(22,24,28,0.3)]">
        <h2 className="font-display text-xl font-bold text-ink">Personal details</h2>
        <p className="mt-1 text-sm text-muted">Update your information and how you appear to others.</p>

        <div className="mt-7 grid gap-5 sm:grid-cols-3">
          <Input label="First name *" value={form.firstName} onChange={(v) => setForm({ ...form, firstName: v })} />
          <Input label="Middle name (optional)" value={form.middleName}
            onChange={(v) => setForm({ ...form, middleName: v })} ph="Optional" />
          <Input label="Last name *" value={form.lastName} onChange={(v) => setForm({ ...form, lastName: v })} />
        </div>

        <div className="mt-5">
          <Input label="Nickname / display name (optional)" value={form.nickname}
            onChange={(v) => setForm({ ...form, nickname: v })} ph="e.g. TheChartGuy" />
          <p className="mt-1.5 text-xs text-muted">
            This is what the community and forum see. Leave blank to use your full name.
          </p>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Input label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} ph="+234 806 194 9891" />
          <Input label="Country" value={form.country} onChange={(v) => setForm({ ...form, country: v })} ph="Nigeria" />
        </div>

        {/* Birthday */}
        <div className="mt-5 rounded-2xl border border-line bg-cream p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
              <Cake className="h-5 w-5" />
            </span>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">Date of birth</label>
              <p className="text-xs text-muted">Select day, month, and year</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3 sm:max-w-md">
            <select
              aria-label="Birth day"
              value={dobParts.d}
              onChange={(e) => updateDobPart("d", e.target.value)}
              className="w-full rounded-xl border border-line bg-white px-2.5 py-3 text-sm font-medium text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 shadow-2xs"
            >
              <option value="">Day</option>
              {days.map((d) => (
                <option key={d} value={d}>{Number(d)}</option>
              ))}
            </select>

            <select
              aria-label="Birth month"
              value={dobParts.mo}
              onChange={(e) => updateDobPart("mo", e.target.value)}
              className="w-full rounded-xl border border-line bg-white px-2.5 py-3 text-sm font-medium text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 shadow-2xs"
            >
              <option value="">Month</option>
              {MONTHS.map((m, idx) => {
                const val = String(idx + 1).padStart(2, "0");
                return <option key={val} value={val}>{m}</option>;
              })}
            </select>

            <select
              aria-label="Birth year"
              value={dobParts.y}
              onChange={(e) => updateDobPart("y", e.target.value)}
              className="w-full rounded-xl border border-line bg-white px-2.5 py-3 text-sm font-medium text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 shadow-2xs"
            >
              <option value="">Year</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-white p-3">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <p className="text-xs leading-relaxed text-muted">
              <strong className="text-ink">Your birth year is private.</strong> Only you (and academy
              admins) can see it. The community and your certificates show only
              {bdayLabel ? <> <strong className="text-ink">{bdayLabel}</strong></> : " the day and month"} —
              never the year.
            </p>
          </div>

          {form.birthday && parsedForLabel.y && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-ink">
                <Eye className="h-3.5 w-3.5 text-brand" /> Public: {bdayLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-muted">
                <EyeOff className="h-3.5 w-3.5 text-brand" /> Private: {parsedForLabel.y}
              </span>
            </div>
          )}
        </div>

        <div className="mt-5">
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">Email (read only)</label>
          <input disabled value={user.email} className="w-full cursor-not-allowed rounded-xl border border-line bg-line/40 px-4 py-3 text-sm font-medium text-muted shadow-2xs" />
        </div>

        <div className="mt-5">
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">Trading bio</label>
          <textarea rows={4} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="Tell the community a bit about your trading journey…"
            className="w-full resize-none rounded-xl border border-line bg-cream p-4 text-sm font-medium text-ink placeholder-muted/60 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 leading-relaxed shadow-2xs" />
        </div>

        {err && (
          <p className="mt-5 flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-light p-3 text-sm text-ink/80">
            <AlertCircle className="h-4 w-4 shrink-0 text-brand" /> {err}
          </p>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-4 border-t border-line pt-6">
          <button type="submit" disabled={saving || !dirty}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : <><Save className="h-4 w-4" /> Save Changes</>}
          </button>

          {dirty && !saving && !saved && (
            <button type="button"
              onClick={() => {
                setForm({
                  firstName: user.firstName, middleName: user.middleName ?? "", lastName: user.lastName,
                  nickname: user.nickname ?? "", phone: user.phone ?? "", country: user.country ?? "",
                  birthday: user.birthday ?? "", bio: user.bio ?? "",
                });
                setDobParts(parseBday(user.birthday ?? ""));
                setAvatar(user.avatar ?? "");
                setErr(null);
              }}
              className="btn-outline-dark">
              Discard changes
            </button>
          )}

          {saved && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Profile saved successfully
            </span>
          )}
          {!dirty && !saved && !saving && (
            <span className="text-sm text-muted">No unsaved changes.</span>
          )}
        </div>
      </div>
    </form>
      <NotificationPreferencesCard userId={user.id} />
    </div>
  );
}

function BirthdayOnboardingBanner({ userId, onGoToProfile }: { userId: string; onGoToProfile: () => void }) {
  const key = `gamat.bday_prompt_dismissed.${userId}`;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(key, "1");
    } catch {}
  };

  return (
    <div className="relative mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-amber-50/70 to-white p-4 sm:px-5 sm:py-4 shadow-xs">
      <div className="flex items-start gap-3 pr-8 sm:pr-0 min-w-0 flex-1">
        <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-xs">
          <Cake className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm font-extrabold text-ink leading-snug">Add your birthday to celebrate with the community!</p>
          <p className="mt-1 text-xs text-muted leading-relaxed">
            Save your date of birth in your Profile tab to receive birthday wishes from the academy and a celebratory email on your special day.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onGoToProfile}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-brand-dark transition cursor-pointer whitespace-nowrap"
        >
          <Cake className="h-3.5 w-3.5" /> Add Birthday
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss birthday reminder"
          className="max-sm:absolute max-sm:top-3 max-sm:right-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-muted hover:text-ink transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function NotificationPreferencesCard({ userId }: { userId: string }) {
  const [prefs, setPrefs] = useState<NotifPrefs>(() => getNotifPrefs(userId));
  const [savedToast, setSavedToast] = useState(false);
  const [permState, setPermState] = useState<string>(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  useEffect(() => {
    setPrefs(getNotifPrefs(userId));
    void hydrateNotifPrefsFromSupabase(userId).then((merged) => setPrefs(merged));
  }, [userId]);

  const updatePref = async (key: Exclude<keyof NotifPrefs, "pushSubscriptions">, value: boolean) => {
    let nextVal = value;
    if (key === "browserNotifications") {
      if (value) {
        if (typeof Notification === "undefined") {
          setPermState("unsupported");
          return;
        }
        const subRes = await subscribeToPush(userId);
        setPermState(Notification.permission);
        if (Notification.permission !== "granted") {
          nextVal = false;
        } else if (subRes.ok) {
          // subscribeToPush already updated localStorage + Supabase with pushSubscriptions
          setPrefs(getNotifPrefs(userId));
          setSavedToast(true);
          setTimeout(() => setSavedToast(false), 1800);
          return;
        }
      } else {
        await unsubscribeFromPush(userId);
        setPrefs(getNotifPrefs(userId));
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 1800);
        return;
      }
    }
    if (key === "soundEnabled" && value) {
      playNotificationChime();
    }
    const next = { ...prefs, [key]: nextVal };
    setPrefs(next);
    setNotifPrefs(userId, next);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const rows: {
    key: Exclude<keyof NotifPrefs, "pushSubscriptions">;
    title: string;
    desc: string;
    icon: React.ElementType;
  }[] = [
    {
      key: "browserNotifications",
      title: "Browser Push Notifications",
      desc:
        permState === "denied"
          ? "Blocked by browser settings — allow notifications for this site to enable."
          : permState === "unsupported"
          ? "Browser notifications are not supported on this device."
          : "Show desktop/mobile pop-up alerts when new activity arrives.",
      icon: Bell,
    },
    {
      key: "soundEnabled",
      title: "Notification Sound",
      desc: "Play a subtle chime when a new unread notification arrives.",
      icon: Volume2,
    },
    {
      key: "inAppBirthdays",
      title: "Birthday Alerts (In-App)",
      desc: "Show your birthday banner and community members' birthdays in the bell.",
      icon: Cake,
    },
    {
      key: "inAppRivalry",
      title: "Leaderboard Rivalry Alerts",
      desc: "Get XP rank-up and challenger nudges in your notification feed.",
      icon: TrendingUp,
    },
    {
      key: "emailBirthdays",
      title: "Birthday Greeting Emails",
      desc: "Receive a celebratory Happy Birthday email from GAMAT FX Academy.",
      icon: Cake,
    },
    {
      key: "emailMentions",
      title: "Forum @Mention Emails",
      desc: "Receive an email when another trader tags you in a discussion.",
      icon: Send,
    },
    {
      key: "emailEvents",
      title: "24-Hour Event Reminder Emails",
      desc: "Receive an email reminder the day before your registered events.",
      icon: CalendarDays,
    },
  ];

  return (
    <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-[0_18px_50px_-32px_rgba(22,24,28,0.3)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Notification Preferences</h2>
          <p className="mt-1 text-sm text-muted">
            Choose how you receive alerts, sounds, and email updates.
          </p>
        </div>
        {savedToast && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Saved
          </span>
        )}
      </div>

      <div className="mt-5 divide-y divide-line/70">
        {rows.map((r) => {
          const active = prefs[r.key];
          const Icon = r.icon;
          const disabled =
            r.key === "browserNotifications" && (permState === "denied" || permState === "unsupported");
          return (
            <div key={r.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-start gap-3 min-w-0">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cream text-brand">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">{r.title}</p>
                  <p className="text-xs text-muted leading-relaxed">{r.desc}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={active}
                disabled={disabled}
                onClick={() => updatePref(r.key, !active)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active ? "bg-brand" : "bg-line"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                    active ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------ Helpers ------------------------------ */

function Input({ label, value, onChange, ph }: { label: string; value: string; onChange: (v: string) => void; ph?: string }) {
  return (
    <div>
      <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">{label}</label>
      <input
        value={value ?? ""}
        placeholder={ph}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-line bg-cream px-4 py-3 text-sm font-medium text-ink placeholder-muted/60 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 shadow-2xs"
      />
    </div>
  );
}

/** Inline preview of the real landscape certificate + PNG download. */
function CertificateCard({ data }: { data: CertData }) {
  const { publishedTeam, forum } = useStore();
  const [src, setSrc] = useState<string>("");
  const [sharedForum, setSharedForum] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    // Render on the next frame so fonts are ready.
    const t = window.setTimeout(() => setSrc(certificatePreview(data, publishedTeam)), 60);
    return () => window.clearTimeout(t);
  }, [data.name, data.course, data.serial, publishedTeam]);

  const handleShareToForum = () => {
    if (sharedForum) return;
    const res = forum.createThread({
      channelId: "wins-losses",
      title: `Earned my ${data.course} Certificate! 🎓`,
      body: `Excited to share that I just completed ${data.course} at GAMAT FX Academy! (Certificate Serial: ${data.serial})`,
      image: src || undefined,
    });
    if (res.ok) {
      setSharedForum(true);
      window.setTimeout(() => navigate("/forum/wins-losses"), 700);
    }
  };

  const handleCopyVerifyLink = () => {
    const url = `${window.location.origin}/#/verify-certificate?serial=${encodeURIComponent(data.serial)}`;
    try {
      void navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_20px_55px_-32px_rgba(22,24,28,0.35)]">
      <div className="bg-cream p-5">
        {src ? (
          <img src={src} alt={`Certificate for ${data.course}`}
            className="w-full rounded-xl border border-line shadow-md" />
        ) : (
          <div className="flex aspect-[1414/1000] w-full items-center justify-center rounded-xl border border-line bg-white">
            <Loader2 className="h-6 w-6 animate-spin text-brand" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line p-6">
        <div>
          <p className="font-display text-base font-bold text-ink">{data.course}</p>
          <p className="mt-0.5 text-xs text-muted">Serial {data.serial} · Issued {data.date}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button onClick={handleShareToForum} disabled={sharedForum} className="btn-outline-dark !py-2.5">
            <Share2 className="h-4 w-4" /> {sharedForum ? "Shared to Forum ✓" : "Share to Forum"}
          </button>
          <button onClick={handleCopyVerifyLink} className="btn-outline-dark !py-2.5">
            {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copiedLink ? "Link Copied" : "Copy Verify Link"}
          </button>
          <button onClick={() => navigate("/verify-certificate")} className="btn-outline-dark !py-2.5">
            <ShieldCheck className="h-4 w-4" /> Verify Online
          </button>
          <button onClick={() => { const w = window.open(""); if (w && src) w.document.write(`<img src="${src}" style="width:100%">`); }}
            className="btn-outline-dark !py-2.5">
            <Eye className="h-4 w-4" /> View full size
          </button>
          <button onClick={() => downloadCertificate(data, publishedTeam)} className="btn-primary !py-2.5">
            <Download className="h-4 w-4" /> Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}

function PlatformGuideTab({ isTeamMember, onSwitchTab }: { isTeamMember: boolean; onSwitchTab: (tab: Tab) => void }) {
  const items: { title: string; badge: string; body: string; actionLabel: string; onClick: () => void }[] = [
    {
      title: "1. Courses & Quizzes",
      badge: "Learning",
      body: "Open My Courses to resume any enrolled program, mark lessons complete, and take the final course quiz.",
      actionLabel: "Go to My Courses",
      onClick: () => onSwitchTab("courses"),
    },
    {
      title: "2. Live Class Attendance (My Events)",
      badge: "Events",
      body: "During a live class or workshop, open My Events → Live Event Check-In, enter the 6-character code shared by your instructor, and confirm your attendance.",
      actionLabel: "Open My Events",
      onClick: () => onSwitchTab("events"),
    },
    {
      title: "3. Certificates & Verification",
      badge: "Credentials",
      body: "Completed courses and checked-in events unlock downloadable certificates under Certificates, each with a public verification link.",
      actionLabel: "View Certificates",
      onClick: () => onSwitchTab("certificates"),
    },
    {
      title: "4. Trade Journal & 1-on-1 Booking",
      badge: "Mentorship",
      body: "Log your setups in Trade Journal or schedule a mentorship session under 1-on-1 Booking.",
      actionLabel: "Open Trade Journal",
      onClick: () => onSwitchTab("journal"),
    },
    {
      title: "5. Store, Forum & Whiteboard",
      badge: "Community",
      body: "Browse trading books and tools in the Store, join discussions in the Forum, or review interactive lessons in the Whiteboard Hub.",
      actionLabel: "Visit Store",
      onClick: () => navigate("/store"),
    },
    {
      title: "6. Need Support?",
      badge: "Help",
      body: "Have an issue with a payment, enrollment, or account? Reach our support team directly from the Contact page.",
      actionLabel: "Contact Support",
      onClick: () => navigate("/contact"),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-line bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
              <HelpCircle className="h-3.5 w-3.5" /> Quick Start Guide
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold text-ink">How to use GamatFX</h2>
            <p className="mt-1 text-sm text-muted">
              Everything you need in one place — no separate training course required.
            </p>
          </div>
          {isTeamMember && (
            <button
              type="button"
              onClick={() => navigate("/admin")}
              className="btn-primary !py-2.5 !text-xs"
            >
              <ShieldCheck className="h-4 w-4" /> Open Admin Panel
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-ink">Video Walkthroughs</h3>
            <p className="text-xs text-muted">Short screen-recorded clips showing key features step by step.</p>
          </div>
          {isTeamMember && (
            <button
              type="button"
              onClick={() => navigate("/admin/settings")}
              className="text-xs font-bold text-brand hover:underline cursor-pointer"
            >
              Manage videos in Settings →
            </button>
          )}
        </div>
        <GuideVideoGrid
          audience="student"
          emptyHint={
            isTeamMember
              ? "Add a YouTube, Vimeo, or MP4 video URL in Admin → Settings."
              : "Video tutorial will appear here once uploaded by an admin."
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title} className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-xs">
            <div>
              <span className="inline-block rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand">
                {item.badge}
              </span>
              <h3 className="mt-2.5 font-display text-base font-bold text-ink">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.body}</p>
            </div>
            <button
              type="button"
              onClick={item.onClick}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline cursor-pointer self-start"
            >
              {item.actionLabel} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ title, body, cta, to }: { title: string; body: string; cta: string; to: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-white p-14 text-center">
      <BookOpen className="mx-auto h-12 w-12 text-brand/40" />
      <h3 className="mt-5 font-display text-xl font-bold text-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{body}</p>
      <button onClick={() => navigate(to)} className="btn-primary mt-7">{cta} <ArrowUpRight className="h-4 w-4" /></button>
    </div>
  );
}
