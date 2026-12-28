// src/pages/DayLog.jsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, Heading, Text } from 'grommet'
import DotRail from '../components/DotRail'
import MoodSlider from '../components/MoodSlider'
import BottomNav from '../components/BottomNav'
import BigTextArea from '../components/BigTextArea'
import API from '../api'
import { useLocation, useNavigate } from 'react-router-dom'
import { localISODate } from '../lib/date'
import { readDay, saveDay } from '../dayLog'



const RAIL_W = 36;              // px, thin rail
const HEADER_PX = 116;          // offset where rail should start (below banner + heading)
const BOTTOM_NAV_PX = 72;       // your bottom bar

function todaysGratitudeCount() {
  const d = new Date()
  const key = `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`
  let hash = 0; for (let i=0;i<key.length;i++) hash = (hash*31 + key.charCodeAt(i)) % 1000
  return 2 + (hash % 3)
}

function visibleRatio(el, container) {
  if (!el || !container) return 0
  const er = el.getBoundingClientRect()
  const cr = container.getBoundingClientRect()
  const top = Math.max(er.top, cr.top)
  const bottom = Math.min(er.bottom, cr.bottom)
  const visible = Math.max(0, bottom - top)
  const total = er.height || 1
  return visible / total
}

function computeDarkCount(sections, container, prevDark) {
  // Find the lowest section with >= 85% visible
  let lastIdx = -1
  sections.forEach((s, idx) => {
    const ratio = visibleRatio(s.ref.current, container)
    if (ratio >= 0.85) lastIdx = idx
  })
  if (lastIdx >= 0) return lastIdx   // darken up to (lastIdx - 1) in your DotRail logic

  // Fallback: if none qualify, keep previous value so dots never "disappear"
  return prevDark
}

export default function DayLog() {
  const { key, state } = useLocation()
  return <SelectedDay key={key} day={state?.day} isHistoric={Boolean(state?.historic)} />
}

