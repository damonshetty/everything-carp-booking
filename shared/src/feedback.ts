// Pilot feedback form for venues (TEST). Copy and checks shared by the web dashboard and the Expo app.
export type Recommend = 'yes' | 'maybe' | 'no';
export type FeedbackForm = { ease: number | null; confusing: string; missing: string; recommend: Recommend | null; comments: string };
export const FEEDBACK_EMPTY: FeedbackForm = { ease: null, confusing: '', missing: '', recommend: null, comments: '' };
export const FEEDBACK_LIMITS = { confusing: 2000, missing: 2000, comments: 4000 } as const;
export const FEEDBACK_COPY = {
  title: 'How are we doing?',
  intro: "You're one of our first venues, so your thoughts really help. It takes about a minute. Only the Everything Carp team sees your answers.",
  ease: 'How easy was it to set up? (1 = hard, 5 = easy)',
  confusing: 'Was anything confusing?',
  missing: "Is there anything you'd like that isn't there yet?",
  recommend: 'Would you recommend Everything Carp to another venue?',
  recommendOpts: [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']] as [Recommend, string][],
  comments: 'Anything else? (optional)',
  send: 'Send feedback',
  thanks: "Thanks, that's really helpful. We read every reply.",
  again: 'Send more feedback',
} as const;
export function feedbackError(f: FeedbackForm): string | null {
  if (!f.ease || f.ease < 1 || f.ease > 5 || !Number.isInteger(f.ease)) return 'Pick a number from 1 to 5 for how easy setup was.';
  if (!f.recommend) return 'Let us know if you would recommend us (yes, maybe or no).';
  for (const k of ['confusing', 'missing', 'comments'] as const) if (f[k].trim().length > FEEDBACK_LIMITS[k]) return `That answer is a bit long. Please keep it under ${FEEDBACK_LIMITS[k]} characters.`;
  return null;
}
export const feedbackArgs = (venueId: number, f: FeedbackForm) => ({ p_venue: venueId, p_ease: f.ease, p_confusing: f.confusing.trim(), p_missing: f.missing.trim(), p_recommend: f.recommend, p_comments: f.comments.trim() });
export function feedbackReply(data: any, error: any): { ok: boolean; text: string } {
  if (error) return { ok: false, text: "Sorry, that didn't send. Please try again in a moment." };
  if (data?.ok) return { ok: true, text: FEEDBACK_COPY.thanks };
  const r = data?.reason; return { ok: false, text: r === 'too_many' ? "You've sent a lot of feedback this hour. Please try again later." : r === 'too_long' ? 'One of your answers is a bit long. Please shorten it.' : 'Please answer the 1 to 5 question and the recommend question.' };
}
