import { requireSupabaseClient, supabase } from '../lib/supabaseClient';
import type { SiteRatingSummary } from '../types/expansion';

const SUBMISSION_COOLDOWN_MS = 15_000;
const lastSubmitTimestamps = new Map<string, number>();

function assertNotSpamming(channel: string): void {
  const now = Date.now();
  const prev = lastSubmitTimestamps.get(channel) ?? 0;
  const elapsed = now - prev;
  if (elapsed < SUBMISSION_COOLDOWN_MS) {
    const waitSec = Math.ceil((SUBMISSION_COOLDOWN_MS - elapsed) / 1000);
    throw new Error(
      `Please wait ${waitSec}s before sending another submission.`
    );
  }
}

function markSubmitted(channel: string): void {
  lastSubmitTimestamps.set(channel, Date.now());
}

async function getOptionalUserId(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function fetchSiteRatingSummary(): Promise<SiteRatingSummary> {
  if (!supabase) {
    return { totalRatings: 0, averageRating: null };
  }
  const { data, error } = await supabase.rpc('get_site_rating_summary');
  if (error || !data) {
    return { totalRatings: 0, averageRating: null };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return {
    totalRatings: Number(row?.total_ratings ?? 0),
    averageRating:
      row?.average_rating !== null && row?.average_rating !== undefined
        ? Number(row.average_rating)
        : null,
  };
}

export async function submitSiteRating(params: {
  rating: number;
  comment?: string;
}): Promise<void> {
  assertNotSpamming('rating');
  const client = requireSupabaseClient();
  const userId = await getOptionalUserId();

  if (params.rating < 1 || params.rating > 5) {
    throw new Error('Please select a star rating between 1 and 5.');
  }

  const { error } = await client.from('site_ratings').insert({
    user_id: userId,
    rating: Math.round(params.rating),
    comment: params.comment?.trim() || null,
  });

  if (error) {
    console.error('[SiteRating] Submission failed:', error);
    throw new Error(error.message || 'Unable to submit rating.');
  }
  markSubmitted('rating');
}

export async function submitSuggestion(params: {
  category: string;
  suggestion: string;
}): Promise<void> {
  assertNotSpamming('suggestion');
  const client = requireSupabaseClient();
  const userId = await getOptionalUserId();

  const clean = params.suggestion.trim();
  if (clean.length < 3) {
    throw new Error('Please write at least a few words for your suggestion.');
  }

  const { error } = await client.from('suggestions').insert({
    user_id: userId,
    category: params.category.trim() || 'General improvements',
    suggestion: clean,
  });

  if (error) {
    console.error('[Suggestion] Submission failed:', error);
    throw new Error(error.message || 'Unable to submit suggestion.');
  }
  markSubmitted('suggestion');
}

export async function submitCombinedFeedback(params: {
  name?: string;
  email?: string;
  feedbackType: string;
  rating?: number | null;
  opinion?: string;
  suggestion?: string;
  comments?: string;
  anonymous?: boolean;
}): Promise<void> {
  assertNotSpamming('feedback');
  const client = requireSupabaseClient();
  const userId = params.anonymous ? null : await getOptionalUserId();

  const hasContent =
    Boolean(params.opinion?.trim()) ||
    Boolean(params.suggestion?.trim()) ||
    Boolean(params.comments?.trim()) ||
    Boolean(params.rating);

  if (!hasContent) {
    throw new Error(
      'Please provide a rating, opinion, suggestion, or comment before submitting.'
    );
  }

  const { error } = await client.from('feedback').insert({
    user_id: userId,
    name: params.anonymous ? null : params.name?.trim() || null,
    email: params.anonymous ? null : params.email?.trim() || null,
    feedback_type: params.feedbackType.trim() || 'General Feedback',
    rating: params.rating && params.rating >= 1 && params.rating <= 5 ? params.rating : null,
    opinion: params.opinion?.trim() || null,
    suggestion: params.suggestion?.trim() || null,
    comments: params.comments?.trim() || null,
  });

  if (error) {
    console.error('[Feedback] Submission failed:', error);
    throw new Error(error.message || 'Unable to submit feedback.');
  }
  markSubmitted('feedback');
}

export async function submitBugReport(params: {
  title: string;
  category: string;
  description: string;
  stepsToReproduce?: string;
  expectedBehavior?: string;
  actualBehavior?: string;
  deviceInfo?: string;
  attachmentNote?: string;
}): Promise<void> {
  assertNotSpamming('bug');
  const client = requireSupabaseClient();
  const userId = await getOptionalUserId();

  if (params.title.trim().length < 3) {
    throw new Error('Please provide a short issue title (at least 3 characters).');
  }
  if (params.description.trim().length < 5) {
    throw new Error('Please describe the issue in a bit more detail.');
  }

  const { error } = await client.from('bug_reports').insert({
    user_id: userId,
    title: params.title.trim(),
    category: params.category.trim() || 'Other',
    description: params.description.trim(),
    steps_to_reproduce: params.stepsToReproduce?.trim() || null,
    expected_behavior: params.expectedBehavior?.trim() || null,
    actual_behavior: params.actualBehavior?.trim() || null,
    device_info: params.deviceInfo?.trim() || null,
    attachment_note: params.attachmentNote?.trim() || null,
  });

  if (error) {
    console.error('[BugReport] Submission failed:', error);
    throw new Error(error.message || 'Unable to submit bug report.');
  }
  markSubmitted('bug');
}

export async function submitSupportRequest(params: {
  name?: string;
  email?: string;
  category: string;
  message: string;
  attachmentNote?: string;
}): Promise<void> {
  assertNotSpamming('support');
  const client = requireSupabaseClient();
  const userId = await getOptionalUserId();

  if (params.message.trim().length < 5) {
    throw new Error('Please write your support message (at least 5 characters).');
  }

  const { error } = await client.from('support_requests').insert({
    user_id: userId,
    name: params.name?.trim() || null,
    email: params.email?.trim() || null,
    category: params.category.trim() || 'General Help',
    message: params.message.trim(),
    attachment_note: params.attachmentNote?.trim() || null,
  });

  if (error) {
    console.error('[SupportRequest] Submission failed:', error);
    throw new Error(error.message || 'Unable to submit support request.');
  }
  markSubmitted('support');
}