function SelectedDay({ day, isHistoric }) {
  // Pin the day across midnight. History state is not an entry snapshot.
  const [dayISO] = useState(() => day || localISODate())
  const [snapshot, setSnapshot] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let active = true
    readDay(API, dayISO)
      .then(result => { if (active) setSnapshot(result) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [dayISO, attempt])
  if (!snapshot) return (
    <Box pad="medium" gap="small">
      <Text role="status">{failed ? 'Could not load this journal entry.' : 'Loading journal…'}</Text>
      {failed && <Button label="Try again" onClick={() => { setFailed(false); setAttempt(x => x + 1) }} />}
      <BottomNav />
    </Box>
  )
  const reload = latest => {
    setVersion(x => x + 1)
    setSnapshot(latest)
  }
  return <Editor key={version} snapshot={snapshot} isHistoric={isHistoric} reload={reload} />
}

function Editor({ snapshot, isHistoric, reload }) {
  const nav = useNavigate()
  const { day: dayISO, entry: initial } = snapshot
  const n = useMemo(() => Math.max(todaysGratitudeCount(), initial?.gratitude?.length || 0), [initial])
  const [summary, setSummary] = useState(initial?.summary || '')
  const [highs, setHighs]     = useState(initial?.highs || '')
  const [lows, setLows]       = useState(initial?.lows || '')
  const [buffs, setBuffs]     = useState(initial?.buffalos || '')
  const [mood, setMood]       = useState(initial ? initial.mood : 3)
  const [grat, setGrat]       = useState(initial?.gratitude || [])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [conflict, setConflict] = useState(false)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  function updateLine(index, value) {
    setGrat(prev => Array.from({length: Math.max(index + 1, prev.length)},
      (_, i) => i === index ? value : (prev[i] ?? '')))
  }

  // refs for sections to observe (7 dots)
  const refs = {
    summary: useRef(null),
    highs: useRef(null),
    lows: useRef(null),
    buffs: useRef(null),
    mood: useRef(null),
    grat1: useRef(null),
    gratN: useRef(null),
  }
  const sections = [
    { key: 'summary', ref: refs.summary },
    { key: 'highs',   ref: refs.highs   },
    { key: 'lows',    ref: refs.lows    },
    { key: 'buffs',   ref: refs.buffs   },
    { key: 'mood',    ref: refs.mood    },
    { key: 'grat1',   ref: refs.grat1   },
    { key: 'gratN',   ref: refs.gratN   },
  ]

  // scroll container ref (so IO watches that *container*, not the window)
  const scrollRef = useRef(null)
  const [darkCount, setDarkCount] = useState(0)

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return

    const onScroll = () => {
      setDarkCount(prev => computeDarkCount(sections, scroller, prev))
    }

    // initial & listeners
    onScroll()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const isUpdate = Boolean(initial)

  const canSubmit =
    summary.trim() || highs.trim() || lows.trim() || buffs.trim() || grat.some(g => g.trim())


  const submit = async () => {
    if (!canSubmit || submitting || conflict) return
    setSubmitting(true); setError(null)
    try {
      const res = await saveDay(API, snapshot, {
        summary, highs, lows, buffalos: buffs, mood,
        gratitude: grat.length ? grat : (initial?.gratitude ?? null),
      })
      if (active.current && res) {
        nav('/dashboard', { replace: true, state: { toast: isUpdate ? 'Updated!' : (isHistoric ? 'Saved historic reflection!' : 'Saved!' )}})
      }
    } catch (e) {
      if (e.status === 409) setConflict(true)
      else setError('Could not save this entry. Your draft is still here.')
    } finally { setSubmitting(false) }
  }

  const loadSaved = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const latest = await readDay(API, dayISO)
      if (snapshot.revision && snapshot.revision.split('.')[0] !== latest.revision?.split('.')[0])
        throw new Error('Profile changed')
      if (active.current && window.confirm('Discard your draft and load the latest saved entry?'))
        reload(latest)
    } catch {
      setError('Could not reload this entry. Your draft is still here.')
    } finally { setSubmitting(false) }
  }

  return (
    <Box fill pad={{ bottom: `${BOTTOM_NAV_PX}px` }} style={{ position: 'relative' }}>
      {/* Header stays static */}
      <Box pad={{ top: 'medium', horizontal: 'medium' }}>
        <Heading level={3} margin={{ bottom: 'xxsmall' }}>Day Log</Heading>
        <Text color="text-weak" margin={{ bottom: 'small' }}>Quick reflection for today.</Text>
      </Box>

      {/* Fixed dot rail on the left */}
      <Box
        width={`${RAIL_W}px`}
        align="center"
        style={{
          position: 'fixed',
          left: `calc(env(safe-area-inset-left, 0px) + 6px)`,
          top: `${HEADER_PX}px`,
          bottom: `${BOTTOM_NAV_PX}px`,
          zIndex: 2,
        }}
      >
        <DotRail total={7} darkCount={darkCount + 1} topPx={0} />
      </Box>

      {/* Scrollable form column */}
      <Box
        ref={scrollRef}
        inert={submitting}
        style={{
          marginLeft: `calc(${RAIL_W}px + 8px)`,
          height: `calc(100vh - ${HEADER_PX}px - ${BOTTOM_NAV_PX}px)`,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
        }}
        pad={{ horizontal: 'medium' }}
      >
        {/* BANNER FOR HISTORIC DATA ENTRY */}
         {isHistoric && (
          <Box
            margin={{ bottom: 'small' }}
            pad="large"
            round="large"
          >
            {/* NOTE we have to add an hour/min stamp otherwise is interpreted as midnight */}
            <Text size="small" textAlign="center" weight={600}>
              🕓 Editing a past day • {new Date(dayISO + "T12:00:00Z").toLocaleDateString(undefined, { weekday:'long', month:'short', day:'numeric', timeZone:'UTC'})} 🕓
            </Text>
          </Box>
        )}

        <BigTextArea
          innerRef={refs.summary}
          label="Day Summary"
          value={summary}
          onChange={setSummary}
          placeholder="How did the day go?"
        />
        <BigTextArea
          innerRef={refs.highs}
          label="Today's High(s)"
          value={highs}
          onChange={setHighs}
          placeholder="Wins, highlights..."
        />
        <BigTextArea
          innerRef={refs.lows}
          label="Today's Low(s)"
          value={lows}
          onChange={setLows}
          placeholder="What was tough?"
        />
        <BigTextArea
          innerRef={refs.buffs}
          label="Today's Buffalo(s)"
          value={buffs}
          onChange={setBuffs}
          placeholder="Odd/interesting things…"
        />

        <Box ref={refs.mood} style={{height: 'clamp(240px, 32vh, 520px)'}}>
          <MoodSlider value={mood} max={initial?.mood > 5 ? 10 : 5} onChange={setMood} />
        </Box>

        <Box height="180px" flex={false} />   {/* spacer to ensure no overlap - 160 for the component, 20 to breath*/}



        <Text size="small" weight={700} color="text-weak" margin={{ top: 'xsmall', bottom: 'small' }}>
          {n} things you’re grateful for right now
        </Text>

        {Array.from({ length: n }, (_, i) => (
          <BigTextArea
            key={i}
            innerRef={i === 0 ? refs.grat1 : i === n - 1 ? refs.gratN : undefined}
            label={`Grateful #${i + 1}`}
            value={grat[i] ?? ''}
            onChange={value => updateLine(i, value)}
            placeholder="People, moments, comforts…"
          />
        ))}
        {error && <Text role="alert" color="status-critical">{error}</Text>}
        {conflict && (
          <Box gap="small" flex={false}>
            <Text role="alert">This entry changed elsewhere. Your draft is still here.</Text>
            <Button label="Load saved entry" disabled={submitting} onClick={loadSaved} />
          </Box>
        )}
        <Button
          primary
          label={submitting ? 'Saving…' : 'Save day log'}
          disabled={!canSubmit || submitting || conflict}
          onClick={submit}
          margin={{ top: 'small', bottom: 'medium' }}
        />
      </Box>

      <Box height="80px" flex={false} />   {/* spacer to ensure submit button is easily visible on mobile */}


      <BottomNav />
    </Box>
  )
}
