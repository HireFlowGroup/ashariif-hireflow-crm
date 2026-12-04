import "server-only";

import { randomUUID } from "node:crypto";

import type {
  OutreachStudioGenerateRequest,
  OutreachStudioGenerateResult,
  OutreachStudioLocale,
  OutreachStudioTone,
} from "@/features/outreach-studio/domain/types";
import type { OutreachStudioContext } from "@/features/outreach-studio/services/outreach-studio-context.service";
import type { CandidateCommunicationChannel } from "@/features/candidate-communications/domain/types";

function greeting(locale: OutreachStudioLocale, name: string): string {
  const first = name.split(" ")[0] ?? name;
  switch (locale) {
    case "en":
      return `Hello ${first},`;
    case "ar":
      return `مرحباً ${first}،`;
    default:
      return `Beste ${first},`;
  }
}

function toneIntro(tone: OutreachStudioTone, locale: OutreachStudioLocale): string {
  if (locale === "en") {
    if (tone === "direct") return "I'll keep this brief.";
    if (tone === "warm") return "I hope you are doing well.";
    return "I am reaching out regarding an opportunity that may fit your background.";
  }
  if (locale === "ar") {
    if (tone === "direct") return "سأكون مختصراً.";
    if (tone === "warm") return "أتمنى أن تكون بخير.";
    return "أتواصل معك بخصوص فرصة قد تناسب خبرتك.";
  }
  if (tone === "direct") return "Ik houd het kort.";
  if (tone === "warm") return "Ik hoop dat alles goed met je gaat.";
  return "Ik neem contact op over een mogelijk passende kans.";
}

function signaturePlaceholder(locale: OutreachStudioLocale): string {
  switch (locale) {
    case "en":
      return "[Your name / HireFlow]";
    case "ar":
      return "[اسمك / HireFlow]";
    default:
      return "[Uw naam / HireFlow]";
  }
}

function buildFacts(ctx: OutreachStudioContext): string[] {
  const facts: string[] = [];
  if (ctx.role) facts.push(`role:${ctx.role}`);
  if (ctx.employer) facts.push(`employer:${ctx.employer}`);
  if (ctx.location) facts.push(`location:${ctx.location}`);
  if (ctx.skills.length > 0) facts.push(`skills:${ctx.skills.slice(0, 5).join(", ")}`);
  if (ctx.companyName) facts.push(`company:${ctx.companyName}`);
  facts.push(`vacancy:${ctx.vacancyTitle}`);
  if (ctx.vacancyLocation) facts.push(`vacancy_location:${ctx.vacancyLocation}`);
  return facts;
}

export function generateOutreachStudioMessage(
  ctx: OutreachStudioContext,
  request: Pick<OutreachStudioGenerateRequest, "channel" | "locale" | "tone">,
): OutreachStudioGenerateResult {
  const factsUsed = buildFacts(ctx);
  const warnings = [
    "Geen automatische verzending — concept alleen.",
    "Alleen feiten uit het kandidaatprofiel en vacature zijn gebruikt.",
  ];

  if (!ctx.role && !ctx.employer && !ctx.summary) {
    warnings.push("Beperkte profielinformatie — geen functie- of werkgeversclaims toegevoegd.");
  }

  const vacancyLine =
    request.locale === "en"
      ? `We are hiring for "${ctx.vacancyTitle}"${ctx.vacancyLocation ? ` (${ctx.vacancyLocation})` : ""}${ctx.companyName ? ` at ${ctx.companyName}` : ""}.`
      : request.locale === "ar"
        ? `لدينا شاغر: «${ctx.vacancyTitle}»${ctx.vacancyLocation ? ` (${ctx.vacancyLocation})` : ""}${ctx.companyName ? ` لدى ${ctx.companyName}` : ""}.`
        : `We zoeken voor de vacature "${ctx.vacancyTitle}"${ctx.vacancyLocation ? ` (${ctx.vacancyLocation})` : ""}${ctx.companyName ? ` bij ${ctx.companyName}` : ""}.`;

  const profileLines: string[] = [];
  if (ctx.role && ctx.employer) {
    profileLines.push(
      request.locale === "en"
        ? `Your profile shows you work as ${ctx.role} at ${ctx.employer}.`
        : request.locale === "ar"
          ? `يظهر ملفك أنك تعمل كـ ${ctx.role} لدى ${ctx.employer}.`
          : `In je profiel staat dat je als ${ctx.role} werkzaam bent bij ${ctx.employer}.`,
    );
  } else if (ctx.role) {
    profileLines.push(
      request.locale === "en"
        ? `Your profile lists your current role as ${ctx.role}.`
        : request.locale === "ar"
          ? `ملفك يذكر دورك الحالي: ${ctx.role}.`
          : `Je profiel vermeldt je huidige rol als ${ctx.role}.`,
    );
  }

  if (ctx.skills.length > 0) {
    const list = ctx.skills.slice(0, 4).join(", ");
    profileLines.push(
      request.locale === "en"
        ? `Relevant skills on file: ${list}.`
        : request.locale === "ar"
          ? `مهارات مسجلة: ${list}.`
          : `Genoteerde vaardigheden: ${list}.`,
    );
  }

  const cta =
    request.channel === "linkedin_manual"
      ? request.locale === "en"
        ? "Would you be open to a short, no-pressure chat?"
        : request.locale === "ar"
          ? "هل تود محادثة قصيرة دون أي التزام؟"
          : "Sta je open voor een kort, vrijblijvend gesprek?"
      : request.locale === "en"
        ? "May I share more details by email?"
        : request.locale === "ar"
          ? "هل يمكنني إرسال مزيد من التفاصيل عبر البريد؟"
          : "Mag ik meer details per e-mail met je delen?";

  const subject =
    request.locale === "en"
      ? `${ctx.vacancyTitle} — introduction`
      : request.locale === "ar"
        ? `${ctx.vacancyTitle} — تواصل`
        : `${ctx.vacancyTitle} — kennismaking`;

  const bodyParts = [
    greeting(request.locale, ctx.candidateName),
    "",
    toneIntro(request.tone, request.locale),
    vacancyLine,
    ...profileLines,
    "",
    cta,
    "",
    request.locale === "en" ? "Kind regards," : request.locale === "ar" ? "مع التحية،" : "Met vriendelijke groet,",
    signaturePlaceholder(request.locale),
  ];

  if (ctx.priorSubjects.length > 0) {
    warnings.push("Eerdere communicatie is meegenomen als context (geen herhaling in tekst).");
  }

  const bodyText =
    request.channel === "linkedin_manual" && bodyParts.length > 8
      ? bodyParts.filter((_, i) => i !== 2).join("\n")
      : bodyParts.join("\n");

  return {
    subject,
    bodyText,
    factsUsed,
    warnings,
    provider: "mock",
    generationId: randomUUID(),
  };
}

export function isOutreachStudioLlmEnabled(): boolean {
  return process.env.OUTREACH_STUDIO_ALLOW_LLM === "true" && false;
}

export type { CandidateCommunicationChannel };