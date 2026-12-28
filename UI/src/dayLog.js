// A missing day is an explicit answer. Network and access errors must never
// produce a blank editor that can overwrite an existing entry.
export async function readDay(api, day) {
  let response
  try {
    response = await api.getDayLog(day)
  } catch (error) {
    if (error.status !== 404 || error.data?.found !== false) throw error
    response = error.data
  }
  const invalid = () => new Error('Could not verify this journal entry.')
  const { found, revision, reflection } = response || {}
  if (revision !== undefined &&
      (typeof revision !== 'string' || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(revision))) throw invalid()
  if (found === false && reflection == null) return { day, revision, entry: null }
  if (found !== true || reflection?.day_local !== day) throw invalid()
  const { id, summary, highs, lows, buffalos, mood, gratitude } = reflection
  if (![summary, highs, lows, buffalos].every(v => v === null || typeof v === 'string') ||
      !(mood === null || (Number.isInteger(mood) && mood >= 1 && mood <= 10)) ||
      !(gratitude === null || typeof gratitude === 'string' ||
        (Array.isArray(gratitude) && gratitude.every(v => typeof v === 'string')))) throw invalid()
  const lines = typeof gratitude === 'string' ? [gratitude] : gratitude
  return { day, revision, entry: { id, summary, highs, lows, buffalos, mood, gratitude: lines } }
}

export async function saveDay(api, snapshot, fields) {
  const { day, entry } = snapshot
  let { revision } = snapshot
  if (revision === undefined) {
    // Older servers have no atomic precondition. Catch changes we can see,
    // and pick up a revision if the server was upgraded during editing.
    const current = await readDay(api, day)
    if (JSON.stringify(entry) !== JSON.stringify(current.entry))
      throw Object.assign(new Error('Journal changed'), { status: 409 })
    revision = current.revision
  }
  const payload = { ...fields, day }
  if (revision !== undefined) payload.if_revision = revision
  return api.createDayLog(payload)
}
