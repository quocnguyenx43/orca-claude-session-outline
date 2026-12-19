export const when = (ms: number) => (ms ? new Date(ms).toLocaleString() : 'unknown time')
/** A short piece of the message to type into Claude Code's transcript search. */
export const searchText = (text: string) => (text.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 40)
