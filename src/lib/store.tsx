import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { supabase, hasSharedSignOutFlag, setSharedSignOutFlag } from "./supabase";
import { isJobsSubdomain } from "./router";
import { recordStreakActivity } from "./streaks";
import {
  fetchAffiliateStateFromSupabase,
  fetchAllCombatFromSupabase,
  saveAffiliateLedgerToSupabase,
  saveAffiliateProfileToSupabase,
  saveCombatToSupabase,
} from "./supabaseUserState";
import { COURSES, getCourse, totalLessons, COURSE_ALIASES, asCourse } from "./courses";
import { fetchSupabaseCourses, saveSupabaseCourse, deleteSupabaseCourse } from "./supabaseCourses";
import { signUpSupabaseUser, signInSupabaseUser, signOutSupabaseUser, fetchSupabaseAccounts, saveSupabaseAccount, deleteSupabaseAccount, rowToAccount, type SupabaseAccountRow } from "./supabaseAuth";
import {
  fetchSupabaseEnrollments, saveSupabaseEnrollment, deleteSupabaseEnrollment,
  fetchSupabasePayments, saveSupabasePayment, deleteSupabasePayment,
  fetchSupabaseEvents, saveSupabaseEvent, deleteSupabaseEvent,
  fetchSupabaseRegistrations, saveSupabaseRegistration, deleteSupabaseRegistration,
  fetchSupabaseThreads, saveSupabaseThread, deleteSupabaseThread,
  fetchSupabaseReplies, saveSupabaseReply, deleteSupabaseReply,
  fetchSupabaseClubs, fetchSupabaseClubMessages,
  fetchSupabaseNews, saveSupabaseNews, deleteSupabaseNews,
  fetchSupabaseOutlooks, saveSupabaseOutlook, deleteSupabaseOutlook,
  fetchSupabaseEnquiries, saveSupabaseEnquiry,
  fetchSupabaseCoupons, saveSupabaseCoupon, deleteSupabaseCoupon,
  fetchSupabaseAffiliateSettings, saveSupabaseAffiliateSettings,
  fetchSupabaseGiveaways, deleteSupabaseGiveaway,
  fetchSupabaseSOTW, saveSupabaseSOTW,
  fetchSupabaseReviews, saveSupabaseReview,
  fetchSupabaseTeamProfiles, saveSupabaseTeamProfile, deleteSupabaseTeamProfile,
} from "./supabaseServices";
import { seedSupabaseDatabaseIfEmpty, subscribeToSupabaseRealtime } from "./supabaseSync";
import {
  getQuiz, saveCustomQuiz, deleteCustomQuiz,
  type Quiz, type Question,
} from "./quizzes";
import { SCENARIOS, pointsFor, outcomeOf, type CombatPrediction } from "./combat";
import { loadStoredProducts, saveStoredProducts, type StoreProduct } from "./storeProducts";
import { fetchSupabaseStoreProducts, saveSupabaseStoreProduct, deleteSupabaseStoreProduct } from "./supabaseStoreProducts";
import {
  loadAffiliateProfiles,
  saveAffiliateProfiles,
  loadAffiliateCommissions,
  saveAffiliateCommissions,
  loadPayoutRequests,
  savePayoutRequests,
  loadAffiliateSettings,
  saveAffiliateSettings,
  generateReferralCode,
  getActiveReferralCode,
  PRESET_QUOTES,
  PRESET_BADGES,
  type AffiliateProfile,
  type AffiliateCommission,
  type PayoutRequest,
  type AffiliateSettings,
} from "./affiliate";
import { generateTxRef } from "./bachs";
import { formatAccountName, formatStudentName, formatAffiliateCardName, capitalizeWord } from "./formatName";
import { triggerDiscoveryForNewRegistration, fetchSupabaseDiscoveryResponses } from "./discoverySurvey";
import {
  sendAffiliateEmail,
  sendWelcomeEmail,
  sendVerificationEmail,
  sendPayoutEmail,
  sendEventCancelledEmail,
  sendTeamBioEmail,
  sendForumReplyEmail,
  sendReviewSubmittedEmail,
  sendMentionEmail,
  sendMentorshipBookingEmail,
  sendSecurityAlertEmail,
} from "./email";
import { recordSecurityActivity, getDeviceSummary } from "./securityNotifs";
import { getNotifPrefs } from "./notifPrefs";

export const CERTIFICATE_FEE = 10000;

/* ================================ Types ================================ */

export type Role = "student" | "staff" | "admin";

/** Staff seniority. Higher levels inherit everything below them. */
export type StaffLevel = "author" | "editor" | "manager";

export type Permission =
  | "posts:write"       // create & edit their OWN drafts
  | "posts:publish"     // publish / unpublish any post
  | "posts:manage"      // edit & delete ANY post
  | "events:manage"
  | "enquiries:manage"
  | "registrations:manage"
  | "students:manage"
  | "courses:manage"
  | "payments:manage"
  | "settings:manage";

export const LEVEL_PERMISSIONS: Record<StaffLevel, Permission[]> = {
  author: ["posts:write"],
  editor: ["posts:write", "posts:publish", "posts:manage"],
  manager: [
    "posts:write", "posts:publish", "posts:manage",
    "events:manage", "enquiries:manage", "registrations:manage",
  ],
};

export const ALL_PERMISSIONS: Permission[] = [
  "posts:write", "posts:publish", "posts:manage", "events:manage",
  "enquiries:manage", "registrations:manage", "students:manage",
  "courses:manage", "payments:manage", "settings:manage",
];

export const LEVEL_LABELS: Record<StaffLevel, string> = {
  author: "Author — writes drafts only",
  editor: "Editor — writes & publishes posts",
  manager: "Manager — posts, events & enquiries",
};

export type Account = {
  id: string;
  firstName: string;
  /** Optional. */
  middleName?: string;
  lastName: string;
  email: string;
  password: string;
  phone?: string;
  country?: string;
  bio?: string;
  /** Base64 data URL of the uploaded profile picture. */
  avatar?: string;
  nickname?: string;
  /** ISO yyyy-mm-dd. The YEAR is private to the owner and admins. */
  birthday?: string;
  role: Role;
  /** Only meaningful when role === "staff". */
  staffLevel?: StaffLevel;
  /** Extra permissions granted on top of the level. */
  extraPermissions?: Permission[];
  jobTitle?: string;
  status: "active" | "pending_verification" | "suspended";
  joined: string;
  referredBy?: string;
};

/* --------------------------- Quiz attempts --------------------------- */

export type QuizAttempt = {
  id: string;
  userId: string;
  courseId: string;
  score: number;      // percentage
  correct: number;
  total: number;
  passed: boolean;
  answers: Record<string, number>;
  createdAt: string;
};

/* ------------------------- Staff blog posts ------------------------- */

export type StaffPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  body: string;
  image?: string;
  tags: string[];
  authorId: string;
  authorName: string;
  status: "draft" | "pending" | "published";
  createdAt: string;
  updatedAt: string;
};

/* --------------------------- Market updates --------------------------- */

export type NewsItem = {
  id: string;
  title: string;
  summary: string;
  body: string;
  source?: string;
  impact: "low" | "medium" | "high";
  pair?: string;
  status: "draft" | "published";
  authorId?: string;
  authorName?: string;
  image?: string;
  publishedAt: string;
  createdAt: string;
};

export type OutlookItem = {
  id: string;
  date: string; // yyyy-mm-dd
  title: string;
  bias: "bullish" | "bearish" | "neutral" | "mixed";
  pairs: string[];
  summary: string;
  body: string;
  levels?: string;
  status: "draft" | "published";
  authorId?: string;
  authorName?: string;
  createdAt: string;
};

/* ------------------------ Admin-managed courses ------------------------ */

export type ManagedLesson = {
  id: string;
  title: string;
  duration: string;
  /** Remote URL and/or local data-URL / object URL uploaded in-browser. */
  videoUrl?: string;
  videoFileName?: string;
  free?: boolean;
};

export type ManagedModule = {
  id: string;
  title: string;
  lessons: ManagedLesson[];
};

/* --------------------------- Market Combat --------------------------- */

export type CombatStats = {
  xp: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  predictions: import("./combat").CombatPrediction[];
};

/* ------------------------------ Giveaways ------------------------------ */

export type GiveawayWinner = {
  userId?: string;
  name: string;
  nickname?: string;
  avatar?: string;
  note?: string;
};

export type Giveaway = {
  id: string;
  title: string;
  summary: string;
  body: string;
  reward: string;
  image?: string;
  taggedClubId?: string;
  taggedClubName?: string;
  status: "draft" | "published";
  winners: GiveawayWinner[];
  announcedAt: string;
  createdAt: string;
  authorId?: string;
  authorName?: string;
};

/* ----------------------------- Club Messages ----------------------------- */

export type ClubMessage = {
  id: string;
  clubId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  userRole: "lead" | "member";
  content: string;
  image?: string;
  likes: string[];
  dislikes: string[];
  emojis: Record<string, string[]>;
  replyToId?: string;
  replyToName?: string;
  createdAt: string;
};

export const SEED_CLUB_MESSAGES: ClubMessage[] = [
  {
    id: "cm_1",
    clubId: "club_apex",
    userId: "tm_tonye",
    userName: "Tonye S. Taylor",
    userAvatar: "/images/team-tonye.jpg",
    userRole: "lead",
    content: "Team, EURUSD has just swept the London Open high liquidity pool at 1.0845. Watch for a clean 15m Fair Value Gap rejection before we enter short positions.",
    image: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80",
    likes: ["u_demo_1", "u_demo_2", "u_demo_3"],
    dislikes: [],
    emojis: { "🚀": ["u_demo_1", "u_demo_2"], "🎯": ["u_demo_3"] },
    createdAt: "2026-08-13T10:15:00Z",
  },
  {
    id: "cm_2",
    clubId: "club_apex",
    userId: "u_demo_1",
    userName: "Kelechi Okafor",
    userAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80",
    userRole: "member",
    content: "Spot on Tonye! I caught the 1:3 RRR drop down to 1.0810. Execution aligned perfectly with our London session plan.",
    likes: ["tm_tonye", "u_demo_2"],
    dislikes: [],
    emojis: { "🔥": ["tm_tonye", "u_demo_4"], "👏": ["u_demo_2"] },
    replyToId: "cm_1",
    replyToName: "Tonye S. Taylor",
    createdAt: "2026-08-13T10:45:00Z",
  },
  {
    id: "cm_3",
    clubId: "club_satoshi",
    userId: "tm_amara",
    userName: "Amara Okonkwo",
    userAvatar: "/images/team-amara.jpg",
    userRole: "lead",
    content: "Bitcoin on-chain metrics show miners accumulating. Keep eyes on the $62,500 key support zone ahead of the weekly close.",
    likes: ["u_demo_7", "u_demo_8"],
    dislikes: [],
    emojis: { "📈": ["u_demo_7"], "💎": ["u_demo_8"] },
    createdAt: "2026-08-12T15:30:00Z",
  },
];

/* ------------------------------- Coupons ------------------------------- */

export type Coupon = {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  expiryDate?: string;
  applicableTo: "all" | "courses" | "services" | "events" | "store" | "single_product";
  targetProductId?: string;
  targetProductTitle?: string;
  recipientUserId?: string;
  recipientName?: string;
  status: "active" | "disabled";
  createdAt: string;
};

export const SEED_COUPONS: Coupon[] = [
  {
    id: "cp_1",
    code: "WELCOME10",
    discountPercent: 10,
    maxUses: 500,
    usedCount: 34,
    expiryDate: "2027-12-31",
    applicableTo: "all",
    status: "active",
    createdAt: "2026-08-01T00:00:00Z",
  },
  {
    id: "cp_2",
    code: "GAMATVIP20",
    discountPercent: 20,
    maxUses: 500,
    usedCount: 18,
    expiryDate: "2027-12-31",
    applicableTo: "all",
    status: "active",
    createdAt: "2026-08-05T00:00:00Z",
  },
  {
    id: "cp_4",
    code: "GAMAT20",
    discountPercent: 20,
    maxUses: 500,
    usedCount: 12,
    expiryDate: "2027-12-31",
    applicableTo: "all",
    status: "active",
    createdAt: "2026-08-05T00:00:00Z",
  },
  {
    id: "cp_playbook_30",
    code: "PLAYBOOK30",
    discountPercent: 30,
    maxUses: 150,
    usedCount: 14,
    expiryDate: "2027-12-31",
    applicableTo: "single_product",
    targetProductId: "gamat-playbook-v1",
    targetProductTitle: "Institutional Order Flow & Liquidity Playbook",
    status: "active",
    createdAt: "2026-08-08T00:00:00Z",
  },
  {
    id: "cp_3",
    code: "DESK50",
    discountPercent: 50,
    maxUses: 100,
    usedCount: 5,
    expiryDate: "2027-12-31",
    applicableTo: "all",
    status: "active",
    createdAt: "2026-08-10T00:00:00Z",
  },
];

const DELETED_COUPONS_KEY = "gamat.deleted_coupons.v1";

function getDeletedCouponIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_COUPONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function addDeletedCouponId(id: string) {
  try {
    const set = getDeletedCouponIds();
    set.add(String(id));
    localStorage.setItem(DELETED_COUPONS_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

function normalizeCoupons(existing: Coupon[], incoming: Coupon[] = []): Coupon[] {
  const deletedIds = getDeletedCouponIds();
  const byCode = new Map<string, Coupon>();

  const applyItem = (item: Coupon) => {
    if (!item || !item.code) return;
    if (deletedIds.has(String(item.id)) || (item.status as string) === "deleted") return;
    const cleanCode = item.code.trim().toUpperCase();
    const seedMatch = SEED_COUPONS.find((s) => s.id === item.id || s.code === cleanCode);
    let expiryDate = item.expiryDate;
    if (seedMatch && (expiryDate === "2026-10-31" || expiryDate === "2026-12-31")) {
      expiryDate = "2027-12-31";
    }
    const applicableTo = seedMatch && item.applicableTo !== "all" && item.applicableTo !== "single_product" ? "all" : item.applicableTo || "all";
    byCode.set(cleanCode, {
      ...item,
      code: cleanCode,
      discountPercent: Number(item.discountPercent) || 10,
      maxUses: Number(item.maxUses) || 100,
      usedCount: Number(item.usedCount) || 0,
      expiryDate,
      applicableTo,
      targetProductId: item.targetProductId,
      targetProductTitle: item.targetProductTitle,
      status: item.status || "active",
    });
  };

  existing.forEach(applyItem);
  incoming.forEach(applyItem);
  return Array.from(byCode.values());
}

/* ---------------------------- Public team ---------------------------- */

export type TeamProfile = {
  id: string;
  /** Optional link to a staff/admin account that submitted a bio. */
  userId?: string;
  slug: string;
  name: string;
  role: string;
  focus: string;
  bio: string;
  longBio: string;
  expertise: string[];
  milestones: { year: string; title: string; body: string }[];
  avatar?: string;
  order: number;
  published: boolean;
  updatedAt: string;
  createdAt: string;
};

/** Bio draft submitted by a team member from their dashboard. */
export type TeamBioSubmission = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  focus: string;
  bio: string;
  longBio: string;
  expertiseText: string;
  milestonesText: string;
  avatar?: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  reviewedAt?: string;
};

/* ----------------------------- Trading Clubs ----------------------------- */

export type ClubMember = {
  userId: string;
  name: string;
  nickname?: string;
  avatar?: string;
  role: "lead" | "member";
  joinedAt: string;
};

export type TradingClub = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  focus: string;
  emblem: string;
  color: string;
  leaderId: string;
  leaderName: string;
  leaderAvatar?: string;
  maxMembers: 10;
  members: ClubMember[];
  createdAt: string;
};

export const SEED_CLUBS: TradingClub[] = [
  {
    id: "club_apex",
    name: "Apex Scalpers Guild",
    tagline: "High-frequency precision on London & NY Open sessions",
    description: "A tight-knit collective of price-action scalpers focused on EURUSD, GBPUSD, and Gold. We trade live together and enforce strict 1:3 RRR discipline.",
    focus: "Scalping & Price Action",
    emblem: "Zap",
    color: "#dc3545",
    leaderId: "tm_tonye",
    leaderName: "Tonye S. Taylor",
    leaderAvatar: "/images/team-tonye.jpg",
    maxMembers: 10,
    members: [
      { userId: "tm_tonye", name: "Tonye S. Taylor", role: "lead", joinedAt: "2026-01-10T08:00:00Z" },
      { userId: "u_demo_1", name: "Kelechi Okafor", role: "member", joinedAt: "2026-01-15T10:30:00Z" },
      { userId: "u_demo_2", name: "Sarah Jenkins", role: "member", joinedAt: "2026-01-20T14:15:00Z" },
      { userId: "u_demo_3", name: "David Alabi", role: "member", joinedAt: "2026-02-01T09:00:00Z" },
      { userId: "u_demo_4", name: "Fatima Bello", role: "member", joinedAt: "2026-02-05T11:45:00Z" },
      { userId: "u_demo_5", name: "Michael Chen", role: "member", joinedAt: "2026-02-10T16:20:00Z" },
      { userId: "u_demo_6", name: "Emmanuel Vance", role: "member", joinedAt: "2026-02-12T13:00:00Z" },
    ],
    createdAt: "2026-01-10T08:00:00Z",
  },
  {
    id: "club_satoshi",
    name: "Satoshi Pioneers",
    tagline: "Navigating Crypto liquidity, Bitcoin halving cycles & DeFi",
    description: "Dedicated to analyzing macro crypto trends, Bitcoin supply dynamics, and emerging altcoin structures. We share weekly on-chain insights.",
    focus: "Crypto & On-Chain",
    emblem: "Coins",
    color: "#f59e0b",
    leaderId: "tm_amara",
    leaderName: "Amara Okonkwo",
    leaderAvatar: "/images/team-amara.jpg",
    maxMembers: 10,
    members: [
      { userId: "tm_amara", name: "Amara Okonkwo", role: "lead", joinedAt: "2026-01-12T09:00:00Z" },
      { userId: "u_demo_7", name: "Tunde Bakare", role: "member", joinedAt: "2026-01-18T15:00:00Z" },
      { userId: "u_demo_8", name: "Chloe Adams", role: "member", joinedAt: "2026-01-25T11:20:00Z" },
      { userId: "u_demo_9", name: "Ibrahim Sani", role: "member", joinedAt: "2026-02-02T10:10:00Z" },
    ],
    createdAt: "2026-01-12T09:00:00Z",
  },
  {
    id: "club_bretton",
    name: "Bretton Macro Syndicate",
    tagline: "Central bank interest rates, inflation data & swing positioning",
    description: "Focuses on high-tier fundamental drivers — NFP, CPI, interest rate differentials, and global macroeconomic shifts.",
    focus: "Fundamental & Swing",
    emblem: "Landmark",
    color: "#10b981",
    leaderId: "tm_chima",
    leaderName: "Chima Nwadike",
    leaderAvatar: "/images/team-chima.jpg",
    maxMembers: 10,
    members: [
      { userId: "tm_chima", name: "Chima Nwadike", role: "lead", joinedAt: "2026-01-14T10:00:00Z" },
      { userId: "u_demo_10", name: "Grace Danjuma", role: "member", joinedAt: "2026-01-22T16:30:00Z" },
      { userId: "u_demo_11", name: "Victor Eze", role: "member", joinedAt: "2026-02-04T12:00:00Z" },
    ],
    createdAt: "2026-01-14T10:00:00Z",
  },
];

export type ManagedCourse = {
  id: string;
  title: string;
  short: string;
  desc: string;
  tag: string;
  level: string;
  duration: string;
  price: number;
  oldPrice?: number;
  poster?: string;
  video?: string;
  /** Lucide icon key used on listings. */
  icon?: string;
  /** Hex or tailwind-friendly colour for the icon tile. */
  iconColor?: string;
  outcomes: string[];
  requirements: string[];
  modules: ManagedModule[];
  published: boolean;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ServiceEnquiry = {
  id: string;
  ref: string;
  serviceSlug: string;
  serviceTitle: string;
  packageName?: string;
  name: string;
  email: string;
  phone: string;
  company?: string;
  budget?: string;
  message: string;
  userId?: string;
  status: "new" | "read" | "contacted" | "closed";
  createdAt: string;
};

export type StudentOfTheWeek = {
  id: string;
  studentId?: string;
  studentName: string;
  avatar?: string;
  track: string;
  weekPeriod: string;
  winRate: string;
  quizXP: string;
  combatRank: string;
  weeklyReturn: string;
  performanceReview: string;
  mentorQuote?: string;
  createdAt: string;
};

export const DEFAULT_STUDENT_OF_WEEK: StudentOfTheWeek = {
  id: "sotw_active",
  studentId: "u_demo_1",
  studentName: "Kelechi Okafor",
  avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80",
  track: "Advanced Technicals & Price Action",
  weekPeriod: "Week of August 10 – August 16, 2026",
  winRate: "91.2%",
  quizXP: "1,240 XP",
  combatRank: "Apex Sovereign (Tier 7)",
  weeklyReturn: "+28.4%",
  performanceReview: "Kelechi demonstrated exceptional discipline during the London-NY session overlaps, executing 14 consecutive win trades on EURUSD and Gold with strict 1:3 RRR management. She also topped the Quiz Arcade leaderboard for two straight weeks.",
  mentorQuote: "Consistency isn't luck; it's adhering to your trading plan when emotion urges you to break rules. Kelechi nailed execution flawlessly.",
  createdAt: "2026-08-10T09:00:00Z",
};

export const SEED_SOTW_HISTORY: StudentOfTheWeek[] = [
  DEFAULT_STUDENT_OF_WEEK,
  {
    id: "sotw_past_1",
    studentId: "u_demo_2",
    studentName: "David Alabi",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80",
    track: "Crypto & Macro Analysis",
    weekPeriod: "Week of August 03 – August 09, 2026",
    winRate: "86.0%",
    quizXP: "1,050 XP",
    combatRank: "Grandmaster (Tier 6)",
    weeklyReturn: "+19.8%",
    performanceReview: "David correctly anticipated the US Dollar index liquidity sweep ahead of NFP data, securing clean swing long positions on GBPUSD.",
    mentorQuote: "David's macro outlook research on the student forum was spot-on and helped his syndicate members position safely.",
    createdAt: "2026-08-03T09:00:00Z",
  },
  {
    id: "sotw_past_2",
    studentId: "u_demo_3",
    studentName: "Sarah Jenkins",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80",
    track: "Forex Foundations & Risk Control",
    weekPeriod: "Week of July 27 – August 02, 2026",
    winRate: "84.5%",
    quizXP: "960 XP",
    combatRank: "Master (Tier 5)",
    weeklyReturn: "+16.2%",
    performanceReview: "Sarah maintained a 100% pass mark across all foundation quizzes and demonstrated textbook risk-per-trade control under 1% total exposure.",
    mentorQuote: "Risk preservation is the first law of trading longevity. Sarah exemplifies our academy core values.",
    createdAt: "2026-07-27T09:00:00Z",
  },
];

/* ------------------------------- Student Reviews ------------------------------- */

export type ReviewItem = {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  userLocation: string;
  targetType: "course" | "mentorship" | "service" | "event";
  targetId: string;
  targetTitle: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export const SEED_REVIEWS: ReviewItem[] = [
  {
    id: "rev_1",
    userId: "u_demo_1",
    userName: "Kelechi Okafor",
    userAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80",
    userLocation: "Lagos, Nigeria",
    targetType: "course",
    targetId: "price-action",
    targetTitle: "Price Action Mastery",
    rating: 5,
    comment: "The Market Structure & Order Block modules completely eliminated my guesswork on Gold. Joined the 100k funded challenge and passed in 2 weeks!",
    createdAt: "2026-08-10T10:00:00Z",
  },
  {
    id: "rev_2",
    userId: "u_demo_2",
    userName: "David Mensah",
    userAvatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80",
    userLocation: "Accra, Ghana",
    targetType: "mentorship",
    targetId: "pro-trader",
    targetTitle: "Pro Trader Mentorship",
    rating: 5,
    comment: "The 1-on-1 weekly trade reviews with the lead mentors were life changing. Having a professional critique my entries corrected my over-leveraging habit.",
    createdAt: "2026-08-08T14:30:00Z",
  },
  {
    id: "rev_3",
    userId: "u_demo_3",
    userName: "Sarah Jenkins",
    userAvatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=600&q=80",
    userLocation: "London, UK",
    targetType: "service",
    targetId: "desk-execution",
    targetTitle: "Institutional Trading Blueprint",
    rating: 5,
    comment: "Outstanding institutional desk execution & macroeconomic insights. GAMAT's daily bias analysis aligns perfectly with London open volatility.",
    createdAt: "2026-08-05T09:15:00Z",
  },
  {
    id: "rev_4",
    userId: "u_demo_4",
    userName: "Emeka Nnamdi",
    userAvatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80",
    userLocation: "Abuja, Nigeria",
    targetType: "event",
    targetId: "ev_1",
    targetTitle: "West Africa Forex Summit 2026",
    rating: 5,
    comment: "Attending the live workshop in Lagos was worth every penny. Live market breakdown on EURUSD and networking with top traders was top-notch.",
    createdAt: "2026-08-01T16:00:00Z",
  },
];

export type ActivityNotification = {
  id: string;
  type: "registration" | "payment" | "refund" | "article" | "team_bio" | "certificate" | "enquiry" | "event_reg";
  title: string;
  body: string;
  timestamp: string;
  link: string;
  targetQuery?: string;
  read: boolean;
};

export type User = Omit<Account, "password">;

export type Enrollment = {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  completedLessons: string[];
  lastLessonId?: string;
};

export type Payment = {
  id: string;
  ref: string;
  userId: string;
  userName: string;
  userEmail: string;
  courseId: string;
  courseTitle: string;
  subtotal: number;
  vat: number;
  discount: number;
  amount: number;
  method: "card" | "transfer" | "crypto" | "ussd" | "manual";
  coupon?: string;
  status: "paid" | "pending" | "refunded" | "failed";
  createdAt: string;
};

export type EventItem = {
  id: string;
  title: string;
  description: string;
  type: "Physical" | "Online" | "Hybrid";
  month: string;
  day: string;
  year: string;
  time: string;
  endMonth?: string;
  endDay?: string;
  endYear?: string;
  endTime?: string;
  location: string;
  capacity: number;
  price: number;
  status: "published" | "draft";
  featured?: boolean;
  checkInCode?: string;
  sessions?: { id: string; label: string; code: string }[];
};

export type Registration = {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  ticket: string;
  status: "confirmed" | "cancelled";
  createdAt: string;
  paymentRef?: string;
  amountPaid?: number;
  seatConfirmed?: boolean;
  seatConfirmedAt?: number;
  checkedIn?: boolean;
  checkedInAt?: number;
  checkInMethod?: "admin" | "code";
  attendedSessions?: { sessionId: string; label: string; checkedInAt: number; method: "admin" | "code" }[];
  survey?: {
    experience?: string;
    struggle?: string;
    pair?: string;
    goal?: string;
    question?: string;
    submittedAt?: string;
  };
  feedback?: {
    rating?: number;
    takeaway?: string;
    nextTopic?: string;
    submittedAt?: string;
  };
};

export type CourseSetting = { price?: number; published?: boolean };

/* ------------------------------ Forum ------------------------------ */

export type ForumChannel = {
  id: string;
  name: string;
  description: string;
  icon: "intro" | "questions" | "analysis" | "psychology" | "wins" | "resources";
};

export type ForumReply = {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  authorRole: Role;
  body: string;
  /** Optional image attached with the comment (data URL or remote URL). */
  image?: string;
  likes: string[];
  createdAt: string;
};

export type ForumThread = {
  id: string;
  channelId: string;
  title: string;
  body: string;
  /** Optional image attached with the original post. */
  image?: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  authorRole: Role;
  likes: string[];
  pinned?: boolean;
  createdAt: string;
};

export const FORUM_CHANNELS: ForumChannel[] = [
  { id: "introductions", name: "Introductions", description: "New here? Say hello and tell us where you're trading from.", icon: "intro" },
  { id: "ask-anything", name: "Ask Anything", description: "Stuck on a concept? No question is too basic.", icon: "questions" },
  { id: "chart-analysis", name: "Chart & Analysis", description: "Share your setups and get feedback from peers and mentors.", icon: "analysis" },
  { id: "psychology", name: "Mindset & Psychology", description: "Discipline, journaling and the mental side of trading.", icon: "psychology" },
  { id: "wins-losses", name: "Wins & Lessons", description: "Celebrate progress and share what a loss taught you.", icon: "wins" },
  { id: "resources", name: "Resources", description: "Books, tools, templates and useful links.", icon: "resources" },
];

const SEED_THREADS: ForumThread[] = [
  {
    id: "t_seed1", channelId: "introductions", title: "Welcome to the GAMAT Forum — start here 👋",
    body: "This is our student community space. A few ground rules:\n\n• Be respectful — everyone here started somewhere.\n• No signal selling, account management or referral links.\n• Ask real questions and share real charts.\n• Mentors check in daily, so tag your questions clearly.\n\nIntroduce yourself below: where are you trading from, how long have you been at it, and what are you working on right now?",
    authorId: "u_admin", authorName: "Tonye S. Taylor", authorRole: "admin",
    likes: [], pinned: true, createdAt: new Date(Date.now() - 864e5 * 12).toISOString(),
  },
  {
    id: "t_seed2", channelId: "ask-anything", title: "How many pairs should a beginner actually watch?",
    body: "I keep adding pairs to my watchlist and now I'm tracking fourteen. It feels productive but I think it's making me worse. How many did you settle on when you started?",
    authorId: "u_seed2", authorName: "Chinaza Okoro", authorRole: "student",
    likes: [], createdAt: new Date(Date.now() - 864e5 * 4).toISOString(),
  },
  {
    id: "t_seed3", channelId: "psychology", title: "Journaling finally clicked for me this month",
    body: "I resisted journaling for a year because it felt like homework. Started writing one sentence after every loss like the course suggests and within three weeks I could see the pattern — almost all my losses were trades taken in the first 20 minutes after another loss.\n\nIf you're skipping the journal, don't.",
    authorId: "u_seed3", authorName: "Samuel Adeyemi", authorRole: "student",
    likes: [], createdAt: new Date(Date.now() - 864e5 * 2).toISOString(),
  },
];

const SEED_NEWS: NewsItem[] = [
  {
    id: "n_seed1",
    title: "US CPI cools more than expected — dollar softens across majors",
    summary: "Core CPI printed below consensus, feeding rate-cut bets and weighing on the greenback into the London close.",
    body: "US consumer prices rose less than economists expected last month, with core CPI coming in below the consensus print. Markets quickly priced a higher probability of Federal Reserve easing later this year.\n\nEURUSD and GBPUSD both extended higher through the New York session, while USDJPY pulled back from multi-week highs. Gold also caught a bid as real yields eased.\n\nKey takeaway for traders: the immediate reaction favoured risk and non-dollar currencies, but the broader path still depends on upcoming labour data and Fed speak. Manage exposure into high-impact releases and avoid chasing the first spike.",
    source: "GAMAT Market Desk",
    impact: "high",
    pair: "USD",
    status: "published",
    authorName: "Market Desk",
    publishedAt: new Date(Date.now() - 864e5 * 1).toISOString(),
    createdAt: new Date(Date.now() - 864e5 * 1).toISOString(),
  },
  {
    id: "n_seed2",
    title: "ECB holds rates steady; Lagarde keeps a data-dependent tone",
    summary: "No change from Frankfurt. Markets focus on the press conference language around growth and inflation persistence.",
    body: "The European Central Bank left policy rates unchanged, matching market expectations. In the press conference, President Lagarde reiterated a data-dependent approach and avoided locking the Governing Council into a preset path.\n\nEUR pairs initially sold the headline then recovered as the tone was read as less hawkish than feared. Liquidity around the decision was thin — classic conditions for stop runs both ways.\n\nFor the week ahead, watch Eurozone PMIs and any follow-up speeches from Governing Council members.",
    source: "GAMAT Market Desk",
    impact: "high",
    pair: "EUR",
    status: "published",
    authorName: "Market Desk",
    publishedAt: new Date(Date.now() - 864e5 * 3).toISOString(),
    createdAt: new Date(Date.now() - 864e5 * 3).toISOString(),
  },
  {
    id: "n_seed3",
    title: "Gold holds above key support as real yields ease",
    summary: "XAUUSD continues to respect the rising demand zone after a shallow pullback.",
    body: "Spot gold remains constructive while US real yields drift lower. Price action continues to respect a well-defined demand zone on the daily chart, with buyers stepping in on dips.\n\nMomentum is not one-way — expect chop around round numbers — but the higher-timeframe structure stays bullish while the zone holds. Invalidation sits on a daily close beneath the most recent demand base.",
    source: "GAMAT Market Desk",
    impact: "medium",
    pair: "XAUUSD",
    status: "published",
    authorName: "Market Desk",
    publishedAt: new Date(Date.now() - 864e5 * 5).toISOString(),
    createdAt: new Date(Date.now() - 864e5 * 5).toISOString(),
  },
];

const SEED_TEAM: TeamProfile[] = [
  {
    id: "tm_tonye",
    slug: "tonye-s-taylor",
    name: "Tonye S. Taylor",
    role: "Founder & Lead Mentor",
    focus: "Fundamentals · Supply & Demand",
    bio: "Founder of GAMAT Fx Academy. Builds traders who can think for themselves through fundamentals, institutional zones and disciplined risk.",
    longBio: "Tonye S. Taylor is the founder of GAMAT Fx Academy and the architect of its education system. Based in Port Harcourt, Nigeria, he teaches forex fundamentals, supply and demand, price action and professional risk management.\n\nHis approach rejects signal culture. Students learn to build bias from macro drivers, map where institutions leave orders, and execute with rules they can defend in a journal.\n\nUnder his leadership GAMAT has trained thousands of traders, grown a large free community and expanded into academy consultancy and corporate financial literacy.",
    expertise: [
      "Forex fundamentals & central-bank bias",
      "Institutional supply and demand",
      "Price action & market structure",
      "Risk, expectancy and drawdown control",
      "Mentorship systems & curriculum design",
    ],
    milestones: [
      { year: "2018", title: "Full-time markets", body: "Began trading currencies seriously after years of private study." },
      { year: "2021", title: "Academy founded", body: "Turned private mentoring into organised cohorts and recorded programmes." },
      { year: "2024", title: "Scale & systems", body: "Expanded into consultancy, corporate training and multi-programme education." },
    ],
    order: 1,
    published: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "tm_amara",
    slug: "amara-okonkwo",
    name: "Amara Okonkwo",
    role: "Secretary & Head of Education",
    focus: "Curriculum · Administration",
    bio: "Leads curriculum design and price-action modules. Obsessed with clean structure and student comprehension.",
    longBio: "Amara Okonkwo oversees GAMAT’s education quality — from module sequencing to live classroom standards. She specialises in market structure, liquidity concepts and turning advanced ideas into lessons beginners can actually use.\n\nBefore joining the academy full-time she coached retail traders privately and built assessment frameworks that measure process, not just P&L.",
    expertise: ["Curriculum architecture", "Price action & liquidity", "Tutor training", "Student assessments"],
    milestones: [
      { year: "2022", title: "Joined GAMAT", body: "Took ownership of curriculum standards and live class quality." },
      { year: "2024", title: "Education lead", body: "Scaled multi-track programmes across fundamentals and technicals." },
    ],
    order: 2,
    published: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "tm_tunde",
    slug: "tunde-bello",
    name: "Tunde Bello",
    role: "Senior Market Analyst",
    focus: "Indices · Crypto",
    bio: "Desk analyst covering indices and crypto with a risk-first lens. Publishes session notes and scenario planning.",
    longBio: "Tunde Bello is GAMAT’s senior market analyst with a focus on indices, synthetic markets and crypto beta. He is known for calm scenario planning around high-impact events and for teaching students how to stand aside when the tape is noise.\n\nHis desk notes feed the academy’s Daily Outlook and live breakdown sessions.",
    expertise: ["Index & crypto analysis", "Event risk planning", "Session liquidity", "Desk commentary"],
    milestones: [
      { year: "2023", title: "Analyst desk", body: "Formalised GAMAT’s multi-asset commentary workflow." },
    ],
    order: 3,
    published: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "tm_ngozi",
    slug: "ngozi-eze",
    name: "Ngozi Eze",
    role: "Student Success Lead",
    focus: "Mentorship · Accountability",
    bio: "Keeps students accountable to journals, reviews and healthy trading routines.",
    longBio: "Ngozi Eze leads student success at GAMAT — onboarding, accountability pods and mentorship follow-through. She helps traders build routines that survive drawdowns: journaling, review cadence and emotional circuit-breakers.\n\nHer work is why many students finish programmes instead of disappearing after week two.",
    expertise: ["Student onboarding", "Accountability systems", "Trading psychology habits", "Cohort operations"],
    milestones: [
      { year: "2023", title: "Success systems", body: "Built GAMAT’s review and accountability playbooks." },
    ],
    order: 4,
    published: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const SEED_GIVEAWAYS: Giveaway[] = [
  {
    id: "gv_seed1",
    title: "February Consistency Champions",
    summary: "Three students who journaled every session and hit their process goals this month.",
    body: "Process beats prediction. This month we celebrated traders who showed up, journaled and stuck to risk rules — not just those who posted a lucky win.\n\nEach winner receives a free month of community coaching calls and a GAMAT merch pack. Keep stacking clean sessions.",
    reward: "1 month coaching calls + merch pack",
    status: "published",
    winners: [
      { name: "Chinaza Okoro", nickname: "ChizCharts", note: "28/28 journal days" },
      { name: "Samuel Adeyemi", nickname: "RiskFirst", note: "Zero revenge trades all month" },
      { name: "Grace Nwankwo", note: "Best risk-adjusted demo stretch" },
    ],
    announcedAt: new Date(Date.now() - 864e5 * 4).toISOString(),
    createdAt: new Date(Date.now() - 864e5 * 4).toISOString(),
    authorName: "GAMAT Desk",
  },
];

const SEED_OUTLOOKS: OutlookItem[] = [
  {
    id: "o_seed1",
    date: new Date().toISOString().slice(0, 10),
    title: "Daily Outlook — majors lean risk-on into the US session",
    bias: "mixed",
    pairs: ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"],
    summary: "Soft dollar tone overnight keeps EUR and GBP constructive, while USDJPY remains range-bound. Gold holds its demand zone.",
    body: "Overnight price action kept a mild risk-on tone after softer US data. European majors are supported while the dollar index sits under local resistance.\n\nEURUSD: Bullish while above the overnight low. Look for pullbacks into prior supply-turned-demand rather than chasing highs.\n\nGBPUSD: Similar structure. Avoid buying into the London open spike; wait for the first 15-minute close.\n\nUSDJPY: Neutral-to-bearish. Range conditions favour fading extremes until a clean break of structure.\n\nXAUUSD: Bullish while the daily demand zone holds. Prefer longs on dips with tight invalidation.\n\nRisk note: A high-impact US release is due later — cut size or stand aside 30 minutes either side.",
    levels: "EURUSD support 1.0820 / resistance 1.0910\nGBPUSD support 1.2610 / resistance 1.2720\nXAUUSD support 2325 / resistance 2368",
    status: "published",
    authorName: "Market Desk",
    createdAt: new Date().toISOString(),
  },
  {
    id: "o_seed2",
    date: new Date(Date.now() - 864e5).toISOString().slice(0, 10),
    title: "Daily Outlook — caution into data; prefer confirmation",
    bias: "neutral",
    pairs: ["EURUSD", "GBPJPY", "AUDUSD"],
    summary: "Thin conviction ahead of the print. Wait for the first reaction candle to close before committing.",
    body: "With a Tier-1 release on the calendar, the desk preference is patience. Spreads will widen and the first move is often a liquidity grab.\n\nPlan: mark pre-release ranges, stand aside into the number, then trade only if price reclaims or rejects a clear level after the first 15-minute close.\n\nNo forced trades today — capital preservation over action.",
    levels: "Focus on session highs/lows into the release rather than fixed targets.",
    status: "published",
    authorName: "Market Desk",
    createdAt: new Date(Date.now() - 864e5).toISOString(),
  },
];

const SEED_REPLIES: ForumReply[] = [
  {
    id: "r_seed1", threadId: "t_seed2", authorId: "u_admin", authorName: "Amara Okonkwo", authorRole: "admin",
    body: "Three. Seriously. Pick three pairs that share a session and learn how they actually behave. You'll spot repeatable patterns far faster than someone spreading attention across fourteen.",
    likes: [], createdAt: new Date(Date.now() - 864e5 * 3).toISOString(),
  },
  {
    id: "r_seed2", threadId: "t_seed2", authorId: "u_seed4", authorName: "Grace Nwankwo", authorRole: "student",
    body: "I went from 10 down to 2 (GBPUSD and XAUUSD) and my win rate improved almost immediately. Less noise, more familiarity.",
    likes: [], createdAt: new Date(Date.now() - 864e5 * 2.5).toISOString(),
  },
];

/* ============================ Default data ============================ */

const DEFAULT_EVENTS: EventItem[] = [
  {
    id: "ev-aug-mentorship",
    title: "Forex Mentorship Class — August 2026 Intake",
    description:
      "Our flagship in-person mentorship cohort. Twelve weeks of structured teaching, live trading floor sessions and weekly one-on-one reviews with our mentors.",
    type: "Physical",
    month: "August", day: "10", year: "2026",
    time: "9:00 AM – 3:00 PM WAT",
    location: "Skillerville, Beside Conoil Filling Station, Car Wash Junction, Choba-Ozouba Road, Port Harcourt",
    capacity: 40, price: 0, status: "published", featured: true,
  },
  {
    id: "ev-aug-webinar",
    title: "Free Webinar: Reading the Economic Calendar",
    description:
      "A practical two-hour session on interpreting NFP, CPI and central bank decisions — and positioning around them without gambling.",
    type: "Online",
    month: "August", day: "24", year: "2026",
    time: "7:00 PM – 9:00 PM WAT",
    location: "Zoom (link sent on registration)",
    capacity: 500, price: 0, status: "published",
  },
  {
    id: "ev-sep-workshop",
    title: "Live Market Breakdown Workshop",
    description:
      "Trade the London open live with our analysts. Bring your charts, your journal and your questions.",
    type: "Hybrid",
    month: "September", day: "07", year: "2026",
    time: "8:00 AM – 12:00 PM WAT",
    location: "Port Harcourt + Live stream",
    capacity: 60, price: 15000, status: "published",
  },
  {
    id: "ev-sep-propclinic",
    title: "Prop Firm Challenge Clinic",
    description:
      "A focused clinic on passing funded-account evaluations: drawdown rules, consistency scoring and payout discipline.",
    type: "Online",
    month: "September", day: "21", year: "2026",
    time: "6:00 PM – 8:30 PM WAT",
    location: "Zoom (link sent on registration)",
    capacity: 200, price: 5000, status: "published",
  },
];

/* ============================ Persistence ============================ */

const K = {
  accounts: "gamat.accounts.v2",
  session: "gamat.session.v2",
  enrollments: "gamat.enrollments.v2",
  payments: "gamat.payments.v2",
  events: "gamat.events.v2",
  registrations: "gamat.registrations.v2",
  courseSettings: "gamat.courseSettings.v2",
  enquiries: "gamat.enquiries.v2",
  threads: "gamat.threads.v2",
  replies: "gamat.replies.v2",
  attempts: "gamat.attempts.v2",
  posts: "gamat.posts.v2",
  news: "gamat.news.v2",
  outlooks: "gamat.outlooks.v2",
  managedCourses: "gamat.managedCourses.v2",
  combat: "gamat.combat.v2",
  giveaways: "gamat.giveaways.v2",
  teamProfiles: "gamat.teamProfiles.v2",
  teamBios: "gamat.teamBios.v2",
  clubs: "gamat.clubs.v1",
  clubMessages: "gamat.clubMessages.v1",
  studentOfTheWeek: "gamat.sotw.v1",
  sotwHistory: "gamat.sotwHistory.v1",
  coupons: "gamat.coupons.v1",
  customQuizzes: "gamat.customQuizzes.v1",
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

const CREDS_KEY = "gamat.credentials.v1";
const DELETED_ACCOUNTS_KEY = "gamat.deleted_accounts.v1";

export function getStoredCredential(email: string): string | undefined {
  const creds = read<Record<string, string>>(CREDS_KEY, {});
  return creds[email.trim().toLowerCase()];
}

export function storeCredential(email: string, pass: string) {
  if (!email || !pass) return;
  const clean = email.trim().toLowerCase();
  const creds = read<Record<string, string>>(CREDS_KEY, {});
  creds[clean] = pass;
  write(CREDS_KEY, creds);
}

export function removeStoredCredential(email: string) {
  if (!email) return;
  const clean = email.trim().toLowerCase();
  const creds = read<Record<string, string>>(CREDS_KEY, {});
  if (creds[clean]) {
    delete creds[clean];
    write(CREDS_KEY, creds);
  }
}

export function getDeletedAccountIds(): Set<string> {
  const list = read<string[]>(DELETED_ACCOUNTS_KEY, []);
  return new Set(list.map((s) => s.toLowerCase()));
}

const DELETED_ACCOUNTS_MAP_KEY = "gamat.deleted_accounts_map.v1";

export function recordDeletedAccount(id: string, email?: string) {
  const existing = read<string[]>(DELETED_ACCOUNTS_KEY, []);
  const set = new Set(existing.map((s) => s.toLowerCase()));
  const idLower = id ? id.toLowerCase() : "";
  const emailLower = email ? email.trim().toLowerCase() : "";
  if (idLower) set.add(idLower);
  if (emailLower) set.add(emailLower);
  write(DELETED_ACCOUNTS_KEY, Array.from(set));

  if (idLower && emailLower) {
    const map = read<Record<string, string>>(DELETED_ACCOUNTS_MAP_KEY, {});
    map[emailLower] = idLower;
    map[idLower] = emailLower;
    write(DELETED_ACCOUNTS_MAP_KEY, map);
  }
}

export function unmarkDeletedAccount(id: string, email?: string) {
  const existing = read<string[]>(DELETED_ACCOUNTS_KEY, []);
  const map = read<Record<string, string>>(DELETED_ACCOUNTS_MAP_KEY, {});
  const idLower = id ? id.toLowerCase() : "";
  const emailLower = email ? email.trim().toLowerCase() : "";
  const mappedId = emailLower ? map[emailLower] : undefined;
  const mappedEmail = idLower ? map[idLower] : undefined;

  const toRemove = new Set<string>(
    [idLower, emailLower, mappedId, mappedEmail].filter((x): x is string => Boolean(x))
  );

  // Also strip any orphaned non-email UUID tombstones (preserving 'u_admin' and deleted emails)
  // so accounts deleted before the map was introduced never block re-registration.
  const next = existing.filter((s) => {
    const lower = s.toLowerCase();
    if (toRemove.has(lower)) return false;
    if (lower !== "u_admin" && !lower.includes("@")) return false;
    return true;
  });
  write(DELETED_ACCOUNTS_KEY, next);
}

const DELETED_PAYMENTS_KEY = "gamat.deleted_payments.v1";

export function getDeletedPaymentIds(): Set<string> {
  const list = read<string[]>(DELETED_PAYMENTS_KEY, []);
  return new Set(list.map((s) => s.toLowerCase()));
}

export function recordDeletedPayment(id: string, ref?: string) {
  const existing = read<string[]>(DELETED_PAYMENTS_KEY, []);
  const set = new Set(existing.map((s) => s.toLowerCase()));
  if (id) set.add(id.toLowerCase());
  if (ref) set.add(ref.toLowerCase());
  write(DELETED_PAYMENTS_KEY, Array.from(set));
}

export function clearDeletedPaymentTombstones() {
  write(DELETED_PAYMENTS_KEY, []);
}

const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ticketCode = () =>
  `GX-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/** Seeds accounts from local cache while stripping legacy demo admin and deleted accounts. */
function seedAccounts(): Account[] {
  // Purge legacy demo admin credentials and tombstones
  removeStoredCredential("admin@gamatfxacademy.com");
  removeStoredCredential("admin@gamatfx.com");
  recordDeletedAccount("u_admin", "admin@gamatfxacademy.com");
  recordDeletedAccount("u_admin", "admin@gamatfx.com");

  const existing = read<Account[]>(K.accounts, []);
  const deleted = getDeletedAccountIds();
  const cleaned = existing.filter(
    (a) =>
      !deleted.has(a.id.toLowerCase()) &&
      !deleted.has(a.email.toLowerCase()) &&
      a.email.toLowerCase() !== "admin@gamatfxacademy.com" &&
      a.email.toLowerCase() !== "admin@gamatfx.com" &&
      a.id !== "u_admin"
  );
  write(K.accounts, cleaned);
  return cleaned;
}

/* ============================== Context ============================== */

type Ctx = {
  /* session */
  user: User | null;
  isAuthed: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean; email?: string }> | { ok: boolean; error?: string; needsVerification?: boolean; email?: string };
  signup: (d: { firstName: string; lastName: string; email: string; password: string; phone?: string; country?: string; avatar?: string }) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean; email?: string }> | { ok: boolean; error?: string; needsVerification?: boolean; email?: string };
  markEmailVerified: (email: string) => void;
  logout: () => void;
  savedAccounts: { id: string; email: string; name: string; avatar?: string; role: string; lastUsedAt: number }[];
  switchAccount: (accountId: string) => Promise<{ ok: boolean; error?: string }>;
  removeSavedAccount: (accountId: string) => void;
  updateProfile: (patch: Partial<User>) => void;

  /* learning (current user) */
  enrollments: Enrollment[];
  isEnrolled: (courseId: string) => boolean;
  getEnrollment: (courseId: string) => Enrollment | undefined;
  enroll: (courseId: string) => void;
  toggleLesson: (courseId: string, lessonId: string) => void;
  setLastLesson: (courseId: string, lessonId: string) => void;
  progressOf: (courseId: string) => number;
  stats: { enrolled: number; completed: number; lessonsDone: number; hours: number };

  /* pricing */
  priceOf: (courseId: string) => number;
  courseSettings: Record<string, CourseSetting>;

  /* payments */
  recordPayment: (p: Omit<Payment, "id" | "ref" | "createdAt" | "status">) => Payment;
  myPayments: Payment[];

  /* events */
  events: EventItem[];
  pastEvents: EventItem[];
  allEvents: EventItem[];
  seatsLeft: (eventId: string) => number;
  canRegisterForEvent: (d: { eventId: string; email: string }) => { ok: boolean; error?: string };
  registerForEvent: (d: { eventId: string; name: string; email: string; phone: string; paymentRef?: string; amountPaid?: number }) =>
    { ok: boolean; error?: string; registration?: Registration };
  saveRegistrationSurvey: (id: string, survey: NonNullable<Registration["survey"]>) => void;
  saveRegistrationFeedback: (id: string, feedback: NonNullable<Registration["feedback"]>) => void;
  confirmEventSeat: (regId: string) => void;
  checkInWithCode: (eventId: string, ticketOrEmail: string, code: string) => { ok: boolean; error?: string; sessionLabel?: string };
  findRegistration: (query: string) => Registration | undefined;
  myRegistrations: Registration[];
  cancelRegistration: (id: string) => void;

  /* permissions */
  isStaff: boolean;
  can: (p: Permission) => boolean;
  permissions: Permission[];

  /* quizzes */
  attempts: QuizAttempt[];
  customQuizzes: Quiz[];
  getCourseQuiz: (courseId: string) => Quiz | undefined;
  saveCourseQuiz: (quiz: Quiz) => { ok: boolean; error?: string };
  deleteCourseQuiz: (courseId: string) => void;
  submitAttempt: (courseId: string, answers: Record<string, number>, sessionQuestions?: Question[]) => QuizAttempt;
  bestAttempt: (courseId: string) => QuizAttempt | undefined;
  hasPassedQuiz: (courseId: string) => boolean;

  /* certificates & fees */
  certificateFee: number;
  isCourseEnrolledOrPaid: (courseId: string) => boolean;
  isCertificateUnlocked: (courseId: string) => boolean;
  isCertificatePendingPayment: (courseId: string) => boolean;
  payCertificateFee: (courseId: string, method?: "card" | "transfer" | "crypto", txRef?: string) => Promise<{ ok: boolean; error?: string }>;

  /* staff posts */
  posts: StaffPost[];
  myPosts: StaffPost[];
  publishedPosts: StaffPost[];
  savePost: (p: Omit<StaffPost, "id" | "authorId" | "authorName" | "createdAt" | "updatedAt"> & { id?: string }) => { ok: boolean; error?: string };
  deletePost: (id: string) => void;
  setPostStatus: (id: string, status: StaffPost["status"]) => void;

  /* news & outlooks */
  news: NewsItem[];
  publishedNews: NewsItem[];
  saveNews: (n: Omit<NewsItem, "id" | "createdAt" | "authorId" | "authorName" | "publishedAt"> & { id?: string }) => { ok: boolean; error?: string };
  deleteNews: (id: string) => void;
  outlooks: OutlookItem[];
  publishedOutlooks: OutlookItem[];
  saveOutlook: (o: Omit<OutlookItem, "id" | "createdAt" | "authorId" | "authorName"> & { id?: string }) => { ok: boolean; error?: string };
  deleteOutlook: (id: string) => void;

  /* admin-managed courses */
  managedCourses: ManagedCourse[];
  saveManagedCourse: (c: Omit<ManagedCourse, "id" | "createdAt" | "updatedAt"> & { id?: string }) => { ok: boolean; error?: string; syncPromise?: Promise<{ ok: boolean; error?: string }> };
  deleteManagedCourse: (id: string) => void;

  /* market combat */
  combat: CombatStats;
  placeCombatPrediction: (scenarioId: string, direction: "up" | "down") => { ok: boolean; error?: string };
  resolveCombatPredictions: () => void;
  combatLeaderboard: { userId: string; name: string; avatar?: string; xp: number; wins: number; losses: number }[];

  /* giveaways */
  giveaways: Giveaway[];
  publishedGiveaways: Giveaway[];
  saveGiveaway: (g: Omit<Giveaway, "id" | "createdAt" | "authorId" | "authorName" | "announcedAt"> & { id?: string }) => { ok: boolean; error?: string };
  deleteGiveaway: (id: string) => void;

  /* team pages */
  teamProfiles: TeamProfile[];
  publishedTeam: TeamProfile[];
  saveTeamProfile: (t: Omit<TeamProfile, "id" | "createdAt" | "updatedAt" | "slug"> & { id?: string; slug?: string }) => { ok: boolean; error?: string };
  deleteTeamProfile: (id: string) => void;
  teamBios: TeamBioSubmission[];
  submitTeamBio: (b: Omit<TeamBioSubmission, "id" | "createdAt" | "status" | "userId" | "name" | "email" | "avatar" | "reviewedAt">) => { ok: boolean; error?: string };
  reviewTeamBio: (id: string, status: "approved" | "rejected", publish?: boolean) => void;
  deleteTeamBio: (id: string) => void;

  /* service enquiries */
  submitEnquiry: (d: Omit<ServiceEnquiry, "id" | "ref" | "status" | "createdAt" | "userId">) => ServiceEnquiry;

  /* trading clubs */
  clubs: TradingClub[];
  userClub?: TradingClub;
  createClub: (d: { name: string; tagline: string; description: string; focus: string; emblem?: string; color?: string }) => { ok: boolean; error?: string; club?: TradingClub };
  joinClub: (clubId: string) => { ok: boolean; error?: string };
  leaveClub: (clubId: string) => { ok: boolean; error?: string };
  clubMessages: ClubMessage[];
  sendClubMessage: (d: { clubId: string; content: string; image?: string; replyToId?: string; replyToName?: string }) => { ok: boolean; error?: string };
  toggleClubMessageVote: (messageId: string, vote: "like" | "dislike") => void;
  toggleClubMessageEmoji: (messageId: string, emoji: string) => void;

  /* student of the week */
  studentOfTheWeek: StudentOfTheWeek;
  studentOfTheWeekHistory: StudentOfTheWeek[];
  saveStudentOfTheWeek: (s: Omit<StudentOfTheWeek, "id" | "createdAt"> & { id?: string }) => Promise<{ ok: boolean; error?: string }>;

  /* student reviews & ratings */
  reviews: ReviewItem[];
  addReview: (d: { targetType: "course" | "mentorship" | "service" | "event"; targetId: string; targetTitle: string; rating: number; comment: string; userLocation?: string }) => { ok: boolean; error?: string; review?: ReviewItem };

  /* activity notifications */
  activityNotifications: ActivityNotification[];

  /* coupons */
  coupons: Coupon[];
  saveCoupon: (c: Omit<Coupon, "id" | "createdAt" | "usedCount"> & { id?: string }) => { ok: boolean; error?: string };
  deleteCoupon: (id: string) => void;
  validateCoupon: (code: string, target?: "all" | "courses" | "services" | "events" | "store" | "single_product", productId?: string) => { ok: boolean; coupon?: Coupon; discountPercent?: number; error?: string };

  /* forum */
  forum: {
    channels: ForumChannel[];
    threads: ForumThread[];
    replies: ForumReply[];
    createThread: (d: { channelId: string; title: string; body: string; image?: string }) => { ok: boolean; error?: string; id?: string };
    createReply: (threadId: string, body: string, image?: string) => { ok: boolean; error?: string };
    toggleThreadLike: (id: string) => void;
    toggleReplyLike: (id: string) => void;
    deleteThread: (id: string) => void;
    deleteReply: (id: string) => void;
    togglePin: (id: string) => void;
    repliesOf: (threadId: string) => ForumReply[];
    threadsOf: (channelId: string) => ForumThread[];
  };

  /* store products & trading tools */
  storeProducts: StoreProduct[];
  publishedStoreProducts: StoreProduct[];
  saveStoreProduct: (p: Omit<StoreProduct, "id" | "createdAt" | "salesCount"> & { id?: string }) => { ok: boolean; error?: string };
  deleteStoreProduct: (id: string) => void;
  myStorePurchases: Payment[];
  hasPurchasedProduct: (productId: string) => boolean;

  /* affiliate & ambassador engine */
  affiliateProfiles: AffiliateProfile[];
  payoutRequests: PayoutRequest[];
  affiliateCommissions: AffiliateCommission[];
  affiliateSettings: AffiliateSettings;
  myAffiliateProfile: AffiliateProfile | null;
  updateMyAffiliateProfile: (patch: Partial<AffiliateProfile>) => void;
  requestPayout: (amount: number, method: "bank" | "usdt" | "paypal", details: string) => { ok: boolean; error?: string };
  recordReferralClick: (code: string) => void;
  approvePayoutRequest: (id: string, note?: string) => void;
  rejectPayoutRequest: (id: string, note?: string) => void;
  updateAffiliateSettings: (settings: AffiliateSettings) => void;

  /* admin */
  admin: {
    accounts: Account[];
    enrollments: Enrollment[];
    payments: Payment[];
    attempts: QuizAttempt[];
    combatByUser: Record<string, CombatStats>;
    registrations: Registration[];
    posts: StaffPost[];
    enquiries: ServiceEnquiry[];
    setEnquiryStatus: (id: string, status: ServiceEnquiry["status"]) => void;
    resolveMentorshipBooking: (id: string, action: "confirmed" | "declined", meetingLink?: string) => Promise<{ ok: boolean; error?: string }>;
    deleteEnquiry: (id: string) => void;
    kpis: {
      students: number; admins: number; revenue: number; refunded: number;
      enrollments: number; registrations: number; events: number; avgOrder: number;
    };
    revenueByMonth: { label: string; value: number }[];
    updateAccount: (id: string, patch: Partial<Account>) => void;
    deleteAccount: (id: string) => Promise<{ ok: boolean; error?: string }>;
    refreshAccounts: () => Promise<void>;
    createAccount: (d: Omit<Account, "id" | "joined">) => { ok: boolean; error?: string };
    enrollUser: (userId: string, courseId: string) => void;
    removeEnrollment: (id: string) => void;
    setPaymentStatus: (id: string, status: Payment["status"]) => void;
    deletePayment: (id: string) => void;
    purgeAllPayments: () => Promise<void>;
    saveEvent: (e: EventItem) => void;
    deleteEvent: (id: string) => void;
    setRegistrationStatus: (id: string, status: Registration["status"]) => void;
    toggleRegistrationCheckIn: (id: string, sessionId?: string) => void;
    deleteRegistration: (id: string) => void;
    setCourseSetting: (courseId: string, patch: CourseSetting) => void;
    issueCertificate: (userId: string, courseId: string) => void;
    revokeCertificate: (userId: string, courseId: string) => void;
    isUserCertified: (userId: string, courseId: string) => boolean;
    storeProducts: StoreProduct[];
    saveStoreProduct: (p: Omit<StoreProduct, "id" | "createdAt" | "salesCount"> & { id?: string }) => { ok: boolean; error?: string };
    deleteStoreProduct: (id: string) => void;
    affiliateProfiles: AffiliateProfile[];
    payoutRequests: PayoutRequest[];
    affiliateCommissions: AffiliateCommission[];
    affiliateSettings: AffiliateSettings;
    approvePayoutRequest: (id: string, note?: string) => void;
    rejectPayoutRequest: (id: string, note?: string) => void;
    updateAffiliateSettings: (settings: AffiliateSettings) => void;
  };
};

const StoreContext = createContext<Ctx | null>(null);

/* ============================== Provider ============================== */

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>(() => seedAccounts());
  const [sessionId, setSessionId] = useState<string | null>(() => {
    if (hasSharedSignOutFlag()) {
      write(K.session, null);
      return null;
    }
    const raw = read<string | null>(K.session, null);
    if (!raw) return null;
    const deleted = getDeletedAccountIds();
    if (deleted.has(raw.toLowerCase())) {
      write(K.session, null);
      return null;
    }
    return raw;
  });
  const [allEnrollments, setAllEnrollments] = useState<Enrollment[]>(() => read<Enrollment[]>(K.enrollments, []));
  const [payments, setPayments] = useState<Payment[]>(() => read<Payment[]>(K.payments, []));
  const [events, setEvents] = useState<EventItem[]>(() => read<EventItem[]>(K.events, DEFAULT_EVENTS));
  const [registrations, setRegistrations] = useState<Registration[]>(() => read<Registration[]>(K.registrations, []));
  const [courseSettings, setCourseSettings] = useState<Record<string, CourseSetting>>(() =>
    read<Record<string, CourseSetting>>(K.courseSettings, {})
  );
  const [enquiries, setEnquiries] = useState<ServiceEnquiry[]>(() =>
    read<ServiceEnquiry[]>(K.enquiries, []).filter((e) => e.serviceSlug !== "sys_discovery_survey")
  );
  const [threads, setThreads] = useState<ForumThread[]>(() => read<ForumThread[]>(K.threads, SEED_THREADS));
  const [replies, setReplies] = useState<ForumReply[]>(() => read<ForumReply[]>(K.replies, SEED_REPLIES));
  const [attempts, setAttempts] = useState<QuizAttempt[]>(() => read<QuizAttempt[]>(K.attempts, []));
  const [posts, setPosts] = useState<StaffPost[]>(() => read<StaffPost[]>(K.posts, []));
  const [news, setNews] = useState<NewsItem[]>(() => read<NewsItem[]>(K.news, SEED_NEWS));
  const [outlooks, setOutlooks] = useState<OutlookItem[]>(() => read<OutlookItem[]>(K.outlooks, SEED_OUTLOOKS));
  const [managedCourses, setManagedCourses] = useState<ManagedCourse[]>(() => read<ManagedCourse[]>(K.managedCourses, []));
  const [combatByUser, setCombatByUser] = useState<Record<string, CombatStats>>(() => read(K.combat, {}));
  const [giveaways, setGiveaways] = useState<Giveaway[]>(() => read(K.giveaways, SEED_GIVEAWAYS));
  const [teamProfiles, setTeamProfiles] = useState<TeamProfile[]>(() => {
    const initial = read<TeamProfile[]>(K.teamProfiles, SEED_TEAM);
    try {
      const rawDel = localStorage.getItem("gamat.deleted_team_profiles.v1");
      const delSet = new Set(rawDel ? JSON.parse(rawDel) : []);
      return initial.filter((t) => !delSet.has(t.id));
    } catch {
      return initial;
    }
  });
  const [teamBios, setTeamBios] = useState<TeamBioSubmission[]>(() => read<TeamBioSubmission[]>(K.teamBios, []));
  const [clubs, setClubs] = useState<TradingClub[]>(() => read<TradingClub[]>(K.clubs, SEED_CLUBS));
  const [clubMessages, setClubMessages] = useState<ClubMessage[]>(() =>
    read<ClubMessage[]>(K.clubMessages, SEED_CLUB_MESSAGES)
  );
  const [studentOfTheWeek, setStudentOfTheWeek] = useState<StudentOfTheWeek>(() =>
    read<StudentOfTheWeek>(K.studentOfTheWeek, DEFAULT_STUDENT_OF_WEEK)
  );
  const [studentOfTheWeekHistory, setStudentOfTheWeekHistory] = useState<StudentOfTheWeek[]>(() =>
    read<StudentOfTheWeek[]>(K.sotwHistory, SEED_SOTW_HISTORY)
  );
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    normalizeCoupons(read<Coupon[]>(K.coupons, SEED_COUPONS))
  );
  const [reviews, setReviews] = useState<ReviewItem[]>(() => read<ReviewItem[]>("gamat_reviews_v1", SEED_REVIEWS));
  const [customQuizzes, setCustomQuizzes] = useState<Quiz[]>(() => read<Quiz[]>(K.customQuizzes, []));
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>(() => loadStoredProducts());
  const [affiliateProfiles, setAffiliateProfiles] = useState<AffiliateProfile[]>(() => loadAffiliateProfiles());
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>(() => loadPayoutRequests());
  const [affiliateCommissions, setAffiliateCommissions] = useState<AffiliateCommission[]>(() => loadAffiliateCommissions());
  const [affiliateSettings, setAffiliateSettings] = useState<AffiliateSettings>(() => loadAffiliateSettings());

  /* persist */
  useEffect(() => saveStoredProducts(storeProducts), [storeProducts]);
  useEffect(() => saveAffiliateProfiles(affiliateProfiles), [affiliateProfiles]);
  useEffect(() => savePayoutRequests(payoutRequests), [payoutRequests]);
  useEffect(() => saveAffiliateCommissions(affiliateCommissions), [affiliateCommissions]);
  useEffect(() => saveAffiliateSettings(affiliateSettings), [affiliateSettings]);

  const userStateHydratedRef = useRef(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAllCombatFromSupabase(),
      fetchAffiliateStateFromSupabase(),
    ]).then(([remoteCombat, remoteAff]) => {
      if (!active) return;
      if (remoteCombat) {
        setCombatByUser((prev) => {
          const merged = { ...prev };
          for (const [uid, r] of Object.entries(remoteCombat)) {
            const loc = merged[uid];
            if (!loc) {
              merged[uid] = r;
            } else {
              const predMap = new Map<string, any>();
              for (const p of r.predictions || []) predMap.set(p.scenarioId, p);
              for (const p of loc.predictions || []) predMap.set(p.scenarioId, p);
              merged[uid] = {
                xp: Math.max(loc.xp || 0, r.xp || 0),
                wins: Math.max(loc.wins || 0, r.wins || 0),
                losses: Math.max(loc.losses || 0, r.losses || 0),
                streak: Math.max(loc.streak || 0, r.streak || 0),
                bestStreak: Math.max(loc.bestStreak || 0, r.bestStreak || 0),
                predictions: Array.from(predMap.values()),
              };
            }
          }
          return merged;
        });
      }
      if (remoteAff) {
        if (remoteAff.profiles.length > 0) {
          setAffiliateProfiles((prev) => {
            const byId = new Map<string, AffiliateProfile>();
            for (const p of prev) byId.set(p.userId, p);
            for (const rp of remoteAff.profiles) {
              const lp = byId.get(rp.userId);
              if (!lp || (rp.totalEarned || 0) >= (lp.totalEarned || 0)) {
                byId.set(rp.userId, rp);
              }
            }
            return Array.from(byId.values());
          });
        }
        if (remoteAff.commissions.length > 0) {
          setAffiliateCommissions((prev) => {
            const map = new Map<string, AffiliateCommission>();
            for (const c of prev) map.set(c.id, c);
            for (const rc of remoteAff.commissions) map.set(rc.id, rc);
            return Array.from(map.values());
          });
        }
        if (remoteAff.payouts.length > 0) {
          setPayoutRequests((prev) => {
            const map = new Map<string, PayoutRequest>();
            for (const p of prev) map.set(p.id, p);
            for (const rp of remoteAff.payouts) map.set(rp.id, rp);
            return Array.from(map.values());
          });
        }
        if (remoteAff.settings) {
          setAffiliateSettings(remoteAff.settings);
        }
      }
      userStateHydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!userStateHydratedRef.current || !sessionId) return;
    const mine = affiliateProfiles.find((p) => p.userId === sessionId);
    if (mine) void saveAffiliateProfileToSupabase(mine);
  }, [affiliateProfiles, sessionId]);

  useEffect(() => {
    if (!userStateHydratedRef.current) return;
    void saveAffiliateLedgerToSupabase({
      commissions: affiliateCommissions,
      payouts: payoutRequests,
      settings: affiliateSettings,
    });
  }, [affiliateCommissions, payoutRequests, affiliateSettings]);
  useEffect(() => write(K.accounts, accounts), [accounts]);
  useEffect(() => write(K.session, sessionId), [sessionId]);
  useEffect(() => write(K.enrollments, allEnrollments), [allEnrollments]);
  useEffect(() => write(K.payments, payments), [payments]);
  useEffect(() => write(K.events, events), [events]);
  useEffect(() => write(K.registrations, registrations), [registrations]);
  useEffect(() => write(K.courseSettings, courseSettings), [courseSettings]);
  useEffect(() => write(K.enquiries, enquiries), [enquiries]);
  useEffect(() => write(K.threads, threads), [threads]);
  useEffect(() => write(K.replies, replies), [replies]);
  useEffect(() => write(K.attempts, attempts), [attempts]);
  useEffect(() => write(K.posts, posts), [posts]);
  useEffect(() => write(K.news, news), [news]);
  useEffect(() => write(K.outlooks, outlooks), [outlooks]);
  useEffect(() => write(K.managedCourses, managedCourses), [managedCourses]);
  useEffect(() => write(K.combat, combatByUser), [combatByUser]);
  useEffect(() => write(K.giveaways, giveaways), [giveaways]);
  useEffect(() => write(K.teamProfiles, teamProfiles), [teamProfiles]);
  useEffect(() => write(K.teamBios, teamBios), [teamBios]);
  useEffect(() => write(K.clubs, clubs), [clubs]);
  useEffect(() => write(K.clubMessages, clubMessages), [clubMessages]);
  useEffect(() => write(K.studentOfTheWeek, studentOfTheWeek), [studentOfTheWeek]);
  useEffect(() => write(K.sotwHistory, studentOfTheWeekHistory), [studentOfTheWeekHistory]);
  useEffect(() => write(K.coupons, coupons), [coupons]);
  useEffect(() => write(K.customQuizzes, customQuizzes), [customQuizzes]);
  const recentlyCreatedRef = useRef<Map<string, { account: Account; ts: number }>>(new Map());
  const recentlyUpdatedAccountsRef = useRef<Map<string, { account: Account; ts: number; persistLocal?: boolean }>>(new Map());
  const authActionInProgressRef = useRef(false);
  const syncingUidRef = useRef<string | null>(null);
  const syncingPromiseRef = useRef<Promise<void> | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => {
    try {
      const search = window.location.search || "";
      const hash = window.location.hash || "";
      return (
        search.includes("code=") ||
        hash.includes("access_token=") ||
        hash.includes("google_id_token=") ||
        search.includes("google_id_token=")
      );
    } catch {
      return false;
    }
  });
  const [authError, setAuthError] = useState<string | null>(null);

  /* Sync active user session with native Supabase Auth & Google OAuth callbacks */
  useEffect(() => {
    const decodeJwtPayload = (jwt: string): Record<string, any> | null => {
      try {
        const parts = jwt.split(".");
        if (parts.length !== 3) return null;
        const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
        const binary = atob(padded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const json =
          typeof TextDecoder !== "undefined"
            ? new TextDecoder("utf-8").decode(bytes)
            : binary;
        return JSON.parse(json);
      } catch {
        return null;
      }
    };

    const syncAuthUser = async (userObj: any, opts?: { forceOAuth?: boolean }) => {
      if (!userObj?.id || authActionInProgressRef.current) return;
      const uid = userObj.id;
      if (syncingUidRef.current === uid && syncingPromiseRef.current) {
        await syncingPromiseRef.current;
        return;
      }
      syncingUidRef.current = uid;
      const task = (async () => {
      try {
      const userEmail = (userObj.email || "").trim().toLowerCase();

      const isOAuth =
        Boolean(opts?.forceOAuth) ||
        userObj.app_metadata?.provider === "google" ||
        (Array.isArray(userObj.app_metadata?.providers) &&
          userObj.app_metadata.providers.includes("google")) ||
        (Array.isArray(userObj.identities) &&
          userObj.identities.some((i: any) => i.provider === "google")) ||
        Boolean(localStorage.getItem("gamat.oauth_intent.v1")) ||
        window.location.hash.includes("access_token=") ||
        window.location.hash.includes("google_id_token=") ||
        window.location.search.includes("code=");

      const hasExplicitOAuthCallback =
        Boolean(opts?.forceOAuth) ||
        Boolean(localStorage.getItem("gamat.oauth_intent.v1")) ||
        window.location.hash.includes("access_token=") ||
        window.location.hash.includes("google_id_token=") ||
        window.location.search.includes("code=");

      if (hasExplicitOAuthCallback) {
        try {
          localStorage.removeItem("gamat.oauth_intent.v1");
        } catch {}
        unmarkDeletedAccount(uid, userEmail);
      } else if (userEmail !== "tamunotonye.taylor@gmail.com") {
        const deleted = getDeletedAccountIds();
        if (deleted.has(uid.toLowerCase()) || (userEmail && deleted.has(userEmail))) {
          supabase.auth.signOut().catch(() => {});
          setSessionId(null);
          return;
        }
      }

      if (isOAuth) {
        unmarkDeletedAccount(uid, userEmail);
        const meta = userObj.user_metadata || {};
        const fullName = meta.full_name || meta.name || "";
        const nameParts = fullName.split(" ").filter(Boolean);
        const firstName = capitalizeWord(
          meta.first_name || meta.given_name || nameParts[0] || (userEmail ? userEmail.split("@")[0] : "User")
        );
        const lastName = capitalizeWord(
          meta.last_name || meta.family_name || (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "Trader")
        );

        let resolvedAcc: Account | null = null;
        try {
          if (userEmail) {
            const { data: existingRow } = await supabase
              .from("accounts")
              .select("*")
              .ilike("email", userEmail)
              .maybeSingle();
            if (existingRow) {
              resolvedAcc = rowToAccount(existingRow as SupabaseAccountRow);
            }
          }
        } catch {}

        let isBrandNewOAuth = false;
        if (!resolvedAcc) {
          isBrandNewOAuth = true;
          const isPrimaryAdmin = userEmail === "tamunotonye.taylor@gmail.com";
          resolvedAcc = {
            id: uid,
            firstName,
            lastName,
            email: userEmail,
            password: "password123",
            avatar: meta.avatar_url || meta.picture || undefined,
            role: isPrimaryAdmin ? "admin" : "student",
            status: "active",
            joined: new Date().toISOString(),
          };
        }

        if (resolvedAcc.status === "pending_verification") {
          resolvedAcc = { ...resolvedAcc, status: "active" };
        }

        if (userEmail) {
          try {
            const raw = localStorage.getItem("gamat.avatar_override.v1");
            if (raw) {
              const map = JSON.parse(raw);
              const ov = map?.[userEmail];
              if (ov && ov.avatar !== undefined) {
                resolvedAcc = { ...resolvedAcc, avatar: ov.avatar };
              }
            }
          } catch {}
        }

        const finalAcc = resolvedAcc;
        recentlyCreatedRef.current.set(finalAcc.id, { account: finalAcc, ts: Date.now() });
        unmarkDeletedAccount(finalAcc.id, userEmail);

        setAccounts((prev) => {
          const exists = prev.some(
            (a) => a.id === finalAcc.id || (userEmail && a.email.toLowerCase() === userEmail)
          );
          const next = exists
            ? prev.map((a) =>
                a.id === finalAcc.id || (userEmail && a.email.toLowerCase() === userEmail)
                  ? { ...a, ...finalAcc, id: finalAcc.id }
                  : a
              )
            : [...prev, finalAcc];
          write(K.accounts, next);
          return next;
        });

        setSharedSignOutFlag(false);
        setSessionId(finalAcc.id);
        write(K.session, finalAcc.id);
        if (isBrandNewOAuth) {
          triggerDiscoveryForNewRegistration(finalAcc.id, userEmail);
          if (userEmail) {
            void sendWelcomeEmail({
              to: userEmail,
              name: `${finalAcc.firstName} ${finalAcc.lastName}`.trim() || finalAcc.firstName,
            });
          }
        }
        await saveSupabaseAccount(finalAcc);
        return;
      }

      // Non-OAuth session recovery on reload: verify profile exists in local state or Supabase
      const localAccs = read<Account[]>(K.accounts, []);
      const localMatch = localAccs.find(
        (a) => a.id === uid || (userEmail && a.email.toLowerCase() === userEmail)
      );
      if (localMatch) {
        if (localMatch.status === "pending_verification") {
          await supabase.auth.signOut().catch(() => {});
          return;
        }
        setSessionId(localMatch.id);
        return;
      }

      if (userEmail) {
        try {
          const { data: existingRow } = await supabase
            .from("accounts")
            .select("*")
            .ilike("email", userEmail)
            .maybeSingle();
          if (existingRow) {
            const acc = rowToAccount(existingRow as SupabaseAccountRow);
            if (acc.status === "pending_verification") {
              await supabase.auth.signOut().catch(() => {});
              return;
            }
            setAccounts((prev) => {
              const next = prev.some((a) => a.id === acc.id) ? prev : [...prev, acc];
              write(K.accounts, next);
              return next;
            });
            setSessionId(acc.id);
            return;
          }
        } catch {}
      }
      } finally {
        if (syncingUidRef.current === uid) {
          syncingUidRef.current = null;
          syncingPromiseRef.current = null;
        }
      }
      })();
      syncingPromiseRef.current = task;
      await task;
    };

    const initAuth = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashRaw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
        const hashParams = new URLSearchParams(hashRaw);
        const hashQueryParams = new URLSearchParams(hashRaw.includes("?") ? hashRaw.split("?")[1] : "");
        const urlErr =
          searchParams.get("error_description") ||
          searchParams.get("error") ||
          hashParams.get("error_description") ||
          hashParams.get("error") ||
          hashQueryParams.get("oauth_error") ||
          searchParams.get("oauth_error");
        if (urlErr) {
          setAuthError(urlErr);
          try {
            localStorage.removeItem("gamat.oauth_intent.v1");
          } catch {}
        }

        let { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          setAuthError(error.message);
        }

        let syncedViaGoogleFallback = false;
        const googleIdToken = hashQueryParams.get("google_id_token") || searchParams.get("google_id_token");
        const googleNonce = hashQueryParams.get("google_nonce") || searchParams.get("google_nonce");
        if (googleIdToken) {
          // Strip sensitive google_id_token & google_nonce from the URL while preserving the clean destination route
          const hashPathRaw = hashRaw.split("?")[0] || "/dashboard";
          const cleanHashPath =
            hashPathRaw === "/" || hashPathRaw === "" || hashPathRaw === "/login" || hashPathRaw === "/signup"
              ? "/dashboard"
              : hashPathRaw.startsWith("/")
              ? hashPathRaw
              : `/${hashPathRaw}`;
          try {
            const cleanSearch = new URLSearchParams(window.location.search);
            cleanSearch.delete("google_id_token");
            cleanSearch.delete("google_nonce");
            const qs = cleanSearch.toString();
            window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}#${cleanHashPath}`);
          } catch {}

          let idRes = await supabase.auth.signInWithIdToken({
            provider: "google",
            token: googleIdToken,
            ...(googleNonce ? { nonce: googleNonce } : {}),
          });

          // If Supabase has "Skip nonce checks" configured differently, retry once without nonce
          if (idRes.error && googleNonce && /nonce/i.test(idRes.error.message || "")) {
            const retryRes = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: googleIdToken,
            });
            if (!retryRes.error || retryRes.data?.session) {
              idRes = retryRes;
            }
          }

          if (idRes.data?.session) {
            session = idRes.data.session;
            const u = session.user;
            if (u?.id && u?.email) {
              const device = getDeviceSummary();
              recordSecurityActivity(u.id, {
                title: "New Google Sign-In Detected",
                body: `Signed in via Google from ${device}.`,
                to: "/dashboard?tab=profile",
              });
              void sendSecurityAlertEmail({
                to: u.email,
                name: u.user_metadata?.first_name || u.user_metadata?.full_name || u.email.split("@")[0],
                eventTitle: "New Sign-In to Your Account",
                details: `A new Google sign-in was detected from ${device}.`,
              });
            }
          } else if (idRes.error) {
            // Fallback: decode Google ID token payload safely (padded base64url + UTF-8)
            // if Supabase provider Client ID or nonce config differs.
            const payload = decodeJwtPayload(googleIdToken);
            if (payload?.email && payload?.sub) {
              setSharedSignOutFlag(false);
              setAuthError(null);
              await syncAuthUser(
                {
                  id: `google_${payload.sub}`,
                  email: payload.email,
                  app_metadata: { provider: "google" },
                  user_metadata: {
                    full_name: payload.name,
                    first_name: payload.given_name,
                    last_name: payload.family_name,
                    given_name: payload.given_name,
                    family_name: payload.family_name,
                    avatar_url: payload.picture,
                  },
                },
                { forceOAuth: true }
              );
              syncedViaGoogleFallback = true;
            } else {
              setAuthError(idRes.error.message);
            }
          }
        }

        const code = searchParams.get("code");
        if (!session && code) {
          const exchanged = await supabase.auth.exchangeCodeForSession(code);
          if (exchanged.error) {
            setAuthError(exchanged.error.message);
          } else if (exchanged.data?.session) {
            session = exchanged.data.session;
          }
        }

        if (session?.user) {
          setSharedSignOutFlag(false);
          setAuthError(null);
          if (session.user.email) saveAccountTokens(session.user.email, session);
          await syncAuthUser(session.user, { forceOAuth: Boolean(googleIdToken || code) });
        } else if (!syncedViaGoogleFallback && (isJobsSubdomain() || hasSharedSignOutFlag())) {
          setSessionId(null);
          write(K.session, null);
        }
      } catch (err: any) {
        setAuthError(err?.message || "Authentication failed.");
      } finally {
        setAuthLoading(false);
      }
    };

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        setSharedSignOutFlag(false);
        if (session.user.email) saveAccountTokens(session.user.email, session);
        if (authActionInProgressRef.current) return;
        setAuthError(null);
        await syncAuthUser(session.user);
        setAuthLoading(false);
      } else if (_event === "SIGNED_OUT" && !authActionInProgressRef.current) {
        setSharedSignOutFlag(true);
        setSessionId(null);
        write(K.session, null);
        setAuthLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  /* Reconcile local accounts state with authoritative Supabase database records */
  const reconcileAccountsWithSupabase = useCallback((supaAccounts: Account[]) => {
    if (!Array.isArray(supaAccounts)) return;
    const deleted = getDeletedAccountIds();

    setAccounts((prev) => {
      const map = new Map<string, Account>();

      // AUTHORITATIVE SYNC: only accounts present in Supabase are preserved
      supaAccounts.forEach((supaAcc) => {
        const cleanEmail = supaAcc.email.trim().toLowerCase();

        const isPrimaryAdmin = cleanEmail === "tamunotonye.taylor@gmail.com";

        // If explicitly deleted or legacy demo admin, skip (never skip primary admin)
        if (
          !isPrimaryAdmin &&
          (deleted.has(supaAcc.id.toLowerCase()) ||
            deleted.has(cleanEmail) ||
            cleanEmail === "admin@gamatfxacademy.com" ||
            cleanEmail === "admin@gamatfx.com" ||
            supaAcc.id === "u_admin")
        ) {
          return;
        }

        const existing = prev.find((p) => p.id === supaAcc.id || p.email.toLowerCase() === cleanEmail);
        const savedPass = getStoredCredential(cleanEmail);
        const preservedPassword =
          savedPass ||
          (existing?.password && existing.password !== "password123"
            ? existing.password
            : supaAcc.password || "password123");

        let recentUpdate = recentlyUpdatedAccountsRef.current.get(supaAcc.id);
        if (!recentUpdate) {
          for (const entry of recentlyUpdatedAccountsRef.current.values()) {
            if (entry.account.email.trim().toLowerCase() === cleanEmail) {
              recentUpdate = entry;
              break;
            }
          }
        }
        const isRecentValid = recentUpdate && (recentUpdate.persistLocal || Date.now() - recentUpdate.ts < 120000);
        if (recentUpdate && !isRecentValid) {
          recentlyUpdatedAccountsRef.current.delete(recentUpdate.account.id);
        }

        let mergedAcc: Account = isRecentValid
          ? { ...supaAcc, ...recentUpdate!.account, id: supaAcc.id, password: preservedPassword }
          : {
              ...supaAcc,
              password: preservedPassword,
              ...(supaAcc.extraPermissions === undefined && existing?.extraPermissions
                ? { extraPermissions: existing.extraPermissions }
                : {}),
            };

        try {
          const rawOv = localStorage.getItem("gamat.avatar_override.v1");
          if (rawOv) {
            const ovMap = JSON.parse(rawOv);
            const ov = ovMap?.[cleanEmail];
            if (ov && ov.avatar !== undefined) {
              mergedAcc = { ...mergedAcc, avatar: ov.avatar };
            }
          }
        } catch {}

        map.set(supaAcc.id, mergedAcc);
      });

      // Preserve any newly created / re-registered accounts from the last 60s whose save is still in flight
      const now = Date.now();
      recentlyCreatedRef.current.forEach((entry, id) => {
        if (now - entry.ts > 60000) {
          recentlyCreatedRef.current.delete(id);
          return;
        }
        const cleanEmail = entry.account.email.trim().toLowerCase();
        if (!deleted.has(id.toLowerCase()) && !deleted.has(cleanEmail)) {
          const alreadyInMap = Array.from(map.values()).some(
            (a) => a.id === id || a.email.toLowerCase() === cleanEmail
          );
          if (!alreadyInMap) {
            map.set(id, entry.account);
            saveSupabaseAccount(entry.account);
          }
        }
      });

      // Preserve any active non-deleted session account if missing from Supabase response
      const activeSessionId = read<string | null>(K.session, null);
      if (activeSessionId && !map.has(activeSessionId)) {
        const activeLocal = prev.find((p) => p.id === activeSessionId);
        if (
          activeLocal &&
          !deleted.has(activeLocal.id.toLowerCase()) &&
          !deleted.has(activeLocal.email.trim().toLowerCase())
        ) {
          map.set(activeLocal.id, activeLocal);
          saveSupabaseAccount(activeLocal);
        }
      }

      const next = Array.from(map.values());
      write(K.accounts, next);
      return next;
    });
  }, []);

  /* Load managed courses from Supabase database */
  useEffect(() => {
    const isJobsOrigin =
      typeof window !== "undefined" &&
      (window.location.hostname.startsWith("jobs.") ||
        window.location.pathname.startsWith("/jobs") ||
        window.location.hash.startsWith("#/jobs"));
    if (isJobsOrigin) return;

    try {
      const cachedCourses = read<ManagedCourse[]>(K.managedCourses, []);
      const lastCoursesSync = Number(localStorage.getItem("gamat.last_courses_sync_at") || 0);
      if (cachedCourses.length > 0 && Number.isFinite(lastCoursesSync) && Date.now() - lastCoursesSync < 600_000) {
        return;
      }
    } catch {}

    fetchSupabaseCourses().then((supabaseCourses) => {
      try {
        localStorage.setItem("gamat.last_courses_sync_at", String(Date.now()));
      } catch {}
      if (supabaseCourses && supabaseCourses.length > 0) {
        const toResync: ManagedCourse[] = [];
        setManagedCourses((prev) => {
          const map = new Map<string, ManagedCourse>();
          prev.forEach((c) => map.set(c.id, c));
          const remoteIds = new Set<string>();

          supabaseCourses.forEach((c) => {
            remoteIds.add(c.id);
            const existing = map.get(c.id);
            const remoteUpdatedStr = (c as any).updated_at || (c as any).updatedAt || "";
            const remoteUpdatedMs = remoteUpdatedStr ? Date.parse(remoteUpdatedStr) : 0;
            const localUpdatedMs = existing?.updatedAt ? Date.parse(existing.updatedAt) : 0;

            if (existing && localUpdatedMs > 0 && (!remoteUpdatedMs || localUpdatedMs > remoteUpdatedMs + 1000)) {
              // Local edit is newer than Supabase row — keep local and re-sync to Supabase
              toResync.push(existing);
              return;
            }

            const mc: ManagedCourse = {
              id: c.id,
              title: c.title,
              short: c.short,
              desc: c.desc,
              tag: c.tag,
              level: c.level,
              duration: c.duration,
              price: c.price,
              oldPrice: c.oldPrice,
              poster: c.poster,
              video: c.video,
              icon: existing?.icon,
              iconColor: existing?.iconColor,
              featured: (c as any).featured ?? existing?.featured,
              outcomes: c.outcomes,
              requirements: c.requirements,
              modules: c.modules.map((m, mi) => {
                const exMod = existing?.modules?.[mi];
                return {
                  id: (m as any).id || exMod?.id || `${c.id}-mod-${mi}`,
                  title: m.title,
                  lessons: m.lessons.map((l, li) => {
                    const exLes = exMod?.lessons?.[li];
                    return {
                      id: l.id || exLes?.id || `${c.id}-les-${mi}-${li}`,
                      title: l.title,
                      duration: l.duration,
                      free: l.free,
                      videoUrl: (l as any).videoUrl,
                      videoFileName: (l as any).videoFileName || exLes?.videoFileName,
                    };
                  }),
                };
              }),
              published: (c as any).published ?? true,
              createdAt: (c as any).created_at || (c as any).createdAt || existing?.createdAt || new Date().toISOString(),
              updatedAt: remoteUpdatedStr || existing?.updatedAt || new Date().toISOString(),
            };
            map.set(c.id, mc);
          });

          // Re-sync any local-only courses that haven't been saved to Supabase yet
          prev.forEach((c) => {
            if (!remoteIds.has(c.id)) {
              toResync.push(c);
            }
          });

          const merged = Array.from(map.values());
          write(K.managedCourses, merged);
          return merged;
        });

        toResync.forEach((mc) => {
          saveSupabaseCourse(mc).catch((err) => {
            console.error("Failed to re-sync local course to Supabase:", err);
          });
        });

        setCourseSettings((prev) => {
          const next = { ...prev };
          supabaseCourses.forEach((c) => {
            if (!next[c.id]) {
              next[c.id] = { price: c.price, published: (c as any).published ?? true };
            }
          });
          write(K.courseSettings, next);
          return next;
        });
      }
    });
  }, []);

  const refreshOnLoginRef = useRef<(() => void) | null>(null);

  /* Load all entities from Supabase database, auto-seed if empty & subscribe to Realtime events */
  useEffect(() => {
    let lastFullSyncAt = 0;
    const FULL_SYNC_COOLDOWN_MS = 30 * 60_000; // 30 minutes (Realtime handles live changes)
    const lastTableSyncAt: Record<string, number> = {};
    const tableTimers: Record<string, ReturnType<typeof setTimeout>> = {};
    const REALTIME_TABLE_COOLDOWN_MS = 15_000;

    const refreshTable = (table: string) => {
      switch (table) {
        case "accounts":
          fetchSupabaseAccounts().then((res) => {
            if (res.ok) reconcileAccountsWithSupabase(res.accounts);
          });
          break;
        case "enrollments":
          fetchSupabaseEnrollments().then((r) => {
            if (Array.isArray(r)) setAllEnrollments(r);
          });
          break;
        case "payments":
          fetchSupabasePayments().then((r) => {
            if (Array.isArray(r)) {
              const deleted = getDeletedPaymentIds();
              const active = r.filter((p) => !deleted.has(p.id?.toLowerCase()) && !deleted.has(p.ref?.toLowerCase()));
              setPayments(active);
            }
          });
          break;
        case "events":
          fetchSupabaseEvents().then((r) => {
            if (!r.length) return;
            setEvents((prev) =>
              r.map((ev) => {
                const existing = prev.find((p) => p.id === ev.id);
                if (!existing) return ev;
                return {
                  ...existing,
                  ...ev,
                  featured: ev.featured || existing.featured,
                  endMonth: ev.endMonth ?? existing.endMonth,
                  endDay: ev.endDay ?? existing.endDay,
                  endYear: ev.endYear ?? existing.endYear,
                  endTime: ev.endTime ?? existing.endTime,
                  checkInCode: ev.checkInCode ?? existing.checkInCode,
                  sessions: ev.sessions && ev.sessions.length > 0 ? ev.sessions : existing.sessions,
                };
              })
            );
          });
          break;
        case "registrations":
          fetchSupabaseRegistrations().then((r) => r.length && setRegistrations(r));
          break;
        case "forum_threads":
          fetchSupabaseThreads().then((r) => r.length && setThreads(r));
          break;
        case "forum_replies":
          fetchSupabaseReplies().then((r) => r.length && setReplies(r));
          break;
        case "trading_clubs":
          fetchSupabaseClubs().then((r) => r.length && setClubs(r));
          break;
        case "club_messages":
          fetchSupabaseClubMessages().then((r) => r.length && setClubMessages(r));
          break;
        case "news":
          fetchSupabaseNews().then((r) => r.length && setNews(r));
          break;
        case "outlooks":
          fetchSupabaseOutlooks().then((r) => r.length && setOutlooks(r));
          break;
        case "service_enquiries":
          fetchSupabaseEnquiries().then((r) => {
            if (r !== null) setEnquiries(r);
          });
          break;
        case "discovery_survey_responses":
          fetchSupabaseDiscoveryResponses();
          break;
        case "coupons":
          fetchSupabaseCoupons().then((r) => {
            if (r !== null) {
              setCoupons(normalizeCoupons(r));
            }
          });
          break;
        case "giveaways":
          fetchSupabaseGiveaways().then((r) => {
            if (!r.length) return;
            try {
              const rawDel = localStorage.getItem("gamat.deleted_giveaways.v1");
              const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
              setGiveaways(r.filter((g) => !delSet.has(g.id)));
            } catch {
              setGiveaways(r);
            }
          });
          break;
        case "student_of_the_week":
          fetchSupabaseSOTW().then((res) => {
            if (res.active) {
              setStudentOfTheWeek(res.active);
              write(K.studentOfTheWeek, res.active);
            }
            if (res.all.length > 0) {
              setStudentOfTheWeekHistory(res.all);
              write(K.sotwHistory, res.all);
            }
          });
          break;
        case "reviews":
          fetchSupabaseReviews().then((r) => r.length && setReviews(r));
          break;
        case "team_profiles":
          fetchSupabaseTeamProfiles().then((res) => {
            if (!res) return;
            try {
              const rawDel = localStorage.getItem("gamat.deleted_team_profiles.v1");
              const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
              res.deletedIds.forEach((id) => delSet.add(id));
              localStorage.setItem("gamat.deleted_team_profiles.v1", JSON.stringify(Array.from(delSet)));
              setTeamProfiles((prev) => {
                const map = new Map<string, TeamProfile>();
                prev.forEach((p) => {
                  if (!delSet.has(p.id)) map.set(p.id, p);
                });
                res.items.forEach((item: TeamProfile) => {
                  if (!delSet.has(item.id)) map.set(item.id, item);
                });
                return Array.from(map.values()).sort((a, b) => a.order - b.order);
              });
            } catch {}
          });
          break;
        case "affiliate_settings":
          fetchSupabaseAffiliateSettings().then((s) => {
            if (s) setAffiliateSettings(s);
          });
          break;
        case "store_products":
          fetchSupabaseStoreProducts().then((supaProds) => {
            if (Array.isArray(supaProds)) {
              try {
                const rawDel = localStorage.getItem("gamat.deleted_store_products.v1");
                const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
                const filtered = supaProds.filter((p) => !delSet.has(p.id));
                setStoreProducts(filtered);
                saveStoredProducts(filtered);
              } catch {
                setStoreProducts(supaProds);
                saveStoredProducts(supaProds);
              }
            }
          });
          break;
      }
    };

    const scheduleRealtimeTableRefresh = (table: string) => {
      const privateTables = new Set([
        "accounts",
        "enrollments",
        "payments",
        "registrations",
        "service_enquiries",
        "discovery_survey_responses",
      ]);
      const isSignedIn = Boolean(read<string | null>(K.session, null));
      if (privateTables.has(table) && !isSignedIn) return;

      if (tableTimers[table]) clearTimeout(tableTimers[table]);
      const elapsed = Date.now() - (lastTableSyncAt[table] || 0);
      const delay = Math.max(1500, REALTIME_TABLE_COOLDOWN_MS - elapsed);
      tableTimers[table] = setTimeout(() => {
        delete tableTimers[table];
        lastTableSyncAt[table] = Date.now();
        refreshTable(table);
      }, delay);
    };

    const isJobsSite = () =>
      typeof window !== "undefined" &&
      (window.location.hostname.startsWith("jobs.") ||
        window.location.pathname.startsWith("/jobs") ||
        window.location.hash.startsWith("#/jobs"));

    const needsCommunityTables = () => {
      if (typeof window === "undefined") return false;
      const loc = `${window.location.pathname}${window.location.hash}`.toLowerCase();
      return (
        loc.includes("/forum") ||
        loc.includes("/fun/clubs") ||
        loc.includes("/dashboard") ||
        loc.includes("/admin")
      );
    };

    const refreshAllFromSupabase = (force = false) => {
      const now = Date.now();
      if (!force && now - lastFullSyncAt < FULL_SYNC_COOLDOWN_MS) return;
      lastFullSyncAt = now;

      const isSignedIn = Boolean(read<string | null>(K.session, null));
      if (isJobsSite()) {
        if (isSignedIn) {
          ["accounts", "enrollments"].forEach((t) => {
            lastTableSyncAt[t] = now;
            refreshTable(t);
          });
        }
        return;
      }

      const includeCommunity = isSignedIn || needsCommunityTables();
      [
        "events",
        ...(includeCommunity
          ? ["forum_threads", "forum_replies", "trading_clubs", "club_messages"]
          : []),
        "news",
        "outlooks",
        "coupons",
        "giveaways",
        "student_of_the_week",
        "reviews",
        "team_profiles",
        "affiliate_settings",
        "store_products",
        ...(isSignedIn
          ? ["accounts", "enrollments", "payments", "registrations", "service_enquiries", "discovery_survey_responses"]
          : []),
      ].forEach((t) => {
        lastTableSyncAt[t] = now;
        refreshTable(t);
      });
    };

    refreshOnLoginRef.current = () => refreshAllFromSupabase(true);

    // 1. Fetch initial records (skip if synced within the last 10 minutes in localStorage)
    let skipInitialSync = false;
    try {
      const prevSync = Number(localStorage.getItem("gamat.last_full_sync_at") || 0);
      if (Number.isFinite(prevSync) && Date.now() - prevSync < 600_000) {
        skipInitialSync = true;
        lastFullSyncAt = prevSync;
      }
    } catch {}
    if (!skipInitialSync) {
      refreshAllFromSupabase(true);
      try {
        localStorage.setItem("gamat.last_full_sync_at", String(Date.now()));
      } catch {}
    }

    // 2. Auto-seed Supabase database once per browser if not already verified
    try {
      if (!isJobsSite() && !localStorage.getItem("gamat.supa_seeded.v1")) {
        seedSupabaseDatabaseIfEmpty({
          courses: managedCourses,
          accounts,
          news,
          events,
          reviews,
          sotw: studentOfTheWeek,
          giveaways,
        }).then(() => {
          try { localStorage.setItem("gamat.supa_seeded.v1", "1"); } catch {}
        });
      }
    } catch {}

    // 3. Subscribe to live Realtime database updates only when signed in on main site
    const isSignedInNow = Boolean(read<string | null>(K.session, null));
    const unsubscribe =
      isSignedInNow && !isJobsSite()
        ? subscribeToSupabaseRealtime((table, eventType, payload) => {
            if (table === "accounts" && eventType === "DELETE" && payload?.old?.id) {
              const deletedId = payload.old.id;
              const deletedEmail = String(payload.old.email || "").trim().toLowerCase();
              if (deletedEmail !== "tamunotonye.taylor@gmail.com") {
                recordDeletedAccount(deletedId);
                setAccounts((prev) => {
                  const next = prev.filter((a) => a.id !== deletedId);
                  write(K.accounts, next);
                  return next;
                });
                setAllEnrollments((prev) => prev.filter((e) => e.userId !== deletedId));
              }
            }
            scheduleRealtimeTableRefresh(table);
          })
        : () => {};

    // 4. Refresh only when tab becomes visible after >= 30 minutes away
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshAllFromSupabase(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      Object.values(tableTimers).forEach((t) => clearTimeout(t));
    };
  }, [reconcileAccountsWithSupabase]);

  const prevSessionIdRef = useRef<string | null>(sessionId);
  useEffect(() => {
    const prev = prevSessionIdRef.current;
    prevSessionIdRef.current = sessionId;
    if (sessionId && sessionId !== prev) {
      refreshOnLoginRef.current?.();
      try {
        sessionStorage.setItem("gamat.last_full_sync_at", String(Date.now()));
      } catch {}
    }
  }, [sessionId]);

  const account = useMemo(() => accounts.find((a) => a.id === sessionId) ?? null, [accounts, sessionId]);
  const user: User | null = useMemo(() => {
    if (!account) return null;
    const { password: _p, ...rest } = account;
    return rest;
  }, [account]);

  const userClub = useMemo(
    () => (user ? clubs.find((c) => c.members.some((m) => m.userId === user.id)) : undefined),
    [clubs, user]
  );

  /* ------------------------------ Auth ------------------------------ */

  const signup: Ctx["signup"] = useCallback(async (d) => {
    const email = d.email.trim().toLowerCase();
    if (!d.firstName.trim() || !d.lastName.trim()) return { ok: false, error: "Please enter your full name." };
    const deleted = getDeletedAccountIds();
    const activeExisting = accounts.find(
      (a) =>
        a.email.toLowerCase() === email &&
        !deleted.has(a.id.toLowerCase()) &&
        !deleted.has(email)
    );
    if (activeExisting && activeExisting.status !== "pending_verification") {
      return { ok: false, error: "An account with this email already exists." };
    }
    if (d.password.length < 6) return { ok: false, error: "Password must be at least 6 characters." };

    // If an unverified account already exists for this email, resend verification email cleanly
    if (activeExisting && activeExisting.status === "pending_verification") {
      const verifyRes = await sendVerificationEmail({
        to: email,
        name: `${activeExisting.firstName} ${activeExisting.lastName}`.trim() || activeExisting.firstName,
      });
      if (!verifyRes.ok) {
        return { ok: false, error: verifyRes.error || "Could not send verification email." };
      }
      return { ok: true, needsVerification: true, email };
    }

    // Unmark any previous deletion tombstones for this email before registering
    unmarkDeletedAccount("", email);

    // Persist credentials in local credentials vault
    storeCredential(email, d.password);

    const newAccData = {
      firstName: capitalizeWord(d.firstName.trim()),
      lastName: capitalizeWord(d.lastName.trim()),
      email,
      password: d.password,
      phone: d.phone ? d.phone.trim() : undefined,
      country: d.country?.trim() || "Nigeria",
      avatar: d.avatar || undefined,
      role: "student" as const,
      status: "pending_verification" as const,
    };

    // 1. Primary: Register in Supabase Auth & Database
    authActionInProgressRef.current = true;
    let res: { ok: boolean; account?: Account; error?: string };
    try {
      res = await signUpSupabaseUser(email, d.password, newAccData);
    } catch (err: any) {
      res = { ok: false, error: err?.message || "Unable to register account." };
    } finally {
      void signOutSupabaseUser().catch(() => {});
      setTimeout(() => {
        authActionInProgressRef.current = false;
      }, 400);
    }

    if (!res.ok) {
      const errLower = (res.error || "").toLowerCase();
      if (errLower.includes("already registered") || errLower.includes("already exists")) {
        return { ok: false, error: "An account with this email already exists." };
      }
      console.warn("Supabase signup notice:", res.error);
    }

    const acc: Account = res.account
      ? { ...res.account, password: d.password, status: "pending_verification" }
      : {
          ...newAccData,
          id: uid("u"),
          joined: new Date().toISOString(),
        };

    unmarkDeletedAccount(acc.id, email);
    recentlyCreatedRef.current.set(acc.id, { account: acc, ts: Date.now() });

    if (!res.account) {
      try {
        await saveSupabaseAccount(acc);
      } catch {}
    }

    setAccounts((p) => {
      const filtered = p.filter(
        (a) => a.id !== acc.id && a.email.toLowerCase() !== email
      );
      const next = [...filtered, acc];
      write(K.accounts, next);
      return next;
    });

    // Attribute referral signup if referral code exists
    try {
      const activeRef = getActiveReferralCode();
      if (activeRef) {
        const cleanRef = activeRef.trim().toUpperCase();
        const matchedProfile = affiliateProfiles.find(
          (a) => a.referralCode.trim().toUpperCase() === cleanRef
        );
        setAffiliateProfiles((prev) =>
          prev.map((a) =>
            a.referralCode.trim().toUpperCase() === cleanRef
              ? { ...a, totalSignups: (a.totalSignups || 0) + 1 }
              : a
          )
        );
        if (matchedProfile) {
          const referrer = accounts.find((a) => a.id === matchedProfile.userId);
          if (referrer?.email) {
            void sendAffiliateEmail({
              to: referrer.email,
              affiliateName: referrer.firstName || referrer.lastName || referrer.email,
              eventKind: "signup",
              referralCode: matchedProfile.referralCode,
              referredName: `${acc.firstName} ${acc.lastName}`.trim(),
            });
          }
        }
      }
    } catch {}

    const verifyRes = await sendVerificationEmail({
      to: email,
      name: `${acc.firstName} ${acc.lastName}`.trim() || acc.firstName,
    });
    if (!verifyRes.ok) {
      return { ok: false, error: verifyRes.error || "Account created, but failed to send verification email." };
    }

    return { ok: true, needsVerification: true, email };
  }, [accounts, affiliateProfiles]);

  const markEmailVerified: Ctx["markEmailVerified"] = useCallback((rawEmail: string) => {
    const cleanEmail = rawEmail.trim().toLowerCase();
    if (!cleanEmail) return;
    let verifiedAcc: Account | undefined;
    setAccounts((prev) => {
      const next = prev.map((a) => {
        if (a.email.toLowerCase() === cleanEmail) {
          verifiedAcc = { ...a, status: "active" };
          return verifiedAcc;
        }
        return a;
      });
      write(K.accounts, next);
      return next;
    });
    if (verifiedAcc) {
      void saveSupabaseAccount(verifiedAcc);
      triggerDiscoveryForNewRegistration(verifiedAcc.id, cleanEmail);
      void sendWelcomeEmail({
        to: cleanEmail,
        name: `${verifiedAcc.firstName} ${verifiedAcc.lastName}`.trim() || verifiedAcc.firstName,
      });
    }
  }, []);

  const login: Ctx["login"] = useCallback(async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    const deleted = getDeletedAccountIds();

    // 0. Check if this account was explicitly deleted
    if (deleted.has(cleanEmail)) {
      setSessionId(null);
      write(K.session, null);
      signOutSupabaseUser().catch(() => {});
      return {
        ok: false,
        error: "This account has been deleted. Please sign up to create a new account.",
      };
    }

    // 1. Identify local or cached account & saved credential
    let found = accounts.find((a) => a.email.toLowerCase() === cleanEmail);
    if (!found) {
      const localAccs = read<Account[]>(K.accounts, []);
      found = localAccs.find((a) => a.email.toLowerCase() === cleanEmail);
    }
    const savedPassword = getStoredCredential(cleanEmail) || found?.password;

    // 3. Primary: Authenticate via Supabase Auth (Cross-device authoritative authentication)
    authActionInProgressRef.current = true;
    try {
      const res = await signInSupabaseUser(cleanEmail, password);
      if (res.ok && res.account) {
        if (deleted.has(cleanEmail)) {
          setSessionId(null);
          write(K.session, null);
          signOutSupabaseUser().catch(() => {});
          return {
            ok: false,
            error: "This account has been deleted. Please sign up to create a new account.",
          };
        }
        if (res.account.status === "pending_verification") {
          setSessionId(null);
          write(K.session, null);
          signOutSupabaseUser().catch(() => {});
          return {
            ok: false,
            error: "Please verify your email address before logging in. Check your inbox (and spam folder) for your verification link.",
            needsVerification: true,
            email: cleanEmail,
          };
        }
        let authedAcc = { ...res.account, password };
        try {
          const rawOv = localStorage.getItem("gamat.avatar_override.v1");
          if (rawOv) {
            const ovMap = JSON.parse(rawOv);
            const ov = ovMap?.[cleanEmail];
            if (ov && ov.avatar !== undefined) {
              authedAcc = { ...authedAcc, avatar: ov.avatar };
              void saveSupabaseAccount(authedAcc).then((s) => {
                if (s.ok) {
                  try {
                    const r = localStorage.getItem("gamat.avatar_override.v1");
                    if (r) {
                      const m = JSON.parse(r);
                      delete m[cleanEmail];
                      localStorage.setItem("gamat.avatar_override.v1", JSON.stringify(m));
                    }
                  } catch {}
                }
              });
            }
          }
        } catch {}
        storeCredential(cleanEmail, password);
        unmarkDeletedAccount(authedAcc.id, cleanEmail);
        recentlyCreatedRef.current.set(authedAcc.id, { account: authedAcc, ts: Date.now() });
        setAccounts((p) => {
          const filtered = p.filter(
            (a) => a.id !== authedAcc.id && a.email.toLowerCase() !== cleanEmail
          );
          const next = [...filtered, authedAcc];
          write(K.accounts, next);
          return next;
        });
        setSessionId(authedAcc.id);
        write(K.session, authedAcc.id);
        const device = getDeviceSummary();
        recordSecurityActivity(authedAcc.id, {
          title: "New Sign-In Detected",
          body: `Signed in from ${device}.`,
          to: "/dashboard?tab=profile",
        });
        void sendSecurityAlertEmail({
          to: authedAcc.email,
          name: formatAccountName(authedAcc),
          eventTitle: "New Sign-In to Your Account",
          details: `A new sign-in was detected from ${device}.`,
        });
        return { ok: true };
      }

      // If Supabase Auth returned an explicit deleted error, stop immediately
      if (!res.ok && res.error?.toLowerCase().includes("deleted")) {
        setSessionId(null);
        write(K.session, null);
        signOutSupabaseUser().catch(() => {});
        return { ok: false, error: res.error };
      }

      // If Supabase Auth reports unconfirmed email, surface verification prompt + resend action
      if (!res.ok && res.error?.toLowerCase().includes("email not confirmed")) {
        return {
          ok: false,
          error: "Please verify your email address before logging in. Check your inbox (and spam folder) for your verification link.",
          needsVerification: true,
          email: cleanEmail,
        };
      }

      // If Supabase Auth failed (e.g. manually created account without auth entry, etc.)
      // Check if we have the account locally or in accounts state:
      if (found) {
        if (deleted.has(found.id.toLowerCase()) || deleted.has(cleanEmail)) {
          setSessionId(null);
          write(K.session, null);
          signOutSupabaseUser().catch(() => {});
          return {
            ok: false,
            error: "This account has been deleted. Please sign up to create a new account.",
          };
        }

        if (found.status === "suspended") {
          return { ok: false, error: "This account has been suspended. Contact support." };
        }
        if (found.status === "pending_verification") {
          return {
            ok: false,
            error: "Please verify your email address before logging in. Check your inbox (and spam folder) for your verification link.",
            needsVerification: true,
            email: cleanEmail,
          };
        }

        const isPasswordMatch =
          (savedPassword && savedPassword === password) ||
          (found.password && found.password === password) ||
          (savedPassword === undefined && found.password === "password123" && password === "password123");

        if (isPasswordMatch) {
          const authedFound = { ...found, password };
          storeCredential(cleanEmail, password);
          recentlyCreatedRef.current.set(authedFound.id, { account: authedFound, ts: Date.now() });
          setAccounts((prev) => {
            const next = prev.map((a) => (a.id === authedFound.id ? authedFound : a));
            write(K.accounts, next);
            return next;
          });
          setSessionId(authedFound.id);
          write(K.session, authedFound.id);

          // Attempt background sync to Supabase Auth if needed
          if (res.error?.toLowerCase().includes("invalid login credentials")) {
            signUpSupabaseUser(cleanEmail, password, authedFound).catch(() => {});
          }

          return { ok: true };
        } else {
          return { ok: false, error: "Incorrect password. Please check your password and try again." };
        }
      }

      // If not in local state, check Supabase public.accounts table
      const { data: supaRow } = await supabase
        .from("accounts")
        .select("*")
        .ilike("email", cleanEmail)
        .limit(1)
        .maybeSingle();

      if (supaRow) {
        if (deleted.has(cleanEmail)) {
          setSessionId(null);
          write(K.session, null);
          signOutSupabaseUser().catch(() => {});
          return {
            ok: false,
            error: "This account has been deleted. Please sign up to create a new account.",
          };
        }

        const supaAcc = rowToAccount(supaRow as SupabaseAccountRow);
        const expectedPassword = savedPassword || supaAcc.password;

        if (supaAcc.status === "suspended") {
          return { ok: false, error: "This account has been suspended. Contact support." };
        }
        if (supaAcc.status === "pending_verification") {
          return {
            ok: false,
            error: "Please verify your email address before logging in. Check your inbox (and spam folder) for your verification link.",
            needsVerification: true,
            email: cleanEmail,
          };
        }

        if (
          expectedPassword === password ||
          (expectedPassword === "password123" && password === "password123")
        ) {
          const authedSupa = { ...supaAcc, password };
          storeCredential(cleanEmail, password);
          unmarkDeletedAccount(authedSupa.id, cleanEmail);
          recentlyCreatedRef.current.set(authedSupa.id, { account: authedSupa, ts: Date.now() });
          setAccounts((prev) => {
            const filtered = prev.filter(
              (a) => a.id !== authedSupa.id && a.email.toLowerCase() !== cleanEmail
            );
            const next = [...filtered, authedSupa];
            write(K.accounts, next);
            return next;
          });
          setSessionId(authedSupa.id);
          write(K.session, authedSupa.id);
          signUpSupabaseUser(cleanEmail, password, authedSupa).catch(() => {});
          return { ok: true };
        } else {
          return { ok: false, error: "Incorrect password. Please check your password and try again." };
        }
      }

      // If no account exists anywhere
      return { ok: false, error: res.error || "No account found with that email. Please check your credentials or create an account." };
    } catch {
      // Supabase network unreachable, fall back to cached local storage
      if (found) {
        if (found.status === "suspended") {
          return { ok: false, error: "This account has been suspended. Contact support." };
        }
        if (savedPassword === password || found.password === password) {
          setSessionId(found.id);
          write(K.session, found.id);
          return { ok: true };
        }
        return { ok: false, error: "Incorrect password. Please try again." };
      }
      return { ok: false, error: "No account found with that email. Please create an account to get started." };
    } finally {
      authActionInProgressRef.current = false;
    }
  }, [accounts]);

  const logout = useCallback(() => {
    setSharedSignOutFlag(true);
    setSessionId(null);
    write(K.session, null);
    signOutSupabaseUser();
  }, []);

  const SAVED_ACCOUNTS_KEY = "gamat.saved_accounts.v1";
  const ACCOUNT_TOKENS_KEY = "gamat.account_tokens.v1";
  const LAST_ACTIVITY_KEY = "gamat.last_activity.v1";
  const INACTIVITY_TIMEOUT_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

  function saveAccountTokens(
    email: string,
    session: { access_token?: string; refresh_token?: string } | null
  ) {
    if (!email || !session?.access_token || !session?.refresh_token) return;
    try {
      const raw = localStorage.getItem(ACCOUNT_TOKENS_KEY);
      const map = raw ? JSON.parse(raw) : {};
      map[email.trim().toLowerCase()] = {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        savedAt: Date.now(),
      };
      localStorage.setItem(ACCOUNT_TOKENS_KEY, JSON.stringify(map));
    } catch {}
  }

  function getAccountTokens(email: string): { access_token: string; refresh_token: string } | null {
    try {
      const raw = localStorage.getItem(ACCOUNT_TOKENS_KEY);
      const map = raw ? JSON.parse(raw) : {};
      const entry = map?.[email.trim().toLowerCase()];
      if (entry?.access_token && entry?.refresh_token) return entry;
    } catch {}
    return null;
  }

  function removeAccountTokens(email: string) {
    try {
      const raw = localStorage.getItem(ACCOUNT_TOKENS_KEY);
      if (!raw) return;
      const map = JSON.parse(raw);
      delete map[email.trim().toLowerCase()];
      localStorage.setItem(ACCOUNT_TOKENS_KEY, JSON.stringify(map));
    } catch {}
  }

  const [savedAccounts, setSavedAccounts] = useState<
    { id: string; email: string; name: string; avatar?: string; role: string; lastUsedAt: number }[]
  >(() => read(SAVED_ACCOUNTS_KEY, []));

  useEffect(() => {
    if (!account) return;
    const summary = {
      id: account.id,
      email: account.email,
      name: formatAccountName(account),
      avatar: account.avatar,
      role: account.role,
      lastUsedAt: Date.now(),
    };
    setSavedAccounts((prev) => {
      const filtered = prev.filter(
        (item) => item.id !== account.id && item.email.toLowerCase() !== account.email.toLowerCase()
      );
      const next = [summary, ...filtered].slice(0, 6);
      write(SAVED_ACCOUNTS_KEY, next);
      return next;
    });
  }, [account?.id, account?.email, account?.firstName, account?.lastName, account?.nickname, account?.avatar, account?.role]);

  const switchAccount: Ctx["switchAccount"] = useCallback(
    async (accountId) => {
      const localAccs = read<Account[]>(K.accounts, []);
      const target =
        accounts.find((a) => a.id === accountId) ||
        localAccs.find((a) => a.id === accountId);
      if (!target) {
        return { ok: false, error: "Session expired for this account. Please sign in with your password." };
      }
      if (target.status === "suspended") {
        return { ok: false, error: "This account has been suspended." };
      }

      authActionInProgressRef.current = true;
      try {
        let switched = false;

        // 1. Try restoring saved Supabase session tokens (works for both Google OAuth and email/password)
        const tokens = getAccountTokens(target.email);
        if (tokens) {
          try {
            const { data, error } = await supabase.auth.setSession(tokens);
            if (!error && data?.session?.user) {
              saveAccountTokens(target.email, data.session);
              switched = true;
            }
          } catch {}
        }

        // 2. Fall back to stored password sign-in if session token expired or wasn't saved yet
        if (!switched) {
          const savedPass = getStoredCredential(target.email) || target.password;
          if (savedPass && savedPass !== "password123") {
            const res = await signInSupabaseUser(target.email, savedPass);
            if (res.ok) {
              const { data } = await supabase.auth.getSession();
              if (data?.session) saveAccountTokens(target.email, data.session);
              switched = true;
            }
          }
        }

        if (!switched) {
          return {
            ok: false,
            error: "Session expired for this account. Please sign in to switch.",
          };
        }

        setSharedSignOutFlag(false);
        setSessionId(target.id);
        write(K.session, target.id);
        try { localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now())); } catch {}
        return { ok: true };
      } finally {
        setTimeout(() => {
          authActionInProgressRef.current = false;
        }, 400);
      }
    },
    [accounts]
  );

  const removeSavedAccount: Ctx["removeSavedAccount"] = useCallback((accountId) => {
    setSavedAccounts((prev) => {
      const target = prev.find((a) => a.id === accountId);
      if (target?.email) removeAccountTokens(target.email);
      const next = prev.filter((a) => a.id !== accountId);
      write(SAVED_ACCOUNTS_KEY, next);
      return next;
    });
  }, []);

  // 5-day inactivity auto-logout
  useEffect(() => {
    if (!sessionId) return;

    const checkInactivity = () => {
      try {
        const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
        const last = raw ? parseInt(raw, 10) : 0;
        if (last && Date.now() - last > INACTIVITY_TIMEOUT_MS) {
          logout();
          return true;
        }
        if (!last) {
          localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
        }
      } catch {}
      return false;
    };

    if (checkInactivity()) return;

    let lastWrite = Date.now();
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastWrite >= 60_000) {
        lastWrite = now;
        try { localStorage.setItem(LAST_ACTIVITY_KEY, String(now)); } catch {}
      }
    };

    const events: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, recordActivity, { passive: true }));
    const onVis = () => {
      if (document.visibilityState === "visible") checkInactivity();
    };
    document.addEventListener("visibilitychange", onVis);
    const interval = setInterval(checkInactivity, 300_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, recordActivity));
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(interval);
    };
  }, [sessionId, logout]);

  const updateProfile: Ctx["updateProfile"] = useCallback((patch) => {
    if (!sessionId) return;
    const cleanPatch = { ...patch };
    if (cleanPatch.firstName) cleanPatch.firstName = capitalizeWord(cleanPatch.firstName.trim());
    if (cleanPatch.middleName) cleanPatch.middleName = capitalizeWord(cleanPatch.middleName.trim());
    if (cleanPatch.lastName) cleanPatch.lastName = capitalizeWord(cleanPatch.lastName.trim());

    setAccounts((p) => {
      const updatedAccounts = p.map((a) => (a.id === sessionId ? { ...a, ...cleanPatch } : a));
      write(K.accounts, updatedAccounts);
      const current = updatedAccounts.find((a) => a.id === sessionId);
      if (current) {
        const cleanEmail = current.email.trim().toLowerCase();
        if (cleanPatch.avatar !== undefined) {
          try {
            const raw = localStorage.getItem("gamat.avatar_override.v1");
            const map = raw ? JSON.parse(raw) : {};
            map[cleanEmail] = { avatar: cleanPatch.avatar, ts: Date.now() };
            localStorage.setItem("gamat.avatar_override.v1", JSON.stringify(map));
          } catch {}
        }
        recentlyUpdatedAccountsRef.current.set(current.id, {
          account: current,
          ts: Date.now(),
          persistLocal: false,
        });
        saveSupabaseAccount(current).then((res) => {
          if (res.ok) {
            if (cleanPatch.avatar !== undefined) {
              try {
                const raw = localStorage.getItem("gamat.avatar_override.v1");
                if (raw) {
                  const map = JSON.parse(raw);
                  if (map[cleanEmail]?.avatar === cleanPatch.avatar) {
                    delete map[cleanEmail];
                    localStorage.setItem("gamat.avatar_override.v1", JSON.stringify(map));
                  }
                }
              } catch {}
            }
          } else {
            console.warn("Supabase profile save failed (preserving local update):", res.error);
            recentlyUpdatedAccountsRef.current.set(current.id, {
              account: current,
              ts: Date.now(),
              persistLocal: true,
            });
          }
        });
        if (cleanPatch.avatar !== undefined || cleanPatch.firstName || cleanPatch.lastName || cleanPatch.nickname) {
          const newName = formatAccountName(current);
          const newAvatar = current.avatar;
          setThreads((prev) =>
            prev.map((t) => (t.authorId === sessionId ? { ...t, authorName: newName, authorAvatar: newAvatar } : t))
          );
          setReplies((prev) =>
            prev.map((r) => (r.authorId === sessionId ? { ...r, authorName: newName, authorAvatar: newAvatar } : r))
          );
          setClubMessages((prev) =>
            prev.map((cm) => (cm.userId === sessionId ? { ...cm, userName: newName, userAvatar: newAvatar } : cm))
          );
          setTeamProfiles((prev) =>
            prev.map((t) => (t.userId === sessionId ? { ...t, avatar: newAvatar, updatedAt: new Date().toISOString() } : t))
          );
          setTeamBios((prev) =>
            prev.map((b) => (b.userId === sessionId && b.status === "pending" ? { ...b, avatar: newAvatar } : b))
          );
        }
      }
      return updatedAccounts;
    });
  }, [sessionId]);

  /* --------------------------- Enrollments --------------------------- */

  const myEnrollments = useMemo(
    () => allEnrollments.filter((e) => e.userId === sessionId),
    [allEnrollments, sessionId]
  );

  const enroll: Ctx["enroll"] = useCallback((courseId) => {
    if (!sessionId) return;
    const newEnr: Enrollment = { id: uid("en"), userId: sessionId, courseId, enrolledAt: new Date().toISOString(), completedLessons: [] };
    setAllEnrollments((p) => {
      if (p.some((e) => e.userId === sessionId && e.courseId === courseId)) return p;
      return [...p, newEnr];
    });
    saveSupabaseEnrollment(newEnr);
  }, [sessionId]);

  const isEnrolled: Ctx["isEnrolled"] = useCallback(
    (courseId) => {
      if (!courseId) return false;
      if (user?.role === "admin") return true;
      const raw = courseId.trim();
      const lower = raw.toLowerCase();
      const alias = COURSE_ALIASES[lower] || lower;
      return myEnrollments.some((e) => {
        const eRaw = (e.courseId || "").trim();
        const eLower = eRaw.toLowerCase();
        const eAlias = COURSE_ALIASES[eLower] || eLower;
        return eRaw === raw || eLower === lower || eAlias === alias || eLower === alias || eAlias === lower;
      });
    },
    [myEnrollments, user]
  );
  const getEnrollment: Ctx["getEnrollment"] = useCallback(
    (courseId) => myEnrollments.find((e) => e.courseId === courseId), [myEnrollments]
  );

  const toggleLesson: Ctx["toggleLesson"] = useCallback((courseId, lessonId) => {
    const current = myEnrollments.find((e) => e.courseId === courseId);
    const completedNow = !!current && !current.completedLessons.includes(lessonId);
    setAllEnrollments((p) => p.map((e) => {
      if (e.userId !== sessionId || e.courseId !== courseId) return e;
      const has = e.completedLessons.includes(lessonId);
      const updated: Enrollment = { ...e, completedLessons: has ? e.completedLessons.filter((l) => l !== lessonId) : [...e.completedLessons, lessonId] };
      saveSupabaseEnrollment(updated);
      return updated;
    }));
    if (completedNow) {
      recordStreakActivity(sessionId, "learning");
    }
  }, [myEnrollments, sessionId]);

  const setLastLesson: Ctx["setLastLesson"] = useCallback((courseId, lessonId) => {
    setAllEnrollments((p) => p.map((e) => {
      if (e.userId === sessionId && e.courseId === courseId) {
        const updated: Enrollment = { ...e, lastLessonId: lessonId };
        saveSupabaseEnrollment(updated);
        return updated;
      }
      return e;
    }));
  }, [sessionId]);

  const progressOf: Ctx["progressOf"] = useCallback((courseId) => {
    const e = myEnrollments.find((x) => x.courseId === courseId);
    const c = getCourse(courseId);
    if (!e || !c) return 0;
    const t = totalLessons(c);
    return t ? Math.round((e.completedLessons.length / t) * 100) : 0;
  }, [myEnrollments]);

  const stats = useMemo(() => {
    let lessonsDone = 0, minutes = 0;
    const completedCourseIds = new Set<string>();

    myEnrollments.forEach((e) => {
      const c = getCourse(e.courseId);
      if (!c) return;
      lessonsDone += e.completedLessons.length;
      const isCertified = attempts.some((a) => a.userId === sessionId && a.courseId === e.courseId && a.passed);
      if (e.completedLessons.length >= totalLessons(c) || isCertified) {
        completedCourseIds.add(c.id);
      }
      minutes += e.completedLessons.length * 18;
    });

    attempts.forEach((a) => {
      if (a.userId === sessionId && a.passed) {
        const canonical = COURSE_ALIASES[a.courseId] || a.courseId;
        const c = getCourse(a.courseId) || getCourse(canonical);
        if (c) completedCourseIds.add(c.id);
        else completedCourseIds.add(canonical);
      }
    });

    return {
      enrolled: myEnrollments.length,
      completed: completedCourseIds.size,
      lessonsDone,
      hours: Math.round(minutes / 60),
    };
  }, [myEnrollments, attempts, sessionId]);

  /* ----------------------------- Pricing ----------------------------- */

  const priceOf: Ctx["priceOf"] = useCallback((courseId) => {
    const override = courseSettings[courseId]?.price;
    if (typeof override === "number") return override;
    const managed = managedCourses.find((m) => m.id === courseId);
    if (managed && typeof managed.price === "number") return managed.price;
    return getCourse(courseId)?.price ?? 0;
  }, [courseSettings, managedCourses]);

  /* ---------------------------- Payments ---------------------------- */

  const recordPayment: Ctx["recordPayment"] = useCallback((p) => {
    const payment: Payment = {
      ...p,
      id: uid("pay"),
      ref: `GMT${Date.now().toString().slice(-8)}`,
      status: "paid",
      createdAt: new Date().toISOString(),
    };
    setPayments((prev) => [payment, ...prev]);
    saveSupabasePayment(payment);

    if (p.coupon) {
      const cleanCode = p.coupon.trim().toUpperCase();
      setCoupons((prev) =>
        prev.map((c) => {
          if (c.code.trim().toUpperCase() === cleanCode) {
            const updated: Coupon = { ...c, usedCount: (c.usedCount || 0) + 1 };
            saveSupabaseCoupon(updated);
            return updated;
          }
          return c;
        })
      );
    }

    // Affiliate Commission Attribution
    try {
      const activeRef = getActiveReferralCode();
      if (activeRef) {
        const affiliate = affiliateProfiles.find(
          (a) => a.referralCode.trim().toUpperCase() === activeRef.trim().toUpperCase()
        );
        if (affiliate && affiliate.userId !== p.userId) {
          const rate = (affiliateSettings.defaultCommissionPercent || 15) / 100;
          const commissionAmt = Math.round(payment.amount * rate);
          if (commissionAmt > 0) {
            const comm: AffiliateCommission = {
              id: uid("comm"),
              affiliateUserId: affiliate.userId,
              affiliateCode: affiliate.referralCode,
              customerName: p.userName,
              customerEmail: p.userEmail,
              orderType: p.courseId.startsWith("store-") ? "store" : "course",
              orderTitle: p.courseTitle,
              orderAmount: payment.amount,
              commissionRate: rate,
              commissionAmount: commissionAmt,
              status: "approved",
              createdAt: new Date().toISOString(),
            };
            setAffiliateCommissions((prev) => [comm, ...prev]);
            setAffiliateProfiles((prev) =>
              prev.map((a) =>
                a.userId === affiliate.userId
                  ? {
                      ...a,
                      totalConversions: (a.totalConversions || 0) + 1,
                      totalEarned: (a.totalEarned || 0) + commissionAmt,
                      pendingBalance: (a.pendingBalance || 0) + commissionAmt,
                    }
                  : a
              )
            );
            const referrer = accounts.find((a) => a.id === affiliate.userId);
            if (referrer?.email) {
              void sendAffiliateEmail({
                to: referrer.email,
                affiliateName: referrer.firstName || referrer.lastName || referrer.email,
                eventKind: "commission",
                referralCode: affiliate.referralCode,
                referredName: p.userName,
                itemTitle: p.courseTitle,
                commissionAmount: commissionAmt,
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn("Affiliate commission attribution error:", e);
    }

    return payment;
  }, [affiliateProfiles, affiliateSettings]);

  const myPayments = useMemo(
    () => payments.filter((p) => p.userId === sessionId), [payments, sessionId]
  );

  /* ------------------------------ Events ------------------------------ */

  const isEventEnded = (e: EventItem) => {
    if (e.featured) return false;
    if (!e.endMonth || !e.endDay || !e.endYear) return false;
    const mStr = e.endMonth.trim();
    const dNum = parseInt(e.endDay.trim(), 10);
    const yNum = parseInt(e.endYear.trim(), 10);
    if (!mStr || isNaN(dNum) || isNaN(yNum)) return false;
    const parsed = new Date(`${mStr} ${dNum}, ${yNum} 23:59:59`);
    if (isNaN(parsed.getTime())) return false;
    return Date.now() > parsed.getTime();
  };

  const publicEvents = useMemo(
    () => events.filter((e) => e.status === "published" && !isEventEnded(e)),
    [events]
  );

  const pastEvents = useMemo(
    () => events.filter((e) => e.status === "published" && isEventEnded(e)),
    [events]
  );

  const seatsLeft: Ctx["seatsLeft"] = useCallback((eventId) => {
    const ev = events.find((e) => e.id === eventId);
    if (!ev) return 0;
    const taken = registrations.filter((r) => r.eventId === eventId && r.status === "confirmed").length;
    return Math.max(0, ev.capacity - taken);
  }, [events, registrations]);

  const canRegisterForEvent: Ctx["canRegisterForEvent"] = useCallback((d) => {
    const ev = events.find((e) => e.id === d.eventId);
    if (!ev) return { ok: false, error: "That event could not be found." };
    const email = d.email.trim().toLowerCase();
    const dup = registrations.some(
      (r) => r.eventId === d.eventId && r.status === "confirmed" && r.email.toLowerCase() === email
    );
    if (dup) return { ok: false, error: "This email is already registered for that event." };
    const taken = registrations.filter((r) => r.eventId === d.eventId && r.status === "confirmed").length;
    if (taken >= ev.capacity) return { ok: false, error: "Sorry — this event is fully booked." };
    return { ok: true };
  }, [events, registrations]);

  const registerForEvent: Ctx["registerForEvent"] = useCallback((d) => {
    const check = canRegisterForEvent({ eventId: d.eventId, email: d.email });
    if (!check.ok) return check;
    const ev = events.find((e) => e.id === d.eventId)!;
    const email = d.email.trim().toLowerCase();

    const reg: Registration = {
      id: uid("reg"),
      eventId: ev.id,
      eventTitle: ev.title,
      eventDate: `${ev.month} ${ev.day}, ${ev.year}`,
      userId: sessionId ?? undefined,
      name: d.name.trim(),
      email,
      phone: d.phone.trim(),
      ticket: ticketCode(),
      status: "confirmed",
      createdAt: new Date().toISOString(),
      ...(d.paymentRef ? { paymentRef: d.paymentRef } : {}),
      ...(typeof d.amountPaid === "number" ? { amountPaid: d.amountPaid } : {}),
    };
    setRegistrations((p) => [reg, ...p]);
    saveSupabaseRegistration(reg);
    return { ok: true, registration: reg };
  }, [canRegisterForEvent, events, sessionId]);

  const saveRegistrationSurvey: Ctx["saveRegistrationSurvey"] = useCallback((id, survey) => {
    const payload = { ...survey, submittedAt: survey.submittedAt || new Date().toISOString() };
    setRegistrations((p) =>
      p.map((r) => {
        if (r.id === id) {
          const updated: Registration = { ...r, survey: payload };
          saveSupabaseRegistration(updated);
          return updated;
        }
        return r;
      })
    );
  }, []);

  const saveRegistrationFeedback: Ctx["saveRegistrationFeedback"] = useCallback((id, feedback) => {
    const payload = { ...feedback, submittedAt: feedback.submittedAt || new Date().toISOString() };
    setRegistrations((p) =>
      p.map((r) => {
        if (r.id === id) {
          const updated: Registration = { ...r, feedback: payload };
          saveSupabaseRegistration(updated);
          return updated;
        }
        return r;
      })
    );
  }, []);

  const confirmEventSeat: Ctx["confirmEventSeat"] = useCallback((regId) => {
    setRegistrations((p) =>
      p.map((r) => {
        if (r.id === regId) {
          const updated: Registration = { ...r, seatConfirmed: true, seatConfirmedAt: Date.now() };
          saveSupabaseRegistration(updated);
          return updated;
        }
        return r;
      })
    );
  }, []);

  const checkInWithCode: Ctx["checkInWithCode"] = useCallback(
    (eventId, ticketOrEmail, code) => {
      const ev = events.find((e) => e.id === eventId);
      if (!ev) return { ok: false, error: "Event not found." };
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return { ok: false, error: "Please enter a check-in code." };

      const sessions = ev.sessions || [];
      const matchedSession = sessions.find((s) => s.code.trim().toUpperCase() === cleanCode);
      const expectedSingle = (ev.checkInCode || "").trim().toUpperCase();

      if (!matchedSession && (!expectedSingle || cleanCode !== expectedSingle)) {
        if (sessions.length === 0 && !expectedSingle) {
          return { ok: false, error: "Live check-in code is not enabled for this event yet." };
        }
        return { ok: false, error: "Invalid check-in code. Please check the code shared at the class." };
      }

      const query = ticketOrEmail.trim().toLowerCase();
      const target = registrations.find(
        (r) =>
          r.eventId === eventId &&
          r.status === "confirmed" &&
          (r.ticket.toLowerCase() === query || r.email.toLowerCase() === query)
      );
      if (!target) {
        return { ok: false, error: "No confirmed registration found for that ticket or email." };
      }

      if (matchedSession && (target.attendedSessions || []).some((a) => a.sessionId === matchedSession.id)) {
        return { ok: false, error: `Already checked in for ${matchedSession.label}.` };
      }

      setRegistrations((p) =>
        p.map((r) => {
          if (r.id === target.id) {
            const nextAttended = matchedSession
              ? [
                  ...(r.attendedSessions || []),
                  {
                    sessionId: matchedSession.id,
                    label: matchedSession.label,
                    checkedInAt: Date.now(),
                    method: "code" as const,
                  },
                ]
              : r.attendedSessions;
            const allSessionsDone =
              sessions.length === 0 ||
              sessions.every((ses) => (nextAttended || []).some((a) => a.sessionId === ses.id));
            const updated: Registration = {
              ...r,
              checkedIn: allSessionsDone,
              checkedInAt: allSessionsDone ? Date.now() : r.checkedInAt,
              checkInMethod: "code",
              seatConfirmed: true,
              seatConfirmedAt: r.seatConfirmedAt || Date.now(),
              ...(nextAttended ? { attendedSessions: nextAttended } : {}),
            };
            saveSupabaseRegistration(updated);
            return updated;
          }
          return r;
        })
      );
      return { ok: true, sessionLabel: matchedSession?.label };
    },
    [events, registrations]
  );

  const findRegistration: Ctx["findRegistration"] = useCallback(
    (query) => {
      const q = query.trim().toLowerCase();
      if (!q) return undefined;
      return registrations.find(
        (r) => r.status === "confirmed" && (r.ticket.toLowerCase() === q || r.email.toLowerCase() === q)
      );
    },
    [registrations]
  );

  const myRegistrations = useMemo(
    () => registrations.filter((r) => (sessionId && r.userId === sessionId) || (user && r.email === user.email)),
    [registrations, sessionId, user]
  );

  const cancelRegistration: Ctx["cancelRegistration"] = useCallback((id) => {
    setRegistrations((p) => p.map((r) => {
      if (r.id === id) {
        const updated: Registration = { ...r, status: "cancelled" };
        saveSupabaseRegistration(updated);
        if (r.email) {
          void sendEventCancelledEmail({
            to: r.email,
            name: r.name,
            eventTitle: r.eventTitle,
            eventDate: r.eventDate,
            ticket: r.ticket,
          });
        }
        return updated;
      }
      return r;
    }));
  }, []);

  /* -------------------------- Permissions -------------------------- */

  const permissions = useMemo<Permission[]>(() => {
    if (!user) return [];
    if (user.role === "admin") return ALL_PERMISSIONS;
    if (user.role === "staff") {
      const base = LEVEL_PERMISSIONS[user.staffLevel ?? "author"] ?? [];
      return Array.from(new Set([...base, ...(user.extraPermissions ?? [])]));
    }
    return [];
  }, [user]);

  const can = useCallback((p: Permission) => permissions.includes(p), [permissions]);

  /* ---------------------------- Quizzes ---------------------------- */

  const getCourseQuiz: Ctx["getCourseQuiz"] = useCallback(
    (courseId) => {
      if (!courseId) return undefined;
      const raw = courseId.trim();
      const lower = raw.toLowerCase();
      const alias = COURSE_ALIASES[lower] || lower;
      const foundCustom = customQuizzes.find(
        (q) => q.courseId === raw || q.courseId.toLowerCase() === lower || q.courseId.toLowerCase() === alias
      );
      return foundCustom ?? getQuiz(courseId);
    },
    [customQuizzes]
  );

  const saveCourseQuiz: Ctx["saveCourseQuiz"] = useCallback((quiz) => {
    saveCustomQuiz(quiz);
    setCustomQuizzes((prev) => {
      const idx = prev.findIndex((q) => q.courseId === quiz.courseId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = quiz;
        return next;
      }
      return [quiz, ...prev];
    });
    return { ok: true };
  }, []);

  const deleteCourseQuiz: Ctx["deleteCourseQuiz"] = useCallback((courseId) => {
    deleteCustomQuiz(courseId);
    setCustomQuizzes((prev) => prev.filter((q) => q.courseId !== courseId));
  }, []);

  const submitAttempt: Ctx["submitAttempt"] = useCallback((courseId, answers, sessionQuestions) => {
    const quiz = getCourseQuiz(courseId);
    const questionsToGrade = sessionQuestions && sessionQuestions.length ? sessionQuestions : (quiz?.questions ?? []);
    const total = questionsToGrade.length;
    const correct = questionsToGrade.reduce((n, q) => n + (answers[q.id] === q.answer ? 1 : 0), 0);
    const score = total ? Math.round((correct / total) * 100) : 0;
    const attempt: QuizAttempt = {
      id: uid("qa"),
      userId: sessionId ?? "anon",
      courseId, score, correct, total,
      passed: score >= (quiz?.passMark ?? 70),
      answers,
      createdAt: new Date().toISOString(),
    };
    setAttempts((p) => [attempt, ...p]);

    // When student passes exam:
    // If they already paid for/enrolled in the course, mark lessons completed to unlock cert immediately for free!
    // If they have NOT paid/enrolled for the course (e.g. physical students or direct examinees),
    // we save their passing attempt, but certificate requires ₦10,000 fee payment to unlock.
    if (attempt.passed && sessionId && sessionId !== "anon") {
      const canonical = COURSE_ALIASES[courseId] || courseId;
      const hasCoursePayment = myPayments.some((p) => {
        if (p.status !== "paid") return false;
        if (p.courseId.startsWith("cert-")) return false;
        const pCanonical = COURSE_ALIASES[p.courseId] || p.courseId;
        return p.courseId === courseId || pCanonical === canonical || p.courseId === `mentorship-${canonical}`;
      });
      const c = getCourse(courseId) || (managedCourses.find((m) => m.id === courseId) ? asCourse(managedCourses.find((m) => m.id === courseId)!) : undefined);
      const isFreeCourse = c ? c.price === 0 : false;

      // Only auto-complete course lessons if student genuinely paid for or enrolled in a free course
      if (hasCoursePayment || isFreeCourse) {
        const course = c;
        const targetCourseId = course ? course.id : canonical;
        const allLessonIds = course ? (course.modules ?? []).flatMap((m) => (m.lessons ?? []).map((l) => l.id)) : [];
        setAllEnrollments((prev) => {
          const existing = prev.find(
            (e) => e.userId === sessionId && (e.courseId === targetCourseId || e.courseId === courseId)
          );
          if (existing) {
            const mergedLessons = Array.from(new Set([...existing.completedLessons, ...allLessonIds]));
            const updated: Enrollment = { ...existing, completedLessons: mergedLessons };
            saveSupabaseEnrollment(updated);
            return prev.map((e) => (e.id === existing.id ? updated : e));
          }
          const newEnrollment: Enrollment = {
            id: uid("enr"),
            userId: sessionId,
            courseId: targetCourseId,
            enrolledAt: new Date().toISOString(),
            completedLessons: allLessonIds,
          };
          saveSupabaseEnrollment(newEnrollment);
          return [...prev, newEnrollment];
        });
      }
    }

    return attempt;
  }, [sessionId, getCourseQuiz, myPayments, managedCourses]);

  const myAttempts = useMemo(
    () => attempts.filter((a) => a.userId === sessionId), [attempts, sessionId]
  );

  const bestAttempt: Ctx["bestAttempt"] = useCallback((courseId) => {
    const mine = myAttempts.filter((a) => a.courseId === courseId);
    if (!mine.length) return undefined;
    return mine.reduce((best, a) => (a.score > best.score ? a : best), mine[0]);
  }, [myAttempts]);

  const hasPassedQuiz: Ctx["hasPassedQuiz"] = useCallback(
    (courseId) => {
      const canonical = COURSE_ALIASES[courseId] || courseId;
      return myAttempts.some((a) => {
        if (!a.passed) return false;
        const aCanonical = COURSE_ALIASES[a.courseId] || a.courseId;
        return a.courseId === courseId || aCanonical === canonical || aCanonical === courseId || a.courseId === canonical;
      });
    },
    [myAttempts]
  );

  /* ------------------- Certificates & Certification Fees ------------------- */

  const isCourseEnrolledOrPaid: Ctx["isCourseEnrolledOrPaid"] = useCallback((courseId) => {
    if (!sessionId) return false;

    const canonical = COURSE_ALIASES[courseId] || courseId;

    // 1. Check if user has a paid course payment (excluding standalone cert fees)
    const hasCoursePayment = myPayments.some((p) => {
      if (p.status !== "paid") return false;
      if (p.courseId.startsWith("cert-")) return false;
      const pCanonical = COURSE_ALIASES[p.courseId] || p.courseId;
      return (
        p.courseId === courseId ||
        pCanonical === canonical ||
        p.courseId === `mentorship-${canonical}` ||
        pCanonical === `mentorship-${canonical}`
      );
    });
    if (hasCoursePayment) return true;

    // 2. Free course genuine enrollment
    const c = getCourse(courseId) || (managedCourses.find((m) => m.id === courseId) ? asCourse(managedCourses.find((m) => m.id === courseId)!) : undefined);
    if (c && c.price === 0) {
      const enr = myEnrollments.find((e) => {
        const eCanonical = COURSE_ALIASES[e.courseId] || e.courseId;
        return (e.courseId === courseId || eCanonical === canonical) && !e.id.startsWith("enr_cert_");
      });
      if (enr) return true;
    }

    return false;
  }, [sessionId, myPayments, managedCourses, myEnrollments]);

  const isCertificateUnlocked: Ctx["isCertificateUnlocked"] = useCallback((courseId) => {
    if (!sessionId) return false;

    const canonical = COURSE_ALIASES[courseId] || courseId;

    // Must have passed the assessment exam
    const passed = hasPassedQuiz(courseId);
    if (!passed) return false;

    // Condition A: Student paid for the course or mentorship online -> 100% FREE certificate!
    if (isCourseEnrolledOrPaid(courseId)) return true;

    // Condition B: Direct examinee paid the ₦10,000 certification fee
    const paidCertFee = myPayments.some((p) => {
      if (p.status !== "paid") return false;
      return p.courseId === `cert-${courseId}` || p.courseId === `cert-${canonical}`;
    });
    if (paidCertFee) return true;

    return false;
  }, [sessionId, hasPassedQuiz, isCourseEnrolledOrPaid, myPayments]);

  const isCertificatePendingPayment: Ctx["isCertificatePendingPayment"] = useCallback((courseId) => {
    if (!sessionId) return false;
    if (!hasPassedQuiz(courseId)) return false;
    if (isCertificateUnlocked(courseId)) return false;
    return true;
  }, [sessionId, hasPassedQuiz, isCertificateUnlocked]);

  const payCertificateFee: Ctx["payCertificateFee"] = useCallback(async (courseId, method = "card", txRef) => {
    if (!sessionId || !user) return { ok: false, error: "Must be signed in" };

    const c = getCourse(courseId) || (managedCourses.find((m) => m.id === courseId) ? asCourse(managedCourses.find((m) => m.id === courseId)!) : undefined);
    const canonical = c ? c.id : (COURSE_ALIASES[courseId] || courseId);
    const title = c ? c.title : courseId;
    const ref = txRef || generateTxRef("CERT");

    // 1. Record payment for ₦10,000 certification fee
    const payment: Payment = {
      id: uid("pay"),
      ref,
      userId: user.id,
      userName: formatAccountName(user),
      userEmail: user.email,
      courseId: `cert-${canonical}`,
      courseTitle: `Official Certificate: ${title}`,
      subtotal: CERTIFICATE_FEE,
      vat: 0,
      discount: 0,
      amount: CERTIFICATE_FEE,
      method: method as any,
      status: "paid",
      createdAt: new Date().toISOString(),
    };
    setPayments((prev) => [payment, ...prev]);
    saveSupabasePayment(payment);

    // 2. Ensure enrollment record exists so certificate is fully recognized in Supabase
    const allLessonIds = c ? (c.modules ?? []).flatMap((m) => (m.lessons ?? []).map((l) => l.id)) : [];
    setAllEnrollments((prev) => {
      const existing = prev.find(
        (e) => e.userId === user.id && (e.courseId === canonical || e.courseId === courseId)
      );
      if (existing) {
        const merged = Array.from(new Set([...existing.completedLessons, ...allLessonIds]));
        const updated: Enrollment = { ...existing, completedLessons: merged };
        saveSupabaseEnrollment(updated);
        return prev.map((e) => (e.id === existing.id ? updated : e));
      }
      const newEnrollment: Enrollment = {
        id: uid("enr_cert"),
        userId: user.id,
        courseId: canonical,
        enrolledAt: new Date().toISOString(),
        completedLessons: allLessonIds,
      };
      saveSupabaseEnrollment(newEnrollment);
      return [...prev, newEnrollment];
    });

    return { ok: true };
  }, [sessionId, user, managedCourses]);

  /* --------------------------- Staff posts --------------------------- */

  const savePost: Ctx["savePost"] = useCallback((p) => {
    if (!user) return { ok: false, error: "You must be signed in." };
    if (!p.title.trim()) return { ok: false, error: "Please add a title." };
    if (p.body.trim().length < 40) return { ok: false, error: "Article body is too short." };

    const canPublish = user.role === "admin" ||
      (user.role === "staff" && (LEVEL_PERMISSIONS[user.staffLevel ?? "author"].includes("posts:publish")
        || (user.extraPermissions ?? []).includes("posts:publish")));

    // Authors cannot self-publish — their work goes to "pending".
    const status: StaffPost["status"] =
      p.status === "published" && !canPublish ? "pending" : p.status;

    const now = new Date().toISOString();
    const slug = p.slug?.trim() ||
      p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

    setPosts((prev) => {
      if (p.id && prev.some((x) => x.id === p.id)) {
        return prev.map((x) => x.id === p.id
          ? { ...x, ...p, slug, status, updatedAt: now } as StaffPost
          : x);
      }
      const created: StaffPost = {
        ...p,
        id: p.id || uid("post"),
        slug, status,
        authorId: user.id,
        authorName: formatAccountName(user),
        createdAt: now, updatedAt: now,
      };
      return [created, ...prev];
    });
    return { ok: true };
  }, [user]);

  const deletePost: Ctx["deletePost"] = useCallback((id) => {
    setPosts((p) => p.filter((x) => x.id !== id));
  }, []);

  const setPostStatus: Ctx["setPostStatus"] = useCallback((id, status) => {
    setPosts((p) => p.map((x) => (x.id === id ? { ...x, status, updatedAt: new Date().toISOString() } : x)));
  }, []);

  const myPosts = useMemo(() => posts.filter((p) => p.authorId === sessionId), [posts, sessionId]);
  const publishedPosts = useMemo(() => posts.filter((p) => p.status === "published"), [posts]);

  /* ------------------------- News & Outlooks ------------------------- */

  const saveNews: Ctx["saveNews"] = useCallback((n) => {
    if (!n.title.trim()) return { ok: false, error: "Title is required." };
    if (!n.summary.trim()) return { ok: false, error: "Summary is required." };
    const now = new Date().toISOString();
    let targetNews: NewsItem;
    setNews((prev) => {
      if (n.id && prev.some((x) => x.id === n.id)) {
        return prev.map((x) => {
          if (x.id === n.id) {
            targetNews = {
              ...x,
              ...n,
              title: n.title.trim(),
              summary: n.summary.trim(),
              body: n.body.trim(),
              publishedAt: n.status === "published" ? x.publishedAt || now : x.publishedAt,
            };
            return targetNews;
          }
          return x;
        });
      }
      targetNews = {
        ...n,
        id: n.id || uid("n"),
        title: n.title.trim(),
        summary: n.summary.trim(),
        body: n.body.trim(),
        authorId: sessionId ?? undefined,
        authorName: user ? formatAccountName(user) : "Market Desk",
        publishedAt: n.status === "published" ? now : "",
        createdAt: now,
      };
      return [targetNews, ...prev];
    });
    if (targetNews!) saveSupabaseNews(targetNews);
    return { ok: true };
  }, [sessionId, user]);

  const deleteNews: Ctx["deleteNews"] = useCallback((id) => {
    setNews((p) => p.filter((x) => x.id !== id));
    deleteSupabaseNews(id);
  }, []);

  const publishedNews = useMemo(
    () => news.filter((n) => n.status === "published").sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt)),
    [news]
  );

  const saveOutlook: Ctx["saveOutlook"] = useCallback((o) => {
    if (!o.title.trim()) return { ok: false, error: "Title is required." };
    if (!o.summary.trim()) return { ok: false, error: "Summary is required." };
    const now = new Date().toISOString();
    let targetOutlook: OutlookItem;
    setOutlooks((prev) => {
      if (o.id && prev.some((x) => x.id === o.id)) {
        return prev.map((x) => {
          if (x.id === o.id) {
            targetOutlook = { ...x, ...o, title: o.title.trim(), summary: o.summary.trim(), body: o.body.trim() };
            return targetOutlook;
          }
          return x;
        });
      }
      targetOutlook = {
        ...o,
        id: o.id || uid("o"),
        title: o.title.trim(),
        summary: o.summary.trim(),
        body: o.body.trim(),
        pairs: o.pairs ?? [],
        authorId: sessionId ?? undefined,
        authorName: user ? formatAccountName(user) : "Market Desk",
        createdAt: now,
      };
      return [targetOutlook, ...prev];
    });
    if (targetOutlook!) saveSupabaseOutlook(targetOutlook);
    return { ok: true };
  }, [sessionId, user]);

  const deleteOutlook: Ctx["deleteOutlook"] = useCallback((id) => {
    setOutlooks((p) => p.filter((x) => x.id !== id));
    deleteSupabaseOutlook(id);
  }, []);

  const publishedOutlooks = useMemo(
    () => outlooks.filter((o) => o.status === "published").sort((a, b) => b.date.localeCompare(a.date)),
    [outlooks]
  );

  /* ---------------------- Managed courses (admin) ---------------------- */

  const saveManagedCourse: Ctx["saveManagedCourse"] = useCallback((c) => {
    if (!c.title.trim()) return { ok: false, error: "Course title is required." };
    if (c.price < 0) return { ok: false, error: "Price cannot be negative." };
    const now = new Date().toISOString();
    const existing = managedCourses.find((x) => x.id === c.id);
    const builtIn = c.id ? getCourse(c.id) : undefined;
    const targetCourse: ManagedCourse = existing
      ? {
          ...existing,
          ...c,
          title: c.title.trim(),
          short: c.short.trim(),
          desc: c.desc.trim(),
          updatedAt: now,
        }
      : {
          ...c,
          tag: c.tag || builtIn?.tag || "Fundamental",
          level: c.level || builtIn?.level || "All levels",
          duration: c.duration || builtIn?.duration || "Self-paced",
          poster: c.poster || builtIn?.poster || "/images/about-hero.jpg",
          video: c.video ?? builtIn?.video ?? "",
          outcomes: c.outcomes?.length ? c.outcomes : (builtIn?.outcomes ?? []),
          requirements: c.requirements?.length ? c.requirements : (builtIn?.requirements ?? []),
          modules: (c.modules?.length ? c.modules : (builtIn?.modules ?? [])).map((m: any, idx: number) => ({ ...m, id: m.id || `m_${idx}` })),
          id: c.id || uid("mc"),
          title: c.title.trim(),
          short: c.short.trim(),
          desc: c.desc.trim(),
          createdAt: now,
          updatedAt: now,
        };

    let nextCourses: ManagedCourse[];
    const idx = managedCourses.findIndex((x) => x.id === targetCourse.id);
    if (idx >= 0) {
      nextCourses = [...managedCourses];
      nextCourses[idx] = targetCourse;
    } else {
      nextCourses = [targetCourse, ...managedCourses];
    }
    setManagedCourses(nextCourses);
    write(K.managedCourses, nextCourses);

    setCourseSettings((p) => {
      const nextSettings = {
        ...p,
        [targetCourse.id]: {
          ...p[targetCourse.id],
          price: targetCourse.price,
          published: targetCourse.published !== false,
        },
      };
      write(K.courseSettings, nextSettings);
      return nextSettings;
    });

    // Save to Supabase DB asynchronously and return promise so callers can verify cloud persistence
    const syncPromise = saveSupabaseCourse(targetCourse).catch((err) => {
      console.error("Failed to save course to Supabase:", err);
      return { ok: false, error: err?.message || "Failed to save course to Supabase" };
    });

    return { ok: true, syncPromise };
  }, [managedCourses]);

  const deleteManagedCourse: Ctx["deleteManagedCourse"] = useCallback((id) => {
    const nextCourses = managedCourses.filter((x) => x.id !== id);
    setManagedCourses(nextCourses);
    write(K.managedCourses, nextCourses);
    deleteSupabaseCourse(id).catch((err) => {
      console.error("Failed to delete course from Supabase:", err);
    });
  }, [managedCourses]);

  /* ------------------------- Market Combat ------------------------- */

  const emptyCombat = (): CombatStats => ({
    xp: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0, predictions: [],
  });

  const combat: CombatStats = sessionId
    ? (combatByUser[sessionId] ?? emptyCombat())
    : emptyCombat();

  const placeCombatPrediction: Ctx["placeCombatPrediction"] = useCallback((scenarioId, direction) => {
    if (!sessionId) return { ok: false, error: "Sign in to lock a prediction." };
    const sc = SCENARIOS.find((s) => s.id === scenarioId);
    if (!sc) return { ok: false, error: "Scenario not found." };

    const current = combatByUser[sessionId] ?? emptyCombat();
    if (current.predictions.some((p) => p.scenarioId === scenarioId && p.status === "open")) {
      return { ok: false, error: "You already have an open call on this scenario." };
    }

    const pred: CombatPrediction = {
      id: uid("cp"),
      scenarioId,
      pair: sc.pair,
      direction,
      createdAt: new Date().toISOString(),
      resolvesAt: new Date(Date.now() + sc.horizonHours * 3600_000).toISOString(),
      status: "open",
      points: 0,
    };

    setCombatByUser((prev) => ({
      ...prev,
      [sessionId]: { ...current, predictions: [pred, ...current.predictions] },
    }));
    return { ok: true };
  }, [sessionId, combatByUser]);

  const resolveCombatPredictions: Ctx["resolveCombatPredictions"] = useCallback(() => {
    if (!sessionId) return;
    setCombatByUser((prev) => {
      const current = prev[sessionId] ?? emptyCombat();
      let xp = current.xp;
      let wins = current.wins;
      let losses = current.losses;
      let streak = current.streak;
      let bestStreak = current.bestStreak;
      const now = Date.now();

      const predictions = current.predictions.map((p) => {
        if (p.status !== "open") return p;
        if (+new Date(p.resolvesAt) > now) return p;
        const sc = SCENARIOS.find((s) => s.id === p.scenarioId);
        if (!sc) return { ...p, status: "lost" as const, points: 0 };
        const actual = outcomeOf(sc);
        const won = p.direction === actual;
        const pts = pointsFor(sc.difficulty, won);
        if (won) {
          wins += 1;
          streak += 1;
          bestStreak = Math.max(bestStreak, streak);
          xp += pts;
        } else {
          losses += 1;
          streak = 0;
        }
        return { ...p, status: won ? "won" as const : "lost" as const, points: pts };
      });

      const nextStats = { xp, wins, losses, streak, bestStreak, predictions };
      void saveCombatToSupabase(sessionId, nextStats);
      return {
        ...prev,
        [sessionId]: nextStats,
      };
    });
    recordStreakActivity(sessionId, "game");
  }, [sessionId]);

  const combatLeaderboard = useMemo(() => {
    return Object.entries(combatByUser)
      .map(([userId, stats]) => {
        const acc = accounts.find((a) => a.id === userId);
        return {
          userId,
          name: acc ? formatAccountName(acc) : "Trader",
          avatar: acc?.avatar,
          xp: stats.xp,
          wins: stats.wins,
          losses: stats.losses,
        };
      })
      .filter((r) => r.xp > 0 || r.wins + r.losses > 0)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 20);
  }, [combatByUser, accounts]);

  /* ---------------------------- Giveaways ---------------------------- */

  const saveGiveaway: Ctx["saveGiveaway"] = useCallback((g) => {
    if (!g.title.trim()) return { ok: false, error: "Title is required." };
    if (!g.reward.trim()) return { ok: false, error: "Reward description is required." };
    if (!g.winners?.length) return { ok: false, error: "Add at least one winner." };
    const now = new Date().toISOString();
    setGiveaways((prev) => {
      if (g.id && prev.some((x) => x.id === g.id)) {
        return prev.map((x) =>
          x.id === g.id
            ? {
                ...x,
                ...g,
                title: g.title.trim(),
                summary: g.summary.trim(),
                body: g.body.trim(),
                reward: g.reward.trim(),
                winners: g.winners,
                announcedAt: g.status === "published" ? (x.announcedAt || now) : x.announcedAt,
              }
            : x
        );
      }
      const created: Giveaway = {
        ...g,
        id: g.id || uid("gv"),
        title: g.title.trim(),
        summary: g.summary.trim(),
        body: g.body.trim(),
        reward: g.reward.trim(),
        winners: g.winners,
        authorId: sessionId ?? undefined,
        authorName: user ? formatAccountName(user) : "GAMAT Desk",
        announcedAt: g.status === "published" ? now : "",
        createdAt: now,
      };
      return [created, ...prev];
    });
    return { ok: true };
  }, [sessionId, user]);

  const deleteGiveaway: Ctx["deleteGiveaway"] = useCallback((id) => {
    try {
      const rawDel = localStorage.getItem("gamat.deleted_giveaways.v1");
      const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
      delSet.add(id);
      localStorage.setItem("gamat.deleted_giveaways.v1", JSON.stringify(Array.from(delSet)));
    } catch {}
    setGiveaways((p) => p.filter((x) => x.id !== id));
    deleteSupabaseGiveaway(id);
  }, []);

  const publishedGiveaways = useMemo(
    () => giveaways.filter((g) => g.status === "published")
      .sort((a, b) => +new Date(b.announcedAt || b.createdAt) - +new Date(a.announcedAt || a.createdAt)),
    [giveaways]
  );

  /* ---------------------------- Trading Clubs ---------------------------- */

  const createClub: Ctx["createClub"] = useCallback(
    (d) => {
      if (!user) return { ok: false, error: "Please log in or sign up to create a club." };
      if (!d.name.trim()) return { ok: false, error: "Club name is required." };
      if (!d.tagline.trim()) return { ok: false, error: "Tagline is required." };
      if (userClub) return { ok: false, error: "You are already a member of a club. Each student can belong to only 1 club unit." };

      const newClub: TradingClub = {
        id: uid("club"),
        name: d.name.trim(),
        tagline: d.tagline.trim(),
        description: d.description.trim() || d.tagline.trim(),
        focus: d.focus || "General Trading",
        emblem: d.emblem || "Zap",
        color: d.color || "#dc3545",
        leaderId: user.id,
        leaderName: formatAccountName(user),
        leaderAvatar: user.avatar,
        maxMembers: 10,
        members: [
          {
            userId: user.id,
            name: formatAccountName(user),
            avatar: user.avatar,
            role: "lead",
            joinedAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      };

      setClubs((prev) => [newClub, ...prev]);
      return { ok: true, club: newClub };
    },
    [user, userClub]
  );

  const joinClub: Ctx["joinClub"] = useCallback(
    (clubId) => {
      if (!user) return { ok: false, error: "Please log in or sign up to join a club." };
      if (userClub) return { ok: false, error: "You are already in a club. Each student can join only 1 club unit." };

      let err: string | undefined;
      setClubs((prev) =>
        prev.map((c) => {
          if (c.id !== clubId) return c;
          if (c.members.length >= 10) {
            err = "This club is full! Maximum capacity is 10 members.";
            return c;
          }
          if (c.members.some((m) => m.userId === user.id)) {
            err = "You are already in this club.";
            return c;
          }
          const updatedMembers: ClubMember[] = [
            ...c.members,
            {
              userId: user.id,
              name: formatAccountName(user),
              avatar: user.avatar,
              role: "member",
              joinedAt: new Date().toISOString(),
            },
          ];
          return { ...c, members: updatedMembers };
        })
      );

      if (err) return { ok: false, error: err };
      return { ok: true };
    },
    [user, userClub]
  );

  const leaveClub: Ctx["leaveClub"] = useCallback(
    (clubId) => {
      if (!user) return { ok: false, error: "You must be logged in to leave a club." };

      setClubs((prev) =>
        prev
          .map((c) => {
            if (c.id !== clubId) return c;
            const remaining = c.members.filter((m) => m.userId !== user.id);
            if (remaining.length === 0) return null;

            const wasLead = c.leaderId === user.id;
            const nextLead = wasLead ? remaining[0] : null;
            const updatedMembers = remaining.map((m, idx) =>
              wasLead && idx === 0 ? { ...m, role: "lead" as const } : m
            );

            return {
              ...c,
              leaderId: nextLead ? nextLead.userId : c.leaderId,
              leaderName: nextLead ? nextLead.name : c.leaderName,
              leaderAvatar: nextLead ? nextLead.avatar : c.leaderAvatar,
              members: updatedMembers,
            };
          })
          .filter(Boolean) as TradingClub[]
      );

      return { ok: true };
    },
    [user]
  );

  /* ----------------------------- Team pages ----------------------------- */

  const slugify = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

  const saveTeamProfile: Ctx["saveTeamProfile"] = useCallback((t) => {
    if (!t.name.trim()) return { ok: false, error: "Name is required." };
    if (!t.role.trim()) return { ok: false, error: "Role is required." };
    const now = new Date().toISOString();
    const slug = (t.slug || slugify(t.name)) || uid("tm");
    const isFounder = /founder|lead mentor/i.test(t.role);
    const isSecretary = /secretary/i.test(t.role);

    setTeamProfiles((prev) => {
      const sanitizedPrev = prev.map((x) => {
        if (x.id === t.id) return x;
        let newRole = x.role;
        if (isFounder && /founder|lead mentor/i.test(x.role)) {
          newRole = x.role.replace(/founder|lead mentor/gi, "Mentor").trim() || "Senior Mentor";
        }
        if (isSecretary && /secretary/i.test(x.role)) {
          newRole = x.role.replace(/secretary/gi, "Officer").replace(/&|\s{2,}/g, " ").trim() || "Head of Operations";
        }
        return newRole !== x.role ? { ...x, role: newRole, updatedAt: now } : x;
      });

      if (t.id && sanitizedPrev.some((x) => x.id === t.id)) {
        const nextList = sanitizedPrev.map((x) =>
          x.id === t.id
            ? {
                ...x,
                ...t,
                name: t.name.trim(),
                role: t.role.trim(),
                focus: t.focus.trim(),
                bio: t.bio.trim(),
                longBio: t.longBio.trim(),
                expertise: t.expertise ?? [],
                milestones: t.milestones ?? [],
                slug,
                updatedAt: now,
              }
            : x
        );
        const updatedItem = nextList.find((x) => x.id === t.id);
        if (updatedItem) saveSupabaseTeamProfile(updatedItem);
        return nextList;
      }
      const created: TeamProfile = {
        ...t,
        id: t.id || uid("tm"),
        slug,
        name: t.name.trim(),
        role: t.role.trim(),
        focus: t.focus.trim(),
        bio: t.bio.trim(),
        longBio: t.longBio.trim(),
        expertise: t.expertise ?? [],
        milestones: t.milestones ?? [],
        order: t.order ?? prev.length + 1,
        published: t.published !== false,
        createdAt: now,
        updatedAt: now,
      };
      saveSupabaseTeamProfile(created);
      return [...prev, created].sort((a, b) => a.order - b.order);
    });
    return { ok: true };
  }, []);

  const deleteTeamProfile: Ctx["deleteTeamProfile"] = useCallback((id) => {
    try {
      const rawDel = localStorage.getItem("gamat.deleted_team_profiles.v1");
      const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
      delSet.add(id);
      localStorage.setItem("gamat.deleted_team_profiles.v1", JSON.stringify(Array.from(delSet)));
    } catch {}
    setTeamProfiles((p) => {
      const next = p.filter((x) => x.id !== id);
      write(K.teamProfiles, next);
      return next;
    });
    deleteSupabaseTeamProfile(id);
  }, []);

  const publishedTeam = useMemo(
    () => teamProfiles.filter((t) => t.published).sort((a, b) => a.order - b.order),
    [teamProfiles]
  );

  const submitTeamBio: Ctx["submitTeamBio"] = useCallback((b) => {
    if (!sessionId || !user) return { ok: false, error: "Sign in required." };
    if (user.role === "student") return { ok: false, error: "Only staff and admin can submit team bios." };
    if (!b.bio.trim() || !b.role.trim()) return { ok: false, error: "Role and short bio are required." };

    const submission: TeamBioSubmission = {
      id: uid("tb"),
      userId: sessionId,
      name: formatAccountName(user),
      email: user.email,
      avatar: user.avatar,
      role: b.role.trim(),
      focus: b.focus.trim(),
      bio: b.bio.trim(),
      longBio: b.longBio.trim(),
      expertiseText: b.expertiseText.trim(),
      milestonesText: b.milestonesText.trim(),
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    setTeamBios((prev) => [submission, ...prev.filter((x) => !(x.userId === sessionId && x.status === "pending"))]);
    void sendTeamBioEmail({
      to: user.email,
      name: formatAccountName(user),
      role: b.role.trim(),
      eventKind: "submitted",
    });
    return { ok: true };
  }, [sessionId, user]);

  const reviewTeamBio: Ctx["reviewTeamBio"] = useCallback((id, status, publish = true) => {
    const sub = teamBios.find((b) => b.id === id);
    if (!sub) return;
    const now = new Date().toISOString();
    setTeamBios((prev) => prev.map((b) => (b.id === id ? { ...b, status, reviewedAt: now } : b)));
    if (sub.email) {
      void sendTeamBioEmail({
        to: sub.email,
        name: sub.name,
        role: sub.role,
        eventKind: status === "approved" ? "approved" : "rejected",
      });
    }

    if (status === "approved" && publish) {
      const expertise = sub.expertiseText.split("\n").map((s) => s.trim()).filter(Boolean);
      const milestones = sub.milestonesText.split("\n").map((line) => {
        const [year, ...rest] = line.split("—");
        const titleBody = rest.join("—").trim();
        const [title, ...bodyParts] = titleBody.split(":");
        return {
          year: (year || "").trim() || "—",
          title: (title || "Milestone").trim(),
          body: (bodyParts.join(":") || titleBody || "").trim(),
        };
      }).filter((m) => m.title);

      const existing = teamProfiles.find((t) => t.userId === sub.userId || t.name === sub.name);
      void saveTeamProfile({
        id: existing?.id,
        userId: sub.userId,
        slug: existing?.slug,
        name: sub.name,
        role: sub.role,
        focus: sub.focus,
        bio: sub.bio,
        longBio: sub.longBio || sub.bio,
        expertise: expertise.length ? expertise : existing?.expertise || [],
        milestones: milestones.length ? milestones : existing?.milestones || [],
        avatar: sub.avatar || existing?.avatar,
        order: existing?.order ?? teamProfiles.length + 1,
        published: true,
      });
    }
  }, [teamBios, teamProfiles, saveTeamProfile]);

  const deleteTeamBio: Ctx["deleteTeamBio"] = useCallback((id) => {
    setTeamBios((p) => p.filter((x) => x.id !== id));
  }, []);

  /* --------------------------- Enquiries --------------------------- */

  const submitEnquiry: Ctx["submitEnquiry"] = useCallback((d) => {
    const enq: ServiceEnquiry = {
      ...d,
      id: uid("enq"),
      ref: `ENQ${Date.now().toString().slice(-6)}`,
      userId: sessionId ?? undefined,
      status: "new",
      createdAt: new Date().toISOString(),
    };
    setEnquiries((p) => [enq, ...p]);
    saveSupabaseEnquiry(enq);
    return enq;
  }, [sessionId]);

  /* ------------------------------ Forum ------------------------------ */

  const displayName = useCallback(
    () => (user ? formatAccountName(user) : ""),
    [user]
  );

  const rehydratedThreads = useMemo(() => {
    return threads.map((t) => {
      const acc = accounts.find((a) => a.id === t.authorId);
      if (!acc) return t;
      const currentName = formatAccountName(acc);
      const currentAvatar = acc.avatar;
      if (t.authorName === currentName && t.authorAvatar === currentAvatar) return t;
      return { ...t, authorName: currentName, authorAvatar: currentAvatar };
    });
  }, [threads, accounts]);

  const rehydratedReplies = useMemo(() => {
    return replies.map((r) => {
      const acc = accounts.find((a) => a.id === r.authorId);
      if (!acc) return r;
      const currentName = formatAccountName(acc);
      const currentAvatar = acc.avatar;
      if (r.authorName === currentName && r.authorAvatar === currentAvatar) return r;
      return { ...r, authorName: currentName, authorAvatar: currentAvatar };
    });
  }, [replies, accounts]);

  const notifyMentionedUsers = useCallback((text: string, contextTitle: string, url: string, excludeIds: string[] = []) => {
    if (!user || !text) return;
    const matches = Array.from(text.matchAll(/@([a-zA-Z0-9._-]+)/g)).map((m) => m[1].toLowerCase());
    if (!matches.length) return;
    const handles = new Set(matches);
    const excluded = new Set([user.id, ...excludeIds]);
    const notified = new Set<string>();
    const senderName = formatAccountName(user);
    for (const acc of accounts) {
      if (excluded.has(acc.id) || notified.has(acc.id) || !acc.email) continue;
      const nick = (acc.nickname || "").replace(/\s+/g, "").toLowerCase();
      const full = `${acc.firstName || ""}${acc.lastName || ""}`.replace(/\s+/g, "").toLowerCase();
      const first = (acc.firstName || "").replace(/\s+/g, "").toLowerCase();
      if ((nick && handles.has(nick)) || (full && handles.has(full)) || (first && handles.has(first))) {
        notified.add(acc.id);
        const remoteOptOut = (acc as { notifPrefs?: { emailMentions?: boolean } }).notifPrefs?.emailMentions === false;
        if (!remoteOptOut && getNotifPrefs(acc.id).emailMentions !== false) {
          void sendMentionEmail({
            to: acc.email,
            mentionedName: formatAccountName(acc),
            senderName,
            contextTitle,
            preview: text.trim().slice(0, 260),
            url,
          });
        }
      }
    }
  }, [user, accounts]);

  const forum: Ctx["forum"] = {
    channels: FORUM_CHANNELS,
    threads: rehydratedThreads,
    replies: rehydratedReplies,
    threadsOf: (channelId) =>
      rehydratedThreads
        .filter((t) => t.channelId === channelId)
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || +new Date(b.createdAt) - +new Date(a.createdAt)),
    repliesOf: (threadId) =>
      rehydratedReplies.filter((r) => r.threadId === threadId).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    createThread: ({ channelId, title, body, image }) => {
      if (!user) return { ok: false, error: "You need an account to post." };
      if (title.trim().length < 5) return { ok: false, error: "Please write a longer title." };
      if (body.trim().length < 2 && !image) return { ok: false, error: "Add a message or an image." };
      const t: ForumThread = {
        id: uid("t"), channelId, title: title.trim(), body: body.trim(),
        image: image || undefined,
        authorId: user.id, authorName: displayName(), authorAvatar: user.avatar,
        authorRole: user.role, likes: [], createdAt: new Date().toISOString(),
      };
      setThreads((p) => [t, ...p]);
      saveSupabaseThread(t);
      notifyMentionedUsers(t.body, `Forum: ${t.title}`, "/#/forum");
      recordStreakActivity(user.id, "forum");
      return { ok: true, id: t.id };
    },
    createReply: (threadId, body, image) => {
      if (!user) return { ok: false, error: "You need an account to reply." };
      if (body.trim().length < 1 && !image) return { ok: false, error: "Write a reply or attach an image." };
      const r: ForumReply = {
        id: uid("r"), threadId, authorId: user.id, authorName: displayName(),
        authorAvatar: user.avatar, authorRole: user.role, body: body.trim(),
        image: image || undefined,
        likes: [], createdAt: new Date().toISOString(),
      };
      setReplies((p) => [...p, r]);
      saveSupabaseReply(r);
      const thread = threads.find((t) => t.id === threadId);
      const excludeFromMention: string[] = [];
      if (thread && thread.authorId !== user.id) {
        const author = accounts.find((a) => a.id === thread.authorId);
        if (author?.email) {
          excludeFromMention.push(author.id);
          void sendForumReplyEmail({
            to: author.email,
            authorName: thread.authorName,
            replierName: displayName(),
            threadTitle: thread.title,
            replyPreview: body.trim() || "(Image attachment)",
          });
        }
      }
      notifyMentionedUsers(r.body, thread ? `Forum: ${thread.title}` : "GAMAT FX Forum", "/#/forum", excludeFromMention);
      recordStreakActivity(user.id, "forum");
      return { ok: true };
    },
    toggleThreadLike: (id) => {
      if (!user) return;
      setThreads((p) => p.map((t) => {
        if (t.id !== id) return t;
        const updated = {
          ...t, likes: t.likes.includes(user.id) ? t.likes.filter((x) => x !== user.id) : [...t.likes, user.id],
        };
        saveSupabaseThread(updated);
        return updated;
      }));
    },
    toggleReplyLike: (id) => {
      if (!user) return;
      setReplies((p) => p.map((r) => {
        if (r.id !== id) return r;
        const updated = {
          ...r, likes: r.likes.includes(user.id) ? r.likes.filter((x) => x !== user.id) : [...r.likes, user.id],
        };
        saveSupabaseReply(updated);
        return updated;
      }));
    },
    deleteThread: (id) => {
      setThreads((p) => p.filter((t) => t.id !== id));
      setReplies((p) => p.filter((r) => r.threadId !== id));
      deleteSupabaseThread(id);
    },
    deleteReply: (id) => {
      setReplies((p) => p.filter((r) => r.id !== id));
      deleteSupabaseReply(id);
    },
    togglePin: (id) => setThreads((p) => p.map((t) => {
      if (t.id === id) {
        const updated = { ...t, pinned: !t.pinned };
        saveSupabaseThread(updated);
        return updated;
      }
      return t;
    })),
  };

  /* ------------------------------ Admin ------------------------------ */

  const kpis = useMemo(() => {
    const paid = payments.filter((p) => p.status === "paid");
    const revenue = paid.reduce((s, p) => s + p.amount, 0);
    const refunded = payments.filter((p) => p.status === "refunded").reduce((s, p) => s + p.amount, 0);
    return {
      students: accounts.filter((a) => a.role === "student").length,
      admins: accounts.filter((a) => a.role === "admin").length,
      revenue,
      refunded,
      enrollments: allEnrollments.length,
      registrations: registrations.filter((r) => r.status === "confirmed").length,
      events: events.length,
      avgOrder: paid.length ? Math.round(revenue / paid.length) : 0,
    };
  }, [accounts, payments, allEnrollments, registrations, events]);

  const revenueByMonth = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString("en", { month: "short" });
      const value = payments
        .filter((p) => {
          const pd = new Date(p.createdAt);
          return p.status === "paid" && pd.getMonth() === d.getMonth() && pd.getFullYear() === d.getFullYear();
        })
        .reduce((s, p) => s + p.amount, 0);
      out.push({ label, value });
    }
    return out;
  }, [payments]);

  const publishedStoreProducts = useMemo(() => storeProducts.filter((p) => p.published), [storeProducts]);
  const myStorePurchases = useMemo(
    () => payments.filter((p) => p.userId === sessionId && p.courseId.startsWith("store-") && p.status === "paid"),
    [payments, sessionId]
  );
  const hasPurchasedProduct = useCallback(
    (productId: string) => myStorePurchases.some((p) => p.courseId === `store-${productId}`),
    [myStorePurchases]
  );

  const saveStoreProduct: Ctx["saveStoreProduct"] = useCallback((p) => {
    if (!p.title.trim()) return { ok: false, error: "Product title is required." };
    const isFree = Boolean(p.isFree || p.price === 0);
    if (!isFree && (p.price === undefined || p.price === null || isNaN(p.price) || p.price < 0)) {
      return { ok: false, error: "Please enter a valid price in Naira, or mark the item as free." };
    }
    const finalPrice = isFree ? 0 : Number(p.price);
    const now = new Date().toISOString();
    let targetProd: StoreProduct;
    let nextList: StoreProduct[];

    if (p.id) {
      const existing = storeProducts.find((x) => x.id === p.id);
      targetProd = {
        ...existing,
        ...p,
        price: finalPrice,
        isFree,
        isPreorder: Boolean(p.isPreorder),
        preorderReleaseDate: p.isPreorder ? p.preorderReleaseDate : undefined,
        preorderNote: p.isPreorder ? p.preorderNote : undefined,
        updatedAt: now,
      } as StoreProduct;
      nextList = storeProducts.map((item) => (item.id === p.id ? targetProd : item));
    } else {
      targetProd = {
        ...p,
        price: finalPrice,
        isFree,
        isPreorder: Boolean(p.isPreorder),
        preorderReleaseDate: p.isPreorder ? p.preorderReleaseDate : undefined,
        preorderNote: p.isPreorder ? p.preorderNote : undefined,
        id: uid("prod"),
        rating: 5.0,
        reviewCount: 1,
        salesCount: 0,
        createdAt: now,
      };
      nextList = [targetProd, ...storeProducts];
    }

    setStoreProducts(nextList);
    saveStoredProducts(nextList);

    // Save to Supabase remote database asynchronously
    saveSupabaseStoreProduct(targetProd).catch((err) => {
      console.error("Failed to save store product to Supabase:", err);
    });

    return { ok: true };
  }, [storeProducts]);

  const deleteStoreProduct: Ctx["deleteStoreProduct"] = useCallback((id: string) => {
    try {
      const rawDel = localStorage.getItem("gamat.deleted_store_products.v1");
      const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
      delSet.add(id);
      localStorage.setItem("gamat.deleted_store_products.v1", JSON.stringify(Array.from(delSet)));
    } catch {}
    const nextList = storeProducts.filter((item) => item.id !== id);
    setStoreProducts(nextList);
    saveStoredProducts(nextList);
    deleteSupabaseStoreProduct(id).catch((err) => {
      console.error("Failed to delete store product from Supabase:", err);
    });
  }, [storeProducts]);

  /* ---------------------- Affiliate & Ambassador ---------------------- */

  const myAffiliateProfile = useMemo(() => {
    if (!user) return null;
    const existing = affiliateProfiles.find((p) => p.userId === user.id);
    if (existing) return existing;
    return {
      userId: user.id,
      userName: formatAccountName(user),
      cardDisplayName: formatAffiliateCardName(formatAccountName(user)),
      userEmail: user.email,
      avatar: user.avatar,
      referralCode: generateReferralCode(capitalizeWord(user.firstName)),
      badgeTitle: PRESET_BADGES[0],
      personalQuote: PRESET_QUOTES[0],
      totalClicks: 0,
      totalSignups: 0,
      totalConversions: 0,
      totalEarned: 0,
      pendingBalance: 0,
      paidOut: 0,
      joinedAt: user.joined || new Date().toISOString(),
    };
  }, [user, affiliateProfiles]);

  const updateMyAffiliateProfile: Ctx["updateMyAffiliateProfile"] = useCallback((patch) => {
    if (!user) return;
    setAffiliateProfiles((prev) => {
      const exists = prev.some((p) => p.userId === user.id);
      if (exists) {
        return prev.map((p) => (p.userId === user.id ? { ...p, ...patch } : p));
      }
      const newProf: AffiliateProfile = {
        userId: user.id,
        userName: formatAccountName(user),
        cardDisplayName: patch.cardDisplayName ? formatAffiliateCardName(patch.cardDisplayName) : formatAffiliateCardName(formatAccountName(user)),
        userEmail: user.email,
        avatar: user.avatar,
        referralCode: generateReferralCode(capitalizeWord(user.firstName)),
        badgeTitle: PRESET_BADGES[0],
        personalQuote: PRESET_QUOTES[0],
        totalClicks: 0,
        totalSignups: 0,
        totalConversions: 0,
        totalEarned: 0,
        pendingBalance: 0,
        paidOut: 0,
        joinedAt: user.joined || new Date().toISOString(),
        ...patch,
      };
      return [...prev, newProf];
    });
  }, [user]);

  const requestPayout: Ctx["requestPayout"] = useCallback((amount, method, details) => {
    if (!user) return { ok: false, error: "Must be signed in to request withdrawal." };
    const prof = affiliateProfiles.find((p) => p.userId === user.id);
    const balance = prof ? prof.pendingBalance : 0;
    if (amount < affiliateSettings.minimumPayoutAmount) {
      return { ok: false, error: `Minimum payout request is ₦${affiliateSettings.minimumPayoutAmount.toLocaleString()}.` };
    }
    if (balance < amount) {
      return { ok: false, error: "Insufficient available affiliate balance." };
    }
    if (!details.trim()) {
      return { ok: false, error: "Please enter your bank account or crypto payout details." };
    }

    const req: PayoutRequest = {
      id: uid("payout"),
      affiliateUserId: user.id,
      affiliateName: formatAccountName(user),
      affiliateEmail: user.email,
      amount,
      method,
      details: details.trim(),
      status: "pending",
      requestedAt: new Date().toISOString(),
    };

    setPayoutRequests((prev) => [req, ...prev]);
    setAffiliateProfiles((prev) =>
      prev.map((p) =>
        p.userId === user.id
          ? {
              ...p,
              pendingBalance: p.pendingBalance - amount,
              payoutMethod: method,
              payoutDetails: details.trim(),
            }
          : p
      )
    );
    void sendPayoutEmail({
      to: user.email,
      affiliateName: formatAccountName(user),
      eventKind: "requested",
      amount,
      method,
      details: details.trim(),
    });
    return { ok: true };
  }, [user, affiliateProfiles, affiliateSettings]);

  const recordReferralClick: Ctx["recordReferralClick"] = useCallback((code) => {
    if (!code) return;
    const clean = code.trim().toUpperCase();
    setAffiliateProfiles((prev) =>
      prev.map((p) => (p.referralCode === clean ? { ...p, totalClicks: (p.totalClicks || 0) + 1 } : p))
    );
  }, []);

  const approvePayoutRequest: Ctx["approvePayoutRequest"] = useCallback((id, note) => {
    let reqAmount = 0;
    let reqUserId = "";
    let reqEmail = "";
    let reqName = "";
    let reqMethod = "bank";
    setPayoutRequests((prev) =>
      prev.map((r) => {
        if (r.id === id) {
          reqAmount = r.amount;
          reqUserId = r.affiliateUserId;
          reqEmail = r.affiliateEmail;
          reqName = r.affiliateName;
          reqMethod = r.method;
          return {
            ...r,
            status: "paid",
            processedAt: new Date().toISOString(),
            adminNote: note,
          };
        }
        return r;
      })
    );
    if (reqUserId && reqAmount > 0) {
      setAffiliateProfiles((prev) =>
        prev.map((p) =>
          p.userId === reqUserId ? { ...p, paidOut: (p.paidOut || 0) + reqAmount } : p
        )
      );
      if (reqEmail) {
        void sendPayoutEmail({
          to: reqEmail,
          affiliateName: reqName,
          eventKind: "paid",
          amount: reqAmount,
          method: reqMethod,
          note,
        });
      }
    }
  }, []);

  const rejectPayoutRequest: Ctx["rejectPayoutRequest"] = useCallback((id, note) => {
    let reqAmount = 0;
    let reqUserId = "";
    let reqEmail = "";
    let reqName = "";
    let reqMethod = "bank";
    setPayoutRequests((prev) =>
      prev.map((r) => {
        if (r.id === id) {
          reqAmount = r.amount;
          reqUserId = r.affiliateUserId;
          reqEmail = r.affiliateEmail;
          reqName = r.affiliateName;
          reqMethod = r.method;
          return {
            ...r,
            status: "rejected",
            processedAt: new Date().toISOString(),
            adminNote: note,
          };
        }
        return r;
      })
    );
    if (reqUserId && reqAmount > 0) {
      setAffiliateProfiles((prev) =>
        prev.map((p) =>
          p.userId === reqUserId ? { ...p, pendingBalance: (p.pendingBalance || 0) + reqAmount } : p
        )
      );
      if (reqEmail) {
        void sendPayoutEmail({
          to: reqEmail,
          affiliateName: reqName,
          eventKind: "rejected",
          amount: reqAmount,
          method: reqMethod,
          note,
        });
      }
    }
  }, []);

  const updateAffiliateSettings: Ctx["updateAffiliateSettings"] = useCallback((settings) => {
    setAffiliateSettings(settings);
    saveAffiliateSettings(settings);
    saveSupabaseAffiliateSettings(settings);
  }, []);

  const admin: Ctx["admin"] = {
    accounts,
    enrollments: allEnrollments,
    payments,
    attempts,
    combatByUser,
    registrations,
    posts,
    enquiries,
    setEnquiryStatus: (id, status) =>
      setEnquiries((p) => {
        const updated = p.map((e) => (e.id === id ? { ...e, status } : e));
        const item = updated.find((e) => e.id === id);
        if (item) saveSupabaseEnquiry(item);
        return updated;
      }),
    resolveMentorshipBooking: async (id, action, meetingLink) => {
      const target = enquiries.find((e) => e.id === id);
      if (!target) return { ok: false, error: "Booking not found." };
      const nextStatus: ServiceEnquiry["status"] = action === "confirmed" ? "contacted" : "closed";
      const cleanLink = meetingLink?.trim() || undefined;
      const updatedItem: ServiceEnquiry = {
        ...target,
        budget: action,
        status: nextStatus,
        company: cleanLink || target.company,
      };
      setEnquiries((p) => p.map((e) => (e.id === id ? updatedItem : e)));
      saveSupabaseEnquiry(updatedItem);
      const [date = "", timeSlot = ""] = (target.packageName || "").split(" · ");
      return await sendMentorshipBookingEmail({
        to: target.email,
        name: target.name,
        date: date || "Scheduled Date",
        timeSlot: timeSlot || "Scheduled Time",
        topic: target.serviceTitle,
        notes: target.message === "1-on-1 Mentorship Request" ? undefined : target.message,
        mode: action,
        meetingLink: cleanLink,
      });
    },
    deleteEnquiry: (id) => setEnquiries((p) => p.filter((e) => e.id !== id)),
    kpis,
    revenueByMonth,
    updateAccount: (id, patch) => {
      setAccounts((p) => {
        const updated = p.map((a) => (a.id === id ? { ...a, ...patch } : a));
        const acc = updated.find((a) => a.id === id);
        if (acc) {
          if (patch.password) {
            storeCredential(acc.email, patch.password);
          }
          recentlyUpdatedAccountsRef.current.set(acc.id, {
            account: acc,
            ts: Date.now(),
            persistLocal: false,
          });
          saveSupabaseAccount(acc).then((res) => {
            if (!res.ok) {
              console.warn("Failed to persist account update to Supabase:", res.error);
            }
          });
        }
        write(K.accounts, updated);
        return updated;
      });
    },
    deleteAccount: async (id) => {
      const target = accounts.find((a) => a.id === id || a.email.toLowerCase() === id.toLowerCase());
      const targetId = target?.id || id;
      const targetEmail = target?.email?.trim().toLowerCase();

      // Record tombstone so this account is remembered as deleted
      recordDeletedAccount(targetId, targetEmail);

      // Remove from local accounts state immediately
      setAccounts((p) => {
        const next = p.filter(
          (a) => a.id !== targetId && (!targetEmail || a.email.toLowerCase() !== targetEmail)
        );
        write(K.accounts, next);
        return next;
      });

      // Remove enrollments locally
      setAllEnrollments((p) => p.filter((e) => e.userId !== targetId && e.userId !== id));

      // Remove stored credentials
      if (targetEmail) {
        removeStoredCredential(targetEmail);
      }

      // Clear session if the deleted user is currently logged in
      if (sessionId === targetId || sessionId === id || (user && targetEmail && user.email.toLowerCase() === targetEmail)) {
        setSessionId(null);
        write(K.session, null);
        signOutSupabaseUser().catch(() => {});
      }

      // Authoritative delete from Supabase
      try {
        const res = await deleteSupabaseAccount(targetId, targetEmail);
        return res;
      } catch (err: any) {
        console.error("Failed to delete account from Supabase:", err);
        return { ok: false, error: err.message || "Failed to delete account from Supabase" };
      }
    },
    refreshAccounts: async () => {
      const res = await fetchSupabaseAccounts();
      if (res.ok) {
        reconcileAccountsWithSupabase(res.accounts);
      }
      const enrs = await fetchSupabaseEnrollments();
      if (Array.isArray(enrs)) {
        setAllEnrollments(enrs);
      }
    },
    createAccount: (d) => {
      const email = d.email.trim().toLowerCase();
      if (accounts.some((a) => a.email === email)) return { ok: false, error: "Email already in use." };
      const newAcc: Account = { ...d, email, id: uid("u"), joined: new Date().toISOString() };
      unmarkDeletedAccount(newAcc.id, email);
      if (d.password) {
        storeCredential(email, d.password);
      }
      setAccounts((p) => {
        const next = [...p, newAcc];
        write(K.accounts, next);
        return next;
      });
      saveSupabaseAccount(newAcc);
      if (d.password) {
        signUpSupabaseUser(email, d.password, d).catch(() => {});
      }
      return { ok: true };
    },
    enrollUser: (userId, courseId) => {
      const newEnr: Enrollment = { id: uid("en"), userId, courseId, enrolledAt: new Date().toISOString(), completedLessons: [] };
      setAllEnrollments((p) => {
        if (p.some((e) => e.userId === userId && e.courseId === courseId)) return p;
        return [...p, newEnr];
      });
      saveSupabaseEnrollment(newEnr);
    },
    removeEnrollment: (id) => {
      setAllEnrollments((p) => p.filter((e) => e.id !== id));
      deleteSupabaseEnrollment(id);
    },
    setPaymentStatus: (id, status) => {
      setPayments((prev) => {
        const paymentToUpdate = prev.find((x) => x.id === id);
        if (paymentToUpdate) {
          const updatedPay: Payment = { ...paymentToUpdate, status };
          saveSupabasePayment(updatedPay);
          if (status === "refunded") {
            setAllEnrollments((enr) => {
              const toRemove = enr.filter((e) => e.userId === paymentToUpdate.userId && e.courseId === paymentToUpdate.courseId);
              toRemove.forEach((e) => deleteSupabaseEnrollment(e.id));
              return enr.filter((e) => !(e.userId === paymentToUpdate.userId && e.courseId === paymentToUpdate.courseId));
            });
          }
        }
        return prev.map((x) => (x.id === id ? { ...x, status } : x));
      });
    },
    deletePayment: (id) => {
      const target = payments.find((x) => x.id === id || x.ref === id);
      const ref = target?.ref;
      recordDeletedPayment(id, ref);
      setPayments((p) => p.filter((x) => x.id !== id && x.ref !== id));
      deleteSupabasePayment(id, ref);
    },
    purgeAllPayments: async () => {
      payments.forEach((p) => recordDeletedPayment(p.id, p.ref));
      setPayments([]);
      write(K.payments, []);
      try {
        await supabase.from("payments").delete().neq("id", "none");
      } catch (e) {
        console.warn("Failed to purge payments in Supabase:", e);
      }
    },
    saveEvent: (e) => {
      const nextEvent: EventItem = {
        ...e,
        checkInCode: e.checkInCode?.trim()
          ? e.checkInCode.trim().toUpperCase()
          : Math.random().toString(36).slice(2, 8).toUpperCase(),
      };
      setEvents((p) => (p.some((x) => x.id === nextEvent.id) ? p.map((x) => (x.id === nextEvent.id ? nextEvent : x)) : [nextEvent, ...p]));
      saveSupabaseEvent(nextEvent);
    },
    deleteEvent: (id) => {
      setEvents((p) => p.filter((e) => e.id !== id));
      setRegistrations((p) => p.filter((r) => r.eventId !== id));
      deleteSupabaseEvent(id);
    },
    setRegistrationStatus: (id, status) =>
      setRegistrations((p) =>
        p.map((r) => {
          if (r.id === id) {
            const updated: Registration = { ...r, status };
            saveSupabaseRegistration(updated);
            return updated;
          }
          return r;
        })
      ),
    deleteRegistration: (id) => {
      setRegistrations((p) => p.filter((r) => r.id !== id));
      deleteSupabaseRegistration(id);
    },
    toggleRegistrationCheckIn: (id, sessionId) => {
      setRegistrations((p) =>
        p.map((r) => {
          if (r.id === id) {
            if (sessionId) {
              const evObj = events.find((e) => e.id === r.eventId);
              const ses = evObj?.sessions?.find((s) => s.id === sessionId);
              const prevList = r.attendedSessions || [];
              const exists = prevList.some((a) => a.sessionId === sessionId);
              const nextList = exists
                ? prevList.filter((a) => a.sessionId !== sessionId)
                : [
                    ...prevList,
                    {
                      sessionId,
                      label: ses?.label || "Session",
                      checkedInAt: Date.now(),
                      method: "admin" as const,
                    },
                  ];
              const evSessions = evObj?.sessions || [];
              const allSessionsDone =
                evSessions.length === 0
                  ? nextList.length > 0
                  : evSessions.every((ses) => nextList.some((a) => a.sessionId === ses.id));
              const updated: Registration = {
                ...r,
                attendedSessions: nextList,
                checkedIn: allSessionsDone,
                checkedInAt: allSessionsDone ? Date.now() : undefined,
                checkInMethod: allSessionsDone ? "admin" : undefined,
                seatConfirmed: nextList.length > 0 ? true : r.seatConfirmed,
                seatConfirmedAt: nextList.length > 0 ? (r.seatConfirmedAt || Date.now()) : r.seatConfirmedAt,
              };
              saveSupabaseRegistration(updated);
              return updated;
            }
            const nextCheckedIn = !r.checkedIn;
            const updated: Registration = {
              ...r,
              checkedIn: nextCheckedIn,
              checkedInAt: nextCheckedIn ? Date.now() : undefined,
              checkInMethod: nextCheckedIn ? "admin" : undefined,
              seatConfirmed: nextCheckedIn ? true : r.seatConfirmed,
              seatConfirmedAt: nextCheckedIn ? (r.seatConfirmedAt || Date.now()) : r.seatConfirmedAt,
            };
            saveSupabaseRegistration(updated);
            return updated;
          }
          return r;
        })
      );
    },
    setCourseSetting: (courseId, patch) => {
      setCourseSettings((p) => ({ ...p, [courseId]: { ...p[courseId], ...patch } }));
      if (typeof patch.price === "number") {
        setManagedCourses((prev) => {
          const existing = prev.find((x) => x.id === courseId);
          if (existing) {
            const updated: ManagedCourse = {
              ...existing,
              price: patch.price!,
              published: patch.published !== undefined ? patch.published : existing.published,
              updatedAt: new Date().toISOString(),
            };
            saveSupabaseCourse(updated).catch((err) => console.error("Error syncing course price to Supabase:", err));
            return prev.map((x) => (x.id === courseId ? updated : x));
          } else {
            const builtIn = getCourse(courseId);
            if (builtIn) {
              const now = new Date().toISOString();
              const created: ManagedCourse = {
                id: builtIn.id,
                title: builtIn.title,
                short: builtIn.short,
                desc: builtIn.desc,
                tag: builtIn.tag,
                level: builtIn.level,
                duration: builtIn.duration,
                price: patch.price!,
                oldPrice: builtIn.oldPrice,
                poster: builtIn.poster,
                video: builtIn.video,
                outcomes: builtIn.outcomes,
                requirements: builtIn.requirements,
                modules: builtIn.modules.map((m, idx) => ({ ...m, id: `m_${idx}` })),
                published: patch.published !== undefined ? patch.published : true,
                createdAt: now,
                updatedAt: now,
              };
              saveSupabaseCourse(created).catch((err) => console.error("Error syncing course price to Supabase:", err));
              return [created, ...prev];
            }
            return prev;
          }
        });
      } else if (patch.published !== undefined) {
        setManagedCourses((prev) => {
          const existing = prev.find((x) => x.id === courseId);
          if (existing) {
            const updated = { ...existing, published: patch.published!, updatedAt: new Date().toISOString() };
            saveSupabaseCourse(updated).catch((err) => console.error("Error syncing course status to Supabase:", err));
            return prev.map((x) => (x.id === courseId ? updated : x));
          }
          return prev;
        });
      }
    },
    issueCertificate: (userId, courseId) => {
      // 1. Ensure user has enrollment with all lessons marked completed
      const c = getCourse(courseId) || (managedCourses.find((m) => m.id === courseId) ? asCourse(managedCourses.find((m) => m.id === courseId)!) : undefined);
      const allLIds = c ? (c.modules ?? []).flatMap((m) => (m.lessons ?? []).map((l) => l.id)) : [];
      setAllEnrollments((prev) => {
        const existing = prev.find((e) => e.userId === userId && e.courseId === courseId);
        if (existing) {
          const updated = prev.map((e) =>
            e.id === existing.id
              ? { ...e, completedLessons: allLIds.length ? allLIds : e.completedLessons }
              : e
          );
          const found = updated.find((e) => e.id === existing.id);
          if (found) saveSupabaseEnrollment(found);
          return updated;
        }
        const newEnr: Enrollment = {
          id: uid("en"),
          userId,
          courseId,
          enrolledAt: new Date().toISOString(),
          completedLessons: allLIds,
        };
        saveSupabaseEnrollment(newEnr);
        return [...prev, newEnr];
      });

      // 2. Add passed quiz attempt
      const quiz = getCourseQuiz(courseId);
      const total = quiz?.questions.length ?? 10;
      const attempt: QuizAttempt = {
        id: uid("qa"),
        userId,
        courseId,
        score: 100,
        correct: total,
        total,
        passed: true,
        answers: {},
        createdAt: new Date().toISOString(),
      };
      setAttempts((prev) => [attempt, ...prev.filter((a) => !(a.userId === userId && a.courseId === courseId && a.passed))]);
    },
    revokeCertificate: (userId, courseId) => {
      setAttempts((prev) => prev.filter((a) => !(a.userId === userId && a.courseId === courseId && a.passed)));
    },
    isUserCertified: (userId, courseId) => {
      return attempts.some((a) => a.userId === userId && a.courseId === courseId && a.passed);
    },
    storeProducts,
    saveStoreProduct,
    deleteStoreProduct,
    affiliateProfiles,
    payoutRequests,
    affiliateCommissions,
    affiliateSettings,
    approvePayoutRequest,
    rejectPayoutRequest,
    updateAffiliateSettings,
  };

  const saveStudentOfTheWeek: Ctx["saveStudentOfTheWeek"] = useCallback(async (s) => {
    if (!s.studentName.trim()) return { ok: false, error: "Student name is required." };
    if (!s.track.trim()) return { ok: false, error: "Course track is required." };
    const now = new Date().toISOString();
    const sotwId = s.id || "sotw_active";
    const updated: StudentOfTheWeek = {
      ...s,
      id: sotwId,
      studentName: formatStudentName(s.studentName),
      track: s.track.trim(),
      weekPeriod: s.weekPeriod || `Week of ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}, 2026`,
      winRate: s.winRate || "88.0%",
      quizXP: s.quizXP || "1,000 XP",
      combatRank: s.combatRank || "Apex Master",
      weeklyReturn: s.weeklyReturn || "+20.0%",
      performanceReview: s.performanceReview || "Exceptional market analysis and execution consistency.",
      createdAt: now,
    };
    setStudentOfTheWeek(updated);
    write(K.studentOfTheWeek, updated);
    setStudentOfTheWeekHistory((prev) => [updated, ...prev.filter((x) => x.id !== updated.id)]);
    const res = await saveSupabaseSOTW(updated);
    if (!res.ok) {
      console.warn("Failed to persist SOTW to Supabase:", res.error);
      return { ok: false, error: res.error || "Failed to update spotlight in database." };
    }
    return { ok: true };
  }, []);

  const activityNotifications: ActivityNotification[] = useMemo(() => {
    const list: ActivityNotification[] = [];

    // 1. Registrations
    accounts.forEach((a) => {
      list.push({
        id: `notif_reg_${a.id}`,
        type: "registration",
        title: "New Student Registered",
        body: `${a.firstName} ${a.lastName} (${a.email}) created an account.`,
        timestamp: a.joined,
        link: "/admin/students",
        targetQuery: a.email || `${a.firstName} ${a.lastName}`,
        read: false,
      });
    });

    // 2. Payments & Refunds
    payments.forEach((p) => {
      const isRefund = p.status === "refunded";
      list.push({
        id: `notif_pay_${p.id}`,
        type: isRefund ? "refund" : "payment",
        title: isRefund ? "Payment Refunded" : "Payment Received",
        body: `${p.userName} paid ₦${p.amount.toLocaleString()} for ${p.courseTitle}.`,
        timestamp: p.createdAt,
        link: "/admin/payments",
        targetQuery: p.ref || p.userName,
        read: false,
      });
    });

    // 3. Blog submissions
    posts.forEach((p) => {
      list.push({
        id: `notif_post_${p.id}`,
        type: "article",
        title: p.status === "published" ? "Blog Article Published" : "New Article Draft",
        body: `"${p.title}" by ${p.authorName}.`,
        timestamp: p.createdAt,
        link: "/admin/posts",
        targetQuery: p.title,
        read: false,
      });
    });

    // 4. Team bios
    teamBios.forEach((b) => {
      list.push({
        id: `notif_bio_${b.id}`,
        type: "team_bio",
        title: "Team Member Bio Submission",
        body: `${b.name} submitted bio draft for review.`,
        timestamp: b.createdAt,
        link: "/admin/team",
        targetQuery: b.name,
        read: false,
      });
    });

    // 5. Service Enquiries & Job Applications
    enquiries.forEach((e) => {
      if (e.serviceSlug === "sys_discovery_survey" || e.serviceSlug === "__gamat_job_role__" || e.serviceSlug === "__gamat_user_streak__" || e.serviceSlug === "__gamat_user_combat__" || e.serviceSlug === "__gamat_affiliate_state__") return;
      if (e.serviceSlug === "__gamat_job_application__") {
        list.push({
          id: `notif_jobapp_${e.id}`,
          type: "enquiry",
          title: "New Job Application",
          body: `${e.name} applied for ${e.serviceTitle}.`,
          timestamp: e.createdAt,
          link: "/admin/jobs",
          targetQuery: e.ref || e.name || e.email,
          read: e.status !== "new",
        });
        return;
      }
      list.push({
        id: `notif_enq_${e.id}`,
        type: "enquiry",
        title: "New Service Enquiry",
        body: `${e.name} submitted an enquiry for ${e.serviceTitle}.`,
        timestamp: e.createdAt,
        link: "/admin/enquiries",
        targetQuery: e.ref || e.name || e.email,
        read: e.status !== "new",
      });
    });

    // 6. Event Registrations
    registrations.forEach((r) => {
      list.push({
        id: `notif_evreg_${r.id}`,
        type: "event_reg",
        title: "New Event Registration",
        body: `${r.name} registered for ${r.eventTitle}.`,
        timestamp: r.createdAt,
        link: "/admin/registrations",
        targetQuery: r.ticket || r.name || r.email,
        read: false,
      });
    });

    // Sort by timestamp descending
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [accounts, payments, posts, teamBios, enquiries, registrations]);

  const sendClubMessage: Ctx["sendClubMessage"] = useCallback(({ clubId, content, image, replyToId, replyToName }) => {
    if (!sessionId || !user) return { ok: false, error: "Sign in required to chat." };
    if (!content.trim() && !image) return { ok: false, error: "Write a message or upload an image." };
    const club = clubs.find((c) => c.id === clubId);
    if (!club) return { ok: false, error: "Club not found." };
    const member = club.members.find((m) => m.userId === user.id);
    if (!member) return { ok: false, error: "You must be a member of this club to participate in discussions." };

    const msg: ClubMessage = {
      id: uid("cm"),
      clubId,
      userId: user.id,
      userName: formatAccountName(user),
      userAvatar: user.avatar,
      userRole: member.role,
      content: content.trim(),
      image: image || undefined,
      likes: [],
      dislikes: [],
      emojis: {},
      replyToId,
      replyToName,
      createdAt: new Date().toISOString(),
    };
    setClubMessages((prev) => [msg, ...prev]);
    notifyMentionedUsers(msg.content, `Trading Club: ${club.name}`, "/#/fun");
    return { ok: true };
  }, [sessionId, user, clubs, notifyMentionedUsers]);

  const toggleClubMessageVote: Ctx["toggleClubMessageVote"] = useCallback((messageId, vote) => {
    if (!sessionId) return;
    setClubMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        const hasLiked = msg.likes.includes(sessionId);
        const hasDisliked = msg.dislikes.includes(sessionId);
        let nextLikes = msg.likes;
        let nextDislikes = msg.dislikes;

        if (vote === "like") {
          nextLikes = hasLiked ? msg.likes.filter((id) => id !== sessionId) : [...msg.likes, sessionId];
          nextDislikes = msg.dislikes.filter((id) => id !== sessionId);
        } else {
          nextDislikes = hasDisliked ? msg.dislikes.filter((id) => id !== sessionId) : [...msg.dislikes, sessionId];
          nextLikes = msg.likes.filter((id) => id !== sessionId);
        }
        return { ...msg, likes: nextLikes, dislikes: nextDislikes };
      })
    );
  }, [sessionId]);

  const toggleClubMessageEmoji: Ctx["toggleClubMessageEmoji"] = useCallback((messageId, emoji) => {
    if (!sessionId) return;
    setClubMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        const currentList = msg.emojis[emoji] ?? [];
        const hasEmoji = currentList.includes(sessionId);
        const nextList = hasEmoji
          ? currentList.filter((id) => id !== sessionId)
          : [...currentList, sessionId];
        return {
          ...msg,
          emojis: { ...msg.emojis, [emoji]: nextList },
        };
      })
    );
  }, [sessionId]);

  const saveCoupon: Ctx["saveCoupon"] = useCallback((c) => {
    const code = c.code.trim().toUpperCase();
    if (!code) return { ok: false, error: "Coupon code is required." };
    if (c.discountPercent <= 0 || c.discountPercent > 100) return { ok: false, error: "Discount must be between 1% and 100%." };

    setCoupons((prev) => {
      const existing = prev.find((x) => x.id === c.id || x.code.trim().toUpperCase() === code);
      let nextList: Coupon[];
      if (existing) {
        const updated: Coupon = {
          ...existing,
          ...c,
          id: existing.id,
          code,
        };
        saveSupabaseCoupon(updated);
        nextList = prev.map((x) => (x.id === existing.id ? updated : x));
      } else {
        const newCoupon: Coupon = {
          ...c,
          id: uid("cp"),
          code,
          usedCount: 0,
          createdAt: new Date().toISOString(),
        };
        saveSupabaseCoupon(newCoupon);
        nextList = [newCoupon, ...prev];
      }
      write(K.coupons, nextList);
      return nextList;
    });
    return { ok: true };
  }, []);

  const deleteCoupon: Ctx["deleteCoupon"] = useCallback((id) => {
    addDeletedCouponId(id);
    setCoupons((prev) => {
      const nextList = prev.filter((c) => c.id !== id);
      write(K.coupons, nextList);
      return nextList;
    });
    deleteSupabaseCoupon(id);
  }, []);

  const validateCoupon: Ctx["validateCoupon"] = useCallback((code, target = "all", productId) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return { ok: false, error: "Enter a coupon code." };
    const found = coupons.find((c) => c.code.trim().toUpperCase() === clean);
    if (!found) return { ok: false, error: "Invalid coupon code." };
    if (found.status !== "active") return { ok: false, error: "This coupon is no longer active." };
    if (found.usedCount >= found.maxUses) return { ok: false, error: "This coupon has reached its maximum redemptions." };
    if (found.expiryDate) {
      const expiryEnd = new Date(
        found.expiryDate.includes("T") ? found.expiryDate : `${found.expiryDate}T23:59:59.999`
      ).getTime();
      if (!Number.isNaN(expiryEnd) && expiryEnd < Date.now()) {
        return { ok: false, error: "This coupon has expired." };
      }
    }

    // 1. Single product coupon restriction
    if (found.applicableTo === "single_product") {
      if (!productId) {
        return {
          ok: false,
          error: `This coupon is exclusively valid for ${found.targetProductTitle || "a specific product"}.`,
        };
      }
      const cleanProdId = productId.replace(/^store-/, "").trim().toLowerCase();
      const cleanTargetId = (found.targetProductId || "").replace(/^store-/, "").trim().toLowerCase();
      if (cleanProdId !== cleanTargetId) {
        return {
          ok: false,
          error: `This coupon is only valid for "${found.targetProductTitle || found.targetProductId || "a different product"}".`,
        };
      }
      return { ok: true, coupon: found, discountPercent: found.discountPercent };
    }

    // 2. Category restriction check
    if (
      found.applicableTo !== "all" &&
      target !== "all" &&
      found.applicableTo !== target &&
      !(target === "courses" && found.applicableTo === "services")
    ) {
      const targetLabel =
        found.applicableTo === "store"
          ? "Store products & tools"
          : found.applicableTo === "courses"
          ? "Courses & Mentorships"
          : found.applicableTo === "services"
          ? "Services & Consulting"
          : found.applicableTo === "events"
          ? "Live Events"
          : found.applicableTo;
      return { ok: false, error: `This coupon is only valid for ${targetLabel}.` };
    }

    return { ok: true, coupon: found, discountPercent: found.discountPercent };
  }, [coupons]);

  const addReview: Ctx["addReview"] = useCallback((d) => {
    if (!user) return { ok: false, error: "Please log in or create an account to post a review." };
    if (!d.comment.trim()) return { ok: false, error: "Please write a comment for your review." };

    const defaultLoc = user.country ? `${user.country}` : "Lagos, Nigeria";
    const rev: ReviewItem = {
      id: uid("rev"),
      userId: user.id,
      userName: formatAccountName(user),
      userAvatar: user.avatar,
      userLocation: d.userLocation?.trim() || defaultLoc,
      targetType: d.targetType,
      targetId: d.targetId,
      targetTitle: d.targetTitle,
      rating: Math.min(5, Math.max(1, d.rating)),
      comment: d.comment.trim(),
      createdAt: new Date().toISOString(),
    };

    setReviews((prev) => [rev, ...prev]);
    saveSupabaseReview(rev);
    void sendReviewSubmittedEmail({
      userName: formatAccountName(user),
      userEmail: user.email,
      targetType: d.targetType,
      targetTitle: d.targetTitle,
      rating: rev.rating,
      comment: rev.comment,
    });
    return { ok: true, review: rev };
  }, [user]);

  const value: Ctx = {
    user, isAuthed: !!user, isAdmin: user?.role === "admin", authLoading, authError,
    login, signup, markEmailVerified, logout, savedAccounts, switchAccount, removeSavedAccount, updateProfile,
    enrollments: myEnrollments, isEnrolled, getEnrollment, enroll,
    toggleLesson, setLastLesson, progressOf, stats,
    priceOf, courseSettings,
    recordPayment, myPayments,
    events: publicEvents, pastEvents, allEvents: events, seatsLeft, canRegisterForEvent, registerForEvent,
    saveRegistrationSurvey, saveRegistrationFeedback, confirmEventSeat, checkInWithCode, findRegistration, myRegistrations, cancelRegistration,
    isStaff: user?.role === "staff",
    can, permissions,
    attempts: myAttempts, submitAttempt, bestAttempt, hasPassedQuiz,
    certificateFee: CERTIFICATE_FEE, isCourseEnrolledOrPaid, isCertificateUnlocked, isCertificatePendingPayment, payCertificateFee,
    customQuizzes, getCourseQuiz, saveCourseQuiz, deleteCourseQuiz,
    posts, myPosts, publishedPosts, savePost, deletePost, setPostStatus,
    news, publishedNews, saveNews, deleteNews,
    outlooks, publishedOutlooks, saveOutlook, deleteOutlook,
    managedCourses, saveManagedCourse, deleteManagedCourse,
    combat, placeCombatPrediction, resolveCombatPredictions, combatLeaderboard,
    giveaways, publishedGiveaways, saveGiveaway, deleteGiveaway,
    teamProfiles, publishedTeam, saveTeamProfile, deleteTeamProfile,
    teamBios, submitTeamBio, reviewTeamBio, deleteTeamBio,
    submitEnquiry,
    clubs, userClub, createClub, joinClub, leaveClub,
    clubMessages, sendClubMessage, toggleClubMessageVote, toggleClubMessageEmoji,
    studentOfTheWeek, studentOfTheWeekHistory, saveStudentOfTheWeek,
    reviews, addReview,
    activityNotifications,
    coupons, saveCoupon, deleteCoupon, validateCoupon,
    forum,
    storeProducts,
    publishedStoreProducts,
    saveStoreProduct,
    deleteStoreProduct,
    myStorePurchases,
    hasPurchasedProduct,
    affiliateProfiles,
    payoutRequests,
    affiliateCommissions,
    affiliateSettings,
    myAffiliateProfile,
    updateMyAffiliateProfile,
    requestPayout,
    recordReferralClick,
    approvePayoutRequest,
    rejectPayoutRequest,
    updateAffiliateSettings,
    admin,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export { COURSES, DEFAULT_EVENTS };
