// Pilot feedback form for venues (TEST). Saved to venue_feedback via submit_venue_feedback; nothing is emailed or messaged.
import { useState } from 'react'; import { Text, View } from 'react-native';
import { FEEDBACK_COPY as T, FEEDBACK_EMPTY, FEEDBACK_LIMITS, feedbackArgs, feedbackError, feedbackReply, type FeedbackForm } from '@shared';
import { Btn, Card, Chip, Err, Field, H2, Muted, Ok, s, MIN_TAP } from '@/src/components/ui'; import { sb } from '@/src/lib/sb'; import * as hap from '@/src/lib/haptics';
export function FeedbackCard({ venueId }: { venueId: number }) {
  const [f, setF] = useState<FeedbackForm>(FEEDBACK_EMPTY); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const upd = (x: FeedbackForm) => { setF(x); if (msg && !msg.ok) setMsg(null); };
  async function send() { const e = feedbackError(f); if (e) { hap.fail(); return setMsg({ ok: false, text: e }); } setBusy(true);
    const { data, error } = await sb().rpc('submit_venue_feedback', feedbackArgs(venueId, f)); setBusy(false); const r = feedbackReply(data, error); setMsg(r);
    if (r.ok) { hap.success(); setDone(true); setF(FEEDBACK_EMPTY); } else hap.fail(); }
  const area = (k: 'confusing' | 'missing' | 'comments', label: string) => <View style={{ marginTop: 8 }}><Text style={[s.t, { fontWeight: '700' }]}>{label}</Text>
    <Field label={label} testID={'fb-' + k} multiline maxLength={FEEDBACK_LIMITS[k]} value={f[k]} onChangeText={t => upd({ ...f, [k]: t })} style={{ minHeight: 72, textAlignVertical: 'top', borderColor: '#767676' }} /></View>;
  return <Card testID="fb-card"><H2>{T.title}</H2><Muted>{T.intro}</Muted>
    {done ? <><Ok testID="fb-msg" text={msg?.text || T.thanks} /><Btn testID="fb-again" kind="secondary" title={T.again} onPress={() => { setDone(false); setMsg(null); }} /></> : <>
      <Text style={[s.t, { fontWeight: '700', marginTop: 8 }]}>{T.ease}</Text>
      <View style={s.row}>{[1, 2, 3, 4, 5].map(n => <Chip key={n} testID={'fb-ease-' + n} title={String(n)} label={`Ease of setup ${n} out of 5`} on={f.ease === n} onPress={() => upd({ ...f, ease: n })} radio style={{ minWidth: MIN_TAP, alignItems: 'center' }} />)}</View>
      {area('confusing', T.confusing)}{area('missing', T.missing)}
      <Text style={[s.t, { fontWeight: '700', marginTop: 8 }]}>{T.recommend}</Text>
      <View style={s.row}>{T.recommendOpts.map(([k, l]) => <Chip key={k} testID={'fb-rec-' + k} title={l} label={`Recommend: ${l}`} on={f.recommend === k} onPress={() => upd({ ...f, recommend: k })} radio />)}</View>
      {area('comments', T.comments)}
      <Btn testID="fb-send" title={busy ? 'Sending…' : T.send} busy={busy} onPress={send} />
      {msg && !msg.ok ? <Err testID="fb-msg" text={msg.text} /> : null}</>}
  </Card>;
}
