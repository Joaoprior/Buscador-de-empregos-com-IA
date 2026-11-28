import { z } from 'zod';

const list = z.array(z.string()).default([]);

export const analysisSchema = z.object({
  matchScore: z.coerce.number(),
  matchedSkills: list,
  partialSkills: list,
  missingSkills: list,
  requiredMet: list,
  requiredUnmet: list,
  strengths: list,
  gaps: list,
  studyTechs: list,
  recommendations: list,
  applicationTips: list,
  interviewTips: list,
  applicationRecommendation: z.string().default('Avaliar'),
  jobSummary: z.string().default(''),
  explanation: z.string(),
});
export type AnalysisResult = z.infer<typeof analysisSchema>;

const q = z.object({ question: z.string(), hint: z.string().default('') });
export const interviewPrepSchema = z.object({
  technicalQuestions: z.array(q).default([]),
  behavioralQuestions: z.array(q).default([]),
  technologyQuestions: z.array(q).default([]),
  suggestedAnswers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
  concepts: z.array(z.object({ name: z.string(), explanation: z.string() })).default([]),
  checklist: list,
  preInterviewStudyPlan: list,
});

export const feedbackSchema = z.object({
  score: z.coerce.number().min(0).max(10),
  strengths: list,
  improvements: list,
  suggestedRewrite: z.string().default(''),
});

export const studyContentSchema = z.object({
  items: z.array(z.object({
    technology: z.string(),
    reason: z.string().default(''),
    resources: list,
    exercises: list,
    project: z.string().default(''),
    estimatedWeeks: z.coerce.number().int().min(1).max(26).default(2),
  })).default([]),
});

export const resumeSchema = z.object({
  summary: z.string().default(''),
  experiences: z.array(z.object({
    company: z.string(), role: z.string(), startDate: z.string().nullable().default(null),
    endDate: z.string().nullable().default(null), description: z.string().default(''),
  })).default([]),
  education: z.array(z.object({
    institution: z.string(), course: z.string(), status: z.string().nullable().default(null), endDate: z.string().nullable().default(null),
  })).default([]),
  projects: z.array(z.object({
    name: z.string(), description: z.string().default(''), techs: list, url: z.string().nullable().default(null),
  })).default([]),
  skills: z.array(z.object({ name: z.string(), kind: z.enum(['technical', 'soft']).default('technical') })).default([]),
  languages: z.array(z.object({ name: z.string(), level: z.string().nullable().default(null) })).default([]),
  certifications: z.array(z.object({
    name: z.string(), issuer: z.string().nullable().default(null), year: z.coerce.number().int().nullable().default(null),
  })).default([]),
});
