// src/components/MoodSlider.jsx
import { Box, RangeInput, Text } from 'grommet'
import '../styles/mood.css'

export default function MoodSlider({ value, onChange, max = 5 }) {
  return (
    <Box
      pad="medium"
      margin={{ bottom: 'large' }}
      round="small"
      border={{ color: 'border', size: 'xsmall' }}
      background={{ color: 'background', opacity: 'strong' }}
      gap="small"
      // ensure it doesn't get covered/overlapped by neighbors
      style={{
        minHeight: 160,
        position: 'relative',
        overflow: 'visible',
        zIndex: 0,
        paddingBottom: 24,              // extra room for the thumb drop
      }}
    >
      <Text size="small" weight={700} color="text-weak">Mood right now · {value == null ? 'Not set' : value + ' / ' + max}</Text>

      <Box direction="row" justify="between" align="center" margin={{ bottom: 'xsmall' }}>
        <Text aria-hidden style={{ lineHeight: 1.2 }}>:(</Text>
        {(max === 5 ? [2, 3, 4] : [3, 5, 8]).map(n => <Text key={n}>{n}</Text>)}
        <Text aria-hidden style={{ lineHeight: 1.2 }}>:D</Text>
      </Box>

      <RangeInput
        className="mood"
        aria-label="Mood" min={1} max={max} step={1}
        value={value ?? 3}
        onChange={e => onChange(parseInt(e.target.value, 10))}
        style={{ width: '100%', display: 'block' }}
      />
    </Box>
  )
}
