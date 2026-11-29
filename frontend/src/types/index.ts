export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type Level = 'estagio' | 'junior' | 'pleno' | 'senior';
export interface User { id: number; name: string; email: string; isDemo?: boolean }

export interface Job {
  id: number; source: string; title: string; company: string; location: string | null; workMode: WorkMode | null;
  level: Level | null; contractType: string | null; postedAt: string | null; url: string;
  salaryMin: number | null; salaryMax: number | null; currency: string | null; techs: string[];
  summary?: string; description?: string; matchScore: number | null; matchLevel: string | null; saved: boolean; isNew: boolean;
}
export interface Paged<T> { items: T[]; page: number; pageSize: number; total: number; totalPages: number }
export interface ProviderReport { name: string; status: 'ok' | 'error' | 'skipped'; found: number; inserted: number; error?: string; warnings?: string[] }
export interface SearchReport { found: number; inserted: number; duplicates?: number; providers: ProviderReport[] }
export interface ProviderInfo { name: string; label: string; configured: boolean; requiresIdentifiers: boolean }

export interface Analysis {
  matchScore: number; matchLevel: string; matchedSkills: string[]; partialSkills: string[]; missingSkills: string[];
  requiredMet: string[]; requiredUnmet: string[]; strengths: string[]; gaps: string[]; studyTechs: string[];
  recommendations: string[]; applicationTips: string[]; interviewTips: string[]; applicationRecommendation: string;
  jobSummary: string; explanation: string; cached?: boolean; analyzedAt?: string;
}
export interface Question { question: string; hint: string }
export interface InterviewPrep {
  technicalQuestions: Question[]; behavioralQuestions: Question[]; technologyQuestions: Question[];
  suggestedAnswers: { question: string; answer: string }[]; concepts: { name: string; explanation: string }[];
  checklist: string[]; preInterviewStudyPlan: string[];
}
export interface Feedback { score: number; strengths: string[]; improvements: string[]; suggestedRewrite: string }
export interface JobDetailResponse { job: Job; analysis: Analysis | null; application: { id: number; status: string } | null; interviewPrep: InterviewPrep | null }

export const STATUSES = ['interessado', 'salvo', 'quero_candidatar', 'candidatado', 'teste_tecnico', 'entrevista', 'aprovado', 'rejeitado', 'encerrado'] as const;
export type AppStatus = (typeof STATUSES)[number];
export interface Contact { name: string; role?: string; email?: string; phone?: string }
export interface Application {
  id: number; jobId: number | null; jobTitle: string; company: string; url: string | null; status: AppStatus; position: number;
  appliedAt: string | null; salaryOffered: number | null; notes: string | null; contacts: Contact[]; isDemo: boolean;
}
export interface ApplicationDetail extends Application {
  history: { from: string | null; to: string; note: string | null; at: string }[];
  events: { id: number; scheduledAt: string; kind: string; location: string | null; notes: string | null }[];
  reminders: { id: number; text: string; dueAt: string; done: boolean }[];
}
export interface Reminder { id: number; text: string; dueAt: string; done: boolean; applicationId: number | null; jobTitle: string | null; company: string | null }

export interface Skill { name: string; kind: 'technical' | 'soft'; level: 'declared' | 'practiced' | 'proven'; evidence?: string | null }
export interface Profile {
  user: User; summary: string; desiredRoles: string[]; desiredTechs: string[]; locations: string[]; workModes: WorkMode[];
  contractTypes: string[]; salaryMin: number | null; salaryMax: number | null;
  experiences: { company: string; role: string; startDate: string | null; endDate: string | null; description: string }[];
  education: { institution: string; course: string; status: string | null; endDate: string | null }[];
  projects: { name: string; description: string; techs: string[]; url: string | null }[];
  skills: Skill[]; languages: { name: string; level: string | null }[];
  certifications: { name: string; issuer: string | null; year: number | null }[];
}
export type ProfileForm = Omit<Profile, 'user'>;

export interface DashboardData {
  stats: { totalJobs: number; newJobs: number; savedJobs: number; applicationsSent: number; interviews: number; inProgress: number; recommended: number; returnRate: number };
  charts: { applicationsTimeline: { date: string; total: number }[]; applicationsByStatus: { status: string; total: number }[]; jobsByTech: { tech: string; total: number }[] };
  recentJobs: Job[]; bestJobs: Job[];
  automation: { status: string; trigger: string; found: number; new: number; analyzed: number; notified: number; errors: string[]; startedAt: string; finishedAt: string | null } | null;
  alerts: { type: string; text: string; jobId?: number }[];
  recentActivity: { jobTitle: string; company: string; from: string | null; to: string; at: string }[];
}

export interface StudyItem {
  id: number; technology: string; priority: 'alta' | 'media' | 'baixa'; reason: string | null; frequency: number;
  content: { resources: string[]; exercises: string[]; project: string; estimatedWeeks: number } | null;
  progress: number; status: 'pendente' | 'em_andamento' | 'concluido'; startedAt: string | null; targetDate: string | null;
}
export interface StudyPlan { id: number; title: string; analysesConsidered: number; createdAt: string; items: StudyItem[] }

export interface AutomationSettings {
  enabled: boolean; frequencyHours: number; keywords: string[]; roles: string[]; locations: string[]; workModes: WorkMode[];
  sources: string[]; greenhouseTokens: string[]; leverSites: string[]; levels: Level[]; brazilOnly: boolean; minMatch: number; maxAnalyze: number; notifyTelegram: boolean; notifyMinMatch: number;
}
export interface AutomationRun { id: number; trigger: string; status: string; found: number; new: number; analyzed: number; notified: number; errors: string[]; startedAt: string; finishedAt: string | null }
export interface AppNotification { id: number; type: string; title: string; body: string; jobId: number | null; telegramStatus: string; read: boolean; createdAt: string }
export interface IntegrationStatus {
  gemini: { configured: boolean; model: string }; adzuna: { configured: boolean };
  telegram: { botConfigured: boolean; linked: boolean; enabled: boolean };
}
